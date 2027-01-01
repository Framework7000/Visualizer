# What the GradeNext server still needs for Leaders

CodeNext signs in with the same service as app.gradenext.com (`POST /api/auth/login/`, `GET /api/auth/visualizer-access/`).
Leaders and cross-device progress need three more addresses on `api.gradenext.com`, all with `Authorization: Token <token>`:

| Address | Does |
|---|---|
| `GET /api/codenext/progress/` | returns `{ "progress": {...} }` for the signed-in learner |
| `PUT /api/codenext/progress/` | body `{ "progress": { "solved": { "<id>": { "at": 0, "stars": 3 } }, "days": { "2026-12-22": 12 } } }` |
| `GET /api/codenext/leaders/` | returns `{ "leaders": [ { "id", "name", "xp", "streak", "solved" } ] }`, top 50 |

Rules:
- Work out XP, streak and solved **on the server** from `progress`. Never accept an XP number from the browser. XP per challenge: see `XP` and `CHALLENGES` in `src/challenges/data.ts`.
- Send only a first name and last initial ("Maya R."). The learners are children. No email, no grade.
- `401` when the token is missing or wrong.

Until these exist, the page shows "Leaders opens soon" and progress stays on the device. Nothing in CodeNext has to change when they are added.
The live origin `https://codenext.gradenext.com` is already allowed by the server (CORS).
