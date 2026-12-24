# Craps App

A play-money craps app that ships as a web app and an iOS App Store app from one codebase:

- **Strategy Lab**: Monte Carlo simulator for 28 craps betting strategies (ported from the original prototype).
- **Live Table**: a playable craps table where you bet against up to 7 AI players, each running a strategy, all on the same dice.

**For entertainment and education only. No real money. Chips have no cash value.**

`craps-dashboard.html` is the original single-file prototype. It is kept verbatim as the behavioural reference: the engine's golden tests are generated from it.

## Repository layout

| Path                                                | What it is                                                                                              |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `packages/engine`                                   | Pure TypeScript simulation engine and strategy library. No DOM, no React; runs in Node and the browser. |
| `packages/engine/test/fixtures/original-engine.cjs` | The prototype's engine, extracted verbatim (`pnpm --filter @craps/engine extract-original`).            |
| `packages/engine/test/golden/golden.json`           | Golden outputs recorded from the original engine (`pnpm --filter @craps/engine golden`).                |
| `apps/web`                                          | React + Vite app: Strategy Lab, Live Table, History, Settings (web build and iOS web layer).            |
| `craps-dashboard.html`                              | The original prototype.                                                                                 |

## Requirements

- Node 22.12+ for the web app and tests; **Node 24+ for the iOS commands** (the Capacitor 9 CLI requires it)
- pnpm 10 (`corepack enable` or `npm i -g pnpm`)
- For iOS: a Mac with Xcode 16+ (iOS 16 deployment target; Swift Package Manager, no CocoaPods)

## Run, test, build

```bash
pnpm install
```

```bash
pnpm test        # all unit tests (engine golden tests included)
```

```bash
pnpm typecheck   # tsc --noEmit across the workspace
```

```bash
pnpm lint        # eslint
```

```bash
pnpm build       # build every package
```

```bash
pnpm --filter @craps/web dev       # web app at http://localhost:5173
```

```bash
pnpm --filter @craps/web build     # static site in apps/web/dist
```

```bash
pnpm --filter @craps/web e2e       # Playwright: builds, serves on :4174, runs desktop + iPhone-landscape
```

The e2e tests need Chromium for Playwright (`pnpm --filter @craps/web exec playwright install chromium` once on a new machine).

CI (`.github/workflows/ci.yml`) runs lint, type-check, unit tests and the Playwright suite on every pull request.

### iOS (Capacitor)

The Xcode project lives in `apps/web/ios` and wraps the built web app.

```bash
pnpm --filter @craps/web ios:sync   # build the web app and copy it + plugins into the Xcode project
```

```bash
pnpm --filter @craps/web ios:open   # open in Xcode, then pick a simulator or device and Run
```

Run `ios:sync` after every web change and after `pnpm install` (it rewrites `ios/App/CapApp-SPM/Package.swift` with your local plugin paths). Set your signing team in Xcode and change the bundle id (`appId` in `apps/web/capacitor.config.ts`, plus the Xcode target) before archiving.

### Web deploy (PWA)

`pnpm --filter @craps/web build` writes a static site to `apps/web/dist` with a service worker and web manifest. Host it on any static host (GitHub Pages, Netlify, Vercel); it works from a sub-path because asset URLs are relative. After the first visit it runs offline and can be installed to the home screen.

App icon, iOS splash and PWA icons are rendered from `apps/web/assets/icon.svg`:

```bash
pnpm --filter @craps/web icons
```

### Golden tests

`packages/engine/test/golden.test.ts` replays every strategy across several seeds and configurations (base rules, stop-loss / win-goal exits, a short bankroll that busts) and requires the TypeScript engine to reproduce the original prototype's `simulate`, `summarize` and `runSessionTrace` output exactly. Regenerate `golden.json` only for a deliberate behaviour change, and call it out in the pull request.

## Decisions not covered by the brief

### Milestone 1 (engine port)

- **Come-odds fix.** The prototype's `Hand.roll()` had duplicate `case 'comeodds'` / `case 'dcodds'` blocks; only the first ran, so returned come odds never emitted a `push` event. The port keeps one implementation that returns them with a `push` event. No strategy reacts to that event, so **no golden output changed**.
- **Buy-bet payout fix.** The prototype paid every buy bet 2:1 less commission. That is only correct on 4/10, and the built-in strategies only buy 4/10, so golden outputs are unchanged. The port pays true odds (2:1, 3:2, 6:5) less commission, so a human buying the 5 is paid correctly.
- **Engine consumed as TypeScript source.** `@craps/engine` exports `src/index.ts` directly; Vite and Vitest compile it. `pnpm build` also emits `dist/` for Node consumers.
- **Strategy typing.** Each strategy is written with `defineStrategy<SessionState, ShooterState>()` so its state is fully typed; the registry stores a type-erased `Strategy`.

### Milestone 2 (dice, table, rules, props, scaling)

- **Engine API.** `Hand.resolve(d1, d2)` applies a throw; `Hand.roll()` is `resolve(...dice.next())`. `DiceSource` implementations: `SeededDice` (identical sequence to the prototype), `ManualDice`, `ScriptedDice`. `Table` owns the dice, phase, shooter count and seats.
- **Table max.** The brief says "1000x min / $5,000 per bet"; read as `tableMax = 1000 × tableMin` (that is $5,000 at a $5 table, $25,000 at $25). `TableRules.tableMax` can override it (`null` = 1000× min). The prototype had **no** table max (one `happy_days` session presses the 8 to $27,738), so the golden tests run under `PROTOTYPE_RULES` (defaults with `tableMax: Infinity`). Under default rules a strategy press past the max is refused, just like a press it can't afford.
- **Lay-odds limit.** Lay odds may _win_ up to what the maximum take-odds bet would _pay_ on that number (6× the flat at 3-4-5x). This is more generous than many casinos (which cap the lay at 6× the flat), but it is what the built-in `dp_max` strategy assumes ("lay to win $150"), so it keeps that strategy legal at default rules.
- **Units.** Human seats validate legal units strictly (place 6/8 in $6, 4/5/9/10 in $5, whole dollars elsewhere, horn in $4, C&E in $2). Simulator and AI seats skip the unit check (`strictUnits: false`) because the built-in `lay_to_pay` presses the 5/9 to $108, as the prototype did. All other validation (phase, flat-before-odds, table min/max, odds limits, funds) applies to everyone.
- **Bonus bets (Small, Tall, All).** Small wins when 2–6 all roll before a 7, Tall when 8–12 do, All when both do. They pay 34, 34 and 175 to 1 (house edge 7.76%, 7.76% and 7.46%). They can be made, pressed or taken down only before the first roll after a 7; after that they are contract bets, and any 7 loses them, a come-out 7 included. Totals rolled since the last 7 live on `Table.hits`.
- **Bet minimums.** Line, come, field, place, buy and lay bets need the table minimum; hardways and one-roll propositions need `propMin` ($1); odds have no minimum.
- **Pass/Don't Pass only on the come-out; Come/Don't Come only with a point on.** No put bets in v1.
- **Contract bets.** Pass flats with a point and traveled come flats cannot be taken down. Don't bets, odds, place/buy/lay/hard and one-roll bets can.
- **Horn and C&E payouts.** Horn is resolved as four equal quarters (the winning quarter is paid 30:1 on 2/12 or 15:1 on 3/11, the other three lose): net 27:4 and 3:1 on the whole bet. C&E pays 3:1 on craps and 7:1 on 11 on the whole bet, as specified.
- **Scaling.** For `tableMin ≠ $25`, AI seats (and the Lab) see a `ScaledHand`: amounts the strategy writes are multiplied by `k = tableMin / 25` and rounded **down** to the bet's legal unit (place 6/8 $6, 4/5/9/10 $5; buy and take odds so they pay evenly: $1 on 4/10, $2 on 5/9, $5 on 6/8; lay and lay odds so the win is whole: $2/$3/$6; horn $4, C&E $2; else $1), but never below that bet's minimum. Amounts the strategy reads are divided by `k`, so its own logic (e.g. "if bankroll ≥ $25") is unchanged. A press is scaled as a new total (current + add) rounded down. At $25 the real hand is used directly.
- **Seven-out at the Live Table.** AI seats take every remaining bet down between shooters, exactly as `runSession` does (needed for P/L parity). The human seat keeps surviving bets (lays, for example) on the felt for the next shooter.
- **500-roll shooter cap.** `runSession` stops a shooter after 500 rolls (a safety valve from the prototype). The Live Table has no cap; a 500-roll shooter is astronomically unlikely.
- **AI exits.** A seat that hits its stop-loss or win goal takes its bets down and sits out with its P/L frozen (status `exited`), mirroring the simulator.
- **Strategy registry.** `StrategyRegistry` / `strategyRegistry` is the extension point for v2 custom strategies; see [`docs/custom-strategies.md`](docs/custom-strategies.md).

### Milestone 3 (Strategy Lab, web)

- **No router dependency.** Four screens (Live Table, Strategy Lab, History, Settings) switch through a tiny Zustand store mirrored to `#/screen`. Hash URLs work on static hosting and inside Capacitor.
- **Plain CSS, no Tailwind.** The prototype loaded Tailwind from a CDN; the app ships hand-written CSS built on the prototype's `:root` palette, so it works offline.
- **Buy-in scales with the table minimum.** The Lab's buy-in is $3,000 × (table min / $25), so strategies keep the same bankroll in table units.
- **Worker with fallback.** Simulations run in a module Web Worker (`src/lab/lab.worker.ts`); if workers are unavailable the same pure handler runs in-thread.
- **Exports go through `saveFile`.** The web build downloads; the iOS build swaps in the native share sheet (milestone 7).
- **Ads hook in early.** The Lab already renders `<Banner placement="lab">`, which is a no-op until ads are enabled (milestone 8).

### Milestone 4 (Live Table)

- **Play-money wallet.** You start with a $10,000 play-money wallet (stored on device from milestone 6). Each session buys in from it (default $3,000 × table min / $25) and returns your chips at the end. "Add chips" in the table menu moves more from the wallet mid-session. Nothing in the wallet has cash value.
- **Dice mode is fixed per session.** Pick seeded or manual dice on the start panel; the seed is shown in the table menu so the session can be rerun.
- **Spots on the layout.** The strip above each box number holds your lay bets and don't-come bets that moved there; the strip below holds come/don't-come odds. Place and buy bets share the box (the chip tag says which).
- **Press.** "Press 1 unit" adds the smallest legal bet of that kind at this table (for odds: one flat bet's worth). "Full press" doubles the bet. With auto-round on, both round to a legal amount.
- **Rebet** repeats the bets you had down on the last come-out roll that aren't down now. It skips come/don't-come bets and odds, which depend on where earlier bets travelled.
- **Undo** works only for chips placed since the last roll.
- **Full-screen table.** While a session is running, the tab bar gives way to the table; the table menu links to the other screens. The felt is an original drawing in the style of a teal Las Vegas layout (`spots.ts` holds the geometry). Tap the dice to roll.
- **Table buttons.** Buy, Press (doubles a bet) and Down stay on until tapped again and change what a tap on the felt does. Odds, Across and On/Off act at once on all your bets.
- **Analytics** opens stats for the session in progress: results by bet, leaderboard, P/L chart and rolls. The table is left as it was.
- **The bet menu stays open** after press/remove so you can repeat; "Max odds" closes it.
- **Auto-roll pauses** when you have no bets down, so it never rolls past a decision you need to make.
- **Keyboard:** R rolls, U undoes; every spot is a focusable button (Enter bets, Shift+Enter opens the menu).

### Milestone 5 (AI players, leaderboard, summary)

- **Line-up before or during play.** AI players can be added on the start panel (remembered for the next session) or mid-session from the Players panel. A player added mid-session starts at P/L $0 from the roll it joins; its chart line starts there.
- **Default name is the strategy's name** (numbered if repeated); colour defaults to the first unused seat colour.
- **Rebuy** for a busted AI player adds the scaled default buy-in (or its scaled minimum, if larger); the player rejoins at the next shooter. AI chips are not drawn from your wallet. Players that hit their stop-loss / win goal stay out for the session.
- **Leaderboard "Stack"** is chips in the rack plus chips on the felt, so it doesn't dip when bets go down. Session P/L is realized P/L, as in the Lab.
- **House edge in the summary** is −P/L ÷ handle on these dice (negative means the player won).
- **"Best on these dice"** lists every seat tied for the top P/L.
- **"Run this in the Lab"** copies the session's rules, its AI strategies (first four) and its seed. The seed drives the Lab's single-session trace (the same dice, for 10 shooters at the default buy-in) and is the base seed for the distribution. It is disabled for manual-dice sessions, which have no seed.
- **Playwright** runs on desktop Chrome and an emulated iPhone 15 Pro in landscape (Chromium engine; WebKit is not installed in this environment).

### Milestone 6 (history and settings)

- **Storage layer.** `src/platform/storage.ts` defines `AppStorage` (key/value items plus a sessions store). The web build uses IndexedDB through `idb`; an in-memory fallback covers browsers without IndexedDB. The iOS build swaps in a Capacitor implementation (milestone 7).
- **What is saved.** Settings (rules, sound, haptics, auto-round, AI chips), the wallet, the AI line-up, the day of the last free refill, and every finished session that had at least one roll: date, rules, dice mode and seed, every roll's dice, every seat (strategy, buy-in, exit rules, P/L series, summary) and every seat's result on every roll. Manual-dice sessions keep their rolls in the log.
- **Closing mid-session.** Chips at the table are tracked as they change; if the app closes mid-session they go back to the wallet on the next launch. The unfinished session itself is not saved.
- **Replay** steps through the stored log (dice, puck, each player's P/L, the chart up to that roll). It doesn't re-run the engine, so it shows exactly what happened, including your manual bets.
- **Free daily refill** tops your chips (wallet plus chips at the table) back up to $10,000 once per local calendar day, only when you're below that. It is on the start panel when you can't cover the table minimum, and in Settings. Milestone 8 adds an optional rewarded-ad refill alongside it; the free one stays.
- **Settings changes during a session** apply from the next session; the running table keeps the rules it started with.
- **Boot.** The app waits for saved data (at most 1.5 s) before first render so the wallet can't be used before it's loaded.

### Milestone 7 (iOS shell, native touches, PWA)

- **One platform module.** `src/platform/native.ts` is loaded only inside the iOS app and swaps in Capacitor implementations: Haptics (light/medium impacts, success/warning notifications), exports through the native share sheet (files written to the cache directory first), storage in Preferences (small items) and Filesystem (one JSON file per session), a dark status bar, and the splash hidden after the first render. The web build keeps IndexedDB, downloads and `navigator.vibrate`.
- **Dynamic Type.** In the iOS app the root font size follows the user's text-size setting (`-apple-system-body`), and the leaderboard, stats tables, history, settings and player sheets use `rem`, so they scale. The table layout is SVG and scales with zoom instead.
- **Sounds** are synthesized with Web Audio (no audio files) in an `ambient` audio session, so they follow the silent switch and mix with music. The Sound toggle in Settings mutes them.
- **Landscape-first iPhone layout.** In landscape on phones the tab bar becomes an icon rail on the left and the controls a column on the right, so the whole layout fits beside them. The app launches in landscape on iPhone; portrait is allowed (the table scrolls and zooms). iPad supports every orientation and multitasking.
- **Info.plist:** landscape listed first, `arm64` required, `ITSAppUsesNonExemptEncryption = false`, light status bar. The AdMob and tracking keys arrive in milestone 8.
- **Bundle id** is a placeholder (`com.crapslab.app`); change it to your own.
- **PWA** via `vite-plugin-pwa` (Workbox `generateSW`, auto-update). The service worker registers only on the web, never inside the iOS app.
- **Icon** is an original design (two dice on felt), rendered by a script so it can be regenerated. Icons have no alpha channel, as App Store icons must not.
- **CI** keeps Node 22; it doesn't run the Capacitor CLI. A Playwright test checks the app reloads and runs offline.

### Milestone 8 (ads, privacy, disclaimers)

- **`AdsService`** (`src/platform/ads/`) is the only way the app touches ads. Implementations: no-op (web default, dev, tests), AdMob (iOS, `@capacitor-community/admob`), AdSense (web, only with `VITE_WEB_ADS=adsense` plus `VITE_ADSENSE_CLIENT` / `VITE_ADSENSE_SLOT`; off by default and not used in v1).
- **Consent order on iOS:** Google UMP consent (form only where required) → Apple ATT prompt (only if ads may be requested) → SDK init. Ads are personalised only when tracking is allowed; otherwise every request is non-personalised. If consent rules out ads entirely, the app runs ad-free. Users in consent regions get **Settings → Privacy choices**.
- **Placements:** banners only on the Strategy Lab, History and Settings screens (a spacer keeps content clear of the native banner, above the bottom tab bar on portrait phones). Interstitials only right after you end a session, at most once every 10 minutes, not in the first 10 minutes after launch and not after sessions under 20 rolls (`adPolicy.ts`, unit-tested). Rewarded ads are optional and only give a play-money refill; the free daily refill is always there.
- **Content:** ad requests are capped at the "PG" content rating; gambling / real-money casino categories must be blocked in the AdMob console (see `docs/app-store.md`).
- **Ad unit ids** come from `VITE_ADMOB_BANNER_IOS`, `VITE_ADMOB_INTERSTITIAL_IOS` and `VITE_ADMOB_REWARDED_IOS` at build time; without them the app uses Google's public test units in test mode. `GADApplicationIdentifier` in `Info.plist` is Google's sample app id until you replace it.
- **Privacy:** `ios/App/App/PrivacyInfo.xcprivacy` (tracking only with ATT consent; AdMob data types; UserDefaults and file-timestamp API reasons) is in the app target. The privacy policy is `public/privacy.html`, bundled for offline reading in Settings and served by the web app at `/privacy.html`. Replace the contact address before publishing.
- **Disclaimers:** a one-time welcome notice, the start panel, the table footer, Settings → About, the privacy policy and the web manifest all say: "For entertainment and education only. No real money. Chips have no cash value."
- **Busted at the table:** a note offers chips from the wallet, or the refills when the wallet is empty.

### Milestone 9 (App Store checklist)

- `docs/app-store.md` covers what to set before the first build (bundle id, signing, AdMob ids, blocking controls, SKAdNetwork list, privacy-policy hosting), App Store Connect copy with the disclaimer, the screenshot list, age-rating and App Privacy answers, review notes stating it's play money only, and a guideline cross-check.
- **Store category** suggested as Games → Casino with Education secondary; the description and every screenshot carry the play-money disclaimer.
- Items that need your accounts (Apple team, bundle id, AdMob app and units, privacy contact, hosting) are marked **(you)**; the app runs with placeholders and Google test ads until then.
