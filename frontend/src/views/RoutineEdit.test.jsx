// @vitest-environment happy-dom
// The routine editor's table: reps and weight belong to their row (issue #90).
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RoutineEdit from './RoutineEdit.jsx'
import { DEF, useStore } from '../store/useStore.js'

vi.mock('../lib/sound.js', () => ({ beep: vi.fn(), vibrate: vi.fn() }))
vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.resolve({})) }))

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, container

beforeEach(() => {
  const S = JSON.parse(JSON.stringify(DEF))
  S.routines = [{ id: 'r1', name: 'Push', ex: [{ id: '0025', sets: 4, reps: 10, weight: 60, mode: 'reps' }] }]
  useStore.setState({ S, user: null })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root.render(<MemoryRouter initialEntries={['/routines/r1']}><Routes><Route path="/routines/:id" element={<RoutineEdit />} /></Routes></MemoryRouter>))
})
afterEach(() => { act(() => root.unmount()); container.remove() })

const plan = () => useStore.getState().S.routines[0].ex[0]
const inputs = kind => [...container.querySelectorAll(`.setcell.${kind} input`)]
const shown = kind => inputs(kind).map(i => i.value)
function type(input, value) {
  act(() => {
    input.focus()
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('RoutineEdit reps', () => {
  it('sets different reps in each row', () => {
    ;['10', '8', '6', '4'].forEach((v, i) => type(inputs('r')[i], v))
    expect(shown('r')).toEqual(['10', '8', '6', '4'])
    expect(plan()).toMatchObject({ sets: 4, reps: 10, repsBySet: [10, 8, 6, 4] })
  })
  it('sets a different weight in each row, leaving the reps alone', () => {
    ;['60', '70', '80', '90'].forEach((v, i) => type(inputs('w')[i], v))
    expect(shown('w')).toEqual(['60', '70', '80', '90'])
    expect(shown('r')).toEqual(['10', '10', '10', '10'])
    expect(plan()).toMatchObject({ sets: 4, reps: 10, weight: 90, weightBySet: [60, 70, 80, 90] })
  })
  it('removes the row whose bin was pressed', () => {
    ;['10', '8', '6', '4'].forEach((v, i) => type(inputs('r')[i], v))
    act(() => container.querySelectorAll('.setrow .chk')[1].click())
    expect(shown('r')).toEqual(['10', '6', '4'])
  })
})
