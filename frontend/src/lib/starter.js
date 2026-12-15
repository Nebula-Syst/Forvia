// The starter plans a new account can load from Routines (StarterPlans in sheets.jsx). The demo
// build seeds its history on top of the Push/Pull/Legs one.
import { uid } from './format.js'

// Names and texts are translation keys; `routines` is [name, icon, [[exercise id, sets, reps]]].
// Weights start empty: from there each exercise follows its own progression.
export const STARTER_PLANS = [
  {
    id: 'full-body', name: 'Full body', level: 'Beginner', days: '2–3',
    info: 'Every muscle in each session. Alternate A and B, with a rest day in between.',
    routines: [
      ['Full Body A', 'barbell', [['0043', 3, 8], ['0025', 3, 8], ['0027', 3, 10], ['0334', 3, 12], ['0274', 3, 15]]],
      ['Full Body B', 'dumbbell', [['0085', 3, 8], ['0405', 3, 10], ['0198', 3, 10], ['0739', 3, 12], ['0294', 3, 12]]],
    ],
  },
  {
    id: '5x5', name: '5×5', level: 'Beginner', days: '3',
    info: 'Few lifts, heavy and with a barbell, to gain strength. Alternate A and B, with a rest day in between.',
    routines: [
      ['5×5 A', 'barbell', [['0043', 5, 5], ['0025', 5, 5], ['0027', 5, 5]]],
      ['5×5 B', 'barbell', [['0043', 5, 5], ['1456', 5, 5], ['0032', 1, 5]]],
    ],
  },
  {
    id: 'upper-lower', name: 'Upper / lower', level: 'Intermediate', days: '4',
    info: 'One day for the upper body and one for the legs, twice a week.',
    routines: [
      ['Upper Body', 'arm', [['0025', 4, 8], ['0027', 4, 8], ['0405', 3, 10], ['0198', 3, 10], ['0201', 3, 12], ['0031', 3, 12]]],
      ['Lower Body', 'legs', [['0043', 4, 8], ['0085', 3, 10], ['0739', 3, 12], ['0586', 3, 12], ['0605', 4, 15]]],
    ],
  },
  {
    id: 'ppl', name: 'Push / pull / legs', level: 'Intermediate', days: '3–6',
    info: 'Pushing, pulling and legs on separate days. Go round once or twice a week.',
    routines: [
      ['Push Day', 'barbell', [['0025', 4, 8], ['0047', 3, 10], ['0426', 3, 10], ['0334', 3, 12], ['0241', 3, 12], ['0251', 3, 10]]],
      ['Pull Day', 'pullup', [['2330', 4, 10], ['0027', 4, 8], ['1323', 3, 10], ['0031', 3, 10], ['0313', 3, 12]]],
      ['Leg Day', 'legs', [['0043', 4, 8], ['0085', 3, 10], ['0739', 3, 12], ['0585', 3, 12], ['0586', 3, 12], ['0605', 4, 15]]],
    ],
  },
]

// Fresh routine objects (new ids) of one plan, in its order.
export const starterRoutines = (planId = 'ppl') =>
  STARTER_PLANS.find(p => p.id === planId).routines
    .map(([name, emoji, list]) => ({ id: uid(), name, emoji, ex: list.map(([id, sets, reps]) => ({ id, sets, reps, weight: 0 })) }))
