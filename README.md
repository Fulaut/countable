# Countable

Nutrition tracking for iOS, Android and the browser, with fridge recipes and a grocery list.

| Folder | What it is |
| --- | --- |
| `apps/mobile-web` | The app (Expo). One codebase for phone and desktop browser. |
| `packages/shared` | Types, nutrient list and maths, service interfaces |
| `packages/ui` | Colours, spacing and basic components |
| `packages/food-data` | Food search and barcode lookup |
| `packages/recipes` | AI fridge recipe builder |
| `packages/grocery` | Shopping list and store hand-off |

```sh
npm install
npm run web        # desktop browser
npm run start      # scan the code with Expo Go on a phone
npm test
npm run typecheck
```

Packages are imported as TypeScript source. There is no build step.
