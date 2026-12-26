# BaseCamp

Requests and OD portal for SRM IST Tiruchirappalli. Next.js 16, Prisma ORM 8, Postgres 17.

## Run it

```sh
cp .env.example .env          # set POSTGRES_PASSWORD
docker compose up -d          # Postgres on 5435, Mailpit on 1025 (UI: http://127.0.0.1:8025)
npm install
npx prisma db migrate
npm run dev
```

Open `/setup` once to create the administrator. After that `/setup` sends you to sign in.

Development only: `npx tsx scripts/dev-seed.ts --i-know-this-is-dev` fills in a sample tree, roles, request types and two staff accounts. Create the `SRMTRICHY` institution in the app first. Never run it on a real deployment.

Tests run against `basecamp_test` from `.env.test`: `npm test`.

## How it fits together

- **Org tree** (`OrgUnit`): one tree for institution, faculty, school, department, programme, batch, section, club and office. Each unit stores its `path`, so "everything under X" is a prefix match.
- **Permissions**: keys like `core.roles.assign` are declared in `src/lib/permissions.ts`. The role editor builds its grid from that file. Adding a module means adding it there.
- **Roles are data.** A `RoleAssignment` is a person, a role and a unit, with optional dates. Someone with several roles picks one to act as, and only that role counts. Nobody can grant a permission they don't hold, or grant outside their own unit (`src/lib/grant.ts`).
- **Administrator**: sees and changes everything, is never part of an approval, and is audited like everyone else.
- **Requests**: request types form a tree. Each leaf has a route made of steps, each step being a role that must approve or is only notified. When a request is filed, the route is copied onto it. Each step goes to the nearest unit above the student that has someone in that role. If nobody holds the role, the request waits under "Needs routing" instead of being skipped.
- **Audit**: every change writes an `AuditLog` row in the same transaction. A database trigger refuses any update or delete of these rows.
- **Sign in**: SRM username plus password, or email plus password for staff without an SRM address. Registration and password resets use emailed one-time codes. Staff join through invite links.

- **Two apps, like Frappe.** BaseCamp (`/home`, requests, people, CGPA) is where work happens. Framework (`/framework`) holds users, invites, roles and permissions, org structure, request types, email, the audit log and settings. A narrow rail switches apps on desktop; on phones it's the grid button in the header. Framework only appears for people with at least one of its permissions.
- **Mail queue**: `sendMail` writes a `MailJob` row (inside the caller's transaction where there is one). A worker started from `src/instrumentation.ts` sends due jobs every 5 seconds, retries with backoff and gives up after 6 tries. SMTP comes from Framework → Email, then `SMTP_URL`, then the console.
- **Attachments**: stored under `UPLOAD_DIR`, checked by content (PDF, PNG, JPEG, WebP), 5 MB each, 10 per request. Served only through `/files/<id>` to people who can see the request. Each request type sets how long files stay: some days after a rejection or withdrawal (default 3), and some days after approval, counted from the last OD day for types with dates (default 7; empty keeps them for good). An hourly sweep also removes any file left on disk by a save that failed.
- **OD letter**: `/requests/<n>/letter` builds a PDF for an approved request whose type needs dates. Its QR code links back to the request, which is the check.
- **Two-factor**: authenticator-app codes (TOTP) with 8 one-time recovery codes. Each code works once: the last 30-second step used is stored and older or equal ones are refused. Secrets are encrypted with `AUTH_SECRET`. Password reset doesn't skip it. An admin with people.manage can turn it off for someone.
- **CGPA and profiles**: Mentors (or anyone with people.cgpa) open entry windows; students enter their CGPA with a screenshot during a window; a verified CGPA is locked. Anyone with people.view sees the basic card (OD days); people.profile adds CGPA, achievements and every request.
- **Clubs and student bodies**: units of kind Club or Student body. A student holding a role on one (for example "Student body member") can act for it; requests filed that way start from the club, so its Club coordinator and the Campus life coordinator above it are the approvers.
- **Roles on and off**: Framework → Security switches a whole role off. Holders keep it but it grants nothing, and steps waiting on it go to "Needs routing".
- **Batches** are named by graduating year: "Batch of 2028", joined 2024.
- **Audit log** filters by time window, person, event, document type and document (a request code such as BC-000002, or any id).
- **Administrator home** is an overview: people, pending and stuck requests, requests in the last 30 days, roles and their holders, two-factor use, mail and the latest activity.
- **Lost pages**: unknown addresses get a 404 page, and pages your acting role can't open get a "this part isn't open to you" page. Both are logged in the audit (`access.denied`).

## Deploy

One host with Docker. Copy `.env.example` to `.env` beside `docker-compose.prod.yml` and fill it in (`POSTGRES_PASSWORD`, `AUTH_SECRET`, `APP_URL`, and `BIND`, the address your front proxy reaches).

```sh
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d db
docker compose -f docker-compose.prod.yml run --rm tools npx prisma db migrate
docker compose -f docker-compose.prod.yml up -d app
```

### Campus structure and staff

`scripts/import-campus.ts` builds SRMTRICHY, its faculties, schools and departments, B.Tech programmes with four batches each, the roles from the templates, starter request types, the administrator, and a staff account for everyone in a copy of the campus website's faculty data. Website heads of department also get HOD over their department. The data folder holds real names and emails: it never goes in git.

```sh
docker compose -f docker-compose.prod.yml run --rm -v /path/to/site:/site:ro \
  -e CAMPUS_PASSWORD=... -e ADMIN_EMAIL=... tools npx tsx scripts/import-campus.ts /site
```

Safe to run again. Every account it creates starts with `CAMPUS_PASSWORD`.

## Settings in `.env`

`DATABASE_URL`, `APP_URL` (used in emails and the OD letter's QR code), `AUTH_SECRET` (encrypts two-factor secrets and the saved SMTP password; keep it fixed. If it changes, two-factor users can only get in with a recovery code or an admin turning their two-factor off, and the SMTP password must be saved again), `UPLOAD_DIR`, and optionally `SMTP_URL`.

## Not built yet

Events and payments.

`package.json` overrides `tar` to 8.x: Prisma's deploy tooling pulls in `node-pre-gyp`, which still asks for `tar@7`, and every 7.x has open advisories. Drop the override once `node-pre-gyp` moves to 8.
