// @vitest-environment happy-dom
// What the subscription screen says to each account, and that the Android app says nothing of paying.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mobile = vi.hoisted(() => ({ MOBILE: false }))
vi.mock('../../lib/mobile.js', async original => ({ ...await original(), get MOBILE() { return mobile.MOBILE } }))
import SettingsSubscription from './SettingsSubscription.jsx'
import { useStore } from '../../store/useStore.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, container
const show = async user => {
  useStore.setState({ user: { id: 'u1', name: 'Ana', username: 'ana', pro: false, proUntil: null, ...user } })
  container = document.createElement('div')
  root = createRoot(container)
  await act(async () => root.render(<MemoryRouter><SettingsSubscription /></MemoryRouter>))
  return container.textContent
}
const mail = () => container.querySelector('a[href^="mailto:"]')
const until = new Date(2027, 1, 15, 12).getTime()
afterEach(() => { act(() => root.unmount()); mobile.MOBILE = false; useStore.setState({ user: null }) })

describe('SettingsSubscription', () => {
  it('tells a free account how to ask for Pro, saying whose account it is', async () => {
    expect(await show()).toMatch(/FreeCurrent.*10€\/mo.*99,99€\/yr.*How to get Pro/)
    expect(mail().href).toContain('nebulasystemsinfo@gmail.com')
    expect(decodeURIComponent(mail().href)).toContain('@ana')
  })
  it('shows Pro as the current plan, until when, and how to add time', async () => {
    const text = await show({ pro: true, proUntil: until })
    expect(text).toMatch(/ProCurrentYou have Pro until 15 February 2027\..*Add more time/)
    expect(text).not.toContain('Free')
  })
  it('asks nothing of somebody with Pro for good', async () => {
    expect(await show({ pro: true })).toContain('You have Pro for good.')
    expect(mail()).toBeNull()
    expect(container.textContent).not.toContain('€')
  })
  it('mentions the prestige discount only to who has it', async () => {
    expect(await show()).not.toContain('% off')
    act(() => root.unmount())
    expect(await show({ perks: { subscriptionDiscount: 25 } })).toContain('25% off')
  })
  it.each([[{}], [{ pro: true, proUntil: until }], [{ pro: true }]])('has no price, address or way to pay in the Android app: %o', async user => {
    mobile.MOBILE = true
    expect(await show(user)).not.toMatch(/€|@|Write/)
    expect(container.querySelector('a')).toBeNull()
  })
})
