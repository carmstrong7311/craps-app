import { altPressCollect, placeAcross, placedOn, takeAllPlace } from './helpers';
import { defineStrategy, type Strategy } from './strategy';
import { BOX, LAY_PAY, SISTER } from './tables';
import type { Bet, HandView } from './types';

// Ported verbatim (logic and literal amounts) from the prototype's STRATEGIES
// array. Amounts assume a $25 table; see ScaledHand for other minimums.

const byNum = (m: Record<number, number>, n: number | null | undefined): number => m[n as number];

const hasPassOnPoint = (h: HandView) => h.live((b) => b.type === 'pass' && b.point === h.point).length > 0;
const hasDpOnPoint = (h: HandView) => h.live((b) => b.type === 'dontpass' && b.point === h.point).length > 0;

const passOnly = defineStrategy({
  id: 'pass_only',
  name: 'Pass Line Only',
  minStart: 25,
  notes: '$25 flat pass line bet on every come-out roll.',
  beforeRoll(h) {
    if (h.phase === 'comeout' && !h.live((b) => b.type === 'pass').length) h.bet('pass', 25);
  },
});

const passOdds = defineStrategy({
  id: 'pass_odds',
  name: 'Pass Line + Single Odds',
  minStart: 50,
  notes:
    '$25 pass line, $25 single odds behind every point (true-odds payout, fractional cents allowed on 5/9).',
  beforeRoll(h) {
    if (h.phase === 'comeout') {
      if (!h.live((b) => b.type === 'pass').length) h.bet('pass', 25);
      return;
    }
    if (hasPassOnPoint(h) && !h.live((b) => b.type === 'passodds').length)
      h.bet('passodds', 25, { point: h.point });
  },
});

const passMax = defineStrategy({
  id: 'pass_max',
  name: 'Pass Line + Max Odds (3-4-5x)',
  minStart: 150,
  notes:
    '$25 pass line with full 3-4-5x odds behind every point: $75 on 4/10, $100 on 5/9, $125 on 6/8 — each pays a flat $150 at true odds. The lowest-edge way to play the light side.',
  beforeRoll(h) {
    if (h.phase === 'comeout') {
      if (!h.live((b) => b.type === 'pass').length) h.bet('pass', 25);
      return;
    }
    if (hasPassOnPoint(h) && !h.live((b) => b.type === 'passodds').length) {
      const amt = byNum({ 4: 75, 10: 75, 5: 100, 9: 100, 6: 125, 8: 125 }, h.point);
      h.bet('passodds', amt, { point: h.point });
    }
  },
});

const dpOnly = defineStrategy({
  id: 'dp_only',
  name: "Don't Pass Only",
  minStart: 25,
  notes: "$25 flat don't pass on every come-out roll. Bar 12 (push).",
  beforeRoll(h) {
    if (h.phase === 'comeout' && !h.live((b) => b.type === 'dontpass').length) h.bet('dontpass', 25);
  },
});

const dpOdds = defineStrategy({
  id: 'dp_odds',
  name: "Don't Pass + Single Odds",
  minStart: 75,
  notes:
    "$25 don't pass; lays single odds to win $25 behind every point ($50 vs 4/10, $37.50 vs 5/9, $30 vs 6/8).",
  beforeRoll(h) {
    if (h.phase === 'comeout') {
      if (!h.live((b) => b.type === 'dontpass').length) h.bet('dontpass', 25);
      return;
    }
    if (hasDpOnPoint(h) && !h.live((b) => b.type === 'dpodds').length)
      h.bet('dpodds', 25 / LAY_PAY[h.point!], { point: h.point });
  },
});

const dpMax = defineStrategy({
  id: 'dp_max',
  name: "Don't Pass + Max Odds (3-4-5x)",
  minStart: 325,
  notes:
    "$25 don't pass, laying maximum odds at a 3-4-5x table — lay to win $150 behind every point: $300 vs 4/10, $225 vs 5/9, $180 vs 6/8, all at true odds. Heavy capital at risk per point, near-zero edge on the odds layer.",
  beforeRoll(h) {
    if (h.phase === 'comeout') {
      if (!h.live((b) => b.type === 'dontpass').length) h.bet('dontpass', 25);
      return;
    }
    if (hasDpOnPoint(h) && !h.live((b) => b.type === 'dpodds').length) {
      const amt = byNum({ 4: 300, 10: 300, 5: 225, 9: 225, 6: 180, 8: 180 }, h.point);
      h.bet('dpodds', amt, { point: h.point });
    }
  },
});

const molly = defineStrategy({
  id: 'molly',
  name: '3 Point Molly',
  minStart: 50,
  notes:
    '$25 pass line + $25 single odds, then $25 come bets with $25 single odds until three points are working (pass point + two come numbers). Every resolved come bet is replaced to hold three points. Come odds are off on the come-out and returned if the flat resolves.',
  beforeRoll(h) {
    if (h.phase === 'comeout') {
      if (!h.live((b) => b.type === 'pass').length) h.bet('pass', 25);
      return;
    }
    if (hasPassOnPoint(h) && !h.live((b) => b.type === 'passodds').length)
      h.bet('passodds', 25, { point: h.point });
    const pts = (hasPassOnPoint(h) ? 1 : 0) + h.live((b) => b.type === 'come' && b.num != null).length;
    if (pts < 3 && !h.live((b) => b.type === 'come' && b.num == null).length) h.bet('come', 25);
  },
  afterRoll(h) {
    for (const e of h.events)
      if (
        e.bet.type === 'come' &&
        e.result === 'travel' &&
        !h.live((b) => b.type === 'comeodds' && b.num === e.bet.num).length
      )
        h.bet('comeodds', 25, { num: e.bet.num, working: false });
    // sweep orphaned come odds whose flat has resolved mid-point
    for (const o of h.live((b) => b.type === 'comeodds'))
      if (!h.live((b) => b.type === 'come' && b.num === o.num).length) h.takeDown(o);
  },
});

const dolly = defineStrategy({
  id: 'dolly',
  name: '3 Point Dolly',
  minStart: 75,
  notes:
    "Dark-side mirror of the Molly: $25 don't pass + single lay odds, then $25 don't come bets with single lay odds (laid to win $25) until three dark points are working. A DC knocked down by its number is replaced. Lay odds are always working.",
  beforeRoll(h) {
    if (h.phase === 'comeout') {
      if (!h.live((b) => b.type === 'dontpass').length) h.bet('dontpass', 25);
      return;
    }
    if (hasDpOnPoint(h) && !h.live((b) => b.type === 'dpodds').length)
      h.bet('dpodds', 25 / LAY_PAY[h.point!], { point: h.point });
    const pts = (hasDpOnPoint(h) ? 1 : 0) + h.live((b) => b.type === 'dontcome' && b.num != null).length;
    if (pts < 3 && !h.live((b) => b.type === 'dontcome' && b.num == null).length) h.bet('dontcome', 25);
  },
  afterRoll(h) {
    for (const e of h.events)
      if (
        e.bet.type === 'dontcome' &&
        e.result === 'travel' &&
        !h.live((b) => b.type === 'dcodds' && b.num === e.bet.num).length
      )
        h.bet('dcodds', 25 / LAY_PAY[e.bet.num!], { num: e.bet.num });
    for (const o of h.live((b) => b.type === 'dcodds'))
      if (!h.live((b) => b.type === 'dontcome' && b.num === o.num).length) h.takeDown(o);
  },
});

const ironCross = defineStrategy<Record<string, never>, { on: boolean }>({
  id: 'iron_cross',
  name: 'Iron Cross',
  minStart: 110,
  notes:
    'After the point: place the 5 for $25 and the 6 and 8 for $30 each, plus a $25 Field replaced on every roll — every number except 7 pays something. Collect every hit; place bets and the Field pause on the come-out. The hit rate is the highest on the table; the 7 takes it all back.',
  shooterInit() {
    return { on: false };
  },
  afterRoll(h, st) {
    if (h.over) return;
    if (h.justEstablished && !st.on) {
      placeAcross(h, [
        [5, 25],
        [6, 30],
        [8, 30],
      ]);
      st.on = true;
    }
    if (h.phase === 'point' && st.on && !h.live((b) => b.type === 'field').length) h.bet('field', 25);
  },
});

const arnold = defineStrategy({
  id: 'arnold',
  name: 'The Arnold',
  minStart: 125,
  notes:
    "$25 pass line; $100 Don't Come after the point; then $25 Come bets every roll while the DC is up. DC replaced at $100 whenever it falls.",
  beforeRoll(h) {
    if (h.phase === 'comeout') {
      if (!h.live((b) => b.type === 'pass').length) h.bet('pass', 25);
      return;
    }
    const dc = h.live((b) => b.type === 'dontcome');
    if (!dc.length) {
      h.bet('dontcome', 100);
      return;
    }
    if (dc.some((b) => b.num != null) && !h.live((b) => b.type === 'come' && b.num == null).length)
      h.bet('come', 25);
  },
});

const bruce = defineStrategy({
  id: 'bruce',
  name: "Bruce's Back Wall",
  minStart: 210,
  notes:
    "$25 don't pass + $30 lay on all six box numbers + $2 Yo + $1 Boxcars on the come-out. On a point: lays come down, DP lay odds go up ($60 vs 6/8, $90 vs 5/9, $120 vs 4/10). 5% commission on lay wins.",
  beforeRoll(h) {
    if (h.phase !== 'comeout') return;
    if (!h.live((b) => b.type === 'dontpass').length) h.bet('dontpass', 25);
    for (const n of BOX)
      if (!h.live((b) => b.type === 'lay' && b.num === n).length) h.bet('lay', 30, { num: n });
    if (!h.live((b) => b.type === 'yo').length) h.bet('yo', 2);
    if (!h.live((b) => b.type === 'boxcars').length) h.bet('boxcars', 1);
  },
  afterRoll(h) {
    if (!h.justEstablished) return;
    for (const b of h.live((x) => x.type === 'lay')) h.takeDown(b);
    if (hasDpOnPoint(h)) {
      const amt = byNum({ 6: 60, 8: 60, 5: 90, 9: 90, 4: 120, 10: 120 }, h.point);
      h.bet('dpodds', amt, { point: h.point });
    }
  },
});

/** Shared field-replacement rule for the Dark Side ATM variants. */
function atmPointPhase(h: HandView): void {
  if (h.justEstablished) {
    placeAcross(h, [
      [4, 25, 'buy'],
      [5, 25],
      [6, 30],
      [8, 30],
      [9, 25],
      [10, 25, 'buy'],
    ]);
    h.bet('field', 25);
  } else if (h.phase === 'point' && !h.over) {
    const f = h.events.find((e) => e.bet.type === 'field');
    if (f && (f.result === 'win' || (f.result === 'lose' && [5, 6, 8].includes(h.last!.s))))
      h.bet('field', 25);
  }
  if (h.justMadePoint) {
    takeAllPlace(h);
    for (const b of h.live((x) => x.type === 'field')) h.takeDown(b);
  }
}

const dsAtm = defineStrategy<{ dp: number }, Record<string, never>>({
  id: 'ds_atm',
  name: 'Dark Side ATM',
  minStart: 200,
  notes:
    "$200 don't pass with a 1.5x loss-chase ladder (rounded to $5), stepping back down after wins. On a point: $160 across (4/10 bought, incl. the point) + a continuously replaced $25 Field. Everything comes down when the point hits.",
  sessionInit() {
    return { dp: 200 };
  },
  beforeRoll(h, _st, ss) {
    if (h.phase === 'comeout' && !h.live((b) => b.type === 'dontpass').length) {
      const amt = Math.min(ss.dp, Math.floor(h.bankroll / 5) * 5);
      if (amt >= 25) h.bet('dontpass', amt);
    }
  },
  afterRoll(h, _st, ss) {
    for (const e of h.events) {
      if (e.bet.type !== 'dontpass') continue;
      if (e.result === 'win') ss.dp = Math.max(200, Math.round(ss.dp / 1.5 / 5) * 5);
      else if (e.result === 'lose') ss.dp = Math.round((ss.dp * 1.5) / 5) * 5;
    }
    atmPointPhase(h);
  },
});

const dsAtmLight = defineStrategy({
  id: 'ds_atm_light',
  name: 'Dark Side ATM Light',
  minStart: 200,
  notes:
    "Dark Side ATM without the loss-chase: a flat $200 don't pass, replaced at the same size whenever it is knocked off. On a point: $160 across (4/10 bought, incl. the point) + a continuously replaced $25 Field. Everything comes down when the point hits.",
  beforeRoll(h) {
    if (h.phase === 'comeout' && !h.live((b) => b.type === 'dontpass').length) {
      const amt = Math.min(200, Math.floor(h.bankroll / 5) * 5);
      if (amt >= 25) h.bet('dontpass', amt);
    }
  },
  afterRoll(h) {
    atmPointPhase(h);
  },
});

const doubleLux = defineStrategy<
  Record<string, never>,
  { stage: string; pressed: Record<number, boolean>; alt: boolean }
>({
  id: 'double_lux',
  name: 'Double-Lux Slide',
  minStart: 202,
  notes:
    '$202 across after the point ($25 4/10, $40 5/9, $36 6/8). First hit on each number power-presses it ($75 / $100 / $84); a hit on any pressed number regresses everything to $160 across (adjusted for the $25 minimum). Press-every-other-hit from there.',
  shooterInit() {
    return { stage: 'wait', pressed: {}, alt: false };
  },
  afterRoll(h, st) {
    if (h.justEstablished && st.stage === 'wait') {
      placeAcross(h, [
        [4, 25],
        [5, 40],
        [6, 36],
        [8, 36],
        [9, 40],
        [10, 25],
      ]);
      st.stage = 'initial';
    }
    for (const e of h.events) {
      if (e.result !== 'win' || e.bet.type !== 'place' || !e.bet.live) continue;
      const n = e.bet.num!,
        b = e.bet;
      if (st.stage === 'initial') {
        if (!st.pressed[n]) {
          const t = byNum({ 4: 75, 10: 75, 5: 100, 9: 100, 6: 84, 8: 84 }, n);
          if (h.press(b, t - b.amount)) st.pressed[n] = true;
        } else {
          takeAllPlace(h);
          placeAcross(h, [
            [4, 25],
            [5, 25],
            [6, 30],
            [8, 30],
            [9, 25],
            [10, 25],
          ]);
          st.stage = 'regressed';
          st.alt = false;
          break;
        }
      } else if (st.stage === 'regressed') {
        altPressCollect(h, st, e);
      }
    }
  },
});

const gcgm = defineStrategy<Record<string, never>, { stage: string }>({
  id: 'gcgm',
  name: 'Green Chip Gold Mine',
  minStart: 160,
  notes:
    'Scaled to a $25 game: $160 across after the point (4/10 bought at $25, 5/9 placed $25, 6/8 placed $30). First hit presses 5/9 to $35 and 6/8 to $42 so every subsequent hit pays ~$49; then collect every hit. (Pass-line-when-shooting variant omitted.)',
  shooterInit() {
    return { stage: 'wait' };
  },
  afterRoll(h, st) {
    if (h.justEstablished && st.stage === 'wait') {
      placeAcross(h, [
        [4, 25, 'buy'],
        [5, 25],
        [6, 30],
        [8, 30],
        [9, 25],
        [10, 25, 'buy'],
      ]);
      st.stage = 'on';
    }
    for (const e of h.events) {
      if (e.result !== 'win' || !e.bet.live) continue;
      const b = e.bet,
        n = b.num;
      if (b.type === 'place' && (n === 5 || n === 9) && b.amount < 35) h.press(b, 35 - b.amount);
      else if (b.type === 'place' && (n === 6 || n === 8) && b.amount < 42) h.press(b, 42 - b.amount);
    }
  },
});

const happyDays = defineStrategy<Record<string, never>, { alt: boolean }>({
  id: 'happy_days',
  name: 'Happy Days',
  minStart: 225,
  notes:
    "$25 don't pass; on a point, $100 lay against the 4 (or 10 if 4 is the point) + $100 Don't Come. When the DC travels the lay comes down and the open numbers (excluding point & DC number) get $25/$30 place bets. Press every other hit; DC replaced at $100 when it falls; places work on the come-out while a DC is up.",
  shooterInit() {
    return { alt: false };
  },
  beforeRoll(h) {
    if (h.phase === 'comeout' && !h.live((b) => b.type === 'dontpass').length) h.bet('dontpass', 25);
  },
  afterRoll(h, st) {
    if (h.over) return;
    if (h.justEstablished && !h.live((b) => b.type === 'dontcome').length) {
      const layN = h.point === 4 ? 10 : 4;
      if (!h.live((b) => b.type === 'lay').length) h.bet('lay', 100, { num: layN });
      h.bet('dontcome', 100);
    }
    for (const e of h.events) {
      if (e.bet.type === 'dontcome') {
        if (e.result === 'travel') {
          for (const b of h.live((x) => x.type === 'lay')) h.takeDown(b);
          const dcn = e.bet.num!;
          const pl = placedOn(h, dcn);
          if (pl) h.takeDown(pl);
          placeAcross(
            h,
            [
              [4, 25],
              [5, 25],
              [6, 30],
              [8, 30],
              [9, 25],
              [10, 25],
            ],
            [h.point!, dcn],
          );
        } else if (e.result === 'lose' && e.bet.num != null && h.phase === 'point') {
          h.bet('dontcome', 100);
        }
      }
      if (e.result === 'win' && e.bet.type === 'place' && e.bet.live) altPressCollect(h, st, e);
    }
    if (h.justMadePoint) {
      const on = h.live((b) => b.type === 'dontcome' && b.num != null).length > 0;
      for (const b of h.live((x) => x.type === 'place')) b.working = on;
    }
  },
});

const hedgehog = defineStrategy<Record<string, never>, { next: 'come' | 'dontcome'; pending: Bet | null }>({
  id: 'hedgehog',
  name: 'The Hedgehog',
  minStart: 50,
  notes:
    "$25 units: pass line, then alternating Don't Come and Come bets on every point-phase roll. A bet that resolves before traveling is re-made until it travels. No odds.",
  shooterInit() {
    return { next: 'dontcome', pending: null };
  },
  beforeRoll(h, st) {
    if (h.phase === 'comeout') {
      if (!h.live((b) => b.type === 'pass').length) h.bet('pass', 25);
      return;
    }
    if (!st.pending) st.pending = h.bet(st.next, 25);
  },
  afterRoll(h, st) {
    if (!st.pending) return;
    const e = h.events.find((x) => x.bet === st.pending);
    if (e && e.result !== 'push') {
      if (e.result === 'travel') st.next = st.next === 'dontcome' ? 'come' : 'dontcome';
      st.pending = null;
    }
  },
});

const layToPay = defineStrategy<
  Record<string, never>,
  { stage: string; pressed: Record<number, boolean>; hits: number; alt: boolean }
>({
  id: 'lay_to_pay',
  name: 'Lay to Pay',
  minStart: 198,
  notes:
    'Scaled 3x for a $25 game: lay $45 vs 5/9 and $54 vs 6/8, working on the come-out ($150 on a come-out 7). On a point, lays convert to place bets. Pair-press to $75/$90 on a first hit (solo power press to $108/$126 if the sister is the point); a hit on a pressed number regresses to $192 across, then press every other hit. Fresh restart if the point hits before any place hit.',
  shooterInit() {
    return { stage: 'lays', pressed: {}, hits: 0, alt: false };
  },
  beforeRoll(h, st) {
    if (h.phase === 'comeout' && st.stage === 'lays')
      for (const [n, a] of [
        [5, 45],
        [9, 45],
        [6, 54],
        [8, 54],
      ] as const)
        if (!h.live((b) => b.type === 'lay' && b.num === n).length) h.bet('lay', a, { num: n });
  },
  afterRoll(h, st) {
    if (h.over) return;
    if (h.justEstablished && st.stage === 'lays') {
      for (const b of h.live((x) => x.type === 'lay')) {
        const n = b.num,
          a = b.amount;
        h.takeDown(b);
        h.bet('place', a, { num: n, working: false });
      }
      st.stage = 'places';
      st.hits = 0;
      st.pressed = {};
    }
    for (const e of h.events) {
      if (e.result !== 'win' || e.bet.type !== 'place' || !e.bet.live) continue;
      const n = e.bet.num!,
        b = e.bet;
      if (st.stage === 'places') {
        st.hits++;
        if (!st.pressed[n]) {
          const sis = SISTER[n],
            sb = placedOn(h, sis);
          if (sb && !st.pressed[sis]) {
            const t = n === 5 || n === 9 ? 75 : 90;
            h.press(b, t - b.amount);
            h.press(sb, t - sb.amount);
            st.pressed[n] = true;
            st.pressed[sis] = true;
          } else {
            const t = n === 5 || n === 9 ? 108 : 126;
            h.press(b, t - b.amount);
            st.pressed[n] = true;
          }
        } else {
          takeAllPlace(h);
          placeAcross(h, [
            [4, 30],
            [5, 30],
            [6, 36],
            [8, 36],
            [9, 30],
            [10, 30],
          ]);
          st.stage = 'regressed';
          st.alt = false;
          break;
        }
      } else if (st.stage === 'regressed') {
        altPressCollect(h, st, e);
      }
    }
    if (h.justMadePoint && st.stage === 'places' && st.hits === 0) {
      takeAllPlace(h);
      st.stage = 'lays';
      st.pressed = {};
    }
  },
});

const bigSwing = defineStrategy<Record<string, never>, { stage: string }>({
  id: 'big_swing',
  name: 'One Big Swing',
  minStart: 860,
  notes:
    "$860 across after the point (4/10 bought at $100, 5/9 $150, 6/8 $180). First hit anywhere regresses everything to $204 across ($25/$35/$42); collect every hit from there. Uniform 10-shooter sessions (the strategy's own 3-shooter bankroll note is superseded by the $3,000 buy-in rule).",
  shooterInit() {
    return { stage: 'wait' };
  },
  afterRoll(h, st) {
    if (h.justEstablished && st.stage === 'wait') {
      placeAcross(h, [
        [4, 100, 'buy'],
        [5, 150],
        [6, 180],
        [8, 180],
        [9, 150],
        [10, 100, 'buy'],
      ]);
      st.stage = 'swing';
    }
    if (st.stage === 'swing') {
      const w = h.events.find((e) => e.result === 'win' && (e.bet.type === 'place' || e.bet.type === 'buy'));
      if (w) {
        takeAllPlace(h);
        placeAcross(h, [
          [4, 25],
          [5, 35],
          [6, 42],
          [8, 42],
          [9, 35],
          [10, 25],
        ]);
        st.stage = 'collect';
      }
    }
  },
});

const retirement = defineStrategy<Record<string, never>, { stage: string; dcn: number | null }>({
  id: 'retirement',
  name: 'Retirement Plan',
  minStart: 150,
  notes:
    "$150 Don't Come after the point; when it travels, $25/$30 place bets cover every other box number plus a one-roll $25 Field. First place hit takes everything down and places the DC number big enough to win >$150 ($100 / $125 / $132) as a hedge against the DC. Restarts after each resolution. Bets work on the come-out. The walk-away-at-+$100 rule is superseded by uniform 10-shooter sessions.",
  shooterInit() {
    return { stage: 'wait', dcn: null };
  },
  beforeRoll(h, st) {
    if (h.phase === 'point' && st.stage === 'wait' && h.bet('dontcome', 150)) st.stage = 'dc';
  },
  afterRoll(h, st) {
    if (h.over) return;
    for (const e of h.events) {
      if (e.bet.type !== 'dontcome') continue;
      if (e.result === 'travel') {
        st.dcn = e.bet.num!;
        placeAcross(
          h,
          [
            [4, 25],
            [5, 25],
            [6, 30],
            [8, 30],
            [9, 25],
            [10, 25],
          ],
          [st.dcn],
        );
        h.bet('field', 25);
        st.stage = 'placed';
      } else if (e.result === 'lose') {
        if (e.bet.num != null && st.stage === 'placed') {
          takeAllPlace(h);
          for (const b of h.live((x) => x.type === 'field')) h.takeDown(b);
          st.stage = 'wait';
          st.dcn = null;
        } else if (e.bet.num == null) {
          st.stage = 'wait';
        }
      }
    }
    if (st.stage === 'placed') {
      const w = h.events.find((e) => e.result === 'win' && e.bet.type === 'place');
      if (w) {
        takeAllPlace(h);
        for (const b of h.live((x) => x.type === 'field')) h.takeDown(b);
        const amt = byNum({ 4: 100, 10: 100, 5: 125, 9: 125, 6: 132, 8: 132 }, st.dcn);
        h.bet('place', amt, { num: st.dcn, working: false });
        st.stage = 'target';
      }
    } else if (st.stage === 'target') {
      const w = h.events.find((e) => e.result === 'win' && e.bet.type === 'place' && e.bet.num === st.dcn);
      if (w) {
        h.takeDown(w.bet);
        st.stage = 'wait';
        st.dcn = null;
      }
    }
    if (h.justMadePoint) for (const b of h.live((x) => x.type === 'place')) b.working = true;
  },
});

const sisters = defineStrategy<Record<string, never>, { stage: string; hits: number; alt: boolean }>({
  id: 'sisters',
  name: 'Split the Sisters',
  minStart: 240,
  notes:
    'Scaled to a $25 game: $220 inside after the point (2x minimum: $50 on 5/9, $60 on 6/8) + $10 Hard 4 and Hard 10. First hit: take that number down and split the sister bet across both. Second hit: regress to $110 inside ($25/$30), then press every other hit. A hardway hit splits the hards to $5 each and counts as one of the two setup hits.',
  shooterInit() {
    return { stage: 'wait', hits: 0, alt: false };
  },
  afterRoll(h, st) {
    if (h.over) return;
    if (h.justEstablished && st.stage === 'wait') {
      placeAcross(h, [
        [5, 50],
        [6, 60],
        [8, 60],
        [9, 50],
      ]);
      h.bet('hard', 10, { num: 4 });
      h.bet('hard', 10, { num: 10 });
      st.stage = 'initial';
    }
    for (const e of h.events) {
      if (e.result !== 'win') continue;
      if (e.bet.type === 'hard' && st.stage === 'initial') {
        st.hits++;
        for (const hb of h.live((x) => x.type === 'hard')) h.takeDown(hb);
        h.bet('hard', 5, { num: 4 });
        h.bet('hard', 5, { num: 10 });
      } else if (e.bet.type === 'place' && e.bet.live) {
        const n = e.bet.num!,
          b = e.bet;
        if (st.stage === 'initial') {
          st.hits++;
          if (st.hits === 1) {
            const sis = SISTER[n];
            h.takeDown(b);
            const sb = placedOn(h, sis);
            if (sb) {
              const half = sb.amount / 2;
              h.takeDown(sb);
              h.bet('place', half, { num: n });
              h.bet('place', half, { num: sis });
            }
          } else {
            takeAllPlace(h);
            placeAcross(h, [
              [5, 25],
              [6, 30],
              [8, 30],
              [9, 25],
            ]);
            st.stage = 'regressed';
            st.alt = false;
          }
        } else if (st.stage === 'regressed') {
          altPressCollect(h, st, e);
        }
      }
    }
  },
});

const wheezy = defineStrategy<Record<string, never>, { cyc: { firstHit: boolean } | null }>({
  id: 'wheezy',
  name: 'The Wheezy',
  minStart: 110,
  notes:
    "$30 don't pass; on a point, place the 4 and 10 for $25 each (adjusted up from $15 for the $25 minimum) and lay $30 DP odds when the point isn't 4/10. First 4/10 hit takes that place bet and the odds down; the second hit takes the last place bet down; the DP rides to resolution. Restarts each point cycle.",
  shooterInit() {
    return { cyc: null };
  },
  beforeRoll(h) {
    if (h.phase === 'comeout' && !h.live((b) => b.type === 'dontpass').length) h.bet('dontpass', 30);
  },
  afterRoll(h, st) {
    if (h.over) return;
    if (h.justEstablished) {
      st.cyc = { firstHit: false };
      if (!placedOn(h, 4)) h.bet('place', 25, { num: 4, working: false });
      if (!placedOn(h, 10)) h.bet('place', 25, { num: 10, working: false });
      if (h.point !== 4 && h.point !== 10 && hasDpOnPoint(h)) h.bet('dpodds', 30, { point: h.point });
    }
    if (st.cyc) {
      const w = h.events.find((e) => e.result === 'win' && e.bet.type === 'place' && e.bet.live);
      if (w) {
        h.takeDown(w.bet);
        if (!st.cyc.firstHit) {
          st.cyc.firstHit = true;
          for (const o of h.live((x) => x.type === 'dpodds')) h.takeDown(o);
        }
      }
    }
    if (h.justMadePoint) {
      takeAllPlace(h);
      st.cyc = null;
    }
  },
});

const dallas = defineStrategy<Record<string, never>, { stage: number; alt: boolean }>({
  id: 'dallas',
  name: 'Dallas Drawdown',
  minStart: 640,
  notes:
    'Scaled 2.5x for a $25 game: $640 across immediately, WORKING on the come-out ($100 on 4/5/9/10, $120 on 6/8, placed as written — buying the 4/10 would improve it slightly). First hit regresses by half to $320 across; second hit regresses to the table minimum, $160 across. Press every other hit from there. The color-up-after-3-runs walk-away rule is superseded by uniform 10-shooter sessions. A cold shooter before the first hit costs the full $640.',
  shooterInit() {
    return { stage: 0, alt: false };
  },
  beforeRoll(h, st) {
    if (st.stage === 0 && !h.live((b) => b.type === 'place').length)
      placeAcross(
        h,
        [
          [4, 100],
          [5, 100],
          [6, 120],
          [8, 120],
          [9, 100],
          [10, 100],
        ],
        [],
        true,
      );
  },
  afterRoll(h, st) {
    if (h.over) return;
    for (const e of h.events) {
      if (e.result !== 'win' || e.bet.type !== 'place') continue;
      if (st.stage === 0) {
        takeAllPlace(h);
        placeAcross(
          h,
          [
            [4, 50],
            [5, 50],
            [6, 60],
            [8, 60],
            [9, 50],
            [10, 50],
          ],
          [],
          true,
        );
        st.stage = 1;
        break;
      } else if (st.stage === 1) {
        takeAllPlace(h);
        placeAcross(
          h,
          [
            [4, 25],
            [5, 25],
            [6, 30],
            [8, 30],
            [9, 25],
            [10, 25],
          ],
          [],
          true,
        );
        st.stage = 2;
        st.alt = false;
        break;
      } else if (e.bet.live) {
        altPressCollect(h, st, e);
      }
    }
  },
});

const dealersFav = defineStrategy<Record<string, never>, { stage: string; level: number }>({
  id: 'dealers_fav',
  name: "Dealer's Favorite",
  minStart: 440,
  notes:
    "$440 inside after the point ($100 on 5/9, $120 on 6/8). First hit halves everything to $220 inside; second hit halves again to $110 inside ($25/$30). From there, collect every hit until the seven-out — the strategy's own instruction, so the press-every-other-hit default does not apply. Bets are off on the come-out.",
  shooterInit() {
    return { stage: 'wait', level: 0 };
  },
  afterRoll(h, st) {
    if (h.over) return;
    if (h.justEstablished && st.stage === 'wait') {
      placeAcross(h, [
        [5, 100],
        [6, 120],
        [8, 120],
        [9, 100],
      ]);
      st.stage = 'on';
      st.level = 0;
    }
    for (const e of h.events) {
      if (e.result !== 'win' || e.bet.type !== 'place') continue;
      if (st.level === 0) {
        takeAllPlace(h);
        placeAcross(h, [
          [5, 50],
          [6, 60],
          [8, 60],
          [9, 50],
        ]);
        st.level = 1;
        break;
      } else if (st.level === 1) {
        takeAllPlace(h);
        placeAcross(h, [
          [5, 25],
          [6, 30],
          [8, 30],
          [9, 25],
        ]);
        st.level = 2;
        break;
      }
    }
  },
});

const lay410 = defineStrategy({
  id: 'lay_410',
  name: 'The Lay 4/10',
  minStart: 200,
  notes:
    'Once a point is established, lay the 4 and 10 for $100 each (including when one of them is the point). A lay knocked off by its number is replaced at the same size. Lays are working ONLY while a point is established — off on every come-out roll, so a come-out 7 pays nothing and a come-out 4/10 knocks nothing off. A point-phase 7 pays $48 per lay net of the 5% commission.',
  afterRoll(h) {
    if (h.over) return;
    if (h.phase === 'point')
      for (const n of [4, 10])
        if (!h.live((b) => b.type === 'lay' && b.num === n).length)
          h.bet('lay', 100, { num: n, working: false });
  },
});

const lay68 = defineStrategy({
  id: 'lay_68',
  name: 'The Lay 6/8',
  minStart: 120,
  notes:
    'Once a point is established, lay the 6 and 8 for $60 each (including when one of them is the point). A lay knocked off by its number is replaced at the same size. Lays are working ONLY while a point is established — off on every come-out roll, so a come-out 7 pays nothing and a come-out 6/8 knocks nothing off. A point-phase 7 pays $48 per lay net of the 5% commission.',
  afterRoll(h) {
    if (h.over) return;
    if (h.phase === 'point')
      for (const n of [6, 8])
        if (!h.live((b) => b.type === 'lay' && b.num === n).length)
          h.bet('lay', 60, { num: n, working: false });
  },
});

const insideOutside = defineStrategy({
  id: 'inside_outside',
  name: 'Inside Outside',
  minStart: 260,
  notes:
    'Once a point is established: lay the 4 and 10 for $100 each and place the 6 and 8 for $30 each (including the point number where applicable). Knocked-off lays are replaced at the same size; 6/8 hits are collected with the bets staying up. All bets are off on the come-out. A point-phase 7 resolves everything at once: +$48 per surviving lay, −$30 per place — net +$36 on the seven with all four bets up.',
  afterRoll(h) {
    if (h.over) return;
    if (h.phase === 'point') {
      for (const n of [4, 10])
        if (!h.live((b) => b.type === 'lay' && b.num === n).length)
          h.bet('lay', 100, { num: n, working: false });
      for (const n of [6, 8]) if (!placedOn(h, n)) h.bet('place', 30, { num: n, working: false });
    }
  },
});

const colorUp = defineStrategy({
  id: 'color_up',
  name: 'Color Up Strategy',
  minStart: 310,
  notes:
    'Once a point is established: lay the 4 and 10 for $100 each (including the point) and place the 5/9 for $25 and 6/8 for $30 (including the point). Knocked-off lays are replaced at the same size; place hits are collected with the bets staying up. Nothing works on the come-out. A point-phase 7 resolves everything: +$96 from surviving lays, −$110 from places — the seven is a net −$14 with all six bets up.',
  afterRoll(h) {
    if (h.over) return;
    if (h.phase === 'point') {
      for (const n of [4, 10])
        if (!h.live((b) => b.type === 'lay' && b.num === n).length)
          h.bet('lay', 100, { num: n, working: false });
      for (const [n, a] of [
        [5, 25],
        [9, 25],
        [6, 30],
        [8, 30],
      ] as const)
        if (!placedOn(h, n)) h.bet('place', a, { num: n, working: false });
    }
  },
});

/** The built-in strategy library, in the prototype's order. */
export const STRATEGIES: readonly Strategy[] = Object.freeze([
  passOnly,
  passOdds,
  passMax,
  dpOnly,
  dpOdds,
  dpMax,
  molly,
  dolly,
  ironCross,
  arnold,
  bruce,
  dsAtm,
  dsAtmLight,
  doubleLux,
  gcgm,
  happyDays,
  hedgehog,
  layToPay,
  bigSwing,
  retirement,
  sisters,
  wheezy,
  dallas,
  dealersFav,
  lay410,
  lay68,
  insideOutside,
  colorUp,
]);
