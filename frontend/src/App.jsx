import { useEffect, useRef, useState } from 'react'
import { HashRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { bindUI } from './components/ui.jsx'
import { ACCENTS } from './lib/format.js'
import { setLang, useLang, t } from './lib/i18n.js'
import { setNav } from './lib/nav.js'
import { wsOn } from './lib/ws.js'
import { initAnalytics, trackPageView } from './lib/analytics.js'
import { initAdSense } from './lib/ads.js'
import { initBackButton } from './lib/back.js'
import { MOBILE, syncReminder, syncFoodReminder, initRemindersResync, notifyNativeReady, initAds } from './lib/mobile.js'
import { useWakeLock } from './lib/wakelock.js'
import LoadingScreen from './components/LoadingScreen.jsx'
import TabBar from './components/TabBar.jsx'
import ActiveWorkoutPill from './components/ActiveWorkoutPill.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import Modals from './components/Modals.jsx'
import Toast from './components/Toast.jsx'
import RestTimer from './components/RestTimer.jsx'
import CheatRevealTrigger from './components/CheatCaughtReveal.jsx'
import LevelUpRevealTrigger from './components/LevelUpReveal.jsx'
import Login from './views/Login.jsx'
import SignIn from './views/SignIn.jsx'
import CreateAccount from './views/CreateAccount.jsx'
import ForgotPassword from './views/ForgotPassword.jsx'
import ResetPassword from './views/ResetPassword.jsx'
import Terms from './views/legal/Terms.jsx'
import Privacy from './views/legal/Privacy.jsx'
import Cookies from './views/legal/Cookies.jsx'
import Licenses from './views/legal/Licenses.jsx'
import Home from './views/Home.jsx'
import Nutrition from './views/Nutrition.jsx'
import NutritionDiary from './views/NutritionDiary.jsx'
import NutritionLog from './views/NutritionLog.jsx'
import NutritionFoodSearch from './views/NutritionFoodSearch.jsx'
import NutritionFoodDetail from './views/NutritionFoodDetail.jsx'
import NutritionFoodCreate from './views/NutritionFoodCreate.jsx'
import NutritionMealCreate from './views/NutritionMealCreate.jsx'
import Routines from './views/Routines.jsx'
import RoutineEdit from './views/RoutineEdit.jsx'
import Workout, { WorkoutStartActions } from './views/Workout.jsx'
import Stats from './views/Stats.jsx'
import History from './views/History.jsx'
import Library from './views/Library.jsx'
import GamesCatalog from './views/GamesCatalog.jsx'
import Settings from './views/Settings.jsx'
import SettingsAccount from './views/settings/SettingsAccount.jsx'
import SettingsProfile from './views/settings/SettingsProfile.jsx'
import SettingsWorkout from './views/settings/SettingsWorkout.jsx'
import SettingsNutrition from './views/settings/SettingsNutrition.jsx'
import SettingsNutritionFoods from './views/settings/SettingsNutritionFoods.jsx'
import SettingsNutritionMeals from './views/settings/SettingsNutritionMeals.jsx'
import SettingsAppearance from './views/settings/SettingsAppearance.jsx'
import SettingsSubscription from './views/settings/SettingsSubscription.jsx'
import SettingsAds from './views/settings/SettingsAds.jsx'
import SettingsAiCredits from './views/settings/SettingsAiCredits.jsx'
import SettingsNotifications from './views/settings/SettingsNotifications.jsx'
import SettingsData from './views/settings/SettingsData.jsx'
import SettingsFairPlay from './views/settings/SettingsFairPlay.jsx'
import SettingsLegal from './views/settings/SettingsLegal.jsx'
import SettingsMobileApp from './views/settings/SettingsMobileApp.jsx'
import Social, { UserProfile, FollowingList, FollowersList } from './views/Social.jsx'
import Rank from './views/Rank.jsx'
import Penalties from './views/Penalties.jsx'
import Admin from './views/Admin.jsx'
import AdminUsers from './views/admin/AdminUsers.jsx'
import AdminUserDetail from './views/admin/AdminUserDetail.jsx'
import AdminTasks from './views/admin/AdminTasks.jsx'
import AdminExercises from './views/admin/AdminExercises.jsx'
import AdminMuscleGroups from './views/admin/AdminMuscleGroups.jsx'
import AdminMuscleGroupExercises from './views/admin/AdminMuscleGroupExercises.jsx'
import AdminStreaks from './views/admin/AdminStreaks.jsx'
import AdminLog from './views/admin/AdminLog.jsx'
import AdminAlpha from './views/admin/AdminAlpha.jsx'
import AdminBugs from './views/admin/AdminBugs.jsx'
import AdminAnticheat from './views/admin/AdminAnticheat.jsx'
import AdminCoachRequests from './views/admin/AdminCoachRequests.jsx'
import AdminBoxRequests from './views/admin/AdminBoxRequests.jsx'
import CoachApply from './views/CoachApply.jsx'
import CoachMarketplace from './views/CoachMarketplace.jsx'
import CoachBoxes from './views/coach/CoachBoxes.jsx'
import CoachBox from './views/coach/CoachBox.jsx'
import CoachAthlete from './views/coach/CoachAthlete.jsx'
import CoachClasses from './views/coach/CoachClasses.jsx'
import CoachBoxAbout from './views/coach/CoachBoxAbout.jsx'
import CoachBoxPlans from './views/coach/CoachBoxPlans.jsx'
import CoachBoxStaff from './views/coach/CoachBoxStaff.jsx'
import CoachBoxAthletes from './views/coach/CoachBoxAthletes.jsx'
import CoachClients from './views/coach/CoachClients.jsx'
import MyBoxes from './views/MyBoxes.jsx'
import BoxJoin from './views/BoxJoin.jsx'
import BoxWod from './views/BoxWod.jsx'
import BoxClasses from './views/BoxClasses.jsx'
import LiveClass from './views/LiveClass.jsx'
import BoxLeaderboard from './views/BoxLeaderboard.jsx'
import { DEFAULT_ACCENT } from './lib/palette.js'

bindUI(useUI)   // lets the shared controls open sheets without importing the store at module scope

// 'prestige' is the Prestige-8 perk's exclusive theme (gated in SettingsAppearance.jsx
// on perks.appTheme) — the palette itself lives here and in index.css.
function applyPrefs(theme, accent, reduceMotion) {
  const de = document.documentElement
  de.dataset.theme = theme === 'light' ? 'light' : theme === 'prestige' ? 'prestige' : 'dark'
  de.dataset.accent = ACCENTS[accent] ? accent : DEFAULT_ACCENT
  de.toggleAttribute('data-reduce-motion', !!reduceMotion)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.content = de.dataset.theme === 'light' ? '#f2f2f7' : de.dataset.theme === 'prestige' ? '#0d0221' : '#000000'
}

function Shell() {
  const navigate = useNavigate()
  const loc = useLocation()
  const { S, user, ready } = useStore()
  const isGuest = useStore(s => s.isGuest())
  const gaId = useStore(s => s.config?.google_analytics_id)
  // Only once there's an account signed in — see lib/analytics.js's own comment on why consent
  // at account creation is the gate, not the signed-out login screen or a guest session.
  useEffect(() => { if (user && gaId) initAnalytics(gaId) }, [user?.id, gaId])
  // Ads plan, phase 1 — same gate as GA just above, plus MOBILE (initAds() is already a no-op
  // off-platform, but there's no reason to even try before someone's signed in: the SDK init +
  // UMP consent walk is pointless without an account to eventually grant a reward to). Result is
  // informational only right now (nothing reads it yet) — SettingsAds.jsx re-derives its own
  // "can I show an ad" answer independently when it actually matters, right before the button is
  // tapped, rather than trusting a value cached from however long ago the app launched.
  const admobUnitId = useStore(s => s.config?.admob_rewarded_unit_id)
  useEffect(() => { if (user && MOBILE && admobUnitId) initAds() }, [user?.id, admobUnitId])
  // Web/PWA half (lib/ads.js — AdSense). Same gate as GA just above, plus lib/ads.js's own
  // !MOBILE check (belt-and-suspenders — Google's policy bans AdSense inside the installed
  // app's WebView, see that file's comment).
  const adsenseClientId = useStore(s => s.config?.adsense_client_id)
  useEffect(() => { if (user && adsenseClientId) initAdSense(adsenseClientId) }, [user?.id, adsenseClientId])
  useEffect(() => { trackPageView(loc.pathname) }, [loc.pathname])
  // Native app only (lib/mobile.js — a no-op everywhere else): resyncs the on-device workout
  // reminder whenever the toggle, its time, or today's workout count changes — logging a
  // workout while the app is open cancels today's already-scheduled alarm right away, same as
  // toggling the reminder off would. Same idea for the meal reminder, keyed off foodDiary instead.
  const foodDiaryCount = Object.keys(S.foodDiary || {}).length
  useEffect(() => { if (user) syncReminder(S) }, [user?.id, S.reminder?.on, S.reminder?.time, S.workouts.length])
  useEffect(() => { if (user) syncFoodReminder(S) }, [user?.id, S.foodReminder?.on, S.foodReminder?.time, foodDiaryCount])
  const langV = useLang()   // re-renders the whole shell when the language (pack) changes
  useEffect(() => { setNav(navigate) }, [navigate])
  useEffect(() => { applyPrefs(S.theme, S.accent, S.reduceMotion) }, [S.theme, S.accent, S.reduceMotion])
  useEffect(() => { setLang(S.lang || 'en') }, [S.lang])
  useEffect(() => { document.documentElement.lang = S.lang || 'en' }, [langV, S.lang])
  // every tab/route change starts at the top of the page
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])
  // Same real-time path as LevelUpReveal's 'rank:changed' / CheatCaughtReveal's 'anticheat:*' —
  // an admin approving a coach application (api/server.js POST /api/admin/coach-requests/approve)
  // should flip Settings.jsx's card from "Become a coach" to "Coach dashboard" the instant it
  // happens, not whenever some unrelated action next happens to call refreshUser().
  useEffect(() => {
    if (!user) return
    return wsOn('coach:approved', () => {
      useStore.getState().refreshUser()
      useUI.getState().toast(t('You’re now a coach!'))
    })
  }, [user?.id])
  // Someone else cancelling is exactly the "arrives from outside this session" case — a waitlist
  // promotion (api/server.js POST /api/box/classes/cancel) needs a live nudge here, not just the
  // closed-app push already sent alongside it.
  useEffect(() => {
    if (!user) return
    return wsOn('class:promoted', msg => {
      useUI.getState().toast(t('A spot opened up — reserve it: {0} · {1} {2}', msg.name, msg.date, msg.startTime))
    })
  }, [user?.id])
  // New follower / like / comment (api/server.js's POST /api/social/follow|react|comment) —
  // same pair every one of these events uses: a push for a closed app, this toast for an open
  // one. No notification center/inbox exists yet to also log these into, same as rank-ups or a
  // coach approval — the live nudge (or the push, if they weren't in the app) IS the notification.
  useEffect(() => {
    if (!user) return
    const offs = [
      wsOn('social:follow', msg => useUI.getState().toast(t('{0} started following you', msg.name))),
      wsOn('social:like', msg => useUI.getState().toast(t('{0} liked your workout', msg.name))),
      wsOn('social:comment', msg => useUI.getState().toast(t('{0} commented on your workout', msg.name))),
      wsOn('box:invited', msg => useUI.getState().toast(t('{0} invited you to {1} — open Box to answer', msg.coachName, msg.boxTitle))),
    ]
    return () => offs.forEach(off => off())
  }, [user?.id])
  // bound to the workout, not to the route — checking Stats mid-session keeps the screen on
  useWakeLock(!!S.active && S.keepAwake !== false)

  const authed = user || isGuest
  // #sidenav (TabBar.jsx) only renders once authed — this is what index.css's desktop
  // breakpoint (body.authed{padding-left:...}) keys off of to reserve its gutter, instead
  // of doing it unconditionally and leaving a blank strip on the signed-out entrance screen.
  useEffect(() => {
    document.body.classList.toggle('authed', !!authed)
    return () => document.body.classList.remove('authed')
  }, [authed])
  // Boot screen — plays for the brief window before we know whether there's a session (or,
  // offline, however long that check takes). A real loading screen (.boot-loading, index.css):
  // the mark dead centre and much bigger than the small top-anchored one every other pre-auth
  // screen uses via EntranceHeader, since this is the very first thing anyone sees, every time
  // the app cold-starts, and needs to read as "loading", not as a stray logo. Constructs itself
  // once (~1.7s draw+resolve) instead of a static generic icon. `className="vfade"` gives this its
  // own fade-in (same as every other screen's #app) instead of popping in unanimated — a hard
  // pop-in here, followed by Login's own vfade a moment later, was reading as a jump at the
  // handoff. `ready` on a fast/local network can flip true well before the draw finishes —
  // bootNeededRef is captured once at mount (not recomputed as ready/authed change), so once
  // this screen starts it holds for the full animation rather than getting cut off mid-draw. An
  // already-authed reload (user hydrated straight from localStorage — see useStore.js) never
  // sets it at all, so a returning, already-signed-in visitor still skips the splash entirely,
  // same as before — except on the native app, where a cold start always plays it regardless of
  // cached auth: forvia-mobile's own native loading overlay covers the gap before the WebView has
  // anything to show at all, but once it hands off (notifyNativeReady(), below) this is what's on
  // screen, so it needs to actually be correct, not a placeholder.
  const bootNeededRef = useRef(MOBILE || (!ready && !authed))
  const [minBootDone, setMinBootDone] = useState(false)
  useEffect(() => {
    if (!bootNeededRef.current) return
    const id = setTimeout(() => setMinBootDone(true), 1800)
    return () => clearTimeout(id)
  }, [])
  // Native app only: tells forvia-mobile's MainActivity it can stop covering the WebView with its
  // own loading overlay, right when this component is about to stop showing its own boot
  // placeholder (or, for an already-authed reload that skips the placeholder entirely, as soon as
  // this first commits). Fires exactly once.
  useEffect(() => {
    if (!bootNeededRef.current || minBootDone) notifyNativeReady()
  }, [minBootDone])
  if (bootNeededRef.current && !minBootDone) return (
    <div id="app" className="vfade"><LoadingScreen /></div>
  )

  return (
    <>
      {/* keyed on the route: a view that throws is contained, and switching tabs
          re-mounts the boundary, so the tab bar is always a way out */}
      {/* The active-workout sticky bar bleeds to the viewport edge and sits right where #app's
          own top padding would otherwise leave a gap — just enough for the body's top-left
          accent glow to show through as a stray coloured line above it (issue #68). Trimmed to
          just the safe-area inset on this one screen; every other page keeps the normal padding. */}
      <div id="app" className={'vfade' + (loc.pathname === '/workout' && S.active ? ' notop' : '')} key={loc.pathname}>
        <ErrorBoundary>
          {loc.pathname === '/legal/terms' ? <Terms /> : loc.pathname === '/legal/privacy' ? <Privacy /> : loc.pathname === '/legal/cookies' ? <Cookies /> : loc.pathname === '/legal/licenses' ? <Licenses /> : !authed ? (
            loc.pathname === '/login/signin' ? <SignIn /> : loc.pathname === '/login/register' ? <CreateAccount />
              : loc.pathname === '/login/forgot-password' ? <ForgotPassword /> : loc.pathname === '/login/reset-password' ? <ResetPassword />
              : <Login />
          ) : (
            <Routes>
              <Route path="/home" element={<Home />} />
              <Route path="/nutrition" element={<Nutrition />} />
              <Route path="/nutrition/diary" element={<NutritionDiary />} />
              <Route path="/nutrition/log" element={<NutritionLog />} />
              <Route path="/nutrition/food-search" element={<NutritionFoodSearch />} />
              <Route path="/nutrition/food/:date/:meal" element={<NutritionFoodDetail />} />
              <Route path="/nutrition/food-create" element={<NutritionFoodCreate />} />
              <Route path="/nutrition/meal-create" element={<NutritionMealCreate />} />
              <Route path="/routines" element={<Routines />} />
              <Route path="/routines/r/:id" element={<RoutineEdit />} />
              <Route path="/workout" element={<Workout />} />
              <Route path="/stats" element={<Stats />} />
              <Route path="/history" element={<History />} />
              <Route path="/library" element={<Library />} />
              <Route path="/games" element={<GamesCatalog />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/settings/account" element={<SettingsAccount />} />
              <Route path="/settings/profile" element={<SettingsProfile />} />
              <Route path="/settings/workout" element={<SettingsWorkout />} />
              <Route path="/settings/nutrition" element={<SettingsNutrition />} />
              <Route path="/settings/nutrition/foods" element={<SettingsNutritionFoods />} />
              <Route path="/settings/nutrition/meals" element={<SettingsNutritionMeals />} />
              <Route path="/settings/appearance" element={<SettingsAppearance />} />
              <Route path="/settings/subscription" element={<SettingsSubscription />} />
              <Route path="/settings/ads" element={<SettingsAds />} />
              <Route path="/settings/ai-credits" element={<SettingsAiCredits />} />
              <Route path="/settings/notifications" element={<SettingsNotifications />} />
              <Route path="/settings/data" element={<SettingsData />} />
              <Route path="/settings/fair-play" element={<SettingsFairPlay />} />
              <Route path="/settings/legal" element={<SettingsLegal />} />
              <Route path="/settings/mobile-app" element={<SettingsMobileApp />} />
              <Route path="/social" element={<Social />} />
              <Route path="/social/u/:uid" element={<UserProfile />} />
              <Route path="/social/u/:uid/following" element={<FollowingList />} />
              <Route path="/social/u/:uid/followers" element={<FollowersList />} />
              <Route path="/rank" element={<Rank />} />
              <Route path="/penalties" element={<Penalties />} />
              <Route path="/admin" element={user?.admin ? <Admin /> : <Navigate to="/home" replace />} />
              <Route path="/admin/users" element={user?.admin ? <AdminUsers /> : <Navigate to="/home" replace />} />
              <Route path="/admin/users/:id" element={user?.admin ? <AdminUserDetail /> : <Navigate to="/home" replace />} />
              <Route path="/admin/tasks" element={user?.admin ? <AdminTasks /> : <Navigate to="/home" replace />} />
              <Route path="/admin/exercises" element={user?.admin ? <AdminExercises /> : <Navigate to="/home" replace />} />
              <Route path="/admin/muscle-groups" element={user?.admin ? <AdminMuscleGroups /> : <Navigate to="/home" replace />} />
              <Route path="/admin/muscle-groups/:id" element={user?.admin ? <AdminMuscleGroupExercises /> : <Navigate to="/home" replace />} />
              <Route path="/admin/streaks" element={user?.admin ? <AdminStreaks /> : <Navigate to="/home" replace />} />
              <Route path="/admin/log" element={user?.admin ? <AdminLog /> : <Navigate to="/home" replace />} />
              <Route path="/admin/alpha" element={user?.admin ? <AdminAlpha /> : <Navigate to="/home" replace />} />
              <Route path="/admin/bugs" element={user?.admin ? <AdminBugs /> : <Navigate to="/home" replace />} />
              <Route path="/admin/anticheat" element={user?.admin ? <AdminAnticheat /> : <Navigate to="/home" replace />} />
              <Route path="/admin/coach-requests" element={user?.admin ? <AdminCoachRequests /> : <Navigate to="/home" replace />} />
              <Route path="/admin/box-requests" element={user?.admin ? <AdminBoxRequests /> : <Navigate to="/home" replace />} />
              <Route path="/coach/apply" element={user ? <CoachApply /> : <Navigate to="/home" replace />} />
              <Route path="/coaches" element={user ? <CoachMarketplace /> : <Navigate to="/home" replace />} />
              <Route path="/coach" element={user?.coach ? <CoachBoxes /> : <Navigate to="/home" replace />} />
              <Route path="/coach/clients" element={user?.coach ? <CoachClients /> : <Navigate to="/home" replace />} />
              <Route path="/coach/athlete/:athleteId" element={user?.coach ? <CoachAthlete /> : <Navigate to="/home" replace />} />
              {/* Any signed-in user, not just user?.coach — a box's staff (added via @username,
                  not necessarily an approved marketplace coach themselves) needs to reach this
                  too. The actual gate is server-side (canManageBox/canViewAthlete in
                  api/server.js), re-checked on every request; a non-staff, non-owner visitor
                  here just gets 404s back from the API. */}
              <Route path="/coach/box/:boxId" element={user ? <CoachBox /> : <Navigate to="/home" replace />} />
              <Route path="/coach/box/:boxId/athlete/:athleteId" element={user ? <CoachAthlete /> : <Navigate to="/home" replace />} />
              <Route path="/coach/box/:boxId/classes" element={user ? <CoachClasses /> : <Navigate to="/home" replace />} />
              <Route path="/coach/box/:boxId/about" element={user ? <CoachBoxAbout /> : <Navigate to="/home" replace />} />
              <Route path="/coach/box/:boxId/plans" element={user ? <CoachBoxPlans /> : <Navigate to="/home" replace />} />
              <Route path="/coach/box/:boxId/staff" element={user ? <CoachBoxStaff /> : <Navigate to="/home" replace />} />
              <Route path="/coach/box/:boxId/athletes" element={user ? <CoachBoxAthletes /> : <Navigate to="/home" replace />} />
              <Route path="/settings/boxes" element={user ? <MyBoxes /> : <Navigate to="/home" replace />} />
              <Route path="/box/join/:code" element={user ? <BoxJoin /> : <Navigate to="/home" replace />} />
              <Route path="/box/:boxId/wod" element={user ? <BoxWod /> : <Navigate to="/home" replace />} />
              <Route path="/box/:boxId/classes" element={user ? <BoxClasses /> : <Navigate to="/home" replace />} />
              <Route path="/box/:boxId/classes/:sessionId/live" element={user ? <LiveClass /> : <Navigate to="/home" replace />} />
              <Route path="/box/:boxId/leaderboard" element={user ? <BoxLeaderboard /> : <Navigate to="/home" replace />} />
              <Route path="*" element={<Navigate to="/home" replace />} />
            </Routes>
          )}
        </ErrorBoundary>
      </div>
      <TabBar />
      <ActiveWorkoutPill />
      <RestTimer />
      <WorkoutStartActions />
      <Modals />
      <Toast />
      <CheatRevealTrigger />
      <LevelUpRevealTrigger />
    </>
  )
}

export default function App() {
  const boot = useStore(s => s.boot)
  useEffect(() => { boot() }, [boot])
  // Android system back — sheet, then page, then press-again-to-exit (see lib/back.js)
  useEffect(() => {
    let stop = null, gone = false
    initBackButton().then(fn => { if (gone) fn(); else stop = fn })
    return () => { gone = true; stop?.() }
  }, [])
  // Native app only — resyncs both reminders on every foreground resume, so reopening the
  // app after a workout or a meal (not just the Shell-level effects above, which only fire
  // while it's already open) is what corrects the schedule (see lib/mobile.js's own comment
  // on this limit).
  useEffect(() => {
    let stop = null, gone = false
    initRemindersResync(() => useStore.getState().S).then(fn => { if (gone) fn(); else stop = fn })
    return () => { gone = true; stop?.() }
  }, [])
  return <HashRouter><Shell /></HashRouter>
}
