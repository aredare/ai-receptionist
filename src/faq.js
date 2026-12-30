import { countMatches } from './words.js';

// The approved FAQ entry whose keywords best match the question, or null when none match.
// On a tie the entry listed first wins.
export function findAnswer(faq, question) {
  let best = null;
  let bestScore = 0;
  for (const entry of faq) {
    const score = countMatches(question, entry.keywords);
    if (score > bestScore) {
      best = entry;
      bestScore = score;
    }
  }
  return best;
}
