# Craps App

A play-money craps app that ships as a web app and an iOS App Store app from one codebase:

- **Strategy Lab**: Monte Carlo simulator for 28 craps betting strategies (ported from the original prototype).
- **Live Table**: a playable craps table where you bet against up to 7 AI players, each running a strategy, all on the same dice.

**For entertainment and education only. No real money. Chips have no cash value.**

`craps-dashboard.html` is the original single-file prototype. It is kept verbatim as the behavioural reference: the engine's golden tests are generated from it.

## Repository layout

| Path | What it is |
| --- | --- |
| `packages/engine` | Pure TypeScript simulation engine and strategy library. No DOM, no React; runs in Node and the browser. |
| `packages/engine/test/fixtures/original-engine.cjs` | The prototype's engine, extracted verbatim (`pnpm --filter @craps/engine extract-original`). |
| `packages/engine/test/golden/golden.json` | Golden outputs recorded from the original engine (`pnpm --filter @craps/engine golden`). |
| `craps-dashboard.html` | The original prototype. |

## Requirements

- Node 22.12+
- pnpm 10 (`corepack enable` or `npm i -g pnpm`)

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

CI (`.github/workflows/ci.yml`) runs lint, type-check and tests on every pull request.

### Golden tests

`packages/engine/test/golden.test.ts` replays every strategy across several seeds and configurations (base rules, stop-loss / win-goal exits, a short bankroll that busts) and requires the TypeScript engine to reproduce the original prototype's `simulate`, `summarize` and `runSessionTrace` output exactly. Regenerate `golden.json` only for a deliberate behaviour change, and call it out in the pull request.

## Decisions not covered by the brief

### Milestone 1 (engine port)

- **Come-odds fix.** The prototype's `Hand.roll()` had duplicate `case 'comeodds'` / `case 'dcodds'` blocks; only the first ran, so returned come odds never emitted a `push` event. The port keeps one implementation that returns them with a `push` event. No strategy reacts to that event, so **no golden output changed**.
- **Buy-bet payout fix.** The prototype paid every buy bet 2:1 less commission. That is only correct on 4/10, and the built-in strategies only buy 4/10, so golden outputs are unchanged. The port pays true odds (2:1, 3:2, 6:5) less commission, so a human buying the 5 is paid correctly.
- **Engine consumed as TypeScript source.** `@craps/engine` exports `src/index.ts` directly; Vite and Vitest compile it. `pnpm build` also emits `dist/` for Node consumers.
- **Strategy typing.** Each strategy is written with `defineStrategy<SessionState, ShooterState>()` so its state is fully typed; the registry stores a type-erased `Strategy`.
