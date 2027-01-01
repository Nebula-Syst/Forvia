import { describe, it, expect } from 'vitest'
import { STARTER_PLANS, starterRoutines } from './starter.js'
import { EXIDX } from './exercises.js'
import { GLYPHS } from './glyphs.js'
import es from '../locales/es.js'

describe('starter plans', () => {
  it.each(STARTER_PLANS.map(p => [p.id, p]))('%s only uses exercises from the catalogue, once per routine', (_, plan) => {
    for (const r of starterRoutines(plan.id)) {
      expect(GLYPHS).toContain(r.emoji)
      expect(r.ex.length).toBeGreaterThan(0)
      for (const e of r.ex) {
        expect(EXIDX[e.id], `${r.name}: ${e.id}`).toBeTruthy()
        expect(e.sets * e.reps).toBeGreaterThan(0)
      }
      expect(new Set(r.ex.map(e => e.id)).size).toBe(r.ex.length)
    }
  })

  it.each(STARTER_PLANS.map(p => [p.id, p]))('%s is translated', (_, plan) => {
    for (const key of [plan.name, plan.level, plan.info, ...plan.routines.map(r => r[0])]) expect(es[key], key).toBeTruthy()
  })

  it('gives new ids every time, so loading a plan twice keeps both', () => {
    const ids = [...starterRoutines('5x5'), ...starterRoutines('5x5')].map(r => r.id)
    expect(new Set(ids).size).toBe(4)
  })

  it('still gives the demo Push, Pull and Legs by default', () => {
    expect(starterRoutines().map(r => r.name)).toEqual(['Push Day', 'Pull Day', 'Leg Day'])
  })
})
