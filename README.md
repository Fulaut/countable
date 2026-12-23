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
| `supabase` | Database for accounts |

```sh
npm install
npm run web        # desktop browser
npm run start      # scan the code with Expo Go on a phone
npm test
npm run typecheck
```

## Accounts

Sign-up, sign-in and sync run on a [Supabase](https://supabase.com) project. Without one the app works on a single device and says that accounts are not switched on.

1. Create a project and run `supabase/migrations/20261223000000_accounts.sql` in its SQL editor.
2. In Authentication, add `countable://**` and the website's address with `/**` to the redirect URLs, and switch on Google, Apple and Facebook as their keys arrive. The app shows only the ones that are on.
3. Connect an email sender (SMTP). Supabase's built-in one is only for testing.
4. Copy the project's address and publishable key into `apps/mobile-web/.env`. Never put the secret or `service_role` key in the app.

```sh
EXPO_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>
```

Packages are imported as TypeScript source. There is no build step.
