# Hot pot and barbecue tracker

A tracker to remember and compare hot pot and barbecue restaurants.

## Decisions

- A website made for phones.
- One rating per visit.
- Scores are 1 to 10, one per part, and never added into a total.
- "None" and "not scored" never count as zero.
- Price is per person, with tax and tip and without alcohol.
- Cloudflare later, with OpenFreeMap as the map.
- Rating is one question at a time, on a dark look with food photos. "Score together" (everyone at once) is an extra.
- The copper look is out.

## Rules

- Real places, prices and photos never go into the repository.
- Ask before anything that costs money, needs an account or goes public.
- One small step at a time; the owner tries it before the next one.

## Commands

- `npm run dev` - development server
- `npm run build` - build into `dist/`
- `npm run preview` - serve the build on port 4631, reachable from the home network
- `npm test` - logic tests
- `npm run test:e2e` - page tests (needs `npx playwright install --only-shell chromium` and `npx playwright install webkit`)
- `npm run typecheck`

Page tests launch headless shell only: never set `channel`, `headless: false` or `executablePath`.
