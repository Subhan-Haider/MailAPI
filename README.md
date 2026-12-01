# Mailhub - Self-Hosted SMTP Email API Platform

Mailhub is a lightweight, self-hosted email API gateway (similar to Resend or SendGrid) powered by **Nodemailer** and your own SMTP accounts (Gmail, Google Workspace, Outlook, or any custom SMTP server).

```
External Website / App ──(Bearer API Key)──▶ Mailhub Server ──(SMTP / TLS)──▶ Recipient Inbox
```

## Features

- **Multi-Account SMTP Management**: Connect Gmail, Google Workspace, Outlook, or custom SMTP servers from `.env` or directly in the dashboard.
- **AES-256-GCM Credential Encryption**: SMTP passwords and app passwords are encrypted at rest and never exposed to the frontend.
- **Applications & Scoped API Keys**: Register external websites, enforce daily sending limits, and issue SHA-256 hashed Bearer API keys (`mail:send`, `mail:read`, `templates:read`).
- **REST API v1**: Send HTML/plain-text emails, attachments, CC/BCC, reply-to, and dynamic templates.
- **Persistent Job Queue & Retries**: Schedule future emails (`scheduledAt`) and automatically retry transient SMTP failures with exponential backoff and atomic duplicate-send locking.
- **Idempotency Protection**: Prevent duplicate sends using the `Idempotency-Key` header or `idempotencyKey` field.
- **Email Templates**: Built-in starter templates (Verification, Password Reset, Welcome, Notification) plus custom template editor with live `{{variable}}` preview.
- **Authorized-Only Access**: Dashboard access is restricted to emails listed in `AUTHORIZED_EMAILS`.
- **Docker Ready**: Includes `Dockerfile` and `docker-compose.yml` with persistent SQLite storage.

---

## 1. Local Installation

### Prerequisites
- Node.js 20+
- npm

### Setup Steps

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and update the values:
   ```bash
   cp .env.example .env
   ```
   Generate strong secrets for `AUTH_SECRET` and `ENCRYPTION_KEY`:
   ```bash
   openssl rand -hex 32
   ```

3. **Run database migrations:**
   ```bash
   npx prisma migrate dev
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) and complete the one-time admin setup using an email listed in `AUTHORIZED_EMAILS`.

---

## 2. SMTP Configuration (Gmail / Outlook / Custom)

### Option A: Configure via `.env`
Set `SMTP_ENABLED="true"` and provide your credentials in `.env`:
```env
AUTHORIZED_EMAILS="setupg98@gmail.com"
SMTP_ENABLED="true"
SMTP_FROM="support@subhanh.com"
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_USER="your-email@gmail.com"
SMTP_PASSWORD="your-16-char-app-password"
SMTP_SECURE="false"
SMTP_REQUIRE_TLS="true"
```
> **Gmail Tip:** Enable 2-Step Verification on your Google Account and generate a 16-character **App Password** under Google Account → Security → App passwords.

### Option B: Configure in Dashboard
Navigate to **SMTP Accounts → Add SMTP Account**, choose a provider preset (Gmail, Google Workspace, Outlook, or Custom), enter your credentials, and click **Test Connection** or **Send Test**.

---

## 3. Sending Your First Email via REST API

1. Go to **Applications → New Application** and register your website.
2. Go to **API Keys → Create API Key**, select your application, and copy the generated `mk_live_...` key.
3. Call `POST /api/v1/emails/send` from your backend:

```javascript
const response = await fetch("http://localhost:3000/api/v1/emails/send", {
  method: "POST",
  headers: {
    "Authorization": "Bearer YOUR_API_KEY",
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    to: "user@example.com",
    subject: "Welcome!",
    html: "<h1>Welcome to our website!</h1>"
  })
});

const data = await response.json();
console.log(data);
```

### Template Email Example

```javascript
await fetch("http://localhost:3000/api/v1/emails/template", {
  method: "POST",
  headers: {
    "Authorization": "Bearer YOUR_API_KEY",
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    to: "user@example.com",
    templateSlug: "email-verification",
    variables: {
      name: "Alex",
      website_name: "MyApp",
      verification_code: "482910"
    }
  })
});
```

---

## 4. Docker Deployment

1. Create your `.env` file from `.env.example` (set `REQUIRE_HTTPS="true"` if behind a TLS reverse proxy like Caddy, Nginx, or Traefik).
2. Build and start the container:
   ```bash
   docker compose up -d --build
   ```
3. SQLite data is persisted in the `Mailhub_data` Docker volume at `/app/data/Mailhub.db`.

---

## 5. Switching to PostgreSQL (Optional)

To use PostgreSQL instead of SQLite:
1. Update `provider = "postgresql"` in `prisma/schema.prisma`.
2. Set `DATABASE_URL="postgresql://user:pass@host:5432/Mailhub"` in `.env`.
3. Run `npx prisma migrate dev` (or `prisma migrate deploy` in production).
