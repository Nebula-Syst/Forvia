import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useUI } from '../../store/useUI.js'
import { t, dateLocale } from '../../lib/i18n.js'
import { MOBILE } from '../../lib/mobile.js'
import { subscriptionStatus, subscriptionCheckout, subscriptionPortal } from '../../lib/api.js'
import Icon from '../../components/Icon.jsx'
import { Button } from '../../components/ui.jsx'

// Pro is paid with Stripe, on its own pages: choosing a plan goes to its checkout and managing one
// (cancel, card, invoices) to its customer portal. Both come back here. Prices and the prestige
// discount always come from the server (api/subscriptions.js).
//
// Nothing is sold inside the Android app, nor linked to: Google Play doesn't allow another way to
// pay there (issue #78). Pro bought on the web works in it all the same.
const PRO_FEATURES = ['More photos per workout, by rank', 'Unlimited custom foods, meals & exercises', 'Apply to become a coach', 'Prestige unlocked', 'Up to ×3 XP from your streak']
const FREE_FEATURES = ['1 photo per workout', 'Up to 5 custom foods, meals & exercises', 'Coaching not included', 'Prestige not included', 'No streak bonus']

const euros = cents => (cents / 100).toLocaleString(dateLocale(), { style: 'currency', currency: 'EUR', minimumFractionDigits: cents % 100 ? 2 : 0 })
const day = ms => new Date(ms).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' })

function Features({ list }) {
  return <div style={{ marginTop: 10 }}>
    {list.map((f, i) => (
      <div key={f} className="row" style={{ gap: 8, alignItems: 'center', marginTop: i ? 6 : 0 }}>
        <Icon name="check" style={{ fontSize: 13, color: 'var(--acc)', flexShrink: 0 }} />
        <span className="muted small">{t(f)}</span>
      </div>
    ))}
  </div>
}

// What the account has now, when that is more than Free.
function CurrentPro({ current, granted, busy, onManage }) {
  const failed = current && current.status !== 'active' && current.status !== 'trialing'
  const line = failed ? t('Your last payment failed. Update your card to keep Pro.')
    : current?.cancelAt ? t('Cancelled — you keep Pro until {0}.', day(current.cancelAt))
    : current?.status === 'trialing' ? t('Your first payment is on {0}.', day(current.periodEnd))
    : current ? t('Renews on {0}.', day(current.periodEnd))
    : granted.until ? t('You have Pro until {0}.', day(granted.until)) : t('You have Pro for good.')
  return <div className="card" style={{ marginBottom: 12, borderColor: failed ? 'var(--red)' : 'var(--acc-line)' }}>
    <div className="row" style={{ alignItems: 'center', gap: 8 }}>
      <span style={{ fontWeight: 700, fontSize: 16 }}>{t('Pro')}</span>
      <span className="tag acc">{t('Current')}</span>
      {current && <span className="muted small">{current.plan === 'annual' ? t('Annual plan') : t('Monthly plan')}{!MOBILE && current.amountCents != null && ' · ' + euros(current.amountCents)}</span>}
    </div>
    <div className="small" role={failed ? 'alert' : undefined} style={{ marginTop: 6, color: failed ? 'var(--red)' : 'var(--label-2)' }}>{line}</div>
    {current && (MOBILE
      ? <div className="muted small" style={{ marginTop: 8 }}>{t('You can change or cancel it on the Forvia website.')}</div>
      : <Button size="sm" variant={failed ? 'primary' : 'tinted'} style={{ marginTop: 12 }} disabled={busy} onClick={onManage}>{t('Manage subscription')}</Button>)}
  </div>
}

export default function SettingsSubscription() {
  const nav = useNavigate()
  const toast = useUI(s => s.toast)
  const [params] = useSearchParams()
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(null)   // the plan being opened, or 'portal'

  const refresh = () => subscriptionStatus().then(setData).catch(() => setData(null))
  useEffect(() => { refresh() }, [])

  // Going back from Stripe can bring this page out of the browser's back/forward cache exactly as it
  // was left, with the button still loading.
  useEffect(() => {
    const onShow = e => { if (e.persisted) { setBusy(null); refresh() } }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  useEffect(() => {
    const outcome = params.get('checkout')
    if (!outcome) return undefined
    nav('/settings/subscription', { replace: true })
    if (outcome !== 'success') { toast(t('Purchase cancelled')); return undefined }
    toast(t('Thanks! Your Pro is on its way — it may take a moment'))
    // Stripe tells the server on its own, usually before the buyer is back here.
    setTimeout(refresh, 2000)
    return undefined
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])

  const open = async (what, ask) => {
    if (busy) return
    setBusy(what)
    try { window.location.href = await ask() }
    catch { toast(t('Could not open the payment page — try again')); setBusy(null); refresh() }
  }

  const { current, granted, discount, enabled } = data || {}
  const forSale = !MOBILE && !!enabled && !current && !(granted && !granted.until)
  const plan = id => data?.plans.find(p => p.id === id)
  const paid = [
    { id: 'monthly', period: '/mo', full: 1000 },
    { id: 'annual', period: '/yr', full: 9999, badge: 'Save ~17%', highlight: true },
  ]

  return <div className="narrow">
    <div className="hdr">
      <button className="iconbtn" onClick={() => nav('/settings')} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginLeft: 8 }}><h1 style={{ margin: 0 }}>{t('Subscription')}</h1></div>
    </div>

    {(current || granted) && <CurrentPro current={current} granted={granted} busy={!!busy}
      onManage={() => open('portal', subscriptionPortal)} />}

    {!current && !granted && <div className="card" style={{ marginBottom: 12 }}>
      <div className="row" style={{ alignItems: 'center', gap: 8 }}>
        <span style={{ fontWeight: 700, fontSize: 16 }}>{t('Free')}</span>
        {data && <span className="tag acc">{t('Current')}</span>}
      </div>
      <Features list={FREE_FEATURES} />
    </div>}

    {MOBILE ? !current && <div className="card" style={{ marginBottom: 12 }}>
      <span style={{ fontWeight: 700, fontSize: 16 }}>{t('Pro')}</span>
      <Features list={PRO_FEATURES} />
      <p className="muted small" style={{ margin: '12px 0 0' }}>{t('Pro can’t be bought in the app. If you get it on the Forvia website, it works here too.')}</p>
    </div> : !current && paid.map(p => {
      const price = plan(p.id)
      return <div key={p.id} className="card" style={{ marginBottom: 12, ...(p.highlight ? { borderColor: 'var(--acc-line)' } : {}) }}>
        <div className="row" style={{ alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <div className="row" style={{ alignItems: 'center', gap: 8 }}>
              <span style={{ fontWeight: 700, fontSize: 16 }}>{t('Pro')}</span>
              {p.badge && <span className="tag" style={{ background: 'var(--acc-soft)', color: 'var(--acc)' }}>{t(p.badge)}</span>}
            </div>
            <div className="muted small" style={{ marginTop: 2 }}>
              {price && price.amountCents < price.fullCents && <s style={{ marginRight: 6 }}>{euros(price.fullCents)}</s>}
              <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--label)' }}>{euros(price ? price.amountCents : p.full)}</span>
              {t(p.period)}
            </div>
          </div>
          {forSale && <Button size="sm" variant={p.highlight ? 'primary' : 'ghost'} disabled={!!busy}
            onClick={() => open(p.id, () => subscriptionCheckout(p.id))}>{busy === p.id ? t('Loading…') : t('Subscribe')}</Button>}
        </div>
        <Features list={PRO_FEATURES} />
      </div>
    })}

    {!MOBILE && !current && <p className="muted small" style={{ margin: '4px 2px 0', lineHeight: 1.5 }}>
      {data && !enabled ? t('Payments are not set up on this instance yet.') : <>
        {t('VAT included. It renews on its own until you cancel, and you can cancel whenever you like.')}{' '}
        <a href="#/legal/terms">{t('Terms of service')}</a>
      </>}
    </p>}
    {discount > 0 && !current && !MOBILE && <p className="small" style={{ margin: '8px 2px 0', color: 'var(--acc)' }}>{t('Your prestige takes {0}% off.', discount)}</p>}
    {forSale && granted?.until && <p className="muted small" style={{ margin: '8px 2px 0' }}>{t('If your Pro has more than two days left, the first payment waits until it ends.')}</p>}
  </div>
}
