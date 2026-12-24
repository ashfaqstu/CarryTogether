/**
 * The telling words in a family's private reasons, for checking where they turn up.
 * Words that are also in the limits everyone sees, or are just grammar, are left out.
 *
 * `except` leaves out one person's own reasons.
 */
export function privateWords(family, except = null) {
  const everyday = /^((Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)days?|cannot|overnight)$/i;
  return Object.entries(family.data.secrets)
    .filter(([who]) => who !== except)
    .flatMap(([, reasons]) => Object.values(reasons))
    .flatMap((reason) => reason.split(/[^\p{L}]+/u))
    .filter((word) => word.length > 5 && !everyday.test(word));
}
