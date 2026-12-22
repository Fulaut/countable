import { decodeDataset, type Dataset } from './dataset';
import type { Food } from './types';

/** USDA's generic foods (Foundation, SR Legacy and FNDDS), shipped with the app. */
export async function bundledFoods(): Promise<Food[]> {
  const { json } = await import('./data/foods');
  return decodeDataset(JSON.parse(json) as Dataset);
}
