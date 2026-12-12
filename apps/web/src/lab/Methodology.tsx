import { oddsLabel, scaleFactor, tableMaxOf, type TableRules } from '@craps/engine';
import { fmt$ } from '../lib/format';

/** "Methodology & table rules", updated for configurable rules. */
export function Methodology({ rules, buyIn }: { rules: TableRules; buyIn: number }) {
  const k = scaleFactor(rules);
  return (
    <details className="card" data-testid="methodology">
      <summary
        className="display"
        style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 18, fontWeight: 700 }}
      >
        <span className="chev faint">›</span> Methodology &amp; table rules
      </summary>
      <div className="muted" style={{ marginTop: 16, fontSize: 14, lineHeight: 1.6 }}>
        <Section title="Table rules">
          {fmt$(rules.tableMin)} minimum, {fmt$(tableMaxOf(rules))} maximum per bet (odds excepted),{' '}
          {oddsLabel(rules.oddsMax)} odds. Place bets pay 9:5 on 4/10, 7:5 on 5/9, 7:6 on 6/8. Buy bets pay
          true odds less a {Math.round(rules.buyVig * 100)}% commission on the wager; Lay bets pay true odds
          less a {Math.round(rules.layVig * 100)}% commission on the win (wins only, floored, $1 minimum).
          Odds pay true odds; lay odds may win up to what maximum take odds would pay. The Field pays{' '}
          {rules.fieldPays2}x on 2 and {rules.fieldPays12}x on 12. Don't Pass / Don't Come bar the 12 (push).
          Place and Buy bets are off on the come-out roll unless a strategy explicitly works them; Hardways
          are {rules.hardwayWorkingOnComeout ? 'on' : 'off'} on the come-out by default; Lay bets are always
          working. Place, Buy, Lay, and Hardway bets stay up after a win unless the strategy presses or takes
          them down. One-roll propositions (any 7 4:1, any craps 7:1, ace-deuce and yo 15:1, aces and twelve
          30:1, horn, C&amp;E, hops) are always working.
        </Section>
        <Section title="Simulation rules">
          Every session starts with a {fmt$(buyIn)} buy-in as a hard limit — a session busts (and ends early)
          once the bankroll can no longer fund the strategy's opening bets. Every strategy plays a uniform 10
          shooters per session; per-strategy walk-away and stop rules are deliberately ignored so
          distributions are comparable. Open-ended collect-and-press phases default to pressing every other
          hit (winnings rolled back in, rounded down to the number's legal unit). All strategies compared
          under the same seed face <em>identical dice sequences</em> (common random numbers), so head-to-head
          differences are strategy, not luck.
        </Section>
        <Section title="Table minimum scaling">
          Strategies are written for a $25 table.{' '}
          {k === 1
            ? 'At this $25 table every amount is exactly as written.'
            : `At this ${fmt$(rules.tableMin)} table every amount (and each strategy's minimum bankroll) is multiplied by ${k} and rounded down to a legal unit — place 6/8 in $6, 4/5/9/10 in $5, buys and odds to amounts that pay evenly, lays so the win is whole — but never below the bet's minimum.`}
        </Section>
        <Section title="House edge">
          Reported house edge is empirical: total net loss divided by total resolved handle (every bet counted
          each time it is decided; pushes and bets taken down unresolved are excluded). It converges to the
          theoretical per-decision edge of the bet mix — Pass ≈ 1.41%, Don't Pass ≈ 1.40% ex-pushes — as
          sessions increase.
        </Section>
        <Section title="Stop-loss & win goal">
          When set, exits are checked after every roll against cumulative <em>realized</em> P&amp;L; on
          trigger, all live bets are returned at face value and the session ends. This slightly flatters
          reality — pass and don't pass flats are contract bets that must ride to resolution — but the
          distortion is a few dollars at most. Exit rules cannot change expected value; they only reshape the
          distribution (typically trading a higher win rate for larger conditional losses). The rules apply
          identically to the histogram, the single-session trace, and the fan chart.
        </Section>
        <Section title="Fan chart & paired statistics">
          Fan mode traces many sessions per strategy and draws the roll-by-roll median with 25–75th and
          10–90th percentile bands (plus individual session paths when a single strategy is selected).
          Sessions that end early — bust, exit rule, or a short dice sequence — are carried forward flat at
          their final P&amp;L. In the summary table, the Δ rows compare each strategy to the first selected
          one <em>pairwise on identical dice</em>; ± figures are one standard error, and bold marks
          differences exceeding two standard errors.
        </Section>
        <Section title="Same dice as the Live Table">
          A Live Table session in seeded mode uses the same dice stream as the single-session trace here:
          enter its seed to see whether a live result was typical or lucky.
        </Section>
      </div>
    </details>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div className="eyebrow" style={{ marginBottom: 4 }}>
        {title}
      </div>
      <p style={{ margin: 0 }}>{children}</p>
    </div>
  );
}
