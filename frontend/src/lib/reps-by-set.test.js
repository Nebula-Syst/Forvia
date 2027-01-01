// A different rep target per set, 10-8-6-4 (issue #90): editing it, starting a workout from it,
// judging the session against it and sharing it.
import { describe, it, expect } from 'vitest'
import { repsAt, setPlannedAt, addPlannedSet, removePlannedSet, repsText, exLine, buildSets } from './history.js'
import { nextPrescription, applyPrescription, policyFor } from './progression.js'
import { buildPlanBundle, parsePlan, planPrintHTML } from './plan-share.js'

const LIFT = '0025' // barbell bench press
const PUSHUP = '0662'
const cfg = over => ({ id: LIFT, sets: 4, reps: 10, repsBySet: [10, 8, 6, 4], weight: 60, mode: 'reps', ...over })
const state = (...workouts) => ({ unit: 'kg', exWeights: {}, workouts, routines: [], customEx: [] })
const session = (target, reps, w = target.weight) => ({ d: '2026-01-01', entries: [{ id: target.id, target, sets: reps.map(r => ({ w, r, done: true })) }] })

describe('editing', () => {
  it('changes one set and leaves the others', () => {
    const c = { id: LIFT, sets: 4, reps: 10 }
    ;[[1, 8], [2, 6], [3, 4]].forEach(([i, r]) => setPlannedAt(c, 'reps', i, r))
    expect(c).toEqual({ id: LIFT, sets: 4, reps: 10, repsBySet: [10, 8, 6, 4] })
  })
  it('goes back to one number when every set matches', () => {
    const c = { id: LIFT, sets: 2, reps: 10, repsBySet: [10, 8] }
    setPlannedAt(c, 'reps', 1, 10)
    expect(c).toEqual({ id: LIFT, sets: 2, reps: 10 })
  })
  it('keeps the other sets while one is blank, and never plans a blank', () => {
    const c = { id: LIFT, sets: 3, reps: 10 }
    setPlannedAt(c, 'reps', 0, null)
    expect(c.repsBySet).toEqual([null, 10, 10])
    expect(repsAt(c, 0)).toBe(10)
  })
  it('adds a set like the last one and removes the one asked for', () => {
    const c = cfg()
    addPlannedSet(c)
    expect(c).toMatchObject({ sets: 5, repsBySet: [10, 8, 6, 4, 4] })
    removePlannedSet(c, 0)
    expect(c).toMatchObject({ sets: 4, reps: 8, repsBySet: [8, 6, 4, 4] })
  })
  it('never removes the only set', () => {
    const c = { id: LIFT, sets: 1, reps: 10 }
    removePlannedSet(c, 0)
    expect(c.sets).toBe(1)
  })
})

describe('reading', () => {
  it('shows the reps of each set', () => {
    expect(exLine(cfg(), 'kg')).toBe('4 × 10-8-6-4 · 60 kg')
    expect(exLine(cfg({ side: true, weight: 0 }), 'kg')).toBe('4 × 10-8-6-4 · 5-4-3-2/side')
    expect(repsText({ reps: 10 })).toBe('10')
  })
})

describe('training', () => {
  it('starts each set at its own target, whatever was done last time', () => {
    expect(buildSets(state(), cfg()).map(s => s.r)).toEqual([10, 8, 6, 4])
    expect(buildSets(state(session(cfg(), [10, 10, 10, 10])), cfg()).map(s => s.r)).toEqual([10, 8, 6, 4])
  })
  it('adds weight once every set meets its own target', () => {
    const S = state(session(cfg(), [10, 8, 6, 4]))
    const p = nextPrescription(S, cfg())
    expect(p).toMatchObject({ kind: 'up', weight: 62.5 })
    expect(applyPrescription(buildSets(S, cfg()), p).map(s => [s.w, s.r])).toEqual([[62.5, 10], [62.5, 8], [62.5, 6], [62.5, 4]])
  })
  it('holds when one set falls short of its own', () => {
    expect(nextPrescription(state(session(cfg(), [10, 8, 5, 4])), cfg()).kind).toBe('hold')
  })
  it('judges the Greyskull last set against its own target', () => {
    const c = cfg({ prog: 'greyskull' })
    expect(nextPrescription(state(session(c, [10, 8, 6, 8])), c).weight).toBe(65)
  })
  it('treats double progression as linear', () => {
    expect(policyFor(cfg({ prog: 'double' }))).toBe('linear')
    expect(policyFor({ id: LIFT, reps: 10, prog: 'double' })).toBe('double')
  })
  it('moves a bodyweight scheme up without flattening it', () => {
    const c = cfg({ id: PUSHUP, weight: 0 })
    const S = state(session(c, [10, 8, 6, 4], 0))
    const p = nextPrescription(S, c)
    expect(applyPrescription(buildSets(S, c), p).map(s => s.r)).toEqual([11, 9, 7, 5])
  })
  it('does not count a warm-up as the first planned set', () => {
    const rows = [{ w: 0, r: 15, phase: 'warmup', warmup: true }, { w: 0, r: 1 }, { w: 0, r: 1 }]
    expect(applyPrescription(rows, { kind: 'up', repsBySet: [11, 9] }).map(s => s.r)).toEqual([15, 11, 9])
  })
})

describe('sharing', () => {
  const S = { ...state(), routines: [{ id: 'r', name: 'Push', ex: [cfg()] }] }
  it('survives an export and import', () => {
    expect(parsePlan(JSON.stringify(buildPlanBundle(S, ''))).routines[0].ex[0]).toMatchObject({ reps: 10, repsBySet: [10, 8, 6, 4] })
  })
  it('prints it', () => {
    expect(planPrintHTML(S, '')).toContain('4 × 10-8-6-4 · 60 kg')
  })
})
