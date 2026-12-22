/** Words about preparation or size that don't change what you buy. */
const PREP_WORDS = new Set([
  'chopped', 'diced', 'sliced', 'minced', 'grated', 'shredded', 'peeled', 'crushed', 'cubed', 'halved',
  'quartered', 'finely', 'roughly', 'thinly', 'fresh', 'freshly', 'large', 'medium', 'small', 'ripe',
  'optional', 'of', 'to', 'taste', 'a', 'an', 'the', 'and',
]);

const IRREGULAR: Record<string, string> = {
  cookies: 'cookie', brownies: 'brownie', smoothies: 'smoothie', pies: 'pie', veggies: 'veggie',
  loaves: 'loaf', leaves: 'leaf', halves: 'half',
};

function singular(word: string): string {
  if (IRREGULAR[word]) return IRREGULAR[word];
  if (word.length < 4 || /(ss|us|is)$/.test(word)) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (/(oes|ches|shes|xes|sses)$/.test(word)) return word.slice(0, -2);
  return word.endsWith('s') ? word.slice(0, -1) : word;
}

/** Lower-case singular words, accents and punctuation removed. */
export function words(text: string): string[] {
  return text
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(singular);
}

/** The words that decide what to buy. Falls back to all words if none are left. */
export function buyingWords(name: string): string[] {
  const all = words(name);
  const kept = all.filter((w) => !PREP_WORDS.has(w));
  return kept.length ? kept : all;
}

/** Same key means the same thing to buy: 'Canned tomatoes' and 'tomatoes, canned'. */
export function nameKey(name: string): string {
  return [...new Set(buyingWords(name))].sort().join(' ');
}

/** True when `phrase` appears in `name` as whole words in order. */
export function containsPhrase(name: string, phrase: string): boolean {
  const needle = words(phrase).join(' ');
  return needle !== '' && ` ${words(name).join(' ')} `.includes(` ${needle} `);
}
