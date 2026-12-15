import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { dateLocale, t } from '../lib/i18n.js'
import { PLATES, plateSetup, platesFor } from '../lib/plates.js'
import Icon from './Icon.jsx'
import { Button, Stepper } from './ui.jsx'

// fmtNum rounds to one decimal, which turns a 1.25 plate into a 1.3 that doesn't exist.
const num = n => n.toLocaleString(dateLocale(), { maximumFractionDigits: 2 })

// Opened from a barbell exercise mid-workout (`onUse` writes the weight back to its set) and from
// Settings → Workout, where it is also how the bar and the plates are set up.
function PlateCalculator({ bar, weight, onUse, close }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const setup = plateSetup(S, bar)
  const { unit } = setup
  const [w, setW] = useState(weight || (unit === 'lb' ? 135 : 60))
  const { side, total, exact } = platesFor(w, setup.bar, setup.plates)

  const save = fn => update(s => {
    const own = s.plateSetup?.[unit] || {}
    s.plateSetup = { ...(s.plateSetup || {}), [unit]: { ...own, ...fn(own) } }
  })
  const setBar = v => save(own => ({ bars: { ...(own.bars || {}), [bar]: v } }))
  const togglePlate = p => save(() => ({
    plates: PLATES[unit].all.filter(x => (x === p) !== setup.plates.includes(x)),
  }))

  return <>
    <h3>{t('Plate calculator')}</h3>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
      <Stepper label={t('Weight ({0})', unit)} value={w} step={unit === 'lb' ? 5 : 2.5} onChange={setW} />
      <Stepper label={t('Bar ({0})', unit)} value={setup.bar} step={unit === 'lb' ? 5 : 2.5} onChange={setBar} />
    </div>

    <div className="platebar" aria-hidden="true">
      <i className="pb-sleeve" />
      {side.flatMap(p => Array.from({ length: p.n }, (_, i) => (
        <i key={p.w + '-' + i} className="pb-plate" style={{ height: 26 + 50 * Math.sqrt(p.w / PLATES[unit].all[0]) }} />
      )))}
      <i className="pb-end" />
    </div>

    <div style={{ textAlign: 'center' }} aria-live="polite">
      <div className="dim small">{t('On each side')}</div>
      <div style={{ fontWeight: 700, fontSize: 20, margin: '2px 0 4px' }}>
        {side.length ? side.map(p => (p.n > 1 ? p.n + ' × ' : '') + num(p.w)).join(' + ') : t('Just the bar')}
      </div>
      {!exact && <div className="small" style={{ color: 'var(--orange)' }}>
        {w < setup.bar
          ? t('The bar alone weighs {0} {1}.', num(setup.bar), unit)
          : t('{0} can’t be loaded with these plates. Closest: {1} {2}', num(w), num(total), unit)}
      </div>}
    </div>

    <div className="dim small" style={{ margin: '18px 0 8px' }}>{t('Available plates ({0})', unit)}</div>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
      {PLATES[unit].all.map(p => {
        const on = setup.plates.includes(p)
        return <button key={p} className={'tag platetag' + (on ? ' acc' : '')} aria-pressed={on} onClick={() => togglePlate(p)}>{num(p)}</button>
      })}
    </div>

    <div style={{ height: 18 }} />
    {onUse && total !== weight
      ? <Button variant="primary" onClick={() => { onUse(total); close() }}>{t('Use {0} {1}', num(total), unit)}</Button>
      : <Button variant="tinted" onClick={close}>{t('Close')}</Button>}
    <div style={{ height: 8 }} />
  </>
}

export function plateSheet(opts = {}) {
  useUI.getState().openSheet(close => <PlateCalculator bar="barbell" {...opts} close={close} />)
}

// The button on an exercise's card, next to its rest time.
export function PlatesButton(props) {
  return <button className="row" style={{ gap: 6, color: 'var(--label-2)', background: 'none' }} onClick={() => plateSheet(props)}>
    <Icon name="plate" /><span className="small">{t('Plates')}</span>
  </button>
}
