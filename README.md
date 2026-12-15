<div align="center">

<img src="assets/banner.png" alt="Forvia" width="720">

<br>

**A self-hosted gym & body-weight tracker you actually own.**

Plan your week, run guided workouts, track every set and your body weight over time —
on your phone, synced across devices, behind your own login.
No account on someone else's server, no subscription. Just Docker.

<br>

[![License: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/license-PolyForm--Noncommercial-a3e635?style=flat-square)](LICENSE)
![Self-hosted](https://img.shields.io/badge/self--hosted-%F0%9F%8F%A0-60a5fa?style=flat-square)
![PWA](https://img.shields.io/badge/PWA-installable-a78bfa?style=flat-square)
![React](https://img.shields.io/badge/React-19-38bdf8?style=flat-square&logo=react&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-compose-2496ED?style=flat-square&logo=docker&logoColor=white)
![No tracking](https://img.shields.io/badge/telemetry-none-f472b6?style=flat-square)
<br>
[![Build](https://img.shields.io/github/actions/workflow/status/Nebula-Syst/forvia/docker-publish.yml?branch=main&style=flat-square)](https://github.com/Nebula-Syst/forvia/actions)
![Last commit](https://img.shields.io/github/last-commit/Nebula-Syst/forvia?style=flat-square)
[![Stars](https://img.shields.io/github/stars/Nebula-Syst/forvia?style=flat-square)](https://github.com/Nebula-Syst/forvia/stargazers)
[![Issues](https://img.shields.io/github/issues/Nebula-Syst/forvia?style=flat-square)](https://github.com/Nebula-Syst/forvia/issues)
[![Discord](https://img.shields.io/badge/Discord-join-5865F2?style=flat-square&logo=discord&logoColor=white)](https://discord.gg/e62jY6fwVb)
[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-support-FFDD00?style=flat-square&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/duartesantos)

</div>

<br>

<div align="center">
<table>
<tr>
<td align="center"><img src="assets/screenshots/home.png" alt="Home" width="230"><br><sub><b>Home</b> — today's workout & weight</sub></td>
<td align="center"><img src="assets/screenshots/workout.png" alt="Workout" width="230"><br><sub><b>Guided workout</b> — animated demos & sets</sub></td>
<td align="center"><img src="assets/screenshots/stats.png" alt="Stats" width="230"><br><sub><b>Stats</b> — heatmap, charts & PRs</sub></td>
</tr>
</table>
</div>

<div align="center">

### [📦 Source on GitHub](https://github.com/Nebula-Syst/forvia)

Forvia is Nebula Systems' update of [openGym](https://gitlab.com/DuarteSantos8/opengym) by
Duarte Santos. It keeps the same self-hosted training-log core, with Nebula Systems' current
packaging, docs and site around it.

</div>

## Why

Most workout apps lock your data behind a login on their servers, nag you to upgrade, or
disappear when the startup does. Forvia is the opposite: **it runs on your box, your data
stays on hardware you control, and it's yours to fork.** It still feels modern — installable
as a home-screen app, offline support, sync across your phone and laptop.

## Features

- ⚖️ **Body-weight tracking** — interactive chart with a goal line you set, gains/losses colored by whether they move toward it
- 🏋️ **Weekly plan** — a routine per weekday, over a library of **1,324 exercises** (searchable, with animated demos)
- 🗓️ **Reschedule any day** — sick, missed a session, or fewer gym days this week? Move a workout to another day without touching your weekly plan
- ▶️ **Guided workouts** — it knows what day it is and starts today's session; asks your body weight first, pre-fills your weights from last time, rest timer, PR detection, per-exercise weight tracking
- ☀️ **The screen stays awake while you train** — no unlocking the phone and finding your place again between every set. On for as long as a workout is running, released the moment you finish it, and switchable off in Settings
- 🔗 **Supersets** — plan them into a routine or pair two exercises *mid-session* with “make superset with previous/next”, then work through the group back-to-back with a single rest at the end of each round. Unpair at any time; a group of one dissolves itself
- 🔥 **Warm-up sets** — mark the ramp-up rows as warm-ups and they stay out of the numbers that should not see them: no effect on your estimated 1RM, your progression, or the fatigue map, while still being there in the session where you need them. A weight change cascades down the rows that share their phase, not across the divide
- ➖ **Change your mind mid-session** — add an exercise you decided to do, or remove one you didn't, without ending the workout. Removing a member of a superset asks which one
- ⏱️ **Timed exercises** — planks, hangs, wall sits and loaded carries are logged by time, not reps, with a work timer that counts the set itself (separate from the rest timer) and logs the time you actually held. They can carry weight too
- 📈 **Progression that follows a rule** — pick one per routine, override it per exercise: linear, **Greyskull LP** (AMRAP top set, double jumps, 10 % resets), double progression through a rep range, or adding time. Your weights are already right when the session opens, and every target says *why* it's that number. Missed reps never advance the load, stalls trigger a deload, and bodyweight exercises progress in reps instead
- 💪 **Estimated 1RM** — per exercise, from your best eligible set (it names which one), with its own progress curve and a calculator for sets you haven't done. Won't guess above 12 reps
- 🎯 **Effort per set, in your scale** — an optional third column rating how hard a set was, as **RIR** (reps left in the tank) or **RPE** (the same judgement on a 10-point scale). Off by default; each set keeps the scale it was logged with, and nothing else reads the value — your progression and 1RM are unaffected
- 💪 **Bodyweight exercises, logged as bodyweight** — push-ups, pull-ups, dips and 300-odd others arrive knowing they carry no load, so there's no weight column and no working-weight prompt: one stepper, log the reps. Add a dip belt and it reads as an addition, and progression goes back to following the weight. Without one, reps climb — and past a ceiling you set, a set is added instead of a rep, up to the point where the honest advice is load or a harder variation
- ↔️ **Reps per side** — for lunges, single-arm rows and the rest. You log the total, the app shows the split ("8 per side"), and the target steps in twos so it never lands on a number one side can't have
- 🎲 **Freestyle sessions** — train without a plan and pick exercises as you go. Each one arrives prefilled from the last time you did it — same sets, same reps and weight by position — so an unplanned session doesn't start by asking you to retype last week
- 🏃 **Cardio** — log time + speed, not just weight × reps
- 📤 **Share a plan** — send someone your routines and week schedule as a small file (no workouts, no weigh-ins), or print it as a clean PDF. Importing merges, so their plan is never overwritten
- 🔧 **Filter by equipment** — narrow the library to what you actually own; the options adapt to what you've picked, so every combination on screen has results behind it
- ✨ **Your own exercises** — a name and a body part is enough; they behave like built-in ones everywhere, with an optional description instead of an animation
- 🟩 **Activity heatmap** — a GitHub-style year view, shaded by time spent training
- 💪 **Muscle map, three ways** — a front-and-back body diagram you can read as **Balance** (where the volume went, over a week, a month or all time — naming the muscles you *haven't* trained), **Fatigue** (what is still recovering, weighted by how close each set was to your maximum, decaying smoothly rather than expiring at a window edge) or **Strength** (how long since you trained each muscle, and behind every one the exercises that built it with their estimated 1RM). It previews what a routine hits while you build it, and shows what you just trained when you finish. Male or female figure, your pick
- 🔔 **Push notifications** — rest-timer alerts even with the app closed, plus an optional reminder on days you have a workout planned but haven't logged one. Opt in per profile; keys are generated on first run, nothing to configure
- 🔑 **Email and password sign-in** — each account keeps its own data, synced across devices. Sign-ins last 90 days by default (configurable), and Settings shows your open sessions, to end one or all of them
- 🛠️ **Admin dashboard** (optional) — for whoever runs the instance: who's training right now, per-user history, disable accounts, invite-only signup, and an **activity log** of sign-ins, failed attempts and admin actions. Off by default, so a fresh instance stays open with no admin
- 🎨 **Designed, not assembled** — light/dark themes and 8 accent colors saved to your profile, over a hand-drawn icon set instead of emoji, so it looks the same on every phone
- 🌍 **English and Spanish**
- 📥 **Bring your history with you** — import from **FitNotes** (Android and iOS), **Strong** and **Hevy**, or body weight straight out of an **Apple Health** export. Exercise names are matched against the library and anything unrecognised becomes one of your own exercises, so nothing in the file is dropped
- 📦 **Yours to keep** — one-tap JSON export/import, guest mode, **no telemetry**

## Quick start (self-host)

You need [Docker](https://docs.docker.com/get-docker/) with Compose.

Forvia needs [forvia-core](https://github.com/Nebula-Syst/forvia-core), which holds the accounts and
the database, next to it:

```bash
git clone https://github.com/Nebula-Syst/Forvia
git clone https://github.com/Nebula-Syst/forvia-core
bash forvia-core/docker/dev/run.sh up -d --build
bash Forvia/docker/dev/run.sh up -d --build
```

That is enough to try it. Before keeping real data in it, set your own secrets as described in
**[docs/SELF_HOSTING.md](docs/SELF_HOSTING.md)**.

Open **http://localhost:8080**, create an account, and you're in. First launch downloads
the exercise media (~140 MB) once.

> **About that media:** it reaches Forvia through
> [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset), which
> redistributes [ExerciseDB v1](https://exercisedb.dev/) — its metadata and instruction text are
> MIT, but the images and animations are third-party content under *neither* that MIT license nor
> Forvia's own license, and their ownership is currently disputed between Gym visual and ExerciseDB.
> Forvia ships none of it: your instance downloads it from upstream. Reusing it yourself,
> commercially or not, means clearing it with the rights holder — see [NOTICE.md](NOTICE.md).

> Want it reachable from your phone over the internet? You'll need an HTTPS domain. See
> **[docs/SELF_HOSTING.md](docs/SELF_HOSTING.md)**.

## How it works

```
┌─────────────┐        ┌──────────────────────────────┐
│  Your phone │──HTTPS─▶│  web  (nginx)                │
│  / laptop   │        │   ├─ serves the built app    │
└─────────────┘        │   └─ proxies /api ──────────┐│
                       └──────────────────────────────┘│
                                                        ▼
                                        ┌──────────────────────────┐
                                        │ core-api (forvia-core)   │
                                        │ api      (this repo)     │
                                        │   └─ PostgreSQL          │
                                        └──────────────────────────┘
```

- **frontend/** — React + Vite (React Router + Zustand), built to static files **inside Docker**
- **api/** — levels, social, boxes and classes: Node with no framework, storing in PostgreSQL (`api/db.js`)
- **[forvia-core](https://github.com/Nebula-Syst/forvia-core)** — accounts, sessions, data sync and base admin, in its own repository; it also runs the database
- **web/** — a multi-stage image that builds the frontend and serves it with nginx, proxying `/api` to the backend so it's all on **one origin**

## Your data

Lives in a PostgreSQL container, on a Docker volume, and can be queried with plain SQL. Uploaded photos
and the keys for sessions and notifications are in a second volume, `forvia-data`. **A backup needs
both**: see [how to make and restore one](docs/SELF_HOSTING.md#6-backups).

## Configuration

All via `.env` (see `.env.example`), shared by both repositories:

| Variable      | What it is                                           | Default                 |
|---------------|------------------------------------------------------|-------------------------|
| `ORIGIN`      | Full URL the app is served from                      | `http://localhost:8080` |
| `INTERNAL_SECRET` | Shared by the two services — **set your own**    | *(an insecure one)*     |
| `POSTGRES_PASSWORD` | Database password — set it before the first start | `forvia`             |
| `WEB_PORT`    | Host port for the web UI                             | `8080`                  |
| `SESSION_DAYS`| How long a sign-in lasts, in days                    | `90`                    |
| `ADMIN_UIDS`  | User ids that get the admin dashboard (comma-separated) | *(none)*             |
| `INVITE_ONLY` | Require an invite code to create an account          | *(off)*                 |
| `ALLOW_GUEST` | Offer "Continue without account" — set `0` to require an account | *(on)*      |
| `SMTP_HOST`…  | Mail server for password resets and email verification | *(none)*              |
| `AUDIT_LOG`   | Record sign-ins and admin actions — set `0` to record nothing | *(on)*        |
| `AUDIT_MAX`   | Events kept in the activity log; `0` for no limit    | `5000`                  |
| `AUDIT_DAYS`  | Days kept in the activity log; `0` to keep until `AUDIT_MAX` | `90`            |
| `AUDIT_IP`    | Record the caller's address: `off`, `net` (network only) or `full` | `off`     |
| `VAPID_SUBJECT` | Contact URL sent with push notifications           | your `ORIGIN`           |

Names and ports of the services are in
[the self-hosting guide](docs/SELF_HOSTING.md#5-fitting-it-into-an-existing-stack).

## Roadmap

Rough, community-driven — ideas and PRs welcome:

- [x] Automatic progression programs (linear, Greyskull LP, double progression) with stalls and deloads
- [x] Estimated 1RM per exercise
- [ ] Percentage / training-max programming (5/3/1-style) on top of the progression engine
- [x] More starter plans (upper/lower, full-body, 5×5)
- [x] Importers from FitNotes / Strong / Hevy (including the RPE they record), and body weight from Apple Health
- [x] Effort per set — RIR or RPE, whichever scale you think in
- [ ] Body measurements (waist, arms…) alongside weight
- [ ] Per-exercise notes & plate calculator

## Tech

React 19 + Vite (React Router, Zustand) · Node (no framework) · nginx · Docker Compose ·
exercise data from [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset)
(MIT metadata and instructions; media © Gym visual — see [License](#license)).
No cloud dependencies — everything builds inside Docker.

The training logic — progression rules, 1RM estimation, how a logged session is read back —
lives in pure functions under `frontend/src/lib/` with tests next to them: `npm test` in
`frontend/`. Vitest is a dev dependency; the app itself ships no runtime dependencies beyond
React, the router and Zustand.

## Community

- **[Discord](https://discord.gg/e62jY6fwVb)** — release announcements, self-hosting help and
  the back-and-forth that would be a slow issue thread. Quickest way to get an answer.
- **[Issues](https://github.com/Nebula-Syst/forvia/issues)** — bugs, questions, self-hosting
  help and ideas. There are no Discussions here, so it all lives in one tracker: label a question
  `question` and an idea `idea`, and it gets treated as one rather than as agreed-on work. Use
  an issue over the Discord for anything the next person should be able to find by searching.
- **Login trouble?** Most of it is an `ORIGIN` that doesn't match the address bar — check
  [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md) before opening an issue.
- **Pull requests** — [open one on GitHub](https://github.com/Nebula-Syst/forvia/pulls); see
  [CONTRIBUTING.md](CONTRIBUTING.md).

> **About this fork:** this repository is Nebula Systems' update of
> [openGym](https://gitlab.com/DuarteSantos8/opengym) by Duarte Santos. The part of it that's
> still genuinely openGym's own code (auth, sessions, account management, data sync, base admin,
> the exercise catalog) moved to its own service and repository,
> [forvia-core](https://github.com/Nebula-Syst/forvia-core), which stays AGPL-3.0 — everything
> else here, including this frontend, is Nebula Systems' own original work under its own license
> (see [NOTICE.md](NOTICE.md) for the exact split, and the one still-pending caveat). Issue and
> PR numbers in [CHANGELOG.md](CHANGELOG.md) predating this fork refer to the upstream tracker,
> not this one.

## Contributing

Issues and PRs welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Good first issues: more starter
plans, exercise-data languages, import from other trackers. **A ⭐ helps more people find it.**

Forvia is free to self-host and use for any noncommercial purpose — no subscription, no paid
tier, nothing held back for sponsors. If it replaced a paid tracker for you and you want to chip
in, there's a coffee button below (and a badge at the top) — a star, a bug report or a merge
request is worth just as much.

<!-- GitLab has no Sponsor button the way GitHub's FUNDING.yml gave one, so the link has to
     stand on its own here. .github/FUNDING.yml stays put for the day that account returns. -->

<a href="https://buymeacoffee.com/duartesantos" target="_blank">
  <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png"
       alt="Buy Me A Coffee"
       style="height: 60px !important;width: 217px !important;">
</a>

## License

**Forvia's own code** (this repository — the frontend and the `api/` backend) is licensed under
the **[PolyForm Noncommercial License 1.0.0](LICENSE)**: free to self-host, run, study, modify and
share for **any noncommercial purpose** — personal use, a gym's own private instance, a nonprofit,
research, and so on. Commercial use (running it as part of a paid product or service, or for a
for-profit business) needs a separate license from Nebula Systems — reach out via
[nebulasyst.com](https://nebulasyst.com) or an issue here. Unlike a copyleft license, PolyForm
doesn't require you to share source for your own modifications — it only restricts *commercial*
use, not modification or redistribution itself.

**The part of this project that's still genuinely [openGym](https://gitlab.com/DuarteSantos8/opengym)'s
own code** — auth, sessions, account management, data sync, the base admin panel, the exercise
catalog — lives in its own service and repository now,
**[forvia-core](https://github.com/Nebula-Syst/forvia-core)**, and stays under openGym's original
**AGPL v3.0**: free to self-host and modify, but a modified version run as a network service must
offer its own source under the same license. Nothing in *this* repository is openGym's own
original code any more — the icon set (the last piece that was) is now
[Tabler Icons](https://github.com/tabler/tabler-icons) (MIT) plus a handful of Forvia's own
gym-specific glyphs. See [NOTICE.md](NOTICE.md) for the exact attribution.

**Third-party content is not, and Forvia cannot sublicense it.** The exercise metadata and
instruction text originate from [ExerciseDB v1](https://exercisedb.dev/) and reach Forvia through
[hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) under the
**MIT** license. The exercise images and animations are third-party content covered by neither
that license nor Forvia's own, and their ownership is **currently unresolved** — the upstream
dataset attributes them to [Gym visual](https://gymvisual.com/) under a non-transferable
permission, while [ExerciseDB/AscendAPI](https://exercisedb.io/faq) claims to be their creator and
owner. A clarification has been requested. Forvia does not redistribute them (your instance
fetches them at first run) and does not relicense them. To reuse that media yourself, clear it
with the rights holder first.

Full third-party notices, including the body-diagram geometry: **[NOTICE.md](NOTICE.md)**.
