# REMS — Real Estate Management System

**Status:** Completed and maintained — this is the current version of the project.

An implementation of the **System Vision Document** and the **use case document** for a small
real-estate office that sells apartments, and that until now kept everything on paper.

---

**Live demo:** [rems-v2-umber.vercel.app](https://rems-v2-umber.vercel.app/) — the seeded demo database, with the four demo accounts listed in section 3.

## Screenshots

The pages below are from the running demo site, not mockups.

![Home page](screenshot-home.png)

![Search results](screenshot-search.png)

![Admin dashboard](screenshot-admin.png)

![The demo in motion](rems-demo.gif)

## Architecture

![Architecture](architecture.svg)

Three layers in one repository. The browser is a React single-page app, and every call goes over HTTPS as JSON with the JWT in the `Authorization` header. The API is one Express application, and the same app runs locally and as a Vercel serverless function through `api/index.js`. Behind it, `server/db.js` is the only code that touches the database: MySQL in production, an embedded SQLite file for the local demo, the same schema in both.

Authentication and authorization live in the API — bcrypt hashes, a JWT issued at login, and `authRequired` with `requireRole(...)` on every staff route. The reasoning behind each decision, the alternative that was rejected, and the list of things that are only a design consideration are in [docs/TECHNICAL_DECISIONS.md](docs/TECHNICAL_DECISIONS.md).

## Case study

**Problem.** A small real-estate office sold apartments while keeping every record on paper: client files, a property register and receipts. The interview section of the system-vision document names the damage: paperwork every day, data that is duplicated or lost, no quick way to see whether a client had dealt with the office before, forgotten installment dates, lost receipts, and clients travelling to a property just to look at it.

**Technical constraints.** The project was a university software-engineering deliverable that had to follow its own design documents: a fixed set of seven use cases, a role-permission matrix, a MySQL schema and a set of non-functional requirements. It also had to be demonstrable by anyone, on any machine, with no database server and no paid hosting. The team had one term, and the code was written against a document that was already frozen.

**Important decisions.**
- *MySQL with an SQLite fallback.* Production follows the design document; the local demo runs on an embedded SQLite file with the same schema, so a reviewer clones and runs it in one command. Rejected: a JSON file store (no SQL to show and no schema to defend) and requiring a local MySQL install (nobody would run it).
- *A JSON API and one React app for all three roles.* The roles share many screens, so one app with role-guarded routes keeps the interface consistent and leaves the API usable by a future mobile client. Rejected: server-rendered pages (harder to keep one visual language across 26 screens) and three separate apps (three times the code).
- *A single Express app wrapped for Vercel.* `api/index.js` wraps the same app as a serverless function, so the demo costs nothing and the code is identical to the local one. Rejected: a separate server and client deployment, which would have added CORS and a second build to explain.
- *One visual language, two languages.* Arabic and English share one layout, with right-to-left handled by the same components. Rejected: separate Arabic screens.

**Implementation.** 149 files. The API lives in `server/app.js` (routes, auth, uploads, reports) with `features.js`, `staff.js` and `excel.js`; the front end is 26 screen components grouped by role over a shared component set; the data layer is `server/db.js` over MySQL or SQLite. Authentication is bcrypt with JWT, uploads go through multer, and Excel import and export use exceljs.

**Actual results.** On the running demo with its seeded sample data: 11 available listings out of 18 properties, 6 users, 1 pending and 1 approved transaction, and EGP 720,000 of approved sales, shown on the admin dashboard with a transactions-by-status chart and a monthly activity chart. Two test scripts run against the API: an end-to-end flow (17 KB) and a chatbot test.

**Lessons learned.** The document-first order was the hard part: every feature had to be traceable to a section of the paper, and the parts that were not built had to be named rather than quietly dropped. Building the SQLite path first would have saved time, because the MySQL path was written against a server that was not always running. And the demo data mattered more than expected: an empty database makes a working system look broken.


## Table of contents

1. [What this is and the problem it solves](#1-what-this-is-and-the-problem-it-solves)
2. [Who uses it](#2-who-uses-it)
3. [How to run it](#3-how-to-run-it)
4. [Architecture](#4-architecture)
5. [Folder structure](#5-folder-structure)
6. [The code, module by module](#6-the-code-module-by-module)
7. [How a request travels](#7-how-a-request-travels)
8. [The project against the paper](#8-the-project-against-the-paper)
9. [The data model](#9-the-data-model)
10. [Tests, backups and security](#10-tests-backups-and-security)
11. [What is deliberately not built](#11-what-is-deliberately-not-built)

---

## 1. What this is and the problem it solves

The office in the System Vision sells apartments and records everything by hand: the clients in
paper files, the properties in a register, the payments on receipts. The interview section of the
document names the damage that follows: a huge amount of paperwork every day, data that is
duplicated or lost, a long time spent checking whether a client dealt with the office before and what
he already paid, clients who forget an installment date or lose the receipt, and a client who has to
travel to the property to see what it looks like.

This system replaces those paper files with one shared record:

- **Properties** are stored with photos, videos and a live status, and a client can search and
 filter them and see them before travelling anywhere.
- **Requests** move through named stages (client asks → agent accepts → admin decides) so the client
 always knows where his purchase stands instead of calling the office.
- **Money** is recorded once: the approval of a purchase creates the installment plan, every payment
 gets a receipt that stays available to the client, and a reminder goes out before each due date.
- **Client history** is one screen: what he asked for, what he bought, what he paid, what he still
 owes, and a warning when a new record looks like an old one.
- **The office keeps control**: the admin approves the listings the agents publish, approves the
 visits and the transactions, reads the reports and keeps backups.

The document also asks that the system be simple to learn, work on a phone, and stay fast. The
implementation keeps one visual language on every screen (same header, same buttons, same table
style), works in Arabic (right to left) and English, and answers the common searches from a single
query.

## 2. Who uses it

Three roles, exactly as in the document's stakeholder section:

| Role | Inside the office? | What he does here |
|------|--------------------|-------------------|
| **Client** | external | searches, looks at photos and videos, books a visit, asks the agent, sends a purchase request, follows it, reads his contract, sees his installments and receipts, rates the office |
| **Real-estate agent** | internal | adds and edits properties with photos and videos, changes their status, answers the clients, accepts or declines their requests, arranges visits, keeps client records up to date, follows the installments |
| **Admin** | internal | creates the accounts and gives the roles, approves the listings and the visits, approves or rejects the transactions, prepares the contract information, records the payments, reads the reports, keeps the backups, reads the activity log |

A visitor can sign up from the site, but a sign-up always creates a **client**. The staff accounts
are created by the admin from the *Clients → Add client* screen (or *Users* to change a role), which
is what the document means by "the admin creates the accounts and gives the permissions".

## 3. How to run it

Requires **Node.js 22 or newer** (the database driver is built into Node from 22).

```bash
npm install
npm run seed # creates the demo database and fills it with sample data
npm run build # builds the React front end once
npm start # http://localhost:3001
```

Open **http://localhost:3001**.

### Demo accounts (seeded by `npm run seed`)

| Role | Email | Password |
|------|-------|----------|
| **Admin** | `admin@rems.app` | `Admin@123` |
| **Agent** | `mona@rems.app` | `Agent@123` |
| **Agent** (second) | `khaled@rems.app` | `Agent@123` |
| **Client** | `ahmed@example.com` | `Client@123` |

`npm run seed` prints these four lines again at the end, so they are easy to recover. Re-running it
wipes the demo data and rebuilds it (`db/rems.sqlite` is deleted and recreated), which is the way to
get back to a clean demo after experimenting.

### Other ways to start it

- `PORT=8080 npm start` — another port.
- `MYSQL_URL=mysql://user:pass@host:3306/rems npm start` — use MySQL instead of the local file; the
 SQL is written to work on both engines and both schemas are in `db/`.
- `npm test` — the end-to-end test (needs a server on `http://localhost:3001/api`, see section 10).

---

## 4. Architecture

Three layers, one repository. The browser never talks to the database; everything goes through the
JSON API.

```
┌──────────────────────────────────────────────────────────────────────┐
│ BROWSER (client/) │
│ React 18 single-page app, built by Vite │
│ │
│ pages/ one component per screen, grouped by role │
│ components/ the shared pieces (tables, modals, cards, chat) │
│ services/ every call to the API lives here │
│ context/ who is signed in (AuthContext), language + toasts │
│ i18n/ Arabic and English strings, one object each │
└───────────────────────────────┬──────────────────────────────────────┘
 │ fetch("/api/...") + Authorization: Bearer 
┌───────────────────────────────▼──────────────────────────────────────┐
│ API (server/, Express 4) │
│ │
│ app.js auth, properties, requests, transactions, money, │
│ reports, users, logs, uploads │
│ features.js visits, notifications, receipts │
│ staff.js client records, listing review, contracts, feedback, │
│ recommendations, backups, reminders │
│ excel.js Excel import of properties, Excel report export │
│ db.js one small query layer over SQLite or MySQL │
└───────────────────────────────┬──────────────────────────────────────┘
 │ SQL (all / get / run)
┌───────────────────────────────▼──────────────────────────────────────┐
│ DATABASE (db/) │
│ schema.sqlite.sql → db/rems.sqlite (default, zero install) │
│ schema.mysql.sql → MySQL (set MYSQL_URL) │
└──────────────────────────────────────────────────────────────────────┘
```

Why these choices:

- **One repository, two processes.** `npm start` serves the built React app and the API from the same
 Express server, so there is no CORS setup and no second deployment. `api/index.js` wraps the same
 Express app as a serverless function for Vercel, so the same code can be hosted.
- **A small query layer instead of an ORM.** `server/db.js` exposes four functions (`all`, `get`,
 `run`, `exec`) and picks the driver from the environment: `node:sqlite` when `MYSQL_URL` is absent,
 `mysql2` when it is present. Every query is written once, in plain SQL that both engines accept.
 That is what makes "runs on a laptop with no database installed" and "runs on MySQL" the same code.
- **A JSON API, not server-rendered pages.** The three roles share many screens; one React app with
 role-guarded routes keeps the UI consistent and lets the same API serve a future mobile client.
- **The front end is split per role.** Pages are lazy-loaded (`React.lazy` in `client/src/App.jsx`), so
 a client never downloads the admin bundle.

### Main libraries

| Library | Used for |
|---------|----------|
| React 18 + react-router-dom | the interface and the routing |
| Vite | building and serving the front end |
| Express 4 | the HTTP API |
| jsonwebtoken | the signed session token |
| bcryptjs | hashing the passwords |
| multer | receiving the photo and video uploads |
| exceljs | the Excel import and the Excel report |
| node:sqlite (built into Node 22) | the local database |
| mysql2 | the same database in MySQL |

No UI kit and no chart library: the icons (`components/ui/Icon.jsx`), the charts
(`components/ui/Charts.jsx`, plain SVG) and the styles are part of the project, so nothing extra is
downloaded at runtime.

## 5. Folder structure

```
.
├── api/index.js serverless entry for Vercel: wraps server/app.js
├── vercel.json routes /api/* to that function
├── server/
│ ├── index.js starts the server locally (migrate → app.listen)
│ ├── app.js the main API: auth, properties, requests, transactions,
│ │ money, reports, users, logs, uploads, static files
│ ├── features.js visits, notifications, receipts (installed by app.js)
│ ├── staff.js client records, listing review, contracts, feedback,
│ │ recommendations, backups, reminders (installed by app.js)
│ ├── excel.js Excel import of properties, Excel export of reports
│ ├── db.js driver switch + the four query functions + migrate()
│ ├── seed.js demo data
│ └── uploads/ photos and videos written by multer (not in git)
├── db/
│ ├── schema.sqlite.sql tables for the local database
│ ├── schema.mysql.sql the same tables for MySQL
│ ├── schema.extras.*.sql visits + notifications (additive)
│ └── rems.sqlite the local database file (not in git)
├── client/
│ ├── index.html the single page
│ ├── public/ logo, hero image, 36 property photos (seed media)
│ └── src/
│ ├── main.jsx mounts the app, wraps it in the providers
│ ├── App.jsx every route, guarded by role
│ ├── layouts/ PublicLayout (top bar) and DashboardLayout (side bar)
│ ├── pages/ public/, client/, agent/, admin/, staff/, shared/
│ ├── components/ PropertyCard, SearchBar, Gallery, ChatWidget, NotifBell,
│ │ ui/ (Field, Display, Modal, Icon, Charts)
│ ├── services/ http.js (fetch + token) and index.js (one object per area)
│ ├── context/ AuthContext (session), UIContext (language, toasts, formatting)
│ ├── i18n/ ar.js and en.js — the same keys in both languages
│ ├── chatbot/ knowledge.js — the answers of the assistant
│ ├── styles/ tokens.css, base.css, layout.css, components.css, index.css
│ ├── hooks/useAsync.js loading/error/data for every screen
│ └── utils/ format.js, validators.js, notify.js
├── docs/USER_GUIDE.md the short guide per role and per use case
└── test-e2e.js end-to-end test of the seven use cases
```

## 6. The code, module by module

### 6.1 The API

**`server/app.js`** is the heart of the back end and holds the shared machinery every other module
uses:

- `sign()` and `authRequired` — the session is a JWT signed with `JWT_SECRET`. `authRequired` verifies
 it **and re-reads the account on every request**, so disabling a user or changing his role takes
 effect at once instead of waiting for the token to expire.
- `optionalAuth` — the same check, but it never blocks; public listings use it to let staff see their
 own listings that are still waiting for approval.
- `requireRole('agent', 'admin')` — the role gate. Every protected route names the roles it accepts.
- `audit()` — writes one row into `audit_logs` for the actions that matter (create, update, approve,
 payment, backup, role change).
- `validatePropertyInput()` — one place for the property rules (title length, known type, price > 0,
 rooms and area as whole numbers), so the API and the Excel import agree.
- `pageParams()` — the pagination used by every list endpoint.

Then the endpoints, grouped as the document groups them:

| Group | Endpoints | What it does |
|-------|-----------|--------------|
| Auth | `POST /api/auth/register`, `/login`, `/logout`, `GET/PATCH /api/auth/me`, `POST /api/auth/password` | sign up (client only), sign in with a throttle of 10 failed tries per 15 minutes, own profile (including the search preferences used by the recommendations), password change |
| Properties | `GET /api/properties`, `GET /api/properties/:id`, `POST`, `PUT /:id`, `PATCH /:id/status`, `DELETE /:id` | UC1 search with filters and sorting, UC3 create, UC4 edit and status change, delete (refused once the property has requests) |
| Media | `POST /api/properties/:id/images`, `/videos`, `DELETE .../images/:id`, `DELETE .../videos/:id`, `PATCH .../images/:id/cover` | the photos and the videos of a property; the file is checked by its magic bytes, not by its name |
| Requests | `POST /api/purchase-requests`, `GET`, `PATCH /:id` | UC2 send a request (refused if the property is not available or the client already has an open one), the agent accepts or declines |
| Favorites | `GET/PUT/DELETE /api/favorites` | what the client liked — also an input for the recommendations |
| Inquiries | `POST /api/inquiries`, `GET`, `PATCH /:id` | UC5 the client's questions, including the ones handed over by the chat assistant |
| Transactions | `GET /api/transactions`, `GET /:id`, `PATCH /:id/decision` | UC6 the admin's approval; approval marks the property sold and creates the contract and the four installments |
| Money | `GET /api/installments`, `POST /api/payments` | the schedule, and recording a payment (receipt number, notification to the client) |
| Reports | `GET /api/reports/properties`, `/clients`, `/payments`, `GET /api/reports/export.xlsx` | UC7 |
| Users | `GET /api/users`, `PATCH /api/users/:id` | the admin's account list, role change, enable/disable |
| Logs | `GET /api/audit-logs` | who did what |
| Health | `GET /api/health` | tells the login screen whether it is the demo database (to show the demo accounts) |

**`server/features.js`** adds three things the document implies but the seven use cases do not name:
visit booking (client asks, admin approves, agent marks it attended), the notification table with the
installment reminders (generated when the user opens the site: 7 days before the due date and when
overdue), and the payment receipt (`GET /api/payments/:id/receipt`).

**`server/staff.js`** is the module written for the parts of the document that the use case table does
not cover:

- client records — `GET /api/clients`, `GET /api/clients/:id` (the whole history), `PATCH
 /api/clients/:id`, `GET /api/clients/duplicates` (the duplicate warning), and `POST /api/users` so
 the admin can create an account with a role;
- listing review — `GET /api/property-reviews`, `PATCH /api/property-reviews/:id`, the admin's
 approval of what the agents publish;
- contract information — `GET /api/contracts/by-transaction/:id` (built from the purchase data) and
 `PATCH /api/contracts/:id` (the admin edits the terms and the date);
- feedback — `POST /api/feedback`, `GET /api/feedback`, `GET /api/feedback/mine`;
- recommendations — `GET /api/recommendations`, the scoring described in section 8;
- backups — `GET /api/backup` (a JSON dump of the 15 tables) and `POST /api/restore`;
- reminders — `GET /api/reminders`, the installments due within 7 days or overdue, with the client's
 phone so the office can message him.

It also owns `migrate()`, which adds the columns introduced later (`review_status` on a property, the
search preferences on a user, `contract_no` on a contract) to a database that already exists, so an
older `rems.sqlite` keeps working after an update.

**`server/excel.js`** reads an `.xlsx` of properties (with a dry run first: the agent sees every error
row before anything is saved) and writes the admin's report as an `.xlsx` with Arabic headers.

**`server/db.js`** is deliberately small: it picks the driver, exposes `all/get/run/exec`, and
`migrate()` runs the schema file of the active engine. Because the same SQL runs on both engines,
`DATE` values come back as strings on SQLite and as `Date` objects on MySQL; the modules normalise
them with `String(v).slice(0, 10)` where they format a date.

### 6.2 The front end

**`client/src/App.jsx`** declares every route and who may open it: public routes inside
`PublicLayout` (home, search, property, login, register), the client routes behind
`ProtectedRoute roles={['client']}`, and the agent and admin areas behind `DashboardLayout` with their
own side bar. A route that is not allowed redirects instead of rendering.

**`client/src/services/`** is the only place that speaks HTTP. `http.js` holds the token in
`localStorage`, adds the `Authorization` header, turns a failed response into an `ApiError` carrying
the server's code (so a screen can show `err_EMAIL_TAKEN` in the right language), and downloads
protected files. `index.js` groups the calls per area — `propertyApi`, `requestApi`, `transactionApi`,
`clientApi`, `reviewApi`, `contractApi`, `feedbackApi`, `insightApi`, … — so a page never writes a URL.

**`client/src/context/`** has two providers: `AuthContext` (the signed-in user, the favourites, sign
in and sign out, and a listener that signs the user out when the API answers 401) and `UIContext`
(the language, the direction `rtl`/`ltr`, the toasts, and the formatters `fmtEGP`, `fmtNum`,
`errMsg`).

**`client/src/i18n/`** holds `ar.js` and `en.js` with the same keys. The interface language is a
choice stored in the browser, and `document.documentElement.dir` follows it, so the whole layout
mirrors for Arabic without a second stylesheet.

**`client/src/pages/`** — one file per screen, grouped by role:

| Folder | Screens |
|--------|---------|
| `public/` | `Home` (hero, search bar, featured, suggestions), `Search` (filters, sorting, paging), `PropertyDetails` (gallery, video, agent card, book a visit, ask, request to buy), `Auth` (login and register) |
| `client/` | `MyRequests` (the request and its stage, the contract link, the rating), `MyInstallments`, `Favorites`, `Profile` (own data, password, search preferences) |
| `agent/` | `Dashboard`, `Properties` (list with the review state and the status selector), `PropertyForm` (details, photos, videos, the pending-review notice, the duplicate warning), `Requests`, `Inquiries` |
| `admin/` | `Dashboard` (counts, charts, the pending transactions, the reminders, the backup panel), `Transactions`, `TransactionDetail`, `Reviews` (listing approvals), `Reports`, `Users`, `Activity`, `Payments` |
| `staff/` | `Clients` (the shared client records screen for agent and admin, with the record modal and the duplicate warning) |
| `shared/` | `Contract`, `Receipt`, `Visits`, `Notifications` |

**`client/src/components/`** holds the reusable pieces: `PropertyCard` (one property in a grid),
`SearchBar`, `Gallery`, `ChatWidget` (the assistant with the hand-off to an agent), `NotifBell`,
`ImportModal`, and `ui/` — `Field.jsx` (label + control + error, so every form field looks and
behaves the same), `Display.jsx` (`PageHeader`, `DataTable` that stacks on a phone, `StatCard`,
`Pagination`, `StatusBadge`, `AsyncBoundary` that handles loading → error → empty → data),
`Modal.jsx` (`Modal` and `ConfirmDialog` with the focus trap), `Icon.jsx` (the whole icon set, drawn
inline) and `Charts.jsx` (the bar and donut charts in plain SVG).

**`client/src/hooks/useAsync.js`** is the reason the screens are short: `useAsync(loader, deps)` gives
`{data, loading, error, reload}`, `useBusy` stops a double submit, `useDebounced` waits before firing
a search. Every list screen is then: call the service, pass the state to `AsyncBoundary`, render a
table.

**`client/src/styles/`** — `tokens.css` (the navy and gold palette, one radius scale, one spacing
scale), `base.css` (typography, the Cairo font, focus rings), `layout.css` (top bar, side bar, grids),
`components.css` (cards, tables, modals, the contract sheet, print rules).

## 7. How a request travels

### 7.1 A client asks to buy an apartment

```
Client presses "Request to buy" (client/src/pages/public/PropertyDetails.jsx)
 │
 ▼
requestApi.create({ propertyId, note }) client/src/services/index.js
 │ POST /api/purchase-requests
 ▼
authRequired → requireRole('client') server/app.js
 │ is the property available? does an open request already exist?
 ▼
db.run("INSERT INTO purchase_requests ...") server/db.js → db/rems.sqlite
 │
 ▼
audit(user, 'request', 'purchase_request') + notification for the agent
 │
 ▼
201 { id, state: 'pending' } → React shows the toast and reloads "My Requests"
```

The agent then opens *Received Requests*, presses **Accept**, and `PATCH /api/purchase-requests/:id`
creates the row in `transactions` and reserves the property. The admin opens *Transactions*, presses
**Approve**, and `PATCH /api/transactions/:id/decision` marks the property *sold*, inserts the
`contracts` row and the four `installments`, and writes the audit line. The client sees the new stage
in *My Requests* and the plan in *Payments*, and every payment the admin records produces a receipt
at `/receipts/:id`.

### 7.2 An agent adds a listing and the admin approves it

```
Agent fills PropertyForm (client/src/pages/agent/PropertyForm.jsx)
 │ POST /api/properties → row with review_status = 'pending'
 │ POST /api/properties/:id/images (one call per photo, multer)
 │ POST /api/properties/:id/videos
 ▼
Admin → Listing approvals (client/src/pages/admin/Reviews.jsx)
 │ PATCH /api/property-reviews/:id { decision: 'approved' | 'rejected', note }
 ▼
properties.review_status = 'approved' + notification to the agent
 │
 ▼
GET /api/properties now returns it to the public (the query filters
review_status = 'approved' unless the caller is staff)
```

### 7.3 Reading a screen

Every screen follows the same three steps: `useAsync` calls a function in `services/index.js`, which
calls `http.js`, which adds the token and calls the API; the API reads through `db.all/db.get`; the
result comes back as JSON and `AsyncBoundary` decides whether to show the spinner, the error, the
empty state or the table. Because of that shape, adding a screen never needs new plumbing — only a
service function, a page and two translations.

## 8. The project against the paper

This section walks the two documents point by point and says where each item lives: the screen the
user sees and the code that does the work.

### 8.1 The roles (System Vision, section 2)

| Paper says | Where it is | Code |
|------------|-------------|------|
| **Admin** creates the accounts and gives the permissions | *Clients → Add client* (role selector), *Users* (change role, enable/disable) | `client/src/pages/staff/Clients.jsx` (`CreateModal`), `client/src/pages/admin/Users.jsx`; `POST /api/users` in `server/staff.js`, `PATCH /api/users/:id` in `server/app.js` |
| **Admin** approves the appointments and the property updates | *Visits* (approve/reject), *Listing approvals* (approve/reject with a note) | `client/src/pages/shared/Visits.jsx`, `client/src/pages/admin/Reviews.jsx`; `PATCH /api/visits/:id/decision` in `server/features.js`, `PATCH /api/property-reviews/:id` in `server/staff.js` |
| **Admin** follows the transactions, contracts and installments | *Transactions*, *Transaction detail*, *Contract*, *Payments*, the reminders panel | `client/src/pages/admin/Transactions.jsx`, `TransactionDetail.jsx`, `Payments.jsx`; `server/app.js` (transactions, installments) and `server/staff.js` (contracts, reminders) |
| **Admin** makes the reports and takes care of backups and security | *Reports & Analytics* (with Excel export), the backup panel on the dashboard, *Activity Logs* | `client/src/pages/admin/Reports.jsx`, `Dashboard.jsx`, `Activity.jsx`; `server/app.js` (reports), `server/excel.js` (export), `server/staff.js` (backup/restore), `audit()` in `server/app.js` |
| **Agent** adds and updates the properties, with photos and videos | *Register property*, *Manage Properties*, the property form with the photo and video upload | `client/src/pages/agent/PropertyForm.jsx`, `Properties.jsx`; `POST/PUT /api/properties` and the media routes in `server/app.js` |
| **Agent** manages the clients' data and looks for properties that fit | *Clients* (search, record, edit), the duplicate warning | `client/src/pages/staff/Clients.jsx`; `GET/PATCH /api/clients`, `GET /api/clients/duplicates` in `server/staff.js` |
| **Agent** arranges the visits and changes the property status | *Visits* (mark attended), the status selector in *Manage Properties* | `client/src/pages/shared/Visits.jsx`, `Properties.jsx`; `PATCH /api/visits/:id/attended`, `PATCH /api/properties/:id/status` |
| **Agent** helps with the contracts and follows the installments | the contract page is readable by the agent, the reminders list is on his dashboard | `client/src/pages/shared/Contract.jsx`, `client/src/pages/admin/Dashboard.jsx` (shared by both dashboards) |
| **Client** searches, looks at the details, photos and videos | *Home*, *Search*, the property page with the gallery and the video | `client/src/pages/public/Home.jsx`, `Search.jsx`, `PropertyDetails.jsx`; `GET /api/properties` and `/api/properties/:id` |
| **Client** books a visit or asks a question | the property page: *Book a visit*, *Ask the agent*; the chat assistant's *Send your question to an agent* | `PropertyDetails.jsx`, `client/src/components/ChatWidget.jsx`; `POST /api/visits` in `server/features.js`, `POST /api/inquiries` in `server/app.js` |
| **Client** follows his transaction and his installments | *My Requests* (with the stage), *Payments*, the receipt page | `client/src/pages/client/MyRequests.jsx`, `MyInstallments.jsx`, `client/src/pages/shared/Receipt.jsx` |
| **Client** gets reminders and can give feedback | the notification bell + *Notifications*, the rating in *My Requests* | `client/src/components/NotifBell.jsx`, `client/src/pages/shared/Notifications.jsx`, `MyRequests.jsx` (`RateModal`); `server/features.js` (reminders), `POST /api/feedback` in `server/staff.js` |
| **Property owner** accounts (optional in the paper) | not built — see section 11 | — |

### 8.2 The functional requirements (System Vision, section 4)

| # | The paper's requirement | The screen | The endpoint / code |
|---|-------------------------|-----------|---------------------|
| 1 | Register, login and logout | *Sign up*, *Log in*, *Log out* | `POST /api/auth/register`, `/login`, `/logout` in `server/app.js` |
| 2 | Manage accounts and permissions | *Users* (role, enable/disable), *Add client* | `GET/PATCH /api/users`, `POST /api/users` |
| 3 | Add, edit and delete properties with photos and videos | *Register property*, *Manage Properties* | `POST/PUT/DELETE /api/properties`, `POST .../images`, `POST .../videos` |
| 4 | Change the property status (available, reserved, sold, rented) | the status selector in *Manage Properties* | `PATCH /api/properties/:id/status` |
| 5 | Search and filter by location, type and price | the search bar on *Home*, the filters on *Search* | `GET /api/properties?location&type&minPrice&maxPrice&minBeds&sort` |
| 6 | Book visits and send questions to the agent | the property page | `POST /api/visits`, `POST /api/inquiries` |
| 7 | Add and update client data | *Clients* → *Open record* → *Edit client data* | `PATCH /api/clients/:id` |
| 8 | Record a purchase and prepare the contract information | *Request to buy* → agent accept → admin approve → *Contract* | `POST /api/purchase-requests`, `PATCH /api/purchase-requests/:id`, `PATCH /api/transactions/:id/decision`, `GET /api/contracts/by-transaction/:id`, `PATCH /api/contracts/:id` |
| 9 | Installment schedule, payments and receipts | *Payments* (client and admin), the receipt page | `GET /api/installments`, `POST /api/payments`, `GET /api/payments/:id/receipt` |
| 10 | Send reminders before the due date | the bell and *Notifications*, the reminders list on the dashboard | the reminder generator in `server/features.js`, `GET /api/reminders` in `server/staff.js` |
| 11 | Generate reports | *Reports & Analytics* | `GET /api/reports/properties|clients|payments`, `GET /api/reports/export.xlsx` |

### 8.3 The seven use cases (use case document, section 7)

| No. | Use case | Actor | What the paper describes | What happens here | Code |
|-----|----------|-------|--------------------------|-------------------|------|
| **UC1** | Search for Property | Client | searches by location, type or price; the system shows the matching properties with details, photos and videos | the search bar and the filter panel query `properties` (only approved listings with status *available* by default), the result is a grid of cards, and the property page shows the gallery, the video, the agent's contact and the price | `client/src/pages/public/Search.jsx`, `PropertyDetails.jsx`, `components/PropertyCard.jsx`; `GET /api/properties` in `server/app.js` |
| **UC2** | Submit Purchase Request | Client | asks to buy or book a property; the system checks that it is available and sends the request to the agent | *Request to buy* opens a note dialog; the API refuses a property that is not available or a second open request for the same property, writes `purchase_requests` with `state = 'pending'` and notifies the agent; the client follows it in *My Requests* | `client/src/pages/public/PropertyDetails.jsx`; `POST /api/purchase-requests` in `server/app.js` |
| **UC3** | Register New Property | Agent | adds a new apartment with its details, photos and videos, and the system saves it | the form validates, saves the property, uploads each photo and video, and puts the listing in *Listing approvals* for the admin; the agent sees it marked *Pending review* | `client/src/pages/agent/PropertyForm.jsx`; `POST /api/properties`, `POST /api/properties/:id/images|videos` |
| **UC4** | Update Property Information | Agent | changes the details, price, photos or status and the system saves the changes | the same form in edit mode, the photo/video delete and cover controls, and a status selector in the list; an edit sends the listing back for review | `client/src/pages/agent/PropertyForm.jsx`, `Properties.jsx`; `PUT /api/properties/:id`, `PATCH /api/properties/:id/status`, the media routes |
| **UC5** | Review Customer Requests | Agent | opens the inquiries, booking requests and questions of the clients and follows them up | *Received Requests* (accept/decline with a reason) and *Inquiries* (answer, close), plus *Visits* for the bookings | `client/src/pages/agent/Requests.jsx`, `Inquiries.jsx`, `client/src/pages/shared/Visits.jsx`; `PATCH /api/purchase-requests/:id`, `PATCH /api/inquiries/:id` |
| **UC6** | Approve/Reject Transaction | Admin | reviews a transaction and approves or rejects it | *Transactions* → *Review* opens the client, the property and the price; approving marks the property *Sold* and creates the contract and the four installments, rejecting returns it to *Available*; the decision needs a note and is written to the audit log | `client/src/pages/admin/Transactions.jsx`, `TransactionDetail.jsx`; `PATCH /api/transactions/:id/decision` in `server/app.js` |
| **UC7** | Generate Reports | Admin | asks for a report and the system generates reports about the properties, the clients and the payments | *Reports & Analytics*: properties by status and type, the monthly activity, the clients with their requests and purchases, the payments by month, the ratings, and an Excel export with Arabic headers | `client/src/pages/admin/Reports.jsx`, `components/ui/Charts.jsx`; `GET /api/reports/*`, `server/excel.js` |

### 8.4 What the documents ask for outside the seven use cases

The System Vision is wider than the use case table, and those items are implemented too:

| Paper item | Where | Code |
|------------|-------|------|
| "Add and update client data" (agent and manager) | *Clients* screen with the record modal | `server/staff.js` (`/api/clients`) |
| "Search the client history and the previous payments" (from the interview) | the record modal: requests, purchases, installments, payments with receipt numbers, visits, ratings | `GET /api/clients/:id` |
| "Warn about duplicate records" | the phone and national ID are refused when they already belong to someone, and the edit screen shows the match before saving; a new listing that looks like an existing one warns the agent | `/api/clients/duplicates`, the duplicate checks in `PATCH /api/clients/:id` and `POST /api/users`, the `similar` field on `POST /api/properties` |
| "Prepare the contract information from the purchase data (official registration is still done by the authorities)" | the contract sheet, built from the transaction, printable, with the admin able to edit the terms and the date; the page says plainly that registration is done by the authorities | `client/src/pages/shared/Contract.jsx`; `server/staff.js` (`/api/contracts`) |
| "Take backups regularly" | the backup panel on the admin dashboard | `GET /api/backup`, `POST /api/restore` |
| "Payments are saved correctly and any change can be traced" | every payment and every decision writes an audit row | `audit()` in `server/app.js`, *Activity Logs* |
| "Give each user his tasks according to his role" | `requireRole` on every route, and the guarded routes in the front end | `server/app.js`, `client/src/App.jsx`, `routes/ProtectedRoute.jsx` |
| "Let the employees and also the clients enter their data" | the client signs up and edits his profile; the staff create and correct the client records | `/api/auth/register`, `/api/auth/me`, `/api/clients/:id` |
| "Reports can help to understand the market" | the properties report groups by type and location, the payments report by month | `/api/reports/*` |
| "Clients' privacy must be protected" | a client only ever sees his own requests, installments, receipts and contract (the API checks the owner on each of them) | the ownership checks in `server/app.js` and `server/staff.js` |

### 8.5 The AI ideas (System Vision, section 6)

The document calls these suggestions and says no AI provider was chosen, and that a human must check
the output. They are therefore built with plain rules — they work offline, cost nothing, and cannot
invent a price or a payment:

| Idea | How it is done | Where |
|------|----------------|-------|
| Property recommendations | a score per available property: same area as the client's preference or favourites (+4), same type (+3), inside his budget (+3), within 20% above it (+1); the six best are shown, and when the client has no preferences yet the newest listings are shown instead | `GET /api/recommendations` in `server/staff.js`, the *Suggested for you* section in `client/src/pages/public/Home.jsx`, the preferences in `client/src/pages/client/Profile.jsx` |
| Chatbot | prepared answers in Arabic and English for the common questions (search, request steps, installments, receipts, visits, contract, password, the staff screens); when the answer is missing, *Send your question to an agent* creates a real inquiry that the agent sees in *Inquiries* | `client/src/chatbot/knowledge.js`, `client/src/components/ChatWidget.jsx`, `POST /api/inquiries` |
| Automatic reminders | a notification 7 days before the due date and when an installment is overdue, generated when the client opens the site | `server/features.js` |
| Help with data entry | required-field checks in the API and the form, plus the duplicate warnings | `validatePropertyInput()` in `server/app.js`, the duplicate endpoints, the warning in `PropertyForm.jsx` |
| Human oversight | the assistant only repeats documented facts and hands over when it does not know; the recommendations never replace the search; the payments and the contracts are always recorded by the staff | the above |

### 8.6 The non-functional requirements (FURPS+)

| Requirement | How it is met |
|-------------|---------------|
| **Usability** — clear screens, the same buttons everywhere, search in a few steps | one design system (`styles/tokens.css`, `components/ui/*`), the same header and table on every screen, the search bar on the home page, an accessible focus ring, labelled controls, a skip link |
| Works on desktop, tablet and mobile | the tables stack into labelled rows on a phone (`DataTable` in `components/ui/Display.jsx`), the side bar becomes a drawer, the grids are `auto-fill` |
| **Reliability** — required fields, duplicate warnings | validation in the API (not only in the form) and the duplicate checks |
| Backups | the admin backup download and restore |
| Payments saved correctly and traceable | one row per payment with a unique receipt number, the installment marked paid in the same request, and an audit row |
| **Performance** — fast screens | pagination on every list, indexes on location/type/price/status, the pages lazy-loaded per role, the chatbot without a network call |
| **Security** | bcrypt hashes, a signed token re-checked against the account on every request, a role gate on every route, the login throttle, the uploaded file checked by its magic bytes, the client-only ownership checks |
| **Privacy** | a client's requests, installments, receipts and contract are only returned to him (or the staff) |
| **Supportability** — modules, documentation, error logs | the API split into `app.js` / `features.js` / `staff.js` / `excel.js`, this README, `docs/USER_GUIDE.md`, the audit log and the server's error log |
| **Compatibility / scalability** | the same code on SQLite and MySQL, paginated queries, no server-side session state |

## 9. The data model

Fifteen tables, defined in `db/schema.sqlite.sql` and `db/schema.mysql.sql` with the same columns.

```
users ──┬── properties ──┬── property_images
 │ ├── property_videos
 │ ├── purchase_requests ── transactions ──┬── contracts
 │ │ └── installments ── payments
 │ ├── visits
 │ ├── customer_inquiries
 │ └── favorites
 ├── feedback ── (transaction)
 ├── notifications
 └── audit_logs
```

| Table | Holds | Notes |
|-------|-------|-------|
| `users` | one row per account: name, email, phone, hashed password, role, national ID, address, active flag, and the search preferences (`preferred_location`, `preferred_type`, `budget_max`) | email and national ID are unique |
| `properties` | the listing: title, location, type, price, rooms, area, description, status, the owning agent, and the review state (`review_status`, `review_note`, `reviewed_by`, `reviewed_at`) | status is one of available / reserved / sold / rented; a new or edited listing is `pending` until the admin approves it |
| `property_images`, `property_videos` | the uploaded files of a listing | the file is stored in `server/uploads/` and the row keeps its public path |
| `purchase_requests` | what the client asked for: client, property, note, `state` (pending / accepted / declined) | one open request per client per property |
| `transactions` | the deal created when the agent accepts: amount, status (pending / approved / rejected), the admin's note, who decided and when | one per request |
| `contracts` | the contract information of an approved deal: number, date, terms | created automatically on approval, then prepared by the admin |
| `installments` | the schedule: due date, amount, status (due / paid / overdue) | four quarterly installments by default |
| `payments` | one row per payment: installment, amount, date, unique receipt number | what the receipt page prints |
| `customer_inquiries` | the client's questions to the agent, including the ones handed over by the chat assistant | open / answered / closed |
| `visits` | a visit request: property, client, agent, the time the client picked, state (pending / approved / rejected / attended / cancelled), the admin's note | the admin approves, the agent marks it attended |
| `favorites` | client ↔ property | also an input for the recommendations |
| `feedback` | one rating (1-5) and a comment per approved purchase | one per transaction |
| `notifications` | in-app messages: visit events, payment received, installment reminder, listing approved or rejected | read/unread, generated per user |
| `audit_logs` | who did what, on which record, when | the *Activity Logs* screen |

Two rules keep the data honest: a property that already has requests cannot be deleted (its history
would break — the status is changed instead), and an installment that is already paid cannot be paid
twice.

## 10. Tests, backups and security

### The end-to-end test

`test-e2e.js` starts from a seeded database and walks the whole system over HTTP:

```bash
npm start # in one terminal
npm test # in another
```

It checks the three logins and the role refusals, the public search and the property page, the
favourites, the agent's create / edit / delete (and that another agent cannot edit his listing), the
client's request and the duplicate request, the agent's acceptance, the admin's approval, the created
contract and installments, the payment and the receipt, the reports, the users and the logs, the Excel
import (valid file, bad file, missing columns, and a client refused the template) and the sign-up
validation. It prints `ok` per check and `ALL PASSED` at the end.

### Backups

Three ways, in increasing order of seriousness:

1. **The admin screen** — *Download a backup* writes a JSON file with the 15 tables; *Restore a
 backup* puts a file back (it asks first, and it says the step cannot be undone).
2. **The database file** — `db/rems.sqlite` is the whole database; copying it is a backup.
3. **MySQL** — `mysqldump` on the `MYSQL_URL` database, unchanged from any other MySQL project.

### Security

- Passwords: bcrypt with 10 rounds, never stored or returned in clear.
- Session: a JWT with a 7-day life; the API re-reads the account on every request, so a disabled user
 or a changed role applies immediately.
- Roles: `requireRole` on every protected route, and a matching guard in the router so a screen is not
 even reachable by the wrong role.
- Privacy: a client's requests, installments, receipts and contract are checked for ownership before
 they are returned.
- Uploads: the server reads the first bytes of the file to decide whether it really is a JPG, PNG,
 WebP or MP4, and refuses anything else whatever its name says; the size is capped (5 MB for a photo,
 100 MB for a video).
- Login throttle: 10 failed attempts per 15 minutes per address and email.
- Traceability: the important actions write an `audit_logs` row, and the server logs its errors.

## 11. What is deliberately not built

These are the places where the paper is either optional, or explicitly out of the software:

| Item | Why |
|------|-----|
| **Online payment** | the paper describes recording installments and payments; the money itself is collected at the office, so a payment is *recorded* by the admin and a receipt is issued. No card is charged. |
| **Official contract registration** | the paper says registration is done by the authorities. The system prepares the contract information; it does not replace the registry. |
| **SMS or email reminders** | the interview asks for "a message to the phone". The system reminds inside the site (7 days before, and when overdue) and gives the staff a WhatsApp link per client. Sending SMS or email needs a paid provider and an account, which was not part of the project. |
| **Offline mode** | the paper itself says "if we manage to implement it". Not built. |
| **Property-owner accounts** | marked optional in the paper ("if we decide to have owner accounts"). Not built; owners are handled by the agent. |
| **A real AI model** | section 6 says no AI company was chosen and that the AI only helps. The four ideas are implemented with rules instead (section 8.5). |
---

Commit messages in this repository follow the [commit conventions](https://github.com/Ahmed-abdelzaher-92/Ahmed-abdelzaher-92/blob/main/COMMIT_CONVENTIONS.md).
