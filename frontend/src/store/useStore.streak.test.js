// @vitest-environment happy-dom
// A day saved with Forvia Coin is written by the server; the device sends its WHOLE state on every
// sync, so it has to adopt that day first or its next push would erase what was paid for.
import { beforeEach, expect, it, vi } from 'vitest'
import { DEF, useStore } from './useStore.js'

const sent = []
beforeEach(() => {
  sent.length = 0
  localStorage.clear()
  useStore.setState({ user: { id: 'u1' } })
  useStore.getState().replaceState({ ...DEF, streakSaves: ['2026-01-01'] })
  vi.stubGlobal('fetch', vi.fn(async (path, opts) => {
    if (path === '/api/data') sent.push(JSON.parse(opts.body).state)
    return { ok: true, json: async () => (path === '/api/data' ? { ok: true, streakSaves: ['2026-01-01', '2026-01-02', '2026-01-03'] } : {}) }
  }))
})

it('sends an adopted day on the next push', async () => {
  useStore.getState().adoptStreakSaves(['2026-01-02'])
  await useStore.getState().pushState()
  expect(sent[0].streakSaves).toEqual(['2026-01-01', '2026-01-02'])
})

it('adopts days the server adds on a push, and never drops one', async () => {
  await useStore.getState().pushState()
  expect(useStore.getState().S.streakSaves).toEqual(['2026-01-01', '2026-01-02', '2026-01-03'])
  useStore.getState().adoptStreakSaves(undefined)
  useStore.getState().adoptStreakSaves([])
  expect(useStore.getState().S.streakSaves).toHaveLength(3)
})
