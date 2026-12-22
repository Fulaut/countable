# @countable/shared

Types and nutrient maths every other package builds on.

- `Food.nutrients` are per 100 g (or 100 ml when `basis` is `'ml'`). `Recipe.nutrientsPerServing` is per serving.
- A nutrient that is missing is **unknown**, not zero.
- Units per nutrient are fixed in `src/nutrients.ts`. Prices are integer cents. Days are local `YYYY-MM-DD`.
- `src/services.ts` holds the interface each package implements: `FoodDataService`, `RecipeService`, `GroceryService`.
- Imported as TypeScript source, with no build step.
