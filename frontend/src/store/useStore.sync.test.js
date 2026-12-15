// @vitest-environment happy-dom
// What this device tells the server it changed, and what it keeps of the answer.
import { beforeEach, expect, it, vi } from 'vitest'
import { DEF, useStore } from './useStore.js'
import { mergeState } from '../lib/sync-merge.js'

let server, duringPush
const store = () => useStore.getState()
beforeEach(() => {
  localStorage.clear()
  duringPush = () => {}
  server = {}
  useStore.setState({ user: { id: 'u1' } })
  store().replaceState({ ...DEF, sync: {} })
  // forvia-core, reduced to the merge under test.
  vi.stubGlobal('fetch', vi.fn(async (path, opts) => {
    if (path !== '/api/data') return { ok: true, json: async () => ({}) }
    server = mergeState(server, JSON.parse(opts.body).state)
    const merged = JSON.parse(JSON.stringify(server))
    duringPush()
    return { ok: true, json: async () => ({ ok: true, merged }) }
  }))
})

it('stamps only what an edit touched', () => {
  store().update(s => { s.routines.push({ id: 'r1' }, { id: 'r2' }) })
  const first = store().S.sync['routines:r1']
  store().update(s => { s.routines = s.routines.filter(r => r.id !== 'r2'); s.unit = 'lb' })
  const { sync } = store().S
  expect(sync['routines:r1']).toEqual(first)
  expect(sync['routines:r2'].del).toBe(true)
  expect(Object.keys(sync).sort()).toEqual(['routines:r1', 'routines:r2', 'unit'])
})

it('does not stamp what it adopts from the server', () => {
  store().update(s => { s.routines = [{ id: 'r1' }] }, false)
  expect(store().S.sync).toEqual({})
})

it('adopts what another device made, and keeps its own edits made meanwhile', async () => {
  server = { routines: [{ id: 'other' }], waterLog: { '2026-01-01': 250 }, sync: { 'routines:other': { at: 5 }, 'waterLog:2026-01-01': { at: 5 } } }
  store().update(s => { s.routines.push({ id: 'mine' }, { id: 'gone' }); s.active = { started: 1 } })
  duringPush = () => store().update(s => { s.routines = s.routines.filter(r => r.id !== 'gone'); s.unit = 'lb' })
  await store().pushState()
  const { S } = store()
  expect(S.routines.map(r => r.id).sort()).toEqual(['mine', 'other'])
  expect(S.waterLog).toEqual({ '2026-01-01': 250 })
  expect(S.unit).toBe('lb')
  expect(S.active).toEqual({ started: 1 })
  await store().pushState()
  expect(server.routines.map(r => r.id).sort()).toEqual(['mine', 'other'])
})

it('wiping this device does not wipe the account', async () => {
  store().update(s => { s.routines.push({ id: 'r1' }) })
  await store().pushState()
  store().replaceState(DEF)
  await store().pushState()
  expect(server.routines).toEqual([{ id: 'r1' }])
})

it('importing a backup replaces the account, not merges into it', async () => {
  store().update(s => { s.routines.push({ id: 'after' }); s.unit = 'lb' })
  await store().pushState()
  store().importBackup({ unit: 'kg', routines: [{ id: 'saved' }] })
  await store().pushState()
  expect(server.routines).toEqual([{ id: 'saved' }])
  expect(server.unit).toBe('kg')
})
