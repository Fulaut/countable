import type { Measure } from '@countable/shared';

/** What the app sends to our own server. No name, health data or preferences go along. */
export interface HandoffRequest {
  title: string;
  items: { name: string; quantity?: Measure; barcode?: string }[];
}

export interface HandoffResponse {
  url: string;
}

export interface StoresResponse {
  stores: { id: string; name: string }[];
}

/** US ZIP or Canadian postal code, with its country, or undefined while it is incomplete. */
export function parsePostalCode(text: string): { postalCode: string; country: 'US' | 'CA' } | undefined {
  const value = text.trim().toUpperCase();
  if (/^\d{5}(-\d{4})?$/.test(value)) return { postalCode: value.slice(0, 5), country: 'US' };
  if (/^[A-Z]\d[A-Z] ?\d[A-Z]\d$/.test(value)) return { postalCode: value.replace(' ', ''), country: 'CA' };
  return undefined;
}

export const MAX_ITEMS = 150;
export const MAX_NAME_LENGTH = 120;

const INSTACART_HOSTS = ['instacart.com', 'instacart.ca', 'instacart.tools'];

/** Only ever open a real Instacart page, whatever a response says. */
export function isInstacartUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const host = /^https:\/\/([a-z0-9.-]+)(?:[/?#]|$)/i.exec(value)?.[1]?.toLowerCase();
  return !!host && INSTACART_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}
