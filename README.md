# Shared Table

Web front-end for the meal planner API. Roommates record dietary needs, share recipes, plan a weekly
menu and shop from one list.

React, Vite, TypeScript, React Router, TanStack Query, React Hook Form with Zod, and Tailwind CSS.

> Dietary checks compare ingredient names with what people have recorded. They are not an allergen
> guarantee. Always check the label.

## Setup

You need Node 22.12 or newer, and the meal planner API running.

```sh
npm install
cp .env.example .env   # optional, only to change the API address
npm run dev            # http://localhost:5173
```

The dev server only uses port 5173, because the API creates invite links to that address by default
(`APP_URL` in the API).

To try it with demo data, run `npm run seed` in the API repo. Then log in as `maya@example.com` (owner,
vegetarian), `leo@example.com` (peanut allergy) or `sam@example.com` (dislikes mushrooms). The password
is `demo-password`.

## Environment variables

| Variable | Default | Notes |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:3000/api` | API base URL, including `/api`. Read at build time |

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Typecheck, then build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | Typecheck only |
| `npm test` | Run the tests once (`npm run test:watch` to keep them running) |

## Deploying

Serve `dist/` as static files, and answer unknown paths with `index.html` so that links such as
`/join/:code` work. In the API, set `APP_URL` to this site's address and allow it in `CORS_ORIGIN`.

## Layout

```
src/
  api/          types, HTTP client, endpoints, query keys and what each change invalidates
  lib/          session, dates, form schemas and payloads, optimistic check-off
  components/   app shell, dialogs, dietary messages, shared controls
  pages/        one file per screen
  test/         MSW helpers and tests of the main flows
```

## Worth knowing

- **Dates** are `YYYY-MM-DD` strings. Use `lib/dates.ts` and never `new Date('YYYY-MM-DD')` with local
  formatting, which can shift the day.
- **Ticking off items** goes through `lib/useCheckOff.ts`. It keeps unsaved ticks apart from server data,
  so a poll cannot undo them, and sends one request at a time per item.
- **Saving an edit** sends only the fields that changed, because the last write wins. Ingredients are the
  exception: the API replaces the whole list, so every row is sent.
- **The login token** is kept in `localStorage` for up to 7 days. The API cannot revoke it, so logging out
  only removes it from the browser.
