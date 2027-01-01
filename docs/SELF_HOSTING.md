# Self-hosting Forvia

Forvia runs as four containers from two repositories, plus a folder with the exercise media:

| Container | Repository | What it does |
|---|---|---|
| `db` | forvia-core | PostgreSQL: accounts, workouts, everything else |
| `core-api` | [forvia-core](https://github.com/Nebula-Syst/forvia-core) | accounts, sessions, data sync, base admin |
| `api` | this one | levels, social, boxes and classes |
| `web` | this one | nginx: serves the app and sends `/api` to the right service |

This guide takes you from nothing to using it on your phone over the internet.

## 1. Run it locally

Requirements: git and [Docker](https://docs.docker.com/get-docker/) with the Compose plugin. Both
repositories go side by side, and every command in this guide runs from the folder that holds them:

```bash
git clone https://github.com/Nebula-Syst/Forvia
git clone https://github.com/Nebula-Syst/forvia-core
cp Forvia/.env.example Forvia/.env
ln -s ../Forvia/.env forvia-core/.env      # one file for both: several values have to match
```

Set these two in `Forvia/.env`, each to its own long random string (`openssl rand -hex 32`). The
database keeps the password it is first started with, so do it now:

```bash
INTERNAL_SECRET=...
POSTGRES_PASSWORD=...
```

Then start forvia-core, which brings the database, and Forvia after it:

```bash
bash forvia-core/docker/dev/run.sh up -d --build
bash Forvia/docker/dev/run.sh up -d --build
```

- The images are built on your machine; you don't need Node.
- The first start downloads the exercise images and GIFs (~140 MB) once into `Forvia/media`.
- Open **http://localhost:8080** and create an account with an email and a password.

Check it's healthy:

```bash
curl http://localhost:8080/api/health      # {"ok":true,...}
```

Logs: `bash Forvia/docker/dev/run.sh logs -f`, and the same in `forvia-core`. To stop, `... down` in both,
Forvia first. Your data stays in two Docker volumes; `down -v` **deletes them**.

## 2. Why you want HTTPS

Signing in works over plain `http://`, but then your password and your session travel unencrypted.
Notifications and keeping the screen awake also need HTTPS, or `http://localhost`. To use Forvia from
your phone, give it an HTTPS hostname.

`ORIGIN` has to be exactly the address people type. With an `https://` one, the session cookie is only
sent over HTTPS, so signing in through `http://<your-LAN-ip>:8080` stops working.

## 3. Expose it over HTTPS on your own domain

Put Forvia behind something that terminates TLS for a hostname you control, then point it at
the `web` container. Pick whichever you already run:

### Option A — Cloudflare Tunnel (no open ports)

1. Create a tunnel and route `gym.example.com` → `http://<docker-host>:8080`.
2. Cloudflare gives you HTTPS automatically.

### Option B — Caddy (automatic Let's Encrypt)

```caddy
gym.example.com {
    reverse_proxy localhost:8080
}
```

### Option C — Traefik / nginx / Nginx Proxy Manager

Route `gym.example.com` (HTTPS) → `<docker-host>:8080`. Any reverse proxy works, as long as it also
passes WebSockets (`/ws`) through.

Then set your domain in `Forvia/.env` and recreate the containers:

```bash
# Forvia/.env
ORIGIN=https://gym.example.com
WEB_PORT=8080
```

```bash
bash forvia-core/docker/dev/run.sh up -d
bash Forvia/docker/dev/run.sh up -d
```

Visit `https://gym.example.com`, create your account, and add it to your home screen
(iOS: Share → Add to Home Screen · Android: ⋮ → Add to Home screen).

Sign-in attempts are limited per account and per address. If clients can reach your proxy with forged
`CF-Connecting-IP` or `X-Forwarded-For` headers, set `CLIENT_IP_HEADER` to the one header your proxy
always overwrites (see forvia-core's `.env.example`).

### Email (optional)

Password reset and email verification need an SMTP server: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`,
`SMTP_USER`, `SMTP_PASS` and `SMTP_FROM` in `.env`. Without one, an admin can set a new password for
someone from the dashboard.

## 4. Multiple users

Anyone who can reach the URL can create their own account — each gets isolated data. That's the
default: open signup, no admin.

If you'd rather control who gets in, three optional settings in `.env` turn that around:

```bash
ADMIN_UIDS=youruserid      # comma-separated; these users get the admin dashboard
INVITE_ONLY=1              # new profiles need an invite code
ALLOW_GUEST=0              # remove "Continue without account"
```

Register your own account first, then find your id and put it in `ADMIN_UIDS`:

```bash
bash forvia-core/docker/dev/run.sh exec db psql -U forvia -c "select data->>'id' as id, data->>'name' as name from kv_users"
```

Recreate both stacks as in section 3. You'll get an **Admin dashboard** link in Settings: who's training
right now, each user's workout history and body weight, the ability to disable an account (signed
out and locked out everywhere until you re-enable it), and — with `INVITE_ONLY=1` — generating and
revoking invite codes. Existing accounts keep working when you switch invite-only on. Admin access
is tied to your account and enforced server-side, so it needs no separate login.

### The activity log

The dashboard also keeps an **activity log**: sign-ins, sign-outs, failed attempts, refused
signups, and every admin action (disabling an account, creating or revoking an invite code). It
lives in the `audit_log` and `nebula_audit_log` tables in Postgres, one per service.

It is on by default and keeps the last 5,000 events or 90 days, whichever comes first
(`AUDIT_LOG=0` turns it off entirely; `AUDIT_MAX` and `AUDIT_DAYS` change the caps). **IP
addresses are not recorded** unless you set `AUDIT_IP=net` (network only, e.g. `203.0.113.0/24`)
or `AUDIT_IP=full`. The log never stores the browser's user-agent. (Each open session does keep it,
so that people can recognise their own devices in Settings.)

Two things worth expecting. **Guests never appear** — guest mode never talks to the server, so
there is nothing to log, exactly as there is nothing for the rest of the dashboard to show. And
**a disabled account goes quiet**: a disabled user is refused at the session check, so their only
entries are the failed sign-ins they keep making.

Clearing the log from the dashboard records the clear itself, and the event ids keep counting, so
a gap is always visible.

`INVITE_ONLY=1` and `ALLOW_GUEST=0` answer different questions and are usually set together.
Invite-only controls who may *create a profile*; it says nothing about the **Continue without
account** button, which never creates one. Guest mode keeps everything in that browser and never
talks to the server — there is no account, no sync and nothing for the admin dashboard to show —
so on an instance meant for a known set of people it is a door that leads nowhere useful. With
`ALLOW_GUEST=0` the button is gone, and anyone already using the app as a guest is returned to the
login screen on their next visit. Their data is not deleted: it stays in that browser and comes
back if you ever switch guests on again, or moves into a real profile if they create one on the
same device.

Prefer to keep the whole thing off the open internet? A VPN or an auth proxy (Authelia, Cloudflare
Access…) in front still works, and composes with the above.

## 5. Fitting it into an existing stack

The two compose files share a Docker network called `forvia`, where the services find each other by
name. If those names or ports are taken, move them in `.env`, without editing any config file:

```bash
WEB_PORT=8080              # host port — what you browse to
NGINX_PORT=80              # port the web container listens on, inside the container
BACKEND=api                # name of the API service
PORT=3000                  # port it listens on
CORE_BACKEND=core-api      # name of the forvia-core service
CORE_PORT=3000             # port it listens on
DB_HOST_PORT=5432          # host port of Postgres, on 127.0.0.1 only
CORE_HOST_PORT=3001        # host port of core-api, on 127.0.0.1 only
```

The web container renders its nginx config from these when it starts, so no rebuild is needed.

## 6. Backups

Your data is in **two** places and a backup needs both:

- the **database**: accounts, workouts, social, boxes;
- the **`forvia-data` volume**: uploaded photos, and the keys for sessions and notifications.

Both hold personal data. Keep the copies somewhere private, along with `Forvia/.env`.

### Make one

It can run while Forvia is in use:

```bash
bash forvia-core/docker/dev/run.sh exec -T db pg_dump -U forvia forvia > forvia-db.sql
docker run --rm -v forvia-data:/data:ro -v "$PWD":/backup alpine tar czf /backup/forvia-data.tar.gz -C /data .
tail -n 5 forvia-db.sql      # has to say "PostgreSQL database dump complete"
```

### Restore it

On the same machine or on a new one. On a new one, do section 1 first up to the `.env` files, using
your saved `.env`. **This replaces whatever the installation holds now.**

```bash
# Create everything without starting it, then only the database
bash Forvia/docker/dev/run.sh stop || true
bash forvia-core/docker/dev/run.sh stop
bash forvia-core/docker/dev/run.sh up --no-start --build
bash forvia-core/docker/dev/run.sh up -d --wait db

# Database
bash forvia-core/docker/dev/run.sh exec -T db dropdb -U forvia --force forvia
bash forvia-core/docker/dev/run.sh exec -T db createdb -U forvia forvia
bash forvia-core/docker/dev/run.sh exec -T db psql -q -U forvia -v ON_ERROR_STOP=1 --single-transaction forvia < forvia-db.sql

# Photos and keys
docker run --rm -v forvia-data:/data -v "$PWD":/backup alpine sh -c 'find /data -mindepth 1 -delete && tar xzf /backup/forvia-data.tar.gz -C /data'

# Start
bash forvia-core/docker/dev/run.sh up -d
bash Forvia/docker/dev/run.sh up -d --build
```

Try it once before you need it. Each person can also export their own data as JSON from Settings.

## 7. Notifications

Forvia can push two kinds of alert to your phone/desktop, even when the app isn't open:
rest-timer-over, and a reminder on days you have a workout planned but haven't logged one yet.
Turn it on per account in **Settings → Notifications** (requires being signed in and HTTPS — see
section 3).

No setup needed server-side, and nothing to configure per timezone: VAPID keys are generated on
first run and saved in the `forvia-data` volume, and each user's browser reports its own timezone
automatically when they turn the reminder on — it fires at their local time, and follows them if
they travel, regardless of what timezone the server itself runs in.

**Keep screen awake** (Settings → *During a workout*) has the same transport requirement: the
Wake Lock API is only available over HTTPS or on `http://localhost`, so on a plain-LAN-IP
instance the switch shows as unsupported. Nothing to configure server-side either way, and iOS
refuses the lock while the phone is in Low Power Mode.

Push services like a contact address for whoever runs the server, in case they ever need to reach
you about your pushes. Forvia sends your `ORIGIN` by default; set `VAPID_SUBJECT=mailto:you@example.com`
in `.env` if you would rather they had an inbox.

## 8. Updating

Make a backup first (section 6). Then update forvia-core before Forvia, which relies on it:

```bash
git -C forvia-core pull && bash forvia-core/docker/dev/run.sh up -d --build
git -C Forvia pull && bash Forvia/docker/dev/run.sh up -d --build
```

Your data and the downloaded media are untouched.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `core-api is not running on the 'forvia' network` | Start forvia-core first (section 1). |
| Signing in seems to work but returns to the login screen | `ORIGIN` is `https://…` and you are on `http://`. Use the HTTPS address. |
| "too many attempts" when signing in | Wait 15 minutes, or use the password reset email. |
| Forgot the password and there is no email | An admin can set a new one from the dashboard. |
| `password authentication failed for user "forvia"` in the logs | `POSTGRES_PASSWORD` changed after the first start. Put the old one back. |
| Levels, social or boxes fail but workouts sync | `INTERNAL_SECRET` differs between the two services, or `api` is down: check its logs. |
| Media didn't download | `bash Forvia/docker/dev/run.sh logs media`, or run `bash Forvia/scripts/fetch-media.sh`. |
| Port 8080 already used | Set `WEB_PORT=9090` in `.env` (and update `ORIGIN` for local testing). |
| No "Notifications" option in Settings | It needs a signed-in account and HTTPS (or `localhost`). |
| Day reminder fires at the wrong time | Toggle it off and on in Settings so it picks up your browser's timezone. |

### Selling Pro and AI credits (optional)

Off unless you set both of these in `.env`. Try it first with a Stripe account in test mode.

```bash
STRIPE_SECRET_KEY=sk_test_…
STRIPE_WEBHOOK_SECRET=whsec_…
```

In the Stripe dashboard:

1. **Webhook**: send `checkout.session.completed` and every `customer.subscription.*` event to
   `https://<your domain>/api/ai-credits/webhook`. Its signing secret is `STRIPE_WEBHOOK_SECRET`.
2. **Customer portal**: turn it on, allowing customers to update their card and to cancel **at the end
   of the billing period**. Don't allow switching plans: that skips the prestige discount.
3. **Failed payments**: retry for up to two weeks, then cancel the subscription. Forvia removes Pro 14
   days after the first failure in any case.

There are no products to create: prices are in `api/subscriptions.js` and `api/payments.js`. Nothing is
sold inside the Android app, because Google Play doesn't allow it.

### `VITE_IMG_BASE` / `VITE_GIF_BASE` are build-time, not run-time

Vite reads these two when the frontend is **compiled**, so setting them in `.env` has no effect on an
image that is already built. To redirect the media, do it in your reverse proxy.
