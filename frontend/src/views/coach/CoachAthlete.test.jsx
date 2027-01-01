// @vitest-environment happy-dom
// The coach's view of an athlete labels workout volume with the athlete's unit (issue #87):
// it used to call fmtVol without one and showed "4200 undefined".
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import CoachAthlete from './CoachAthlete.jsx'
import { DEF, useStore } from '../../store/useStore.js'

const workoutsReply = vi.hoisted(() => ({ current: null }))
vi.mock('../../lib/api.js', () => ({
  coachAthleteWorkouts: vi.fn(() => Promise.resolve(workoutsReply.current)),
  coachAthleteProfile: vi.fn(() => Promise.resolve({ user: { id: 'a1', name: 'Athlete' }, level: 1, prestige: 0, perks: {}, totalWorkouts: 1, thisWeek: 1 })),
  coachBox: vi.fn(() => new Promise(() => {})),
  coachBoxPlans: vi.fn(() => new Promise(() => {})),
  streakTiers: vi.fn(() => Promise.resolve([])),
}))
vi.mock('../../components/ProfileHeaderCard.jsx', () => ({ default: () => null }))

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let root, container

afterEach(() => {
  if (root) act(() => root.unmount())
  container?.remove()
  root = container = null
})

async function renderWith(reply, coachUnit) {
  workoutsReply.current = reply
  useStore.setState({ S: { ...JSON.parse(JSON.stringify(DEF)), unit: coachUnit } })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root.render(<MemoryRouter initialEntries={['/coach/athlete/a1']}>
      <Routes><Route path="/coach/athlete/:athleteId" element={<CoachAthlete />} /></Routes>
    </MemoryRouter>)
  })
  return container.textContent
}

const workouts = [{ id: 'w1', d: '2026-12-01', name: 'Push', vol: 4200, prs: [], entries: [] }]

describe('CoachAthlete workout volume', () => {
  it("shows the athlete's kg even when the coach uses lb", async () => {
    const text = await renderWith({ workouts, unit: 'kg' }, 'lb')
    expect(text).toMatch(/4[.,\s]?200 kg/)
    expect(text).not.toContain('undefined')
    expect(text).not.toMatch(/4[.,\s]?200 lb/)
  })

  it("shows the athlete's lb even when the coach uses kg", async () => {
    const text = await renderWith({ workouts, unit: 'lb' }, 'kg')
    expect(text).toMatch(/4[.,\s]?200 lb/)
    expect(text).not.toContain('undefined')
  })
})
