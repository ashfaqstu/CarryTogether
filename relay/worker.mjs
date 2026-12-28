/**
 * The site's AI relay: lets visitors chat without a key of their own.
 *
 * The published page cannot hide a key, so the key lives here as a secret. The relay sends
 * chat requests to Otari with it. When Otari cannot answer, such as when its credit is used
 * up, an open model on Cloudflare's free daily allowance answers. Anyone can find this address,
 * so it accepts one model, limits the size of each request and answer, and counts requests
 * per visitor and in all. When a limit is reached, the chat shows the text as written.
 */
import { DurableObject } from "cloudflare:workers";

const DAY_MS = 24 * 60 * 60 * 1000;
const TOO_MANY = "The free AI allowance on this site is used up for today. The page still works without it. To keep chatting, add your own key in AI settings and details.";

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (origin !== env.SITE_ORIGIN) return say(403, "This AI relay only answers the CarryTogether site.", env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(env) });
    if (request.method !== "POST" || new URL(request.url).pathname !== "/v1/chat/completions") return say(404, "Not found.", env);

    const text = await request.text();
    if (text.length > Number(env.MAX_REQUEST_CHARS)) return say(413, "This chat is too long now. Press New chat to start again.", env);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return say(400, "The request could not be read.", env);
    }
    if (!Array.isArray(body?.messages)) return say(400, "The request has no messages.", env);
    if (body.model !== env.MODEL) return say(400, "This AI relay does not offer that model.", env);

    const visitor = request.headers.get("CF-Connecting-IP") || "unknown";
    const allowed = await env.ALLOWANCE.getByName("requests").take(visitor, Number(env.DAILY_PER_VISITOR), Number(env.DAILY_TOTAL));
    if (!allowed) return say(429, TOO_MANY, env);

    // Built field by field, so nothing else a caller adds reaches a model.
    const { messages, tools, tool_choice } = body;
    const chat = { messages, tools, tool_choice, stream: true, max_tokens: Number(env.MAX_ANSWER_TOKENS) };
    try {
      const stream = (await fromOtari(chat, env, request.signal)) || (await env.AI.run(env.FREE_MODEL, { ...chat, messages: withText(messages) }));
      return new Response(stream, { headers: { ...cors(env), "Content-Type": "text/event-stream", "Cache-Control": "no-store" } });
    } catch (error) {
      console.error("The free model refused", String(error).slice(0, 500));
      // 3036 is Cloudflare's code for a used-up free day.
      if (/3036|daily free allocation/.test(String(error))) return say(429, TOO_MANY, env);
      return say(502, "The AI could not answer just now. Please try again in a moment.", env);
    }
  },
};

/** Cloudflare's models refuse a null content, which the runtime sends next to a tool call. */
const withText = (messages) => messages.map((m) => ({ ...m, content: m?.content ?? "" }));

/** Ask Otari. Gives null when it cannot answer, such as when its credit is used up. */
async function fromOtari(chat, env, signal) {
  if (!env.OTARI_API_KEY) return null;
  try {
    const reply = await fetch(`${env.UPSTREAM}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.OTARI_API_KEY}` },
      body: JSON.stringify({ ...chat, model: env.MODEL }),
      signal,
    });
    if (reply.ok) return reply.body;
    console.warn("Otari refused", reply.status, (await reply.text()).slice(0, 200));
  } catch (error) {
    if (signal.aborted) throw error;
    console.warn("Otari did not answer", String(error).slice(0, 200));
  }
  return null;
}

/** Counts each day's requests, for every visitor and in all. Forgets them the next day. */
export class Allowance extends DurableObject {
  async take(visitor, perVisitor, total) {
    const day = new Date().toISOString().slice(0, 10);
    let count = await this.ctx.storage.get("count");
    if (count?.day !== day) {
      await this.ctx.storage.deleteAll();
      count = { day, total: 0 };
    }
    const mine = (await this.ctx.storage.get(`visitor:${visitor}`)) || 0;
    if (count.total >= total || mine >= perVisitor) return false;
    await this.ctx.storage.put({ count: { day, total: count.total + 1 }, [`visitor:${visitor}`]: mine + 1 });
    await this.ctx.storage.setAlarm(Date.now() + DAY_MS);
    return true;
  }

  /** A day after the last request, drop the addresses it counted by. */
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

const cors = (env) => ({
  "Access-Control-Allow-Origin": env.SITE_ORIGIN,
  "Access-Control-Allow-Methods": "POST",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
});

const say = (status, text, env) => new Response(text, { status, headers: { ...cors(env), "Content-Type": "text/plain; charset=utf-8" } });
