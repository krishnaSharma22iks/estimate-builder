# Backend setup

## PostgreSQL and Render

The backend uses PostgreSQL. Set `DATABASE_URL` to the PostgreSQL connection URL supplied by your hosting provider. The first PostgreSQL deployment starts with an empty database; existing SQLite data is not migrated.

The `postinstall` script generates Prisma Client. `npm start` and `npm run dev` start the API without running migrations during application startup. Apply migrations separately with `npm run db:deploy` before releasing a schema change; on Render, use a pre-deploy step in the same region and prefer the database's internal URL. Set the service root directory to `backend`, use `npm install` as the build command, and `npm start` as the start command.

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

## Client management

Client management reuses `Customer` and its existing `Quotation` relationship. The additive migrations `20261209110000_add_client_management` and `20261209122000_add_client_machine_entries` add optional company/contact fields, estimate-level sales status, private external PDF metadata, and client-associated machine detail entries; they do not replace existing customer or quotation records. Apply them with `npm run db:deploy`.

Client machine entries retain master product/category IDs where selected, along with name and category snapshots; manual entries have no Product Master IDs and never create or modify master records. Machine categories and models in the client form are sourced from the existing Product Master category/product records.

The authenticated `/api/clients` routes support client listing and filters, client create/edit/profile, linking an existing quotation, estimate status updates, and external PDF uploads. Estimators see clients they created or that have their quotations; Super Admins can access all clients. Estimators can update status only on their own quotations or external estimates they uploaded. Members are denied by the existing estimator-or-admin role middleware.

External estimates are limited to PDF files up to 10 MB. Files are stored under the backend attachment directory and are not exposed as static assets; view/download requests stream them through the authenticated client-scoped `/api/clients/:id/external-estimates/:estimateId/file` route. Keep the attachment directory in the same private storage and backup scope as the database.

## Client assignments and follow-ups

The additive migration `20261209124500_add_client_assignments` adds assignment records, explicit selected-machine/estimate snapshots, multiple tasks, configurable reasons, employee progress reports, and administrative audit events without replacing existing client, machine, or quotation records. Apply it with `npm run db:deploy`; do not reset the production database.

Super Admin APIs are available under `/api/assignments`: `GET /` (dashboard and filters), `POST /` (create), `GET /:id`, `PUT /:id` (edit/reassign/cancel), `/employees`, `/clients`, `/clients/:clientId/options`, and `/reasons` (list/add/update). Members and Estimators use `GET /` for their own assignments, `GET /:id` for explicitly scoped details, `PATCH /:id/progress` for progress reports, and the scoped file routes `GET /:id/external-estimates/:estimateId/file` and `GET /:id/quotations/:quotationId/pdf`.

All assignment routes require authentication. Super Admin-only operations are enforced by backend role middleware. Employee queries always scope by the authenticated user ID; submitted employee IDs are used only by Super Admin operations. Assignment creation validates that each selected client machine, quotation line, and external estimate belongs to the selected client. Employee responses contain only the selected machine snapshots and selected files, not a full client profile or unrelated estimates. A quotation PDF is available to an employee only when every line item from that quotation is selected for the assignment. External PDFs are streamed from private storage after checking current assignment ownership and explicit estimate selection.

Reassignment changes the current assignee used for authorization, so the former employee immediately loses access. Employee progress and Super Admin changes/reassignments/cancellations are retained in assignment history. Only active Members and Estimators can be selected as assignees; purchase status remains separate from assignment progress.

## Employee activity and automatic clock-out

Super Admin employee activity reuses the existing attendance, daily work report, customer visit, and attachment records. The migration `20261208180000_add_attendance_location_and_clock_out_source` only adds optional attendance location coordinates/accuracy and a clock-out source; existing records are retained. Employee clock-in requires a one-time browser location capture and explicit confirmation. Location is stored only on that attendance record and is visible to the employee and Super Admin; the browser does not continuously track location.

The backend server starts an automatic clock-out worker after startup and checks active attendance sessions every minute. At 7:00 PM Asia/Kolkata, it atomically closes due sessions, records the 7:00 PM cutoff as the clock-out time, marks the source `AUTO`, and derives working duration from timestamps. Startup catch-up applies the same cutoff if the process was restarted after 7:00 PM. Repeated workers cannot close an already-closed record because the update is conditional on the session still being active.

This worker runs in the long-lived Node process started by `npm start`; it is not an external hosting-provider cron job. Keep the backend service running and configured to restart after failures. A platform that can stop the process indefinitely or does not restart it needs an always-on backend instance or a provider-managed scheduled invocation of the same idempotent close operation. If that deployment guarantee is unavailable, the exact 7:00 PM execution time cannot be guaranteed while the service is down, although the next startup will record the missed closure at the 7:00 PM cutoff.

## Attach Products

Attach Products use the shared `Product` master with `productType` set to `ATTACH`, and their categories are managed independently through `AttachProductCategory`. Attach Product masters retain the same product image and technical-content fields as main products. Main products link to them through `ProductAttachment`; the referenced master is never edited by estimate changes.

The prior SQLite migration history is retained outside the active migration directory because its SQL is not compatible with PostgreSQL. The active PostgreSQL migration creates the current schema in a new database.

Quotation attachments are copied into `QuotationItemAttachment` snapshots. Only snapshots explicitly marked to charge separately and carrying a positive price create an Additional Item row. Unpriced or content-only attachments remain in the estimate snapshot without affecting subtotal or GST.
