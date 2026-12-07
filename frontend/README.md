# ComplianceOS — governance, risk & compliance workspace

React + Vite frontend for the existing FastAPI Policy Auditor service. The production bundle is in `dist/`; FastAPI serves it at `/`. Cookie-authenticated requests use the existing `/api/v1` endpoints.

## Start the frontend

From this directory:

```powershell
npm install
npm run dev
```

Open **http://localhost:5173**. The Vite proxy expects FastAPI at **http://localhost:8000**. You can select **Explore sample workspace** without starting the backend. Sample data is explicitly labelled and live mutations are disabled.

To explore without a server, open **ComplianceOS_Preview.html** in a browser. This contains the compiled frontend and sample data in a single file and starts in preview mode. Use the server-based app for authenticated access.

The server-based app opens the ComplianceOS sign-in screen for signed-out users. The standalone preview opens **FYP-I presentation**: a five-chapter guided defense with full-screen controls, Roman Urdu presenter notes, architecture, an editable local JSON proof lab, before/after comparisons, and viva questions. Its bundled CSS uses system fonts so this copy needs no font-service connection. The regular app can load Manrope and DM Sans online.

The local proof lab evaluates the checked-in manifest snapshot, without uploading evidence or running an SSH scan. Insecure, corrected, and incomplete reference inputs produce 33/10/0, 43/0/0, and 0/3/40 passed/failed/unverified counts respectively. These scenario statuses are checked against fixtures generated with the existing Python check function. Malformed numeric values and resource collections have additional browser-side type guards; full equivalence for arbitrary inputs is not claimed.

See `../FYP1_Defense_Guide_Roman_Urdu.md` for the presentation script and viva answers.

## Backend integration

For a single-address presentation, run `run_demo.ps1 -Presentation` from the repository root. Open **http://127.0.0.1:8000/** after FastAPI reports startup and use the local credentials displayed in the terminal. This uses the compiled frontend and cookie authentication on the same origin. With Vite alone, live sign-in requires a separately running API.

The browser sends cookie-authenticated requests to the same origin under `/api/v1`. For local development, Vite proxies `/api` and `/health` to port 8000. To use a different backend origin, set the server-side environment variable before starting Vite:

```powershell
$env:COMPLIANCEOS_API_TARGET = 'http://127.0.0.1:8000'
npm run dev
```

In production, serve `dist/` on the same origin as the API, as the existing FastAPI app does, or use a reverse proxy that forwards `/api` and preserves the session cookies.

| Endpoint | Frontend behavior |
| --- | --- |
| `POST /api/v1/auth/login` | Sends email and password as JSON. The server sets session cookies, then the frontend reads the account. |
| `GET /api/v1/auth/me` | Loads the session and My profile. Returns `id`, `email`, `role` (`Admin` or `Auditor`), `is_active`, and `created_at` (ISO datetime). **Verify session** repeats this request. A 401 returns the user to sign-in. |
| `POST /api/v1/auth/logout` | Clears the server session and returns the user to sign-in. The current backend returns 204. |

My profile reads account information from the existing API. The frontend never stores session tokens in browser storage. If the initial session check cannot reach the API, **Retry connection** checks again without resubmitting credentials. The offline preview exposes sample account information and does not call these endpoints.

## Build and checks

```powershell
npm run build          # Refresh the FastAPI-served dist folder
npm run build:preview  # Also regenerate the standalone HTML preview
npm test               # API contract, calculations, and React render checks
npm run test:ui        # Interactive browser checks; requires a running Vite server
```

The UI suite uses the installed Chrome executable. Set `CHROME_PATH` to override the default Windows location, and `POLICYOS_TEST_URL` to override the server URL. Screenshots and its report go to the system temporary directory. If sandboxed execution cannot launch Chrome or reach a local server, run this command from a regular local terminal; this is not a production requirement.

## Workspaces

| Page | Functions |
| --- | --- |
| FYP-I Presentation | Guided project story, architecture, real local proof calculations, source conditions, comparisons, evidence exports, Roman Urdu notes, viva preparation |
| Dashboard | Date-filtered pass rates, time-series chart, outcome donut, framework control distribution, recent audits, CSV export |
| Policy Library | Separate custom policy and manifest control tabs, search and filters, pagination, source inspection, validation, creation, editing, activation, exports |
| Configuration Scans | JSON/YAML upload in a signed-in workspace, local JSON evaluation in preview, outcome filters, detailed findings, and CSV export |
| Machine Targets | Searchable SSH inventory, administrator registration/removal, multi-target selection, framework scope, host audit queueing |
| Risk & Findings | Historical summary counts, latest per-target/control evidence, severity and framework charts, expandable evidence, CSV export |
| Frameworks | PECA/FBR/ISO/NIST catalogue mappings, severity distribution, control drill-down |
| Audit History | Shared evaluation log, status filters, pagination, outcome bars, detailed output inspection, JSON and CSV export |
| My profile | Account identity, assigned role, membership date, session verification and sign-out |

Hash routes (`#/policies`, `#/targets`, etc.) support direct navigation and browser history without changing FastAPI routing. Global search uses Ctrl/Cmd+K. The mobile navigation, dialogs, focus states, skip link, and reduced-motion support are included.

## Design

Emerald, white, and blue with a navy navigation rail. Manrope headings and DM Sans body text have system font fallbacks. Animations include text entrances, a restrained moving text gradient, chart drawing, and hover feedback. All animations respect `prefers-reduced-motion`.

## Data boundaries

- Summary data refreshes every 30 seconds and covers the API's latest 50 runs. Dashboard date filtering operates within those loaded runs, not the entire database.
- Pass-rate denominators are computed as passed + failed + error checks. The backend's configuration scan `total_rules` currently excludes errors, so it is not used as an assurance denominator.
- Configuration scans and host audits currently execute the **built-in manifest**. Custom Rego-like policies can be managed and syntax-validated but are not executed by these endpoints.
- Configuration scan summaries are persisted, but individual findings are returned only by the upload request. Export them before leaving the scan page. Audit detail does not reconstruct missing evidence.
- Risk findings use the latest available result for each target/control pair within loaded host audit evidence. They are observations, not a persisted remediation register. Historical counts can contain repeat evaluations.
- Registered machines are not represented as online or compliant without recorded evidence. Host audits need a reachable SSH target, Ansible, Celery, Redis, and the database.
- Framework catalogue coverage describes project mappings, not certification or full legal compliance.
- The preview uses the actual checked-in rule and policy catalogue alongside generated example audits. No preview request creates, edits, scans, or deletes live resources. The proof lab can evaluate editable JSON locally without using the API.

See `SYSTEM_ANALYSIS.md` in the project root for the backend mapping and verification limitations.
