// Small text helpers for the keyword matcher that stands in for a language model.

// Lowercase, straighten curly apostrophes, and turn everything but letters, digits and
// apostrophes into single spaces. The padding lets phrases match whole words only.
export function normalize(text) {
  const words = String(text)
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^a-z0-9']+/g, ' ')
    .trim();
  return ` ${words} `;
}

// How many of the phrases appear in the text as whole words.
export function countMatches(text, phrases) {
  const t = normalize(text);
  return phrases.filter(p => t.includes(normalize(p))).length;
}

export const hasAny = (text, phrases) => countMatches(text, phrases) > 0;
