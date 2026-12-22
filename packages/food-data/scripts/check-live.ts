/** Smoke test against the real services: USDA_API_KEY=... OFF_USER_AGENT="App/1.0 (you@example.com)" npm run check-live */
import { createFoodData, openFoodFactsSource, usdaSource } from '../src/index';

const { USDA_API_KEY, OFF_USER_AGENT = 'Countable/0.1 (development)' } = process.env;
const usda = USDA_API_KEY ? createFoodData({ sources: [usdaSource({ apiKey: USDA_API_KEY })] }) : null;
const off = createFoodData({ sources: [openFoodFactsSource({ userAgent: OFF_USER_AGENT })] });

for (const q of usda ? ['chicken breast raw', 'cheddar cheese'] : []) {
  const foods = await usda!.search(q, 5);
  console.log(q, foods.map((f) => `${f.name} (${f.nutrients.energy} kcal)`));
  if (foods[0]) console.log(await usda!.getById(foods[0].id));
}
if (!usda) console.log('USDA skipped: set USDA_API_KEY');
else console.log('USDA barcode', await usda.getByBarcode('034000470693'));
console.log('Open Food Facts barcode', await off.getByBarcode('3017620422003'));
