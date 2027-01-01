// A different weight per set, 60-70-80-90 (issue #90): editing it, starting a workout from it, moving
// it on from one session to the next and sharing it.
import { describe, it, expect } from 'vitest'
import { setPlannedAt, addPlannedSet, removePlannedSet, exLine, buildSets, hasWeightScheme } from './history.js'
import { nextPrescription, applyPrescription } from './progression.js'
import { buildPlanBundle, parsePlan, planPrintHTML } from './plan-share.js'

const LIFT = '0025' // barbell bench press: steps of 2.5 kg
const PULLUP = '0652'
const cfg = over => ({ id: LIFT, sets: 4, reps: 8, weight: 90, weightBySet: [60, 70, 80, 90], mode: 'reps', ...over })
const flat = over => ({ id: LIFT, sets: 4, reps: 8, weight: 50, mode: 'reps', ...over })
const state = (...workouts) => ({ unit: 'kg', exWeights: {}, workouts, routines: [], customEx: [] })
const session = (target, weights, reps = weights.map(() => 8)) => ({ d: '2026-01-01', entries: [{ id: target.id, target, sets: weights.map((w, i) => ({ w, r: reps[i], done: true })) }] })
// The weights a workout started now would show.
const next = (S, c) => applyPrescription(buildSets(S, c), nextPrescription(S, c)).map(s => s.w)

describe('editing', () => {
  it('changes one set and leaves the others', () => {
    const c = flat()
    setPlannedAt(c, 'weight', 0, 40)
    expect(c).toMatchObject({ weight: 50, weightBySet: [40, 50, 50, 50] })
    setPlannedAt(c, 'weight', 0, 50)
    expect(c).toEqual(flat())
  })
  it('adds and removes sets along with their reps', () => {
    const c = cfg({ reps: 10, repsBySet: [10, 8, 6, 4] })
    addPlannedSet(c)
    removePlannedSet(c, 1)
    expect(c).toMatchObject({ sets: 4, repsBySet: [10, 6, 4, 4], weightBySet: [60, 80, 90, 90] })
  })
  it('reads as one line', () => {
    expect(exLine(cfg({ reps: 10, repsBySet: [10, 8, 6, 4] }), 'kg')).toBe('4 × 10-8-6-4 · 60-70-80-90 kg')
    expect(exLine(flat(), 'kg')).toBe('4 × 8 · 50 kg')
  })
})

describe('starting a workout', () => {
  it('uses the planned weights, whatever was lifted or confirmed before', () => {
    const S = { ...state(session(flat(), [50, 50, 50, 50])), exWeights: { [LIFT]: { w: 100 } } }
    expect(next(state(), cfg())).toEqual([60, 70, 80, 90])
    expect(next(S, cfg())).toEqual([60, 70, 80, 90])
    expect(nextPrescription(S, cfg()).kind).toBe('first')
  })
  it('leaves a set without a planned weight to history', () => {
    const c = cfg({ weight: 60, weightBySet: [60, 0, 0, 0] })
    expect(next(state(session(flat(), [50, 52.5, 55, 55])), c)).toEqual([60, 52.5, 55, 55])
  })
  it('keeps the unloaded sets of a bodyweight exercise unloaded', () => {
    const c = cfg({ id: PULLUP, bodyweight: true, weight: 20, weightBySet: [0, 10, 15, 20] })
    expect(next(state(session(c, [0, 10, 15, 20])), c)[0]).toBe(0)
    const onlyFirst = session(c, [0, 10, 15, 20])
    onlyFirst.entries[0].sets.slice(1).forEach(s => { s.done = false })
    expect(next(state(onlyFirst), c)).toEqual([0, 10, 15, 20])
  })
  it('repeats last time as it was in a freestyle session', () => {
    expect(buildSets(state(session(cfg(), [60, 70, 85, 90])), cfg(), { preferLast: true }).map(s => s.w)).toEqual([60, 70, 85, 90])
  })
  it('works on timed sets too', () => {
    const c = { id: LIFT, sets: 2, sec: 30, mode: 'time', weight: 20, weightBySet: [10, 20] }
    expect(buildSets(state(), c).map(s => s.w)).toEqual([10, 20])
  })
})

describe('progression', () => {
  it('moves every set up by a step, session after session', () => {
    expect(next(state(session(cfg(), [60, 70, 80, 90])), cfg())).toEqual([62.5, 72.5, 82.5, 92.5])
    expect(next(state(session(cfg(), [60, 70, 80, 90]), session(cfg(), [62.5, 72.5, 82.5, 92.5])), cfg())).toEqual([65, 75, 85, 95])
  })
  it('repeats them after a miss and backs off after three', () => {
    const miss = session(cfg(), [60, 70, 80, 90], [8, 8, 8, 5])
    expect(next(state(miss), cfg())).toEqual([60, 70, 80, 90])
    const S = state(miss, miss, miss)
    expect(nextPrescription(S, cfg())).toMatchObject({ kind: 'deload', weight: 80, weightBySet: [55, 62.5, 72.5, 80] })
  })
  it('starts over when the plan changes', () => {
    const S = state(session(cfg(), [60, 70, 80, 90]))
    expect(next(S, cfg({ weight: 70, weightBySet: [40, 50, 60, 70] }))).toEqual([40, 50, 60, 70])
    expect(next({ ...S, exWeights: { [LIFT]: { w: 90 } } }, flat())).toEqual([50, 50, 50, 50])
  })
  it('leaves a plan with one weight as it was', () => {
    const S = state(session(flat(), [50, 50, 50, 50]))
    expect(nextPrescription(S, flat())).toMatchObject({ kind: 'up', weight: 52.5 })
    expect(nextPrescription(S, flat())).not.toHaveProperty('weightBySet')
  })
})

describe('sharing', () => {
  const S = { ...state(), routines: [{ id: 'r', name: 'Push', ex: [cfg(), flat()] }] }
  it('survives an export and import, and prints', () => {
    const [a, b] = parsePlan(JSON.stringify(buildPlanBundle(S, ''))).routines[0].ex
    expect(a).toMatchObject({ weight: 90, weightBySet: [60, 70, 80, 90] })
    expect(hasWeightScheme(b)).toBe(false)
    expect(planPrintHTML(S, '')).toContain('4 × 8 · 60-70-80-90 kg')
  })
})
