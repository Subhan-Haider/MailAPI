# Mailhub

Mailhub is a self-hosted gateway for email and Discord notifications. Give each application its own API key, route email through your SMTP accounts, and track delivery attempts from one dashboard.

[Getting started](#getting-started) · [First API request](#first-api-request) · [API examples](#quick-api-examples) · [Deployment](#production-database-and-redeploys) · [Backups](#backups-and-recovery)

## Dashboard preview

The overview shows SMTP health, daily email activity, and Discord deliveries. Both screenshots use sample data.

![Mailhub overview with a 14-day activity chart, SMTP account health, and Discord delivery counts](docs/screenshots/overview.png)

<details>
<summary>View the built-in API documentation</summary>

Choose JavaScript, cURL, Python, or PHP to see a request example. The endpoint list shows the permission each request needs.

![API documentation with Bearer authentication, a JavaScript send example, and endpoint permissions](docs/screenshots/docs.png)

</details>

## Features

- **Multi-SMTP Gateway & Auto-Switching**: Manage multiple SMTP accounts (Gmail, Google Workspace, Outlook/M365, or custom SMTP) with daily send limits, health status, and automatic failover.
- **Single & Batch Email API**: Send individual emails (`POST /api/v1/emails/send`) or batch up to 100 recipients with per-recipient template variables (`POST /api/v1/emails/batch`), attachments, and persistent background queue retries.
- **Discord Webhooks & Templates**: Manage Discord incoming webhooks, reusable message/embed templates, and send via `POST /api/v1/discord/send`.
- **Applications, API Keys & Security**: Per-application API keys, rate limiting, recipient blocklists, optional API CORS toggle, and database-backed production HTTPS enforcement in Settings.
- **Audit Logs & Export**: Filterable Email and Discord logs with full message/HTML inspection, **Clone / Resend**, and **CSV / JSON** export.
- **Notifications & External Alerts**: In-dashboard notification center (failed emails, failed Discord deliveries, SMTP quota warnings, and backup status) plus optional Discord/Email failure alerts.
- **Encrypted Backups**: Export and restore **AES-256-GCM** encrypted platform backups (settings, SMTP accounts, webhooks, apps, keys, templates, blocklists, and logs), plus **automated daily/weekly email backups**.

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack), React 19, TypeScript
- **Styling**: Tailwind CSS v4, Lucide Icons
- **Database**: Prisma ORM + SQLite (`prisma/dev.db`)
- **Email & Auth**: Nodemailer, `jose`, `zod`

## Getting Started

Use Node.js 22 or 24 and npm. Dashboard sign-in requires an account with the authentication service configured by `AUTH_API_URL`. Check that URL before signing in. The default is `https://storage.subhanh.com`.

1. **Install dependencies**

```bash
npm install
```

2. **Configure environment variables**

Copy `.env.example` to `.env` and set your secrets (`AUTHORIZED_EMAILS`, `AUTH_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET`, and optional default `SMTP_*` values):

```bash
cp .env.example .env  # PowerShell equivalent: Copy-Item .env.example .env
```

> **Note:** `DATABASE_URL`, `APP_URL`, and `AUTH_API_URL` are resolved automatically at runtime if omitted (`prisma/dev.db`, incoming request origin, and `https://storage.subhanh.com` respectively). For local migrations, set `DATABASE_URL="file:./dev.db"` in `.env` before the next step.

3. **Initialize the database**

```bash
npx prisma migrate deploy
```

4. **Run the development server**

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in.

## First API request

1. Open **SMTP Accounts** and add your sender.
2. In **Applications**, create an application and select its SMTP account.
3. In **API Keys**, create a key for that application. Store it in your backend environment as `MAILHUB_API_KEY`.
4. Check the configuration without sending an email.

```bash
curl -H "Authorization: Bearer $MAILHUB_API_KEY" http://localhost:3000/api/v1/status
```

Look for `success: true` and `smtp.configured: true`. The response also includes the application's daily usage and pending job count. If `smtp.configured` is false, check the application's sender selection before trying the [email examples](#quick-api-examples).

## Production database and redeploys

Mailhub stores SMTP accounts, applications, API keys, templates, settings, queue jobs, and logs in SQLite. Docker runs migrations against `/app/data/Mailhub.db` and requires a persistent mount at `/app/data`.

For an existing Compose installation, identify the volume before replacing the container:

```bash
docker inspect Mailhub --format '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{println .Name .Source}}{{end}}{{end}}'
docker volume ls --filter label=com.docker.compose.volume=Mailhub_data
```

If a previous redeploy showed an empty dashboard, the current container may point to a newer volume. Check the old deployment's volume or a backup before choosing which database to use. To reuse the original database, set `MAILHUB_DATA_VOLUME` in the production Compose environment to the exact existing volume name, such as `mail_mailhub_data` if that is what Docker reports. Preserve the production `ENCRYPTION_KEY` and `AUTH_SECRET` across deploys.

For a first installation, run `docker volume create mailhub-data` once and set `MAILHUB_DATA_VOLUME=mailhub-data`. Add `MAILHUB_INITIALIZE_DATABASE=true` to the service environment for the first start only, then remove it once the database is initialized. Compose treats the volume as external, so changing the checkout directory or Compose project name continues to use the selected volume. Apply updates with:

```bash
docker compose up -d --build
```

For a Dockerfile-only deployer, attach the same persistent volume or host directory at `/app/data` on every deployment. For Node.js without Docker, use an up-to-date Node.js 22 or Node.js 24 runtime. Set `DATABASE_URL` in the service or PM2 environment to an absolute SQLite file path outside the checkout, such as `file:C:/MailhubData/Mailhub.db` on Windows or `file:/var/lib/mailhub/Mailhub.db` on Linux. Keep the same database file and production secrets across reboots. Install and build the new release, then run `npm run db:deploy` with the service's environment before restarting it with `npm start` or PM2. Initialize a brand-new database by setting `MAILHUB_INITIALIZE_DATABASE=true` for that one migration command only. Production startup stops if the database is inside the checkout, missing, empty, or lacks the application or API key tables.

Stop the old backend and any other writers before applying pending SQLite migrations. If an older installation was created with `prisma db push` and Prisma reports an unbaselined database, keep the database and use the snapshot to verify the schema before baselining its migration history. Run production migrations with `npm run db:deploy`; the migration files include historical SQLite table rebuilds, which copy existing rows before replacing table structures.

`npm start` runs the database check before starting Next.js. If PM2 launches the standalone server directly, run `npm run db:check` in the release directory with the same production environment before restarting the process.

### Backups and recovery

- Mailhub takes a verified SQLite snapshot at production startup if today's snapshot is missing and checks again hourly. The snapshots are stored in the `backups` directory beside the database, such as `/app/data/backups` in Docker, and do not rely on SMTP.
- When migrations are pending, `npm run db:deploy` creates a separate snapshot before invoking Prisma. A snapshot failure stops the migration. Docker runs the same command before starting the application.
- To make an additional snapshot, run `npm run db:backup` with the production environment. SQLite snapshots contain application data and should be kept private. Keep an off-host copy of snapshots and the original production encryption key in separate protected storage. The existing encrypted dashboard exports and scheduled email backups also remain available.
- Restore into a new database file with `npm run db:restore -- /path/to/snapshot.sqlite /absolute/persistent/path/Recovered.db`. The command checks the snapshot and refuses to overwrite an existing file. After validating the recovered records, point the service's `DATABASE_URL` at the new file and keep the prior file for rollback. Compose defaults to `/app/data/Mailhub.db`; set `MAILHUB_DATABASE_URL=file:/app/data/Recovered.db` to switch it to a restored file within the same volume.

## Scripts

- `npm run dev` — Start the Next.js development server
- `npm run build` — Build for production
- `npm run start` — Start the production server
- `npm run lint` — Run ESLint

## Quick API Examples

### Send an Email

```bash
curl -X POST http://localhost:3000/api/v1/emails/send \
  -H "Authorization: Bearer $MAILHUB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "to": "recipient@example.com",
    "subject": "Hello from Mailhub",
    "html": "<h1>Welcome!</h1><p>Sent via Mailhub.</p>"
  }'
```

### Batch Email Sending (up to 100 recipients)

```bash
curl -X POST http://localhost:3000/api/v1/emails/batch \
  -H "Authorization: Bearer $MAILHUB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "templateId": "YOUR_TEMPLATE_ID",
    "recipients": [
      { "to": "alice@example.com", "variables": { "name": "Alice" } },
      { "to": "bob@example.com", "variables": { "name": "Bob" } }
    ]
  }'
```

### Internal Cron Trigger

If running in a serverless environment without a persistent background worker, trigger queue processing and scheduled backups via:

```bash
curl -X POST http://localhost:3000/api/internal/cron \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```
