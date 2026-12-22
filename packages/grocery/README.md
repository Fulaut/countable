# @countable/grocery

The shopping list, help with cravings, and the hand-off to a store. The app never takes payment.

```ts
const service = createGroceryService([
  createInstacartStore({ endpoint: `${API_URL}/grocery`, headers: authHeaders }),
  createPracticeStore(), // made-up products, for development
]);
```

The first store is the default. `service` implements `GroceryService` from `@countable/shared`.

## Screens

`ShoppingListScreen` and `CheckoutScreen` take data and callbacks as props. They hold no navigation or storage.

```tsx
const checkout = useCheckout(service, list, postalCode);
```

- Store `keptItemIds` next to the list. It is how a person is asked about a craving only once.
- `list` must keep the same identity between renders unless it changed, because `useCheckout` starts over when it does.
- Pass Instacart's logo in `logos.instacart`. Instacart checks for it before it approves a production key.

## Server

`@countable/grocery/server` holds the Instacart key. Never import it from the app.

```ts
const handle = createInstacartHandler({
  apiKey: process.env.INSTACART_API_KEY!,
  environment: 'development',
  authorize: (request) => isSignedIn(request),
});
```

It answers `POST …/handoff` and `GET …/stores?postalCode=`. Put rate limits and CORS in front of it.

## What Instacart does and doesn't do

- The list opens on Instacart. The person chooses the store, pickup or delivery, and pays there.
- The API can't preselect a store or pickup, and doesn't say which items it failed to match or whether an order was placed.
- Its terms forbid showing priced items from several stores on one screen, so shop one store at a time.

## Adding a store

Write a `StoreProvider` (`src/providers/types.ts`) and pass it to `createGroceryService`. Add `match` if its catalogue can be searched.

## Craving rules

Only items the person added are questioned, never recipe ingredients. Swaps respect allergies, dislikes and diet. Keeping the item is always offered.
