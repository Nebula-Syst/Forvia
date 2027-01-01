// @vitest-environment happy-dom
// What the subscription screen offers and says in each state, and that the Android app sells nothing.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ subscriptionStatus: vi.fn(), subscriptionCheckout: vi.fn(() => new Promise(() => {})), subscriptionPortal: vi.fn(() => new Promise(() => {})) }))
const mobile = vi.hoisted(() => ({ MOBILE: false }))
vi.mock('../../lib/api.js', () => api)
vi.mock('../../lib/mobile.js', () => mobile)
import SettingsSubscription from './SettingsSubscription.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, container
const plans = (off = 0) => [['monthly', 1000], ['annual', 9999]].map(([id, c]) => ({ id, fullCents: c, amountCents: Math.floor(c * (100 - off) / 100) }))
const show = async data => {
  api.subscriptionStatus.mockResolvedValue({ enabled: true, discount: 0, plans: plans(), current: null, granted: null, ...data })
  container = document.createElement('div')
  root = createRoot(container)
  await act(async () => root.render(<MemoryRouter><SettingsSubscription /></MemoryRouter>))
  return container.textContent
}
const buttons = text => [...container.querySelectorAll('button')].filter(b => b.textContent === text)
afterEach(() => { act(() => root.unmount()); mobile.MOBILE = false; vi.clearAllMocks() })
const periodEnd = new Date(2027, 1, 15, 12).getTime()

describe('SettingsSubscription', () => {
  it('sells both plans, and goes to the one chosen', async () => {
    expect(await show()).toMatch(/€10.*€99\.99/)
    await act(async () => buttons('Subscribe')[1].click())
    expect(api.subscriptionCheckout).toHaveBeenCalledWith('annual')
  })
  it('can be used again after going back from the payment page', async () => {
    await show()
    await act(async () => buttons('Subscribe')[0].click())
    expect(buttons('Subscribe')[0].disabled).toBe(true)
    await act(async () => window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })))
    expect(buttons('Subscribe').map(b => b.disabled)).toEqual([false, false])
  })
  it('shows the discounted price the server worked out', async () => {
    expect(await show({ discount: 50, plans: plans(50) })).toMatch(/€10€5\/mo.*50% off/)
  })
  it('sells nothing where payments are not set up', async () => {
    expect(await show({ enabled: false })).toContain('not set up')
    expect(buttons('Subscribe')).toHaveLength(0)
  })
  it.each([
    ['active', null, 'Renews on 15 February 2027.'],
    ['active', periodEnd, 'you keep Pro until 15 February 2027.'],
    ['trialing', null, 'Your first payment is on 15 February 2027.'],
    ['past_due', null, 'Your last payment failed.'],
  ])('a %s subscription (cancelled: %s) says %s', async (status, cancelAt, text) => {
    expect(await show({ current: { plan: 'monthly', status, amountCents: 1000, periodEnd, cancelAt } })).toContain(text)
    expect(buttons('Subscribe')).toHaveLength(0)
    await act(async () => buttons('Manage subscription')[0].click())
    expect(api.subscriptionPortal).toHaveBeenCalled()
  })
  it('does not sell to somebody with Pro for good', async () => {
    expect(await show({ granted: { until: null } })).toContain('Pro for good')
    expect(buttons('Subscribe')).toHaveLength(0)
  })
  it('sells nothing, shows no price and links nowhere in the Android app', async () => {
    mobile.MOBILE = true
    expect(await show()).not.toContain('€')
    expect(buttons('Subscribe')).toHaveLength(0)
    expect(container.querySelector('a')).toBeNull()
    act(() => root.unmount())
    expect(await show({ current: { plan: 'monthly', status: 'active', amountCents: 1000, periodEnd, cancelAt: null } })).not.toContain('€')
    expect(buttons('Manage subscription')).toHaveLength(0)
  })
})
