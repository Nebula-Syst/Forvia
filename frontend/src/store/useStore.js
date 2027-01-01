import { create } from 'zustand'
import { api, exerciseOverrides } from '../lib/api.js'
import { localTZ } from '../lib/format.js'
import { registerCustom } from '../lib/exercises.js'
import { setOverrides } from '../lib/i18n.js'
import { DEMO, DEMO_SEEDED } from '../lib/demo.js'
import { guestAllowed } from '../lib/guest.js'
import { MOBILE, nativeSave, syncReminder, syncFoodReminder } from '../lib/mobile.js'
import { DEFAULT_ACCENT, DEFAULT_THEME } from '../lib/palette.js'
import { checkNowForLevelUp } from '../lib/levelWatch.js'
import { checkNowForCheatReveal } from '../lib/anticheatWatch.js'
import { wsConnect, wsDisconnect } from '../lib/ws.js'
import { athleteRoutineAssignments, athleteApplyAssignment } from '../lib/api.js'
import { uid } from '../lib/format.js'
import { mergeState, stampChanges } from '../lib/sync-merge.js'

const KEY = 'gym_state_v1'
export const DEF = {
  unit: 'kg', restSec: 90, sound: true, vibration: true, keepAwake: true, lang: 'en',
  // Editing a set's weight normally cascades forward to the following undone sets of the same
  // exercise (cascadeWeight, lib/history.js) — on by default, since that's always been the only
  // behavior. Off means each set only ever carries the weight typed into it directly, same as
  // setting wManual on every set — see Workout.jsx's setField.
  autoFillWeight: true,
  // Ads plan — Social → Discover gets a banner every 5 posts unconditionally (not in here, not
  // a choice); every OTHER placement is opt-in, off by default, one key per spot (SettingsAds.jsx
  // is where these get turned on). A placement a future release adds just isn't in this object
  // yet for an existing account — components read S.adPlacements?.<key>, never a bare
  // S.adPlacements.<key>, so a missing key reads as false/off, not a crash.
  adPlacements: { rest: false, workoutSummary: false, history: false, library: false, nutrition: false },
  theme: DEFAULT_THEME, accent: DEFAULT_ACCENT, reduceMotion: false, body: 'male', targetW: null,
  bodyweight: [], measurements: [], routines: [],
  // BMR/TDEE inputs for the nutrition-goals calculator (SettingsNutrition.jsx). Sex reuses
  // `body` above rather than duplicating it. All null until the person fills them in — the
  // calculator treats a missing one as "can't calculate yet", not a silent default.
  heightCm: null, age: null, activityLevel: null, weightGoal: null,
  // Which BMR formula the nutrition calculator uses, and the body-fat % that Katch-McArdle
  // and Cunningham need instead of height/age/sex — see lib/nutrition-goals.js.
  bmrFormula: 'mifflin', bodyFatPct: null,
  // Weekly pace (kg/week magnitude, sign comes from weightGoal) for the lose/gain calorie
  // deficit or surplus — see DEFAULT_RATE_KG in lib/nutrition-goals.js.
  weightRateKg: 0.5,
  // %-of-calories macro split (MyFitnessPal-style) — grams are always derived from this ×
  // nutritionGoals.calories, never entered directly. Defaults to DEFAULT_MACRO_SPLIT in
  // lib/nutrition-goals.js; kept here (not recomputed on the fly) so a manual tweak persists.
  macroSplit: { carbsPct: 40, proteinPct: 30, fatPct: 30 },
  // The weekly plan (a routine pre-assigned to a weekday, plus one-off day overrides) was
  // removed — a routine is now picked freely each session from /workout instead. `week` and
  // `dayPlan` stay here, always empty, purely so an old exported backup that still carries
  // real data in them merges in without crashing; nothing reads either key anymore.
  week: {}, dayPlan: {},
  exWeights: {}, workouts: [], active: null, customEx: [], gifSize: 'full',
  // Tombstones for explicitly-deleted workouts — see api/server.js mergeWorkoutsInto for why
  // these exist (a stale second device merging workouts by id must be able to tell "never saw
  // this one yet" apart from "deleted this one on purpose").
  deletedWorkoutIds: [],
  // Forvia Coin-redeemed "counts as trained today" days (see api/server.js POST /api/ads/redeem,
  // item: 'streak-save') — ISO dates, append-only, written server-side via writeState the same
  // way the anti-cheat workout-restore path already does. streakDays(S) below unions this with
  // real workout days, so a save is indistinguishable from training for streak purposes.
  streakSaves: [],
  // Running total of time spent on the mini-games catalog (GamesCatalog.jsx) outside any
  // workout — a fixed-size counter, not a growing log, so it doesn't add to this blob's existing
  // unbounded-array growth (workouts/foodDiary/etc.). Time played DURING a workout's rest is
  // tracked separately, per-session, on that workout's own `gameBreaks` (see logGameTime below
  // and lib/finish-workout.js) — this total is only ever the standalone, no-workout case.
  gameStats: { totalMs: 0, bySlug: {} },
  // effort: which per-set effort scale is logged — 'none' | 'rir' | 'rpe'. null, not 'none', so
  // that a profile which never chose (loaded state is overlaid on DEF, on every path: local,
  // server pull, backup import) still falls back to the `showRir` boolean this replaced and
  // keeps the column it had. See effortOf.
  reminder: { on: false, time: '08:00', tz: null },
  // Bar weights and plates for the plate calculator, by unit. Empty = the defaults in lib/plates.js.
  plateSetup: {},
  // Same shape as `reminder` above, but for a missed-meal nudge instead of a missed workout —
  // see lib/mobile.js's syncFoodReminder. Native-only (no server-side web-push counterpart).
  foodReminder: { on: false, time: '20:00', tz: null }, effort: null,
  // Nutrition. Date-keyed: { [iso]: [{id, meal, name, grams, kcal, carbsG, fatG, proteinG}] }.
  foodDiary: {},
  // Tombstones for explicitly-deleted food entries — same reasoning and shape as
  // deletedWorkoutIds above, and for the same reason: api/server.js mergeFoodDiaryInto merges
  // foodDiary by entry id per day instead of trusting a push as the whole truth (a stale device
  // syncing for any reason used to silently wipe every day it didn't know about yet — a whole
  // week of logged food vanished this way in production before this existed).
  deletedFoodEntryIds: [],
  // waterAuto: true means SettingsNutrition.jsx keeps recomputing waterMl from bodyweight +
  // activity level (lib/nutrition-goals.js computeWaterGoal) whenever either changes — same
  // "always live-applied" idea as calories/macros above it. Editing it by hand sets this
  // false so a real override isn't silently overwritten by the next weigh-in.
  nutritionGoals: { calories: 2200, carbsG: 240, fatG: 70, proteinG: 130, waterMl: 2000, waterAuto: true },
  // Date-keyed running total in ml — a day's water isn't itemized (nothing to edit per-glass,
  // just add/undo), unlike foodDiary which needs individual entries to remove one bad log.
  waterLog: {},
  // Optional "peak week" water loading/cutting protocol (see waterGoalForDate in
  // lib/nutrition-goals.js) — off by default. peakDate is an ISO date string; loadDays is how
  // many days out the elevated-intake load phase begins, cutDays is how many days out it
  // switches to ramping down toward the peak day itself.
  waterProtocol: { mode: 'normal', peakDate: null, loadDays: 7, cutDays: 2 },
  // "Mis alimentos" (Settings → Nutrition) — reusable food definitions, one rate (per 100g
  // if mode:'weight', per single unit if mode:'unit') per food, distinct from foodDiary's
  // logged instances of eating one. Created either from Settings directly or automatically
  // the first time a given name+mode is logged via "Create custom food" (see sheets.jsx),
  // so a food defined once can be re-logged in a different quantity without retyping macros.
  customFoods: [],
  // "Mis comidas" — a named bundle of already-scaled food items (same shape foodDiary logs,
  // minus `id`/`meal`) saved from one meal card's current contents (see saveMealSheet), so a
  // combination eaten again gets logged as one tap instead of re-adding each food.
  savedMeals: [],
  // Intermittent fasting (FastingCard on Nutrition.jsx) — `active` is null or {start: ms} for
  // a fast in progress; ending one moves it into `log` as {id, start, end} (ms timestamps).
  // goalHours is the target fasting window (16 for a 16:8 protocol, etc.), independent of any
  // particular day so it keeps applying fast after fast until changed.
  fasting: { goalHours: 16, active: null, log: [] },
  // When each item above last changed or was deleted, kept by update() — see lib/sync-merge.js.
  sync: {}
}
const clone = o => JSON.parse(JSON.stringify(o))

function loadState() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return Object.assign(clone(DEF), JSON.parse(raw))
  } catch (e) { /* ignore */ }
  return clone(DEF)
}

const hasData = st => !!((st.workouts || []).length || (st.routines || []).length || (st.bodyweight || []).length || (st.measurements || []).length)

export const useStore = create((set, get) => {
  let pushTm = null
  let saveTm = null

  // Mobile build: mirror the state into a file in the app's data directory (survives WebView
  // storage eviction) and keep the native reminder schedule in step with the weekly plan.
  const nativePersist = () => {
    clearTimeout(saveTm)
    saveTm = setTimeout(() => { saveTm = null; nativeSave(get().S); syncReminder(get().S); syncFoodReminder(get().S) }, 800)
  }

  const persist = (S, push = true) => {
    S._ts = Date.now()
    registerCustom(S.customEx)
    localStorage.setItem(KEY, JSON.stringify(S))
    set({ S })
    if (MOBILE) nativePersist()
    if (push && get().user) {
      clearTimeout(pushTm)
      pushTm = setTimeout(() => get().pushState(), 1500)
    }
  }

  // A setting changed right before switching away/closing the tab must not get lost mid-debounce
  // (e.g. setting the reminder time then immediately backgrounding to test it). On mobile the
  // same applies to the file mirror — backgrounding is often the last thing before the OS
  // kills the app.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return
    if (MOBILE && saveTm) {
      clearTimeout(saveTm)
      saveTm = null
      nativeSave(get().S)
    }
    if (pushTm) {
      clearTimeout(pushTm)
      pushTm = null
      get().pushState()
    }
  })

  // Everything a sign-out leaves behind on this device, whichever way it was triggered.
  const clearLocalSession = () => {
    get().setUser(null)
    localStorage.removeItem('gym_guest')
    localStorage.removeItem('gym_dirty')
    localStorage.removeItem(KEY)
    persist(clone(DEF), false)
  }

  return {
    S: (() => { const s = loadState(); registerCustom(s.customEx); return s })(),
    user: (() => { try { return JSON.parse(localStorage.getItem('gym_user')) || null } catch { return null } })(),
    ready: false,

    // Mutate a draft of S via producer fn, then persist + schedule sync. push:false is for adopting
    // what the server sent: it isn't this device's edit, so it isn't stamped as one either.
    update(mut, push = true) {
      const S = clone(get().S)
      mut(S)
      if (push) S.sync = stampChanges(get().S, S)
      persist(S, push)
    },
    replaceState(S, push = false) { persist(clone(S), push) },

    // Replaces everything with a backup file's contents. An update(), so what the backup lacks counts
    // as deleted and the next sync doesn't bring it back.
    importBackup(data) {
      get().update(s => { for (const k of Object.keys(s)) delete s[k]; Object.assign(s, clone(DEF), data) })
    },

    isGuest: () => localStorage.getItem('gym_guest') === '1',
    setGuest(v) { if (v) localStorage.setItem('gym_guest', '1'); else localStorage.removeItem('gym_guest'); set({}) },

    // Public config from /api/config (invite_only, allow_guest). null until the first successful
    // fetch — the login screen and boot both read it, so it is fetched once and cached here
    // rather than by each screen that happens to need it.
    config: null,
    async loadConfig() {
      if (get().config) return get().config
      try { const c = await api('/api/config'); set({ config: c }); return c }
      catch { return null }
    },

    setUser(u) {
      if (u) { localStorage.setItem('gym_user', JSON.stringify(u)); localStorage.removeItem('gym_guest') }
      else localStorage.removeItem('gym_user')
      set({ user: u })
      // A session cookie only exists once there's a real (non-guest) user — same condition
      // pushState already gates on — so the socket's lifetime just follows this one call site
      // rather than needing its own tracking of when a session starts/ends.
      if (u) wsConnect(); else wsDisconnect()
    },

    // user (and its perks — rank/prestige unlocks like maxPhotos) is a snapshot from login/boot;
    // nothing that happens mid-session pushes a fresh one back down, so finishing enough workouts
    // to cross a rank threshold left the very next screen still reading the old tier's limits.
    // Called after anything that can move XP right before the user needs the new perks (e.g.
    // finishing a workout, right before the photo picker that reads maxPhotos) — components
    // reading `user.perks` are already subscribed to the store, so this alone makes them catch up.
    async refreshUser() {
      if (!get().user) return
      try { const me = await api('/api/me'); get().setUser(me.user); checkNowForLevelUp(me.user) } catch (e) { /* offline — keep what we have */ }
    },

    // Coach-assigned routines waiting to be copied into this athlete's own S.routines — see
    // GET /api/athlete/routine-assignments (api/server.js). Fetched at boot and again after
    // applying one; best-effort, like refreshUser, since a coach relationship is optional.
    pendingAssignments: [],
    async refreshPendingAssignments() {
      if (!get().user) return
      try { set({ pendingAssignments: await athleteRoutineAssignments() }) } catch (e) { /* offline — keep what we have */ }
    },
    // Marks the assignment applied server-side, then copies the routine into this athlete's
    // own S.routines via the same local update()/pushState() path routine creation already
    // uses — the server never writes into per-user training state directly (see the endpoint's
    // own comment). A fresh id keeps this copy independently editable from the coach's original.
    async applyRoutineAssignment(assignment) {
      await athleteApplyAssignment(assignment.id)
      get().update(s => { s.routines.push({ ...assignment.routine, id: uid(), assignedBy: assignment.coachName || null }) })
      set({ pendingAssignments: get().pendingAssignments.filter(a => a.id !== assignment.id) })
    },

    // Called by GamePlayer.jsx on close with how long a mini-game session lasted. Mid-workout
    // play rides on the active session itself (merges server-side as part of that workout, once
    // finished, via lib/finish-workout.js) — not the always-on total below, which exists purely
    // so Settings → Mini-games can show "time played" even when nothing was ever attached to a
    // workout.
    logGameTime(slug, ms) {
      get().update(s => {
        if (s.active) (s.active.gameBreaks ||= []).push({ game: slug, ms, at: new Date().toISOString() })
        s.gameStats = s.gameStats || { totalMs: 0, bySlug: {} }
        s.gameStats.totalMs += ms
        s.gameStats.bySlug[slug] = (s.gameStats.bySlug[slug] || 0) + ms
      })
    },

    // Days saved with Forvia Coin are added by the server. This device has to know about them
    // before its next push, which sends the whole state. Only ever adds, and needs no push itself.
    adoptStreakSaves(days) {
      const known = get().S.streakSaves || []
      const missing = (days || []).filter(d => !known.includes(d))
      if (missing.length) get().update(s => { s.streakSaves = [...known, ...missing].sort() }, false)
    },

    async pushState() {
      if (!get().user) return
      clearTimeout(pushTm)
      try {
        const res = await api('/api/data', { method: 'PUT', body: JSON.stringify({ state: get().S }) })
        localStorage.removeItem('gym_dirty')
        // The server merges `workouts` and `foodDiary` by id across devices rather than trusting
        // this push as the whole truth (api/server.js mergeWorkoutsInto / mergeFoodDiaryInto) —
        // if this device was stale and the merge folded in something logged elsewhere meanwhile,
        // adopt that here too, push:false so it doesn't loop back into another push. Safe against
        // anything typed during the round-trip since update() clones whatever `S` is *now*, not
        // what was sent.
        if (res?.workouts) get().update(s => { s.workouts = res.workouts; s.deletedWorkoutIds = res.deletedWorkoutIds || [] }, false)
        if (res?.foodDiary) get().update(s => { s.foodDiary = res.foodDiary; s.deletedFoodEntryIds = res.deletedFoodEntryIds || [] }, false)
        get().adoptStreakSaves(res?.streakSaves)
        // Same for everything else. This device's copy goes second, so whatever was edited or
        // deleted during the round-trip is newer and stays.
        if (res?.merged) {
          const S = clone(get().S)
          persist(Object.assign(clone(DEF), mergeState(res.merged, S)), false)
        }
        // Catches every XP source that only ever goes through the debounced auto-save (the
        // bodyweight goal bonus, mainly) — the workout-finish path already checks explicitly
        // right after its own pushState (see sheets.jsx), but this covers the rest so a level-up
        // never waits on the next poll/tab-focus no matter what actually earned the XP.
        checkNowForLevelUp()
        // Same reasoning: this exact PUT is what scanForCheating (api/server.js) just ran
        // against, so if it flagged something, this is the earliest possible moment to show it —
        // no waiting on CheatRevealTrigger's own poll interval or the next tab focus.
        checkNowForCheatReveal()
      }
      catch (e) { localStorage.setItem('gym_dirty', '1') }
    },
    async pullState() {
      try {
        const { state } = await api('/api/data')
        const S = get().S
        const dirty = localStorage.getItem('gym_dirty') === '1'
        if (state && (!hasData(S) || ((state._ts || 0) >= (S._ts || 0) && !dirty))) {
          const active = S.active
          const next = Object.assign(clone(DEF), state)
          if (active) next.active = active
          persist(next, false)
        } else if (hasData(S)) { await get().pushState() }
      } catch (e) { /* offline — keep local */ }
    },

    async signOut() {
      try { await get().pushState(); await api('/api/logout', { method: 'POST', body: '{}' }) } catch (e) { /* */ }
      clearLocalSession()
    },

    // "Sign out everywhere": the server bumps this profile's session version, which kills every
    // session it has on any device — this browser included, so the app has to end up exactly
    // where a normal signOut leaves it. Unlike signOut the request is NOT swallowed: if it fails
    // the sessions elsewhere are all still valid, and wiping this device's copy of the data
    // would sign the user out of the one place the bump didn't reach. Caller reports the error.
    async signOutAll() {
      await get().pushState()   // never throws — stores gym_dirty and moves on when offline
      await api('/api/logout/all', { method: 'POST', body: '{}' })
      clearLocalSession()
    },

    // Demo build only: drop the seeded example profile back in (Settings → "Reset demo data").
    // Dynamic import so the generator never ships in a self-hosted bundle.
    async resetDemo() {
      const { buildDemoState } = await import('../lib/demoSeed.js')
      localStorage.removeItem('gym_dirty')
      persist(Object.assign(clone(DEF), buildDemoState()), false)
    },

    // Boot: ask the server who we are, then pull. forvia-mobile is just a WebView on this same
    // live site (real account, real server, same as any browser) — it used to short-circuit here
    // into a forced guest mode from when "mobile" meant a separate offline-only build (before
    // that pivoted — see lib/mobile.js's own header comment), which meant the native app could
    // never actually sign in: every boot silently discarded any real session and dropped straight
    // into local-only guest data. Removed; MOBILE now falls through to the exact same path as web.
    async boot() {
      // Demo build (GitHub Pages): no backend at all — seed once, stay in guest mode.
      if (DEMO) {
        if (!localStorage.getItem(DEMO_SEEDED)) {
          localStorage.setItem(DEMO_SEEDED, '1')
          await get().resetDemo()
        }
        get().setGuest(true)
        set({ ready: true })
        return
      }
      // Guests never authenticate, so an instance that turned guest mode off has no request to
      // refuse — the only way the switch reaches someone already inside is here, on their next
      // boot. Ending the session needs a positive `allow_guest: false`; see lib/guest.js for why
      // an unreachable server must not be allowed to lock anyone out (#42).
      const cfg = await get().loadConfig()
      if (!guestAllowed(cfg)) get().setGuest(false)
      // Admin-set exercise renames — public, so guests see them too. Best-effort: a failed
      // fetch just means the catalogue's original names show, same as before this existed.
      try { setOverrides(await exerciseOverrides()) } catch (e) { /* ignore */ }
      try {
        const me = await api('/api/me')
        get().setUser(me.user)
        await get().pullState()
        get().refreshPendingAssignments()
        // Re-stamp both reminders' timezone on every load — keeps them correct if you're
        // travelling, without needing to revisit Settings.
        const tz = localTZ()
        if (get().S.reminder?.on && get().S.reminder.tz !== tz) {
          get().update(s => { s.reminder = { ...s.reminder, tz } })
        }
        if (get().S.foodReminder?.on && get().S.foodReminder.tz !== tz) {
          get().update(s => { s.foodReminder = { ...s.foodReminder, tz } })
        }
      } catch (e) {
        if (e.status === 401) get().setUser(null)
      }
      set({ ready: true })
    }
  }
})

export { hasData }
