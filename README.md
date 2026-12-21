# Craps App

An interactive craps game, shipping as a paid iOS App Store app and as a web app.

## Starting point

`craps-dashboard.html` is the original **Craps Strategy Lab**: a single-file HTML/JS Monte Carlo simulator for craps betting strategies ($25 table, $3,000 buy-in, 28 strategies in the `STRATEGIES` array). Open it directly in a browser to run it. Its simulation engine is DOM-free and runs in Node.

## Testing

Requires Node 20 or newer.

```bash
npm install
npx playwright install chromium   # once, for the browser tests
npm test            # engine tests: payouts, bet rules, dice, every strategy, house edge (~5s)
npm run test:ui     # browser smoke test of craps-dashboard.html
npm run test:all    # both
```

`tests/load-engine.js` pulls the simulation engine out of the HTML file's first `<script>` block, so the app stays a single file. GitHub Actions runs `npm run test:all` on every push and pull request.

## Planned direction

- TypeScript + React web app
- Wrapped with Capacitor for iOS
- Shared TypeScript simulation engine package used by both

## Status

Private. All rights reserved.
