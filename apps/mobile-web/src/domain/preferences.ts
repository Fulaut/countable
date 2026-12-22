import type { Diet } from '@countable/shared';

export const DIETS: { value: Diet; label: string }[] = [
  { value: 'omnivore', label: 'Everything' }, { value: 'pescatarian', label: 'Pescatarian' },
  { value: 'vegetarian', label: 'Vegetarian' }, { value: 'vegan', label: 'Vegan' },
];

export const splitList = (text: string) => [...new Set(text.split(',').map((s) => s.trim()).filter(Boolean))];
