# Security policy

Forvia is a self-hosted app: you run the server, you hold the data. This file says which versions get
fixes, how to report something privately, and what the app protects you from and what it doesn't.

It covers this repository and [forvia-core](https://github.com/Nebula-Syst/forvia-core), which holds
accounts, sessions and data sync.

## Supported versions

Only the **latest release** of each repository. Older ones are never patched: a fix ships in the next
release. See [how to update](docs/SELF_HOSTING.md#8-updating).

## Reporting a vulnerability

Use GitHub's private reporting, for either repository:
**<https://github.com/Nebula-Syst/Forvia/security/advisories/new>**. Only the maintainers can read it.

Please don't describe a vulnerability in a public issue or in the Discord if it can be used against
other people's instances. Anything else, such as a crash on your own server, is fine as an issue.

Useful in a report: the version or commit, what sits in front of the app, steps to reproduce, and what
an attacker gets out of it.

There is no guaranteed response time and no bounty. If a week goes by with no reply, comment on the
report: it is more likely a missed notification than a decision.

## In scope

- **The servers** (`api/server.js` and forvia-core's `server.js`): forging or replaying a session,
  getting past the password check or its limits, reading or writing another user's data, reaching
  `/api/admin/*` without being an admin, reaching `/internal/*` from outside, or creating an account
  without a valid code while `INVITE_ONLY=1`.
- **The frontend**: XSS, or anything that lets another site read or change a signed-in user's data.
- **The shipped deployment files**: a default that exposes something a self-hoster wouldn't expect.
- **The published images** `ghcr.io/nebula-syst/forvia-api`, `forvia-web` and `forvia-core`.

## Out of scope

- Anything that assumes access to the host, the database, the data volume or the Docker socket.
- Admins reading their users' workout history: that is what the dashboard is for.
- Sending a lot of requests to make it slow. One small request that causes unbounded work *is* in scope.
- Missing security headers (CSP, HSTS…). TLS and headers are the reverse proxy's job, but an attack they
  would have stopped is worth reporting.
- Instances served over plain `http://` outside `localhost`.
- Scanner output with no working exploit, and `npm audit` findings in build-time dependencies.
- Third-party content: the exercise images and GIFs, and where they are downloaded from.

## Security model

Read this before hosting Forvia for anyone other than yourself.

### What it does

- **Email and password.** Passwords are stored as scrypt hashes with a random salt each, and need 8
  characters or more. A reset link works once and for an hour, and using it ends every session.
- **Attempts are limited** to sign in, sign up, ask for a reset or confirm the current password. The
  limits are kept in memory, so a restart clears them.
- **Sessions are a signed cookie**, `HttpOnly` and `SameSite=Lax`, and `Secure` when `ORIGIN` starts with
  `https:`. Each one is also a record on the server: people can see their devices in Settings and end one
  or all of them. They last 90 days by default (`SESSION_DAYS`).
- **Each user's data is theirs.** Sync only ever reads and writes the session's own account.
- **Disabling an account takes effect at once**, on every device.
- **There is an activity log** of sign-ins, failed attempts and admin actions. Clearing it is recorded too.

### What it does not do

- **Nothing is encrypted at rest.** Whoever can read the database, the `forvia-data` volume or a backup
  can read everyone's data, and with the `secret` file in that volume can sign in as anyone. If you host
  Forvia for other people, they are trusting you.
- **Admins can read everything**: every user's history and body weight. They can also set someone's
  password. A fresh instance has no admin.
- **The two services trust each other completely.** `INTERNAL_SECRET` is all that protects `/internal/*`.
  Set your own, and don't publish those ports: nginx never forwards that path.
- **CSRF protection is `SameSite=Lax`.** There are no CSRF tokens.
- **Changing a password doesn't end the other sessions.** Use "Sign out everywhere" for that.
- **There is no second factor**, and an email address is not verified before the account works.
- **Disabling someone isn't a ban.** They can register again unless `INVITE_ONLY=1` is set.
- **It doesn't provide HTTPS.** Without a proxy that does, passwords travel in the clear.
- **Addresses come from headers** (`CF-Connecting-IP`, `X-Forwarded-For`, `X-Real-IP`), so they are as
  trustworthy as your proxy. Set `CLIENT_IP_HEADER` if clients could forge them.
- **Some endpoints answer without a session**, such as `/api/health`, which includes the number of users,
  `/api/config` and the sign-in ones.
- **Guest mode never reaches the server.** Its data lives unencrypted in that browser and is gone when the
  browser's storage is cleared.
