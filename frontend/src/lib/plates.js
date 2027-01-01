// What to load on the bar. Pure math, no state: the sheet (PlateCalculator in views/Workout.jsx)
// and the tests share it.
import { EXIDX } from './exercises.js'

// Plates a gym usually has, heaviest first. `on` are the ones assumed until the person says
// otherwise — the odd sizes are offered, not presumed.
export const PLATES = {
  kg: { all: [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5], on: [25, 20, 15, 10, 5, 2.5, 1.25] },
  lb: { all: [55, 45, 35, 25, 10, 5, 2.5, 1.25], on: [45, 35, 25, 10, 5, 2.5] },
}

// Exercises loaded with plates on a bar, and what that bar usually weighs.
const BARS = {
  barbell: { kg: 20, lb: 45 },
  'olympic barbell': { kg: 20, lb: 45 },
  'ez barbell': { kg: 10, lb: 25 },
  'trap bar': { kg: 25, lb: 55 },
}
const unitOf = unit => (unit === 'lb' ? 'lb' : 'kg')

// The bar an exercise uses, or null when plates don't apply to it.
export const barOf = exId => (BARS[EXIDX[exId]?.eq] ? EXIDX[exId].eq : null)

// The person's own setup for this unit over the defaults. `S.plateSetup` is keyed by unit because
// a 45 only means something in pounds: { kg: { bars: { barbell: 15 }, plates: [20, 10] } }.
export function plateSetup(S, bar = 'barbell') {
  const unit = unitOf(S?.unit)
  const own = S?.plateSetup?.[unit] || {}
  return {
    unit,
    bar: own.bars?.[bar] ?? (BARS[bar] || BARS.barbell)[unit],
    plates: Array.isArray(own.plates) ? own.plates : PLATES[unit].on,
  }
}

// Every plate is a multiple of this, so loads can be counted in whole steps.
const STEP = 0.25
// Nobody loads more, and a mistyped 999999 would mean counting millions of steps.
const MAX_WEIGHT = 2000

// The plates for each side: { side: [{ w, n }], total, exact }. When `weight` can't be loaded,
// `total` is the closest one that can (the lighter of two equally close). Enough pairs of every
// plate are assumed. Not greedy on purpose: with 35s and 25s but no 10s, 50 is 25+25, and taking
// the 35 first never gets there.
export function platesFor(weight, bar, plates) {
  const want = Math.max(0, (Math.min(+weight || 0, MAX_WEIGHT) - bar) / 2) / STEP
  const sizes = [...new Set(plates)].map(p => Math.round(p / STEP)).filter(p => p > 0).sort((a, b) => b - a)
  const top = Math.ceil(want) + (sizes[0] || 0)
  // fewest[i]: how few plates make i steps · last[i]: one of them
  const fewest = [0], last = [0]
  for (let i = 1; i <= top; i++) {
    fewest[i] = Infinity
    for (const p of sizes) if (p <= i && fewest[i - p] + 1 < fewest[i]) { fewest[i] = fewest[i - p] + 1; last[i] = p }
  }
  let best = 0
  for (let i = 1; i <= top; i++) if (fewest[i] < Infinity && Math.abs(i - want) < Math.abs(best - want)) best = i
  const side = []
  for (let i = best; i > 0; i -= last[i]) {
    const w = last[i] * STEP, row = side.find(x => x.w === w)
    if (row) row.n++; else side.push({ w, n: 1 })
  }
  side.sort((a, b) => b.w - a.w)
  const total = Math.round((bar + best * STEP * 2) * 100) / 100
  return { side, total, exact: Math.abs(total - (+weight || 0)) < 0.005 }
}
