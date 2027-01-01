import { useNavigate } from 'react-router-dom'
import { useStore } from '../../store/useStore.js'
import { t, dateLocale } from '../../lib/i18n.js'
import { MOBILE } from '../../lib/mobile.js'
import Icon from '../../components/Icon.jsx'

// Pro is paid for by hand for now: whoever wants it writes to us, and an admin turns it on from the
// account's page (AdminUserDetail.jsx). What each plan unlocks is enforced elsewhere: perksFor's
// maxPhotos, POST /api/coach/apply and POST /api/prestige server-side; the foods/meals/exercises cap
// in sheets.jsx, since those live in the trusted per-user state blob, not behind a create endpoint.
//
// The Android app shows no price and no way to ask for it: Google Play allows no other way to pay
// there (issue #78). Pro works in it all the same.
const CONTACT = 'nebulasystemsinfo@gmail.com'
const PRO_FEATURES = ['More photos per workout, by rank', 'Unlimited custom foods, meals & exercises', 'Apply to become a coach', 'Prestige unlocked', 'Up to ×3 XP from your streak']
const FREE_FEATURES = ['1 photo per workout', 'Up to 5 custom foods, meals & exercises', 'Coaching not included', 'Prestige not included', 'No streak bonus']
const PRICES = [
  { id: 'monthly', price: '10€', period: '/mo' },
  { id: 'annual', price: '99,99€', period: '/yr', badge: 'Save ~17%', highlight: true },
]

const day = ms => new Date(ms).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' })

function Plan({ name, current, badge, highlight, price, period, features, children }) {
  return <div className="card" style={{ marginBottom: 12, ...(highlight ? { borderColor: 'var(--acc-line)' } : {}) }}>
    <div className="row" style={{ alignItems: 'center', gap: 8 }}>
      <span style={{ fontWeight: 700, fontSize: 16 }}>{name}</span>
      {current && <span className="tag acc">{t('Current')}</span>}
      {badge && <span className="tag" style={{ background: 'var(--acc-soft)', color: 'var(--acc)' }}>{badge}</span>}
    </div>
    {price && <div className="muted small" style={{ marginTop: 2 }}>
      <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--label)' }}>{price}</span>{period}
    </div>}
    {children}
    <div style={{ marginTop: 10 }}>
      {features.map((f, i) => (
        <div key={f} className="row" style={{ gap: 8, alignItems: 'center', marginTop: i ? 6 : 0 }}>
          <Icon name="check" style={{ fontSize: 13, color: 'var(--acc)', flexShrink: 0 }} />
          <span className="muted small">{t(f)}</span>
        </div>
      ))}
    </div>
  </div>
}

// How to get Pro, or more of it. The address is also there to read: a mailto: link does nothing on
// a computer with no mail app.
function AskForPro({ user, renew }) {
  const who = user?.username ? '@' + user.username : user?.name || ''
  const href = `mailto:${CONTACT}?subject=${encodeURIComponent('Forvia Pro')}&body=${encodeURIComponent(t('Hi! I’d like Forvia Pro. My account is {0}.', who))}`
  const discount = user?.perks?.subscriptionDiscount
  return <div className="card" style={{ marginBottom: 12 }}>
    <div style={{ fontWeight: 700, fontSize: 16 }}>{renew ? t('Add more time') : t('How to get Pro')}</div>
    <p className="muted small" style={{ margin: '6px 0 0', lineHeight: 1.5 }}>
      {t('Write to us saying which plan you want. We’ll tell you how to pay and turn it on for you.')}
      {renew && ' ' + t('The time you have left is kept.')}
    </p>
    {discount > 0 && <p className="small" style={{ margin: '8px 0 0', color: 'var(--acc)' }}>{t('Your prestige takes {0}% off.', discount)}</p>}
    <a className="btn primary" href={href} style={{ marginTop: 12 }}>{t('Write an email')}</a>
    <div className="muted small" style={{ marginTop: 8, textAlign: 'center', userSelect: 'text' }}>{CONTACT}</div>
  </div>
}

export default function SettingsSubscription() {
  const nav = useNavigate()
  const user = useStore(s => s.user)
  const pro = !!user?.pro
  const forGood = pro && !user.proUntil

  return <div className="narrow">
    <div className="hdr">
      <button className="iconbtn" onClick={() => nav('/settings')} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, marginLeft: 8 }}><h1 style={{ margin: 0 }}>{t('Subscription')}</h1></div>
    </div>

    {pro
      ? <Plan name={t('Pro')} current highlight features={PRO_FEATURES}>
        <div className="small" style={{ marginTop: 6, color: 'var(--label-2)' }}>
          {forGood ? t('You have Pro for good.') : t('You have Pro until {0}.', day(user.proUntil))}
        </div>
      </Plan>
      : <Plan name={t('Free')} current features={FREE_FEATURES} />}

    {MOBILE
      ? !pro && <Plan name={t('Pro')} features={PRO_FEATURES}>
        <p className="muted small" style={{ margin: '6px 0 0' }}>{t('Pro can’t be bought in the app.')}</p>
      </Plan>
      : !forGood && <>
        {PRICES.map(p => <Plan key={p.id} name={t('Pro')} price={p.price} period={t(p.period)}
          badge={p.badge && t(p.badge)} highlight={p.highlight && !pro} features={pro ? [] : PRO_FEATURES} />)}
        <AskForPro user={user} renew={pro} />
      </>}
  </div>
}
