# Backend setup

## PostgreSQL and Render

The backend uses PostgreSQL. Set `DATABASE_URL` to the PostgreSQL connection URL supplied by your hosting provider. The first PostgreSQL deployment starts with an empty database; existing SQLite data is not migrated.

The `postinstall` script generates Prisma Client. `npm start` and `npm run dev` apply pending migrations with `prisma migrate deploy` before starting the API. On Render, set the service root directory to `backend`, use `npm install` as the build command, and `npm start` as the start command.

For integration tests, set `TEST_DATABASE_URL` to a separate disposable PostgreSQL database. The test setup runs `prisma db push --force-reset` against that database.

## Initial Super Admin

The first account is provisioned when the backend starts and the `User` table is empty. Configure these environment variables before starting the server:

- `BOOTSTRAP_ADMIN_NAME`
- `BOOTSTRAP_ADMIN_EMAIL`
- `BOOTSTRAP_ADMIN_PASSWORD` (at least 12 characters)

The bootstrap password is hashed with Node.js `scrypt` before it is stored. Do not commit real credentials. Once the first account exists, these variables are no longer used to create or change accounts. Super Admins can create Estimator accounts in **Settings → User Accounts**.

To apply pending migrations manually:

```sh
npm run db:deploy
```

Estimates created before account setup remain visible to Super Admins; new estimates are associated with their authenticated creator.

The application did not previously include authentication or a user model; this change adds one rather than creating a second parallel identity system. Run the isolated API integration suite with `npm test` from this directory.

## Email password reset

Password reset emails require all of these environment variables:

- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_SECURE` (`true` for implicit TLS, usually port 465; otherwise `false`)
- `SMTP_USER`
- `SMTP_PASSWORD`
- `SMTP_FROM` (the sender address accepted by the provider)
- `OTP_SECRET` (a private random secret used to HMAC OTPs before database storage)

Generate an OTP secret locally, for example:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Configure the SMTP settings and OTP secret through the process environment or a deployment secret manager. Do not put actual credentials in source control. If the email settings or OTP secret are missing, the reset endpoint returns `503` and does not claim that an email was sent.

OTP codes are six digits, expire in 10 minutes, are stored only as keyed digests, and allow at most five guesses per issued code. The request endpoint is limited to five requests per IP per 15 minutes; verification/reset endpoints are limited to ten requests per IP per 15 minutes. After reset, all sessions for the account are invalidated. Password reset changes only the password.

## Mimi help assistant

The Super Admin-only Mimi help endpoint uses Gemini. Set `GEMINI_API_KEY` in the backend process environment or deployment secret manager. Do not put this key in frontend/Vite environment variables or commit a real key. Mimi's verified feature guide is in `src/knowledge/estimate-builder-guide.md`; the backend selects a small set of relevant sections using the current in-memory conversation. It does not send application records or persist conversations. Mimi provides read-only guidance.

## Authentication and permissions

All application APIs except the health endpoint and `/api/auth` recovery/sign-in routes require a server-issued bearer session. Sessions expire after seven days and are stored by token digest. Roles are `SUPER_ADMIN`, `ESTIMATOR`, and `MEMBER`; clients cannot submit or change their role. Product, category, Sales Team, system settings, and account-management mutations require Super Admin. Estimators can create estimates and can edit only their own estimates during the first 12 hours after creation. The API also applies estimate ownership checks to reads and PDF generation. Members use employee activity workflows; Super Admin can access cross-employee activity records.

## Attach Products

Attach Products use the shared `Product` master with `productType` set to `ATTACH`, and their categories are managed independently through `AttachProductCategory`. Attach Product masters retain the same product image and technical-content fields as main products. Main products link to them through `ProductAttachment`; the referenced master is never edited by estimate changes.

The prior SQLite migration history is retained outside the active migration directory because its SQL is not compatible with PostgreSQL. The active PostgreSQL migration creates the current schema in a new database.

Quotation attachments are copied into `QuotationItemAttachment` snapshots. Only snapshots explicitly marked to charge separately and carrying a positive price create an Additional Item row. Unpriced or content-only attachments remain in the estimate snapshot without affecting subtotal or GST.
