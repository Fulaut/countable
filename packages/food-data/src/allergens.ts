const NUTS = 'tree nuts?|almonds?|cashews?|walnuts?|pecans?|hazelnuts?|pistachios?|macadamias?|brazil nuts?|pine nuts?|coconuts?';

const VOCABULARY: [allergen: string, pattern: RegExp][] = [
  ['milk', /\b(milk|dairy|whey|casein)\b/i],
  ['egg', /\beggs?\b/i],
  ['peanut', /\bpeanuts?\b/i],
  ['tree-nut', new RegExp(`\\b(${NUTS})\\b`, 'i')],
  ['wheat', /\bwheat\b/i],
  ['gluten', /\b(gluten|barley|rye)\b/i],
  ['soy', /\b(soy|soya|soybeans?)\b/i],
  ['sesame', /\bsesame\b/i],
  ['shellfish', /\b(shellfish|crustaceans?|shrimp|crab|lobster|prawns?)\b/i],
  ['fish', /\b(fish|salmon|tuna|cod|anchov(y|ies)|tilapia|pollock)\b/i],
  ['mollusc', /\b(mollus[ck]s?|oysters?|clams?|mussels?|scallops?|squid)\b/i],
  ['mustard', /\bmustard\b/i],
  ['celery', /\bcelery\b/i],
  ['lupin', /\blupin\b/i],
  ['sulphites', /\bsul(ph|f)ites?\b/i],
];

const OFF_TAGS: Record<string, string> = {
  milk: 'milk', eggs: 'egg', peanuts: 'peanut', nuts: 'tree-nut', gluten: 'gluten', soybeans: 'soy',
  'sesame-seeds': 'sesame', crustaceans: 'shellfish', fish: 'fish', molluscs: 'mollusc',
  mustard: 'mustard', celery: 'celery', lupin: 'lupin', 'sulphur-dioxide-and-sulphites': 'sulphites',
};

function scan(text: string): string[] | undefined {
  const found = VOCABULARY.filter(([, re]) => re.test(text)).map(([name]) => name);
  return found.length ? found : undefined;
}

/** Tags we do not recognise are kept as they are, so an allergen is never silently dropped. */
export function allergensFromOffTags(tags: string[] | undefined): string[] | undefined {
  if (!tags?.length) return undefined;
  const names = tags
    .map((t) => t.replace(/^[a-z]{2}:/, ''))
    .filter((t) => t !== 'none')
    .map((t) => OFF_TAGS[t] ?? t.toLowerCase());
  return names.length ? [...new Set(names)] : undefined;
}

/**
 * Read explicit "Contains:" and "May contain:" statements from US ingredient text. Allergens are
 * not inferred from the ingredients themselves: a partial guess would look like a complete list.
 */
export function allergensFromStatement(text: string | undefined): { allergens?: string[]; mayContain?: string[] } {
  if (!text) return {};
  const contains: string[] = [];
  const may: string[] = [];
  const END = /[.;]|\b(?:may contain|made (?:in|on)|manufactured|produced|processed|packaged|contains)\b/i;
  for (const m of text.matchAll(/\b(may\s+contain|contains)\b\s*(:?)\s*/gi)) {
    const isMay = /^may/i.test(m[1]!);
    const rest = text.slice(m.index + m[0].length);
    const end = rest.search(END);
    const statement = end === -1 ? rest : rest.slice(0, end);
    // "Contains 2% or less of ..." and "contains no ..." are not allergen statements.
    if (/^\s*(\d|less than|one or more|no\b|not\b)/i.test(statement)) continue;
    // Without a colon the word is ordinary prose unless the first item is an allergen.
    if (!isMay && !m[2] && !scan(statement.split(/,|\band\b/i)[0] ?? '')) continue;
    (isMay ? may : contains).push(statement);
  }
  const allergens = scan(contains.join(' , '));
  const mayContain = scan(may.join(' , '));
  return { ...(allergens && { allergens }), ...(mayContain && { mayContain }) };
}
