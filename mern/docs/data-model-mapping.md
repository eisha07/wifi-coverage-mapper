# PHP / SQLite → MongoDB data model mapping

Assignment 2 stored everything in one SQLite table, `reports` (see [`schema.sql`](../../schema.sql)), with ownership tied to a PHP session id. Assignment 3 uses two MongoDB collections, `users` and `reports`, defined with Mongoose in [`server/src/models`](../server/src/models).

## Collections

| Assignment 2 (SQLite) | Assignment 3 (MongoDB) | Why |
|---|---|---|
| *(none: anonymous PHP session)* | **`users`** collection | Real accounts are needed for login, roles and per-person ownership |
| `reports` table | **`reports`** collection | Same record, same validation rules |
| `$_SESSION['confirmed']` array | `reports.confirmedBy` (array of user ids) | "Me too" is now once per **account**, not per browser session, and survives logout |
| *(none)* | `reports.history` (embedded array) | New timeline feature. Always read with its report, so it is embedded rather than a separate collection |

## `reports` fields

| SQLite column | Type / constraint | MongoDB field | Type / constraint |
|---|---|---|---|
| `id INTEGER PRIMARY KEY AUTOINCREMENT` | 1, 2, 3… | `_id` | `ObjectId` (sent to the client as the string `id`) |
| `building TEXT CHECK IN (…)` | 9 values | `building` | `String`, `enum` of the same 9 values |
| `floor INTEGER CHECK BETWEEN -1 AND 6` | | `floor` | `Number`, min −1, max 6, integer validator |
| `spot TEXT CHECK length 2–40` | | `spot` | `String`, trim, 2–40 |
| *(computed in PHP each time)* | `normalise_spot()` | `spotKey` | `String`, stored and indexed so the duplicate check is one indexed query |
| `type TEXT CHECK IN (…)` | | `type` | `String`, `enum` |
| `bars INTEGER CHECK 0–4` | | `bars` | `Number`, 0–4, integer |
| `speed REAL CHECK 0–1000` | | `speed` | `Number`, 0–1000 |
| `observed_at TEXT` (ISO string) | | `observedAt` | `Date` (real date type, so range queries and `$subtract` work) |
| `device TEXT CHECK IN (…)` | | `device` | `String`, `enum` |
| `note TEXT DEFAULT '' CHECK ≤ 280` | | `note` | `String`, max 280 |
| `reporter TEXT` (email typed into the form) | | *(removed)* → `owner` | The reporter is the signed-in user; email lives once in `users` |
| `status TEXT CHECK IN ('open','resolved')` | | `status` | `String`, `enum: open, in-progress, resolved` (**new** middle state) |
| `confirms INTEGER CHECK ≥ 0` | | `confirms` | `Number`, min 0 (seeded counts kept; new ones also add to `confirmedBy`) |
| *(computed in JS/PHP)* | `calculateSeverity()` | `severity` | `Number` 0–100, recomputed in a `pre('validate')` hook on every save so the API can sort and aggregate by it |
| `owner TEXT` (random session id, NULL for seeds) | | `owner` | `ObjectId` → `users`, required (seed reports belong to demo accounts) |
| — | | `assignedTo` | `ObjectId` → `users` (must be role `it`), nullable. **New** |
| — | | `resolvedAt` | `Date`, set by the hook when status becomes `resolved`. **New**, used for "avg. time to fix" |
| — | | `history[]` | `{ at, by → users, kind, from, to, text }`. **New** timeline |
| — | | `createdAt`, `updatedAt` | Mongoose `timestamps` |

## `users` fields (new)

| Field | Type / constraint |
|---|---|
| `_id` | `ObjectId` |
| `name` | `String`, 2–60 |
| `email` | `String`, unique, lowercase, must match the NUST email rule from Assignment 1 |
| `passwordHash` | bcrypt hash, `select: false`, so it is never returned unless explicitly asked for |
| `role` | `enum: reporter, it`, default `reporter` |
| `createdAt`, `updatedAt` | timestamps |

## Indexes

| SQLite | MongoDB |
|---|---|
| `idx_reports_building (building, status)` | `{ building: 1, status: 1 }` (map, filters) |
| — | `{ building: 1, floor: 1, spotKey: 1, status: 1 }` (duplicate check) |
| — | `{ severity: -1 }` (default sort) |
| — | `users.email` unique |

## Query mapping

| Assignment 2 (PDO) | Assignment 3 (Mongoose) |
|---|---|
| `SELECT * FROM reports ORDER BY observed_at DESC`, then filter/sort in JS | `Report.find(filter).sort(…).skip().limit()`: filtering, search, sorting and paging now happen on the server |
| Duplicate: `SELECT … WHERE status='open' AND building=? AND floor=? AND observed_at >= ?`, then compare `normalise_spot()` in PHP | `Report.findOne({ status: {$ne:'resolved'}, building, floor, spotKey, observedAt: {$gte: cutoff} })` |
| `UPDATE reports SET confirms = confirms + 1 WHERE id = ?` plus session array | `findOneAndUpdate({ _id, confirmedBy: {$ne: uid} }, { $addToSet, $inc, $push })`: atomic, so a double click can't count twice |
| Stats computed in the browser from the full list | `GET /reports/summary`: one `$facet` aggregation (per-status counts, per-building and per-type groups, average time to fix) |
| Prepared statements against SQL injection | Values are type-checked before they reach a query (objects like `{ "$ne": null }` are rejected with 422); search words are regex-escaped |
