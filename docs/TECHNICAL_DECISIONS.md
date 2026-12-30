# Technical decisions

This document records the decisions behind the implementation, the alternative that was rejected for each one, and — separately — the things that are only a design consideration and are **not** in the code.

Everything under "Implemented" can be checked in the repository. Nothing under "Design considerations" exists yet.

---

## 1. Authentication

**Implemented.** Passwords are stored as bcrypt hashes (`bcryptjs`, column `password_hash`). A successful login returns a JWT signed with `JWT_SECRET` (`jsonwebtoken`), and the client sends it on every request as `Authorization: Bearer <token>`. The client keeps the token and the signed-in user in `client/src/context/AuthContext.jsx`; `client/src/services/http.js` attaches the header.

**Rejected: server-side sessions with a cookie.** The API runs as a stateless serverless function on Vercel, so a session store would have meant a second piece of infrastructure (Redis or a sessions table) just to remember who is signed in, and the demo would no longer run with one command.

**Rejected: OAuth / "Sign in with Google".** The system has three internal roles created by the admin, not public accounts; an external identity provider would have added a dependency and a consent screen without solving anything the project needed.

## 2. Authorization

**Implemented.** The role (`client`, `agent`, `admin`) travels inside the JWT and is re-read on each request. Every staff route is declared with two middlewares — `authRequired` and `requireRole(...)` — for example `app.get('/api/clients', authRequired, requireRole('agent','admin'), …)` and `app.post('/api/users', authRequired, requireRole('admin'), …)`. Client-owned routes compare the record with `req.user.id`, so a client can only read his own transaction, feedback and installments. The React app also guards screens with `client/src/routes/ProtectedRoute.jsx`, but that is convenience, not the security boundary. Mutations are written to an audit log (`audit(...)` in `server/staff.js`).

**Rejected: checking roles only in the front end.** The API is public, so hiding a button proves nothing; every route that touches staff data carries the check on the server.

**Rejected: a permission table with per-user grants.** The design document defines exactly three roles with a fixed matrix, so a static `requireRole(...)` list is simpler to read and to defend than a database-driven permission system.

## 3. API design

**Implemented.** One Express application exposing JSON routes under `/api`, split by domain into `server/app.js` (auth, properties, requests, transactions, money, reports, users, logs, uploads), `server/features.js` (visits, notifications, reminders), `server/staff.js` (clients, users, approvals, audit) and `server/excel.js` (import and export). Errors are produced through one helper so every failure has the same shape. `api/index.js` wraps the same app as a Vercel serverless function, which is why the deployed site and the local run behave identically.

**Rejected: server-rendered pages.** The three roles share most screens; a JSON API plus one React app keeps a single visual language and leaves the API usable by a future mobile client.

**Rejected: GraphQL.** The screens need a small number of known queries; a schema and a resolver layer would have been more code than the routes themselves, and harder to walk through in a discussion.

**Rejected: one microservice per domain.** One process with modules by domain keeps the deployment to a single serverless function and the setup to `npm install && npm start`.

## 4. Database

**Implemented.** MySQL in production, following the DDL in section 9.7 of the design document; SQLite with the same schema for the local demo. One data layer, `server/db.js`, exposes the same small interface over both engines, and every statement uses bound parameters (`?`).

**Rejected: an ORM (Sequelize, Prisma).** The design document ships raw DDL and the team had to be able to explain every table in the discussion; an ORM would have hidden the SQL that the document is built on, and the two-dialect setup would have needed two migration paths.

**Rejected: MySQL only.** It would have made the project impossible to run for anyone without a database server, which is exactly the reviewer the demo is for.

**Rejected: a document store (MongoDB).** Contracts, installments and payments are relational by nature — a payment belongs to an installment, an installment belongs to a transaction — and the design document is written as a relational schema.

---

## Design considerations, not implemented

These were thought through and are **not** in the code. They are listed so the gap is explicit rather than implied.

- **Refresh tokens and rotation.** The token is a single JWT with an expiry; there is no refresh flow and no revocation list. A signed-out client simply drops the token.
- **Rate limiting and lockout.** Login attempts are not throttled.
- **Email verification and password reset.** Accounts are created by the admin; there is no self-service reset.
- **Object storage for uploads.** Uploads go to the server filesystem through multer. On Vercel the filesystem is temporary, so real uploads there need S3 or Cloudinary — this is recorded as NC-10 in the README rather than solved.
- **Scheduled backups.** There is an admin backup endpoint, but no scheduler; a backup runs when the admin asks for one.
- **Automated test framework.** The two tests are scripts against a running API (`test-e2e.js`, `test-chatbot.js`), not a suite with a runner and coverage.
- **More than two languages.** Arabic and English are complete; the i18n layer would accept a third language, but only two exist.
