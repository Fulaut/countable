/** Lower-case words with accents and simple plurals removed. */
export function words(text: string): string[] {
  return text
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(singular);
}

export function singular(w: string): string {
  if (w.length <= 3) return w;
  if (/(oes|ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('ies') && w.length > 4) return `${w.slice(0, -3)}y`;
  if (/(leaves|loaves|halves|calves)$/.test(w)) return `${w.slice(0, -3)}f`;
  return /[^su]s$/.test(w) ? w.slice(0, -1) : w;
}

/** Padded so whole phrases can be found with `includes`. */
export const phrase = (text: string) => ` ${words(text).join(' ')} `;
