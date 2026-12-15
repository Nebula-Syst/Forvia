import { describe, it, expect } from 'vitest'
import { PLATES, barOf, platesFor, plateSetup } from './plates.js'

const kg = PLATES.kg.on, lb = PLATES.lb.on
const text = r => r.side.map(p => `${p.n}x${p.w}`).join(' ')

describe('platesFor', () => {
  it('loads the usual weights in kg and lb', () => {
    expect(text(platesFor(100, 20, kg))).toBe('1x25 1x15')
    expect(text(platesFor(62.5, 20, kg))).toBe('1x20 1x1.25')
    expect(text(platesFor(225, 45, lb))).toBe('2x45')
    expect(platesFor(225, 45, lb)).toMatchObject({ total: 225, exact: true })
  })

  it('needs no plates for the bare bar', () => {
    expect(platesFor(20, 20, kg)).toEqual({ side: [], total: 20, exact: true })
  })

  it('gives the bar when the weight is lighter than it', () => {
    expect(platesFor(15, 20, kg)).toEqual({ side: [], total: 20, exact: false })
  })

  it('gives the closest weight that can be loaded, the lighter one on a tie', () => {
    expect(platesFor(61, 20, kg)).toMatchObject({ total: 60, exact: false })
    expect(platesFor(62, 20, kg)).toMatchObject({ total: 62.5, exact: false })
    expect(platesFor(65, 20, [20, 5])).toMatchObject({ total: 60, exact: false })
  })

  it('finds a combination that taking the heaviest plate first would miss', () => {
    const r = platesFor(145, 45, [35, 25])
    expect(text(r)).toBe('2x25')
    expect(r.exact).toBe(true)
  })

  it('copes with no plates and with an empty weight', () => {
    expect(platesFor(100, 20, [])).toEqual({ side: [], total: 20, exact: false })
    expect(platesFor(null, 20, kg)).toEqual({ side: [], total: 20, exact: false })
  })

  it('stops counting at a weight nobody lifts', () => {
    expect(platesFor(999999, 20, kg)).toMatchObject({ total: 2000, exact: false })
  })

  it('loads every reachable weight exactly', () => {
    for (let w = 20; w <= 300; w += 2.5) {
      const r = platesFor(w, 20, kg)
      expect(r.exact, String(w)).toBe(true)
      expect(20 + 2 * r.side.reduce((n, p) => n + p.w * p.n, 0)).toBeCloseTo(w)
    }
  })
})

describe('plateSetup', () => {
  it('starts from the defaults of the unit and the bar', () => {
    expect(plateSetup({ unit: 'kg' })).toEqual({ unit: 'kg', bar: 20, plates: kg })
    expect(plateSetup({ unit: 'lb' }, 'ez barbell')).toEqual({ unit: 'lb', bar: 25, plates: lb })
  })

  it('keeps one setup per unit', () => {
    const S = { unit: 'kg', plateSetup: { kg: { bars: { barbell: 15 }, plates: [10] } } }
    expect(plateSetup(S)).toEqual({ unit: 'kg', bar: 15, plates: [10] })
    expect(plateSetup(S, 'trap bar').bar).toBe(25)
    expect(plateSetup({ ...S, unit: 'lb' })).toEqual({ unit: 'lb', bar: 45, plates: lb })
  })
})

describe('barOf', () => {
  it('only knows exercises loaded with plates on a bar', () => {
    expect(barOf('0025')).toBe('barbell')
    expect(barOf('0334')).toBeNull()
    expect(barOf('nope')).toBeNull()
  })
})
