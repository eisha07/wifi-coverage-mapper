# SignalMap REST API (Assignment 3)

Base URL: `http://localhost:4000/api` (development). All bodies are JSON. Errors always look like:

```json
{ "error": "Please fix the highlighted fields.", "fields": { "speed": "\"No signal\" means 0 Mbps." } }
```

**Auth:** send `Authorization: Bearer <token>` (from `/auth/login` or `/auth/register`). Tokens expire after `JWT_EXPIRES_IN` (default 2 h).

**Roles**

| Role | Who | Can do |
|---|---|---|
| *(anonymous)* | anyone | Read reports, the summary, the duplicate check |
| `reporter` | any registered NUST email | Create reports; edit or delete **own** reports; "Me too" on **others'** reports (once each); comment on own reports |
| `it` | IT support (seeded, cannot self-register) | Everything a reporter can, plus: change status, assign technicians, comment on and delete **any** report |

## Status codes used

| Code | When |
|---|---|
| 200 / 201 / 204 | OK / created / deleted |
| 400 | Malformed JSON, invalid id, invalid query parameter |
| 401 | Not signed in, bad or expired token, wrong password |
| 403 | Signed in but not allowed (not the owner, not IT) |
| 404 | Report or endpoint not found |
| 409 | Duplicate report, already confirmed, already in that status, resolved report locked, email taken |
| 413 | Body larger than 20 kB |
| 422 | Validation failed (`fields` says which) |
| 429 | Too many login/register attempts (20 per 15 min per IP) |
| 500 | Unexpected server error (details are only logged on the server) |

## Auth

| Method & path | Body | Success | Errors |
|---|---|---|---|
| `POST /auth/register` | `{ name, email, password }` | **201** `{ token, user }` (role is always `reporter`) | 409 email taken, 422 |
| `POST /auth/login` | `{ email, password }` | **200** `{ token, user }` | 401, 422 |
| `GET /auth/me` | | **200** `{ user }` | 401 |

`user` = `{ id, name, email, role }`. Passwords: 8–72 chars with a letter and a number; stored as bcrypt hashes (cost 12).

## Reports

### Report object

```json
{
  "id": "6760c0…", "building": "seecs", "floor": 2, "spot": "Lab 3", "type": "drops", "bars": 1, "speed": 2.4,
  "observedAt": "2026-12-20T09:20:00.000Z", "device": "laptop", "note": "…",
  "status": "open | in-progress | resolved", "confirms": 4, "severity": 87, "level": "critical",
  "assignedTo": { "id": "…", "name": "Kamran (IT Support)" } | null,
  "resolvedAt": null, "createdAt": "…", "updatedAt": "…",
  "mine": false, "confirmedByMe": false,
  "can": { "confirm": true, "edit": false, "delete": false, "triage": false, "comment": false },
  "reporter": { "name": "…", "email": "…" },          // only for the owner and IT
  "history": [ { "id": "…", "at": "…", "kind": "created | edited | confirmed | status | assigned | comment",
                 "from": null, "to": null, "text": "", "by": { "role": "it", "name": "…" } } ]   // detail endpoints only
}
```

`severity` is always computed on the server (`typeWeight + (4 − bars) × 10 + speedPenalty + min(confirms × 5, 20)`, max 100). `can` tells the client which buttons to show; the routes enforce the same rules.

### Endpoints

| Method & path | Who | Body / query | Success | Notable errors |
|---|---|---|---|---|
| `GET /reports` | public | `q, building, type, status (active\|open\|in-progress\|resolved\|all), sort (severity\|newest\|confirms\|speed), mine=true, assigned=me, page, limit≤100` | **200** `{ reports, total, page, pages }` | 400 bad parameter, 401 `mine` without login, 403 `assigned` without IT |
| `GET /reports/summary` | public | | **200** `{ totals, worstArea, buildings[], types[] }` | |
| `GET /reports/duplicate-check` | public | `building, floor, spot, ignore?` | **200** `{ duplicate: Report \| null }` | |
| `GET /reports/:id` | public | | **200** `{ report }` with `history` | 400, 404 |
| `POST /reports` | signed in | report fields (below) | **201** `{ report }` | 401, 409 `{ duplicateId }`, 422 |
| `PUT /reports/:id` | owner | report fields | **200** `{ report }` | 401, 403, 404, 409 resolved/duplicate, 422 |
| `DELETE /reports/:id` | owner or IT | | **204** | 401, 403, 404 |
| `POST /reports/:id/confirm` | signed in, not owner | | **200** `{ report }` | 401, 404, 409 own/already/resolved |
| `POST /reports/:id/comments` | owner or IT | `{ text }` (2–500) | **201** `{ report }` | 401, 403, 422 |
| `PATCH /reports/:id/status` | IT | `{ status, note }` (note ≥ 5 chars **required** when resolving) | **200** `{ report }` | 401, 403, 409 same status, 422 |
| `PATCH /reports/:id/assign` | IT | `{ assigneeId \| null }` (must be an IT account). Assigning an *open* report moves it to *in-progress* | **200** `{ report }` | 401, 403, 409 resolved, 422 |
| `GET /users/it` | IT | | **200** `{ users: [{ id, name }] }` | 401, 403 |
| `GET /health` | public | | **200** `{ ok, db }` | |

**Report fields** (same rules as Assignments 1–2): `building` ∈ gate, seecs, nbs, library, smme, sada, cafe, hostels, sports · `floor` integer −1…6 · `spot` 2–40 chars (whitespace collapsed) · `type` ∈ no-signal, drops, slow, login · `bars` integer 0–4 · `speed` number 0–1000 (must be 0 for no-signal) · `observedAt` ISO date, not in the future, not older than 30 days · `device` ∈ laptop, phone, tablet, other · `note` ≤ 280 chars, optional. Any other field (e.g. `severity`, `owner`, `status`) is ignored.

**Duplicate rule:** an active (not resolved) report with the same building, floor and normalised spot (`"Lab-3"` = `"lab 3"`) observed in the last 48 hours → **409** with `duplicateId`; the client offers "Add my confirmation instead".

## Examples

```bash
# Sign in as the seeded IT account (demo password: Demo1234)
TOKEN=$(curl -s -X POST localhost:4000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"it.kamran@seecs.edu.pk","password":"Demo1234"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')

curl "localhost:4000/api/reports?q=portal&status=all&sort=newest"
curl localhost:4000/api/reports/summary
curl -X PATCH localhost:4000/api/reports/<id>/status -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"status":"resolved","note":"Replaced the access point."}'
```
