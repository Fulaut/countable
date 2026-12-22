# @countable/food-data

Food search, barcode lookup, serving conversion and nutrition for the app, the recipe builder and the grocery list.

```ts
import { createFoodDataService } from '@countable/food-data';

const foods = createFoodDataService({
  openFoodFactsUserAgent: 'Countable/0.1 (contact@your-domain)', // turns on barcodes
});
await foods.search('chicken breast', { limit: 10 });
await foods.getByBarcode('3017620422003');
```

With no options it searches 13,598 bundled USDA foods offline. The first search loads them (about 0.7 s on a
desktop machine, not measured on a phone), so start one early if you can.

For recipes: `matchIngredient(foods, '2 cups diced onion')`, `resolveQuantity`, `totalNutrition`.

## Where the data comes from

| Source | Used for | Terms (checked 22 Dec 2026) |
| --- | --- | --- |
| [USDA FoodData Central](https://fdc.nal.usda.gov/api-guide) download | Bundled generic foods | Public domain; asks to be cited |
| [Open Food Facts](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/) | Barcodes | [ODbL](https://support.openfoodfacts.org/help/en-gb/12-api-data-reuse/94-are-there-conditions-to-use-the-api): attribution and share-alike. 15 product lookups a minute per person, and a `User-Agent` with a contact address |
| USDA FoodData Central API | Branded foods by name, more US barcodes | Free key, 1,000 requests an hour. The key must not be published |

- Show `food.attribution` where a food's data is shown.
- Do not merge Open Food Facts records into a database with other sources: the combined database would have to be
  published under the same open licence. Records here keep their source and id apart.
- FatSecret and Edamam were passed over because their terms limit storing results, which a food diary has to do.

## USDA key

Only on a server. `createFoodApiHandler` from `@countable/food-data/server` serves the same interface over HTTP; the app
then passes `apiBaseUrl`. Put sign-in and rate limiting in front of it.

```ts
const handler = createFoodApiHandler(createFoodDataService({ usdaApiKey: process.env.USDA_API_KEY }));
```

## Rules worth knowing

- A missing nutrient or allergen means unknown, never zero or none.
- `estimatedNutrients` holds Open Food Facts guesses made from ingredient lists. They are never mixed into `nutrients`.
- Open Food Facts is written by volunteers. Expect gaps and mistakes, and let people correct a food.

## Commands

`npm test`, `npm run typecheck`. `npm run check-live` calls the real services (set `USDA_API_KEY` to include USDA).
To refresh the foods, see `scripts/build-dataset.ts`.
