# Custom strategies: design note (v2, not built in v1)

v1 ships only the 28 built-in strategies. This note describes the extension point that is already in place and how v2 features should plug into it.

## What exists today

- `Strategy` (`packages/engine/src/strategy.ts`): `{ id, name, minStart, notes, source, sessionInit?, shooterInit?, beforeRoll?, afterRoll? }`. `source` is `'builtin' | 'custom'`.
- `defineStrategy<SessionState, ShooterState>(def, source)` builds a type-erased registry entry while keeping each definition fully typed.
- `StrategyRegistry` (`packages/engine/src/registry.ts`): `register`, `unregister` (custom only), `get`, `require`, `list`, `search`. The app uses the shared `strategyRegistry`, preloaded with `STRATEGIES`.
- Strategies only talk to a `HandView` (`bet`, `press`, `takeDown`, `live`, `events`, phase flags). The same strategy runs in the simulator, at the Live Table, and at any table minimum through `ScaledHand`, so a custom strategy gets all three for free.

## v2 feature 1: "save how I played as a strategy"

The Live Table already records the human seat's bet actions per roll (session history). A recorded session can be turned into a **declarative rule set**, not code:

```ts
interface RuleStrategySpec {
  version: 1;
  id: string;            // 'custom:<uuid>'
  name: string;
  minStart: number;      // in $25-table dollars
  rules: Rule[];
}

type Rule =
  | { when: Trigger; do: Action[] }

type Trigger =
  | { kind: 'comeout' }                    // before a come-out roll
  | { kind: 'pointEstablished'; points?: number[] }
  | { kind: 'pointMade' }
  | { kind: 'betWon'; betType: BetType; num?: number }
  | { kind: 'betLost'; betType: BetType; num?: number }
  | { kind: 'everyRoll'; phase?: 'comeout' | 'point' };

type Action =
  | { kind: 'ensure'; betType: BetType; amount: number; num?: number | 'point'; working?: boolean }
  | { kind: 'press'; betType: BetType; num?: number; mode: 'unit' | 'full' | 'everyOther' }
  | { kind: 'takeDown'; betType: BetType | 'allPlace'; num?: number };
```

Inference from a recording is heuristic (e.g. "placed 6/8 for $30 after every point" becomes one `pointEstablished` rule), and the user confirms it before saving.

## v2 feature 2: rule builder

The same `RuleStrategySpec` is edited directly in a form. Keeping a single spec means both features share one interpreter and one storage format.

## Interpreter

`compileRuleStrategy(spec): Strategy` returns an ordinary `Strategy` with `source: 'custom'`:

- `beforeRoll` evaluates `comeout` / `everyRoll` triggers.
- `afterRoll` evaluates the event-driven triggers using `hand.events` and the `justEstablished / justMadePoint / sevenOut` flags, exactly as built-ins do.
- Amounts are in $25-table dollars, so `ScaledHand` handles other minimums.
- Every bet goes through `Hand.placeBet` validation; a rule that produces an illegal bet just doesn't fire (same as built-ins).

## Storage and safety

- Specs are JSON and stored on device next to session history (IndexedDB / Capacitor Preferences). No code is ever stored or evaluated (`eval`/`Function` are off limits), so imported specs are safe to share.
- On startup the app compiles stored specs and calls `strategyRegistry.register`. Ids are namespaced `custom:` so they can never collide with built-ins.
- Golden tests are not affected: they cover built-ins only.

## Tests to add with v2

- Round-trip: a hand-written spec equivalent to `pass_odds` or `iron_cross` must reproduce that built-in's golden outputs.
- The Live Table property test (AI seat == `runSessionTrace`) runs unchanged for compiled custom strategies.
