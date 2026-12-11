# REMS — Real Estate Management System

A working implementation of the **System Vision Document** and the **use case document** for the
Real Estate Management System (the office that sells apartments, still working on paper).

Every feature in those two documents is implemented: the three roles, the seven use cases, the
client records and duplicate warnings, the installments and receipts, the contract information,
the reports and the backups. The UI is deliberately simple, as the project supervisor allowed, and
the database is an embedded file (no server to install).

---

## Run it

Requires **Node.js 22 or newer** (it uses the built-in SQLite driver).

```bash
npm install
npm run seed      # creates the demo database with sample data
npm run build     # builds the React front end once
npm start         # http://localhost:3001
```

Then open **http://localhost:3001**.

### Demo accounts (local demo database only)

| Role  | Email              | Password   |
|-------|--------------------|------------|
| Admin | admin@rems.app     | Admin@123  |
| Agent | mona@rems.app      | Agent@123  |
| Agent | khaled@rems.app    | Agent@123  |
| Client| ahmed@example.com  | Client@123 |

Anyone can also sign up from the site; a new sign-up is always a **client** account (the office
staff accounts are created by the admin).

### Options

- `PORT=8080 npm start` — different port.
- `MYSQL_URL=mysql://user:pass@host:3306/rems npm start` — use MySQL instead of the local SQLite
  file (both schemas are in `db/`; the SQL is portable across the two).
- `npm test` — end-to-end API test that walks the seven use cases.

---

## What is implemented (paper → system)

### Roles (System Vision, section 2)

| Actor | What he can do in the system |
|-------|------------------------------|
| **Client** | search and filter properties, see photos and videos, book a visit, ask the agent a question, send a purchase request, follow his request, see his installments and receipts, read and print his contract, rate the office |
| **Agent** | add a property with photos and videos, edit it, change its status, review the client requests and questions, arrange visits, keep client records up to date, follow the installments |
| **Admin** | create accounts and set roles, approve the listings the agents add or change, approve visits, approve or reject the purchase, record payments, prepare the contract information, read the reports, follow the reminders, download and restore backups, see the activity log |

### Functional requirements (System Vision, section 4)

| # | Requirement | Where |
|---|-------------|-------|
| 1 | Register, login and logout | `/register`, `/login`, logout in the top bar |
| 2 | Manage accounts, roles and permissions | Admin → **Users**, Admin → **Clients → Add client** |
| 3 | Add, edit and delete properties with photos and videos | Agent → **Properties**, the form uploads photos (JPG/PNG/WebP) and videos (MP4) |
| 4 | Change the property status (available, reserved, sold, rented) | Agent → **Properties → status** |
| 5 | Search and filter by location, type and price | Home search bar, `/search` (also rooms and sorting) |
| 6 | Book visits and send questions to the agent | Property page → *Book a visit* / *Ask the agent*; chatbot fallback too |
| 7 | Add and update client data | Admin/Agent → **Clients** → open record → edit, with duplicate warnings |
| 8 | Record a purchase and prepare the contract information | Client request → agent accept → admin approve → **Contract** page |
| 9 | Installment schedule, payments and receipts | Generated on approval; admin records a payment; every payment has a printable receipt |
| 10 | Remind before the due date | In-app notification 7 days before and when overdue, plus the admin/agent **reminder list** with a WhatsApp link |
| 11 | Generate reports | Admin → **Reports & Analytics** (charts + Excel export) |

### The seven use cases (use case document, section 7)

| No. | Use case | Actor | Implementation |
|-----|----------|-------|----------------|
| UC1 | Search for Property | Client | `/search`, filters + sorting, results with photos |
| UC2 | Submit Purchase Request | Client | Property page → *Request to buy* (blocked if not available or already requested) |
| UC3 | Register New Property | Agent | Agent → *Register property*, saved and sent to the admin for review |
| UC4 | Update Property Information | Agent | Edit details, price, photos, videos and status |
| UC5 | Review Customer Requests | Agent | Agent → *Received requests* and *Inquiries*: accept/decline, answer questions |
| UC6 | Approve/Reject Transaction | Admin | Admin → *Transactions* → approve or reject with a note |
| UC7 | Generate Reports | Admin | Admin → *Reports & Analytics*: properties, clients, payments, feedback |

### The rest of the document

- **Approvals:** the admin approves the appointments (visits) **and** the property updates. Every
  listing an agent adds or changes goes to **Listing approvals** and stays invisible to clients
  until it is approved.
- **Duplicate records:** a repeated national ID or phone is refused when the account or the client
  record is saved, and the staff screen warns before saving. A new listing that looks like an
  existing one (same location, type and price) shows a warning.
- **Client history:** one screen shows a client's requests, purchases, installments, payments with
  receipt numbers, visits and ratings.
- **Contract information:** built automatically from the purchase data (parties, national ID,
  property, price, installment plan). The admin can edit the terms and the date, and the client can
  print it. Official registration is still done by the authorities, as the document says.
- **Backups:** the admin downloads a full JSON backup and can restore one. `db/rems.sqlite` is the
  live file, so copying it is a backup as well.
- **Security:** passwords are stored hashed (bcrypt), every route checks the role, a disabled
  account is refused immediately, login attempts are throttled, and the activity log records who
  did what.

### The AI ideas (section 6) — done without an AI service

The document says these are suggestions and that no AI provider was chosen. They are implemented
with plain rules, so the system works offline and costs nothing:

| Idea | How |
|------|-----|
| Property recommendations | `/api/recommendations` scores the available properties against the client's preferences, his favorites and the properties he asked about |
| Chatbot | The assistant answers the common questions in Arabic and English from prepared answers; **"Send your question to an agent"** turns an unanswered question into a real inquiry the agent sees |
| Automatic reminders | Notifications 7 days before the due date and when overdue |
| Help with data entry | Required-field checks and the duplicate warnings above |

---

## Project layout

```
server/        Express API
  app.js         auth, properties, requests, transactions, installments, reports, users
  features.js    visits, notifications, receipts
  staff.js       client records, listing review, contracts, feedback, recommendations, backups
  excel.js       Excel import of properties and Excel report export
  db.js          SQLite (demo) or MySQL, same SQL
  seed.js        demo data
db/            schema for both engines
client/        React front end (Vite): pages per role, i18n Arabic + English, RTL
test-e2e.js    end-to-end test of the seven use cases
```

## Test

```bash
npm test
```

The test starts the API on a temporary database and walks the whole flow: login → agent adds a
property → admin approves it → client searches → client requests → agent accepts → admin approves
→ contract and installments exist → admin records a payment → receipt exists → reports answer.
