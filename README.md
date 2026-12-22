<div align="center">

# 📶 SignalMap

### Campus WiFi Coverage Issue Mapper

Report weak, slow or failing WiFi spots in under a minute, and see where campus coverage is worst on a live heat map.

**A1:** HTML5 · CSS3 · Vanilla JS  **A2:** PHP · PDO + SQLite  **A3:** React · Express · MongoDB · JWT

[Assignment 3 (MERN)](#-assignment-3-full-stack-mern) · [Run A3](#-run-assignment-3) · [Features](#-features) · [Design note](#-design-note) · [Wireframe](#-wireframe) · [Walkthrough](#-walkthrough-script)

![SignalMap MERN version](mern/docs/screenshots/mern-home-desktop.png)

### Project stages in this repository

| Stage | Where | Run |
|---|---|---|
| Assignment 1: static front end | tag `assignment-1` | open `index.html` at that tag |
| Assignment 2: PHP + SQLite | repo root (`index.html`, `api/`, `schema.sql`), tag `assignment-2` | `php -S localhost:8000 router.php` |
| **Assignment 3: MERN** | [`mern/`](mern/), tag `assignment-3` | [see below](#-run-assignment-3) |

</div>

---

## 📌 Overview

| | |
|---|---|
| **Course** | CS-344 Web Engineering, SEECS, NUST |
| **Author** | `<Your name>` · `<Registration no.>` |
| **Assigned idea / rule** | `<idea # and extra rule from the instructor>` |
| **Type** | A3: React SPA + Express REST API + MongoDB (A2: PHP JSON API, A1: static page) |
| **Data** | 10 student-created sample records and 6 demo accounts, seeded into MongoDB |

### 👤 User and problem

**Primary user:** a student or staff member who runs into bad WiFi somewhere on campus.
**Secondary user:** the IT support team who decides where to send technicians.

**Problem:** WiFi complaints are scattered across WhatsApp groups and emails. They rarely say *exactly* where the problem is, include no speed or signal data, and the same dead zone gets reported again and again. IT has no quick way to see which areas are worst.

**Solution:** one short form that captures location, issue type, signal bars and speed, a scoring rule that turns that into a severity level, a duplicate check that turns repeat complaints into confirmations, and a campus heat map that shows where to start.

### 🔁 Core workflow

```
See the map  ──►  Report a problem  ──►  Duplicate check  ──►  Scored & saved  ──►  Filter / confirm / resolve
 (heat tiles)      (validated form)      (same spot < 48 h?)    (severity 0–100)     (IT triage in the list)
```

1. Open the map and see which buildings are red or orange.
2. Fill in the report form. A live preview shows the severity score as you type.
3. If the same building, floor and spot already has an open report from the last 48 hours, the app asks you to **confirm** that report instead of filing a duplicate.
4. The new report appears in the issue list and the map recolours.
5. Search, filter and sort the list. Click **Me too** to confirm an issue or **Mark resolved** once it is fixed.

---

## ✨ Features

### Interactions

| Interaction | What it does |
|---|---|
| **Live severity calculation** | Scores each report from issue type, signal bars, speed and confirmations. Updates while you fill the form. |
| **Duplicate / conflict check** | Matches building + floor + normalised spot name (`"Lab-3"` = `"lab 3"`) against open reports from the last 48 h and blocks duplicates. |
| **Filtering and search** | Multi-word search across building, spot, note and type, plus building, type and status filters, and four sort orders. |
| **Interactive heat map** | Each building tile is coloured by its worst open issue. Clicking a tile filters the list; clicking it again clears the filter. |
| **Live stats** | Open reports, critical count, average speed and worst area recalculate after every change. |
| **Confirm / resolve** | Cards update the score, map and stats as soon as you click. |
| **Safe destructive actions** | "Delete all" and "Restore sample data" need a second click within 4 s. |

### Severity formula

```
score = typeWeight + (4 − bars) × 10 + speedPenalty + min(confirms × 5, 20)     capped at 100
```

| Factor | Values |
|---|---|
| Issue type | No signal **50** · Keeps disconnecting **35** · Very slow **25** · Login portal fails **20** |
| Speed penalty | < 1 Mbps **+20** · < 5 Mbps **+12** · < 15 Mbps **+5** |
| Level | **Critical** ≥ 70 · **High** ≥ 45 · **Medium** ≥ 25 · **Low** < 25 |

### Validation and edge cases

| Case | Handling |
|---|---|
| Missing required fields | Native `required` plus `reportValidity()` |
| Spot is only spaces | Custom message: needs at least 2 visible characters |
| Future time, or older than 30 days | `min`/`max` on `datetime-local` plus `setCustomValidity` |
| "No signal" with speed above 0 | Flagged as a contradiction |
| Speed out of range or not a number | `type="number"` with `min="0" max="1000" step="0.1"` |
| Non-university email | `type="email"` plus `pattern` for `@nust.edu.pk` / `@seecs.edu.pk` |
| Search matches nothing | Empty state with a **Clear filters** button |
| All reports deleted | Empty state with **Restore sample data** |
| Corrupted or blocked `localStorage` | Invalid records are dropped; falls back to sample data and warns the user |
| Confirming a resolved issue | Button disabled |
| User text in cards | Rendered with `textContent` only, so no HTML injection |

---

## 🧱 Rubric mapping

<details>
<summary><b>Semantic HTML, forms and accessibility</b></summary>

- Landmarks: `header`, `nav`, `main`, `section`, `aside`, `article`, `footer`, plus a skip link
- One `h1`, then `h2` per section and `h3` per card, in order
- Every input has a `<label for>`. Grouped fields use `fieldset` / `legend`
- Input types: `number`, `range`, `datetime-local`, `email`, `search`, `radio`, `select`, `textarea`
- `<output>` for the bars value and severity preview; `<template>` for issue cards; `<dl>` for stats and card details; `<time datetime>` for timestamps
- `aria-live` regions for result counts, map status and form messages. Map tiles are real `<button>`s with `aria-pressed`
- Visible `:focus-visible` outlines, 44 px touch targets, `prefers-reduced-motion` support

</details>

<details>
<summary><b>CSS layout and responsive behaviour</b></summary>

- Custom properties for colours, spacing, radius and shadows
- Selectors used: type, class, id, attribute (`[data-level="high"]`, `[aria-pressed="true"]`), pseudo-classes (`:has()`, `:user-invalid`, `:focus-visible`, `:nth-child(-n + 2)`, `:empty`)
- Box model: `box-sizing: border-box`, consistent padding, borders and spacing scale
- **Grid**: campus map with `grid-template-areas`, form field grid, card list, page layouts
- **Flexbox**: header, nav, chips, buttons, card internals
- Mobile-first with **three breakpoints**:

| Breakpoint | Layout |
|---|---|
| default (< 600px) | Single column, 2-column map, stacked filters |
| `min-width: 600px` | 4 stat tiles, 3-column map, 2-column form fields and cards |
| `min-width: 1024px` | Hero split, 4-column map with legend sidebar, sticky scoring aside, sticky filter sidebar |
| `min-width: 1280px` | 3-column issue cards |

</details>

<details>
<summary><b>JavaScript logic, DOM events and edge cases</b></summary>

- **Variables / constants:** `STORAGE_KEY`, `DUPLICATE_WINDOW_HOURS`, `LEVELS`, shared `state` object
- **Functions:** `calculateSeverity`, `severityLevel`, `findDuplicate`, `getVisibleReports`, `renderMap`, `renderList`, `renderStats`, ...
- **Arrays:** `filter`, `map`, `find`, `some`, `reduce`, `sort`, `every`
- **Conditionals:** scoring thresholds, validation rules, empty-state branches
- **DOM events:** `submit`, `input`, `change`, `reset`, `click` (event delegation on the map and list)

</details>

---

## 🖼 Screenshots

| Mobile (390px) | Tablet (820px) |
|---|---|
| ![Mobile map](docs/screenshots/mobile.png) | ![Tablet form](docs/screenshots/tablet.png) |

**Desktop: filter sidebar and issue cards**

![Desktop issues](docs/screenshots/desktop-issues.png)

---

## 📐 Wireframe

![Wireframe for mobile, tablet and desktop](docs/wireframe.svg)

```
MOBILE                 TABLET                          DESKTOP
┌──────────────┐       ┌────────────────────────┐      ┌──────────────────────────────────────┐
│ Logo · nav   │       │ Logo · nav             │      │ Logo                           nav   │
├──────────────┤       ├────────────────────────┤      ├───────────────────────┬──────────────┤
│ Hero + CTA   │       │ Hero                   │      │ Hero + CTAs           │ Stats 2×2    │
│ Stats 2×2    │       │ Stats ×4               │      ├──────────────────────────┬───────────┤
├──────────────┤       ├────────────────────────┤      │ Map 4 cols               │ Legend    │
│ Map 2 cols   │       │ Map 3 cols             │      ├──────────────────────────┼───────────┤
│ Legend       │       │ Legend                 │      │ Report form (2-col grid) │ Scoring   │
├──────────────┤       ├────────────────────────┤      │                          │ (sticky)  │
│ Form 1 col   │       │ Form 2 cols │ Scoring  │      ├─────────┬────────────────┴───────────┤
│ Scoring      │       ├────────────────────────┤      │ Filters │ Card  Card  Card           │
├──────────────┤       │ Filters 2 cols         │      │ (sticky)│ Card  Card  Card           │
│ Filters      │       │ Card  Card             │      ├─────────┴────────────────────────────┤
│ Card         │       │ Card  Card             │      │ About · client vs server             │
│ Card         │       ├────────────────────────┤      ├──────────────────────────────────────┤
│ About        │       │ About                  │      │ Footer                               │
└──────────────┘       └────────────────────────┘      └──────────────────────────────────────┘
```

---

## 📝 Design note

### WDLC stages

| Stage | What was done |
|---|---|
| **1. Planning** | Picked a real campus pain point. Set scope: client-only prototype, no backend at this stage. |
| **2. Requirements / analysis** | Defined two users (reporter, IT triage). Listed the data each report needs: building, floor, spot, type, bars, speed, time, device, note, email. Identified duplicates as the main data-quality problem. |
| **3. Design** | Mobile-first wireframes for three screen sizes (above). Picked a heat-map metaphor, a teal accent and a green → red severity scale with text labels so colour is never the only signal. |
| **4. Development** | Semantic HTML first, then mobile CSS, then breakpoints, then JS: data model → scoring → rendering → events → validation. |
| **5. Testing** | Manual tests at 390 / 820 / 1366 px; keyboard-only navigation; every edge case in the table above. |
| **6. Deployment** | Static hosting on GitHub Pages. |
| **7. Maintenance** | Next step is a backend (see below) so reports are shared between users. |

### What runs where

| Runs in the browser (now) | Would run on a server (later) |
|---|---|
| Form validation (HTML constraints + custom rules) | Shared database of all reports |
| Severity scoring and live preview | University sign-in (SSO) and verified reporters |
| Duplicate check against loaded reports | Server-side validation (never trust the client) |
| Filtering, search, sorting | Role-based access so only IT can resolve issues |
| Heat map, stats and empty states | Email / push alerts when a zone turns critical |
| Persistence in `localStorage` (per browser only) | Rate limiting and spam protection |

> The app works fully offline with no backend. Data stays in the visitor's own browser, so two people will not see each other's reports until a server is added.

---

## 🆕 Assignment 2: persistence and server

Same problem, records and look as Assignment 1. Reports now live in a SQLite database behind a PHP JSON API instead of `localStorage`.

![Server version](docs/screenshots/server-desktop.png)

| Requirement | Where |
|---|---|
| PDO + SQLite, schema and seed | `schema.sql`, `api/bootstrap.php` (`db()`, `seed()`), `api/seed.php` |
| CRUD | `api/reports.php`: `GET` list, `POST` create, `PUT` update, `PATCH` resolve/reopen, `DELETE`, `POST ?action=confirm` |
| Prepared statements | Every query that touches user input uses `prepare()` with bound parameters |
| Fetch + async/await + states | `api()` and `loadReports()` in `js/app.js`: **loading**, **success** (messages), **empty**, **error** (with *Try again*), no page reloads |
| Server validation | `validate_report()` repeats every Assignment 1 rule (types, ranges, 30-day window, no-signal = 0 Mbps, NUST email, duplicate check) |
| Output encoding | Cards are built with `textContent` only; the API sends `JSON_HEX_TAG`/`JSON_HEX_AMP`, `X-Content-Type-Options: nosniff` |
| Session ownership | Each browser session gets a random owner id. Only the creator can edit, resolve or delete a report (403 otherwise). Seeded rows have no owner. Other users' emails are never sent to the browser |
| CSRF | Token stored in the session, returned by `GET`, required in the `X-CSRF-Token` header on every `POST/PUT/PATCH/DELETE` |
| Browser storage | `localStorage` keeps only the preferred sort order (`signalmap.prefs.v1`) |

Small rule changes from Assignment 1: "Me too" is limited to once per session per report and not on your own report; "Restore sample data" / "Delete all" were removed (use `php api/seed.php --reset`).

### Tests

```bash
php tests/run_tests.php
```

Starts a temporary server and database and runs 17 checks, including: invalid input (422), missing input, missing CSRF (403), successful create and update, SQL-injection text, HTML escaping, another user editing/deleting (403), duplicates (409), confirm-once, invalid status, delete twice (404). Last run: **17 passed, 0 failed**.

---

## 🆕 Assignment 3: full-stack MERN

Same problem, same records, rules and look, rebuilt as a **React** client and a documented **Express REST API** on **MongoDB**, with real accounts, two roles and a new IT triage workflow.

| Desktop: issues list | IT triage on a report | Summary view | Mobile |
|---|---|---|---|
| ![Home](mern/docs/screenshots/mern-home-desktop.png) | ![Triage](mern/docs/screenshots/mern-detail-it-triage.png) | ![Summary](mern/docs/screenshots/mern-summary.png) | ![Mobile](mern/docs/screenshots/mern-home-mobile.png) |

### Requirement checklist

| Requirement | Where |
|---|---|
| **Responsive React UI, reusable components** | `mern/client/src/components/`: `AsyncState`, `Badge`, `SignalBars`, `Field`, `Message` (in `ui.jsx`), `IssueCard`, `CampusMap`, `StatsBar`, `Filters`, `Timeline`, `TriagePanel`, `ProtectedRoute`, `Layout`. Pages in `src/pages/`. Reuses the A1/A2 stylesheet and breakpoints (`src/styles/base.css`) plus `app.css` |
| **Loading, empty, success, error states** | `AsyncState` (spinner, error + *Try again*, empty + action), `Message` live regions for success/error after every action, field-level errors on forms |
| **Documented Express REST API** | [`mern/server/API.md`](mern/server/API.md): every endpoint, role, body and status code |
| **MongoDB storage + validation** | Mongoose models (`server/src/models`) mirror the A2 `CHECK` constraints; `server/src/lib/validate.js` repeats every A1/A2 rule; 400/401/403/404/409/413/422/429/500 |
| **Seed / demo data** | `server/src/seed.js`: the 10 sample reports plus 6 demo accounts (`npm run seed`, or automatic in demo mode) |
| **Authentication** | Register/login with JWT (`server/src/routes/auth.js`, `middleware/auth.js`); passwords hashed with **bcrypt** (cost 12); NUST-email rule; login rate limit; same message for unknown email and wrong password |
| **Ownership + role checks** | Owner-only edit; owner-or-IT delete; IT-only status/assign; no "Me too" on your own report; reporter identity shown only to owner and IT. Server sends `can` flags so the UI hides what you can't do, but every route enforces it again |
| **Secrets out of GitHub** | `JWT_SECRET` / `MONGODB_URI` from `server/.env` (git-ignored); only `.env.example` is committed. Server refuses to start without a ≥ 32-char secret |
| **Search / filter + summary view** | Server-side multi-word search, building/type/status/scope filters, 4 sorts and paging (`GET /api/reports`); filters live in the URL. **Summary page** (`/summary`): KPIs and per-building / per-type tables from one MongoDB `$facet` aggregation |
| **New feature beyond A2** | **IT triage workflow**: new *in-progress* status, assign a technician, a resolution note is required to resolve, comment thread between reporter and IT, and a full activity **timeline** per report. Also new: per-account "Me too" (atomic), "My reports" / "Assigned to me" views, avg. time-to-fix |
| **Tests: normal + unauthorized** | `server/test/api.test.js`: **25** API tests (auth, 401/403 on every protected route, role escalation ignored, NoSQL-injection objects, regex escaping, duplicates, double-confirm race, triage flow). `client/src/test/components.test.jsx`: **11** UI tests (role-aware buttons, protected route redirect, IT-only page blocked, async states, severity formula) |
| **PHP → MongoDB mapping** | [`mern/docs/data-model-mapping.md`](mern/docs/data-model-mapping.md) |
| **Stages kept in GitHub** | A1/A2 at the repo root and in tags, A3 in `mern/` (table at the top) |

### Roles

| | Visitor | Reporter | IT support |
|---|:-:|:-:|:-:|
| View map, list, summary, report details | ✅ | ✅ | ✅ |
| File a report | — | ✅ | ✅ |
| "Me too" on someone else's report (once) | — | ✅ | ✅ |
| Edit own report (until resolved) | — | ✅ | ✅ |
| Delete | — | own | any |
| Post updates on a report | — | own | any |
| Assign technician, change status, resolve | — | — | ✅ |
| See reporter name/email | — | own | ✅ |

New accounts are always reporters, even if a `role` is sent. IT accounts come from the seed script.

### Rule changes from Assignment 2

- The reporter email is no longer typed into the form; it is the signed-in account.
- Status has a middle step, **in progress**. Assigning an open report starts it. Only IT can change status, and resolving needs a note of at least 5 characters.
- Resolved reports are locked: no edits and no confirmations until IT reopens them.

### Architecture

```
React (Vite, react-router)  ──fetch + Bearer JWT──►  Express 5 ──Mongoose──► MongoDB
 pages / components / AuthContext                    helmet, rate limit, JSON 20 kB limit
 useApi hook: loading · error · data                  routes: auth · reports · users
                                                      validate.js (A1/A2 rules) · models
```

In production the Express server also serves the built client (`client/dist`), so one process and one origin serve everything.

---

## 🚀 Run Assignment 3

Requires **Node.js 20+**. The quickest option needs no database install.

### Option A: one-command demo (in-memory MongoDB, nothing to install)

```bash
cd mern/server && npm install
cd ../client && npm install && npm run build
cd ../server && npm run demo
# open http://localhost:4000
```

`npm run demo` starts a real MongoDB in memory (`mongodb-memory-server`; the first run downloads it once) and seeds it. Data resets on every restart.

### Option B: development with a real MongoDB

```bash
# 1. MongoDB: either `docker compose up -d` in mern/, or a free MongoDB Atlas cluster
cd mern/server
cp .env.example .env        # then set MONGODB_URI and JWT_SECRET (command to generate one is in the file)
npm install
npm run seed                # add demo data (npm run seed -- --reset to start over)
npm run dev                 # API on http://localhost:4000

# 2. In a second terminal
cd mern/client
npm install
npm run dev                 # React on http://localhost:5173 (proxies /api to :4000)
```

### Demo accounts (seed data only, password `Demo1234`)

| Email | Role |
|---|---|
| `it.kamran@seecs.edu.pk` | IT support |
| `it.nadia@nust.edu.pk` | IT support |
| `ayesha.k@seecs.edu.pk` | Reporter (owns "Lab 3" and "Outdoor seating") |
| `hamza.r@seecs.edu.pk` | Reporter |
| `sana.m@nust.edu.pk` | Reporter |
| `bilal.a@seecs.edu.pk` | Reporter |

### Tests

```bash
cd mern/server && npm test     # 25 API tests on an in-memory MongoDB
cd mern/client && npm test     # 11 React component tests (Vitest + Testing Library)
```

Last run: **server 25 passed, 0 failed · client 11 passed, 0 failed**.

### Deployment

No hosting was used. The app is demonstrated locally with Option A. To deploy: create a MongoDB Atlas database, run `npm run build` in `client/`, and start `server/` with `NODE_ENV=production`, `MONGODB_URI` and `JWT_SECRET` set in the host's environment settings (e.g. Render or Railway). Express then serves both the API and the React app.

### A3 walkthrough (about 4 minutes)

1. **Signed out (30 s):** map, stats and list load; Edit/Delete aren't shown; *Report* redirects to sign-in.
2. **Reporter (90 s):** sign in as `hamza.r@…`. Show a wrong password first (401 message). Type SEECS / 2 / `lab-3` to trigger the duplicate warning. File a new report, watch the severity preview, land on its page.
3. **Role checks (40 s):** on Ayesha's "Lab 3" Hamza sees only *Me too*; click it once and the button disappears. In the terminal, `npm test` shows the 403/401 cases.
4. **IT (60 s):** sign in as `it.kamran@…`, open Hamza's report, *Assign to me* (it moves to in progress), post an update, try to resolve without a note, then resolve with one. Show the timeline.
5. **Summary (20 s):** `/summary`, then click a building to jump to the filtered list.
6. **Code tour (30 s):** `reports.js` `present()` + `assertOwner` / `requireRole`, `validate.js`, the `$facet` summary, `AsyncState`.

---

## 🚀 Run Assignment 2 (PHP)

Requires PHP 8.x with `pdo_sqlite` (built for PHP 8.5, works on 8.3+). No Composer, no build step.

```bash
git clone https://github.com/<your-username>/wifi-coverage-mapper.git
cd wifi-coverage-mapper
php api/seed.php                 # optional: the database is also created and seeded on first request
php -S localhost:8000 router.php
# visit http://localhost:8000
```

`router.php` keeps `data/`, `schema.sql` and the tests from being downloaded. On Apache, `data/.htaccess` does the same. The database file `data/signalmap.sqlite` is git-ignored.
To reset the data: `php api/seed.php --reset`.

> Opening `index.html` directly no longer works: the page needs the PHP server for its API.

---

## 🗂 Project structure (Assignment 2)

```
wifi-coverage-mapper/
├── index.html              Page structure, forms, card template
├── router.php              Dev-server router (blocks data/, schema)
├── schema.sql              SQLite schema
├── api/
│   ├── bootstrap.php       PDO, seed, session, validation
│   ├── reports.php         JSON endpoint (CRUD, CSRF, ownership)
│   └── seed.php            CLI seed / reset
├── data/                   SQLite file lives here (git-ignored)
├── tests/run_tests.php     API test script
├── css/
│   └── styles.css          Variables, layout, components, breakpoints
├── js/
│   ├── data.js             Buildings, issue types, devices
│   └── app.js              State, Fetch API calls, scoring, validation, rendering, events
├── docs/
│   ├── wireframe.svg       Mobile / tablet / desktop wireframe
│   └── screenshots/        README images
└── README.md
```

### Data model

```js
{
  id: "r-101",
  building: "seecs",
  floor: 2,
  spot: "Lab 3",
  type: "drops",
  bars: 1,
  speed: 2.4,
  observedAt: "2026-11-13T14:20:00.000Z",
  device: "laptop",
  note: "Drops every 5–10 minutes during lab sessions.",
  reporter: "ayesha.k@seecs.edu.pk",
  status: "open",
  confirms: 4
}
```

---

## 🎬 Walkthrough script

A suggested 3–4 minute demo:

1. **Problem (20 s):** who the users are and why scattered WiFi complaints are a problem.
2. **Map (30 s):** explain the heat colours, click **Central Library** to filter, click again to clear.
3. **Report flow (60 s):** fill the form, watch the severity preview change with bars and speed. Show invalid input: whitespace-only spot, future time, "No signal" with 5 Mbps, a Gmail address.
4. **Duplicate check (30 s):** type `SEECS`, floor `2`, spot `lab-3`, show the warning and click **Add my confirmation instead**.
5. **List (40 s):** search "portal", switch status to *All*, sort by slowest speed, click **Me too** and **Mark resolved** and show the map and stats update.
6. **Edge cases (20 s):** search for nonsense to show the empty state, then **Delete all** → **Restore sample data**.
7. **Responsive (20 s):** resize from desktop to tablet to mobile in DevTools.
8. **Code tour (30 s):** `calculateSeverity`, `findDuplicate`, `getVisibleReports`, and the media queries.

---

## ✅ Testing checklist

- [x] Works from `file://` and from a static server, no console errors
- [x] Usable at 390px, 820px and 1366px+
- [x] Fully keyboard operable (Tab through nav, map tiles, form, filters, card buttons)
- [x] Form blocks submission on every invalid case listed above
- [x] Duplicate report is blocked and converted to a confirmation
- [x] Empty states for "no matches" and "no data"
- [x] Data survives page reload; corrupt storage falls back to samples

---


---

## 🗂 Assignment 3 structure

```
mern/
├── docker-compose.yml          Optional local MongoDB
├── docs/
│   ├── data-model-mapping.md   PHP/SQLite → MongoDB mapping
│   └── screenshots/
├── server/                     Express REST API
│   ├── API.md                  Endpoint documentation
│   ├── .env.example            Copy to .env (git-ignored)
│   ├── scripts/seed.js         npm run seed [-- --reset]
│   ├── src/
│   │   ├── index.js            Start-up (connect, seed in demo mode, listen)
│   │   ├── app.js              Express app: helmet, JSON limit, routers, error handler, serves client/dist
│   │   ├── config.js  db.js  seed.js
│   │   ├── lib/                rules.js (scoring, constants) · validate.js · errors.js
│   │   ├── middleware/auth.js  JWT, requireAuth, requireRole
│   │   ├── models/             User.js · Report.js
│   │   └── routes/             auth.js · reports.js · users.js
│   └── test/api.test.js
└── client/                     React (Vite)
    ├── index.html  vite.config.js
    └── src/
        ├── main.jsx  App.jsx   Router + routes
        ├── context/AuthContext.jsx
        ├── lib/                api.js (fetch wrapper) · useApi.js · format.js · constants.js
        ├── components/         reusable UI (see checklist)
        ├── pages/              Home · ReportForm · ReportDetail · Summary · Login/Register
        ├── styles/             base.css (from A1/A2) · app.css (A3 additions)
        └── test/
```

---

## 🤖 AI assistance and reused code

- **AI assistance:** Assignment 3 was built with help from Claude Code (Anthropic), which generated code, tests and documentation that I reviewed, ran and tested. `<Add your own description of what you wrote, changed or checked yourself.>`
- **Reused from my own earlier stages:** the stylesheet (`css/styles.css` → `mern/client/src/styles/base.css`), the scoring formula, validation rules, sample data and page copy come from Assignments 1 and 2.
- **Libraries (npm, MIT/Apache licences):** React, React Router, Vite, Express, Mongoose, bcryptjs, jsonwebtoken, helmet, express-rate-limit, dotenv; tests use Vitest, Testing Library, jsdom, supertest and mongodb-memory-server.
- No credentials or private data are committed. Demo account passwords exist only in the seed script for local testing.
