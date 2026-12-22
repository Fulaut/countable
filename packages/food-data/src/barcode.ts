function checkDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

export function hasValidCheckDigit(code: string): boolean {
  return /^\d{8,14}$/.test(code) && checkDigit(code.slice(0, -1)) === Number(code.at(-1));
}

/** Expand an 8-digit UPC-E code (number system, 6 digits, check digit) to UPC-A. */
export function expandUpcE(code: string): string | null {
  const m = /^([01])(\d)(\d)(\d)(\d)(\d)(\d)(\d)$/.exec(code);
  if (!m) return null;
  const [, ns, a, b, c, d, e, f, check] = m as unknown as string[];
  let body: string;
  if (f === '0' || f === '1' || f === '2') body = `${a}${b}${f}0000${c}${d}${e}`;
  else if (f === '3') body = `${a}${b}${c}00000${d}${e}`;
  else if (f === '4') body = `${a}${b}${c}${d}00000${e}`;
  else body = `${a}${b}${c}${d}${e}0000${f}`;
  const upc = `${ns}${body}${check}`;
  return hasValidCheckDigit(upc) ? upc : null;
}

/**
 * Normalise a scanned code the way Open Food Facts keys products: 13 digits, or 8 for EAN-8.
 * Returns null when the code is not a retail barcode or its check digit is wrong (a misread).
 * Pass `format: 'upc_e'` when the scanner reports it: 8 digits can be valid as either symbology.
 */
export function normalizeBarcode(raw: string, format?: string): string | null {
  const digits = raw.replace(/[\s-]/g, '');
  if (!/^\d{8,14}$/.test(digits)) return null;
  const isUpcE = /upc[-_ ]?e/i.test(format ?? '');
  if (digits.length === 8 && (isUpcE || !hasValidCheckDigit(digits))) {
    const upc = expandUpcE(digits);
    return upc ? upc.padStart(13, '0') : null;
  }
  if (!hasValidCheckDigit(digits)) return null;
  const bare = digits.replace(/^0+/, '');
  if (bare.length <= 8) return bare.padStart(8, '0');
  return bare.length > 13 ? bare : bare.padStart(13, '0');
}

export function sameBarcode(a: string, b: string): boolean {
  return a.replace(/^0+/, '') === b.replace(/^0+/, '');
}
