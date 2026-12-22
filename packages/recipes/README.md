# @countable/recipes

What is in the fridge, recipes made from it, and a whole day planned to meet calorie and protein goals.

| Import from | What you get |
| --- | --- |
| `@countable/recipes` | The three screens, the client for your server, fridge helpers, and sample recipes that need no server |
| `@countable/recipes/server` | The request handler and the Claude connection. Never import this in the app: it needs the API key. |

## Running the server part

`createRecipeHandler` is a standard `Request` to `Response` function for `POST /recipes/generate` and `POST /recipes/plan`.

```ts
import { createFoodDataService } from '@countable/food-data';
import { claudeModel, createRecipeHandler } from '@countable/recipes/server';

const handler = createRecipeHandler({
  model: claudeModel(),            // reads ANTHROPIC_API_KEY
  foods: createFoodDataService(),
  authorize: async (request) => null, // return { userId } for a signed-in person
  allow: async (userId) => true,   // return false to limit how often one person asks
  onError: console.error,
});
```

In the app, `createRecipeClient({ baseUrl })` talks to it. Until there is a server, `createPracticeRecipeService(foods)` gives sample recipes through the same checks.

`claudeModel` uses `claude-opus-5-6`, which keeps requests for 30 days. Pass `model` to use another one. If Claude's safety check declines a request, another Claude model answers it (`fallbacks`).

## What is checked in code

The model only proposes dishes. For each one the code:

- looks every ingredient up in the food data and works out the nutrition from its weight. It never uses numbers from the model, except a weight when the food data has none, and then the recipe is marked `estimated`
- drops it if a name, a declared allergen, an ingredient text or a step conflicts with an allergy, the diet or a dislike. Foods that often contain an allergen, such as pesto for tree nuts, are dropped too
- splits each ingredient into what the fridge holds and what is missing
- for a day plan, resizes the dishes until calories and protein fit, and says so when they do not

Allergy checks work from names and labels, so they cannot know about traces or a brand's own recipe. The app should tell people to read labels.
