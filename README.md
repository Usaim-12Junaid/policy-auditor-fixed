# ComplianceOS frontend

React and Vite workspace for governance, risk and compliance reviews. This branch contains the frontend application, sample data, local evidence evaluator and browser tests.

## Run locally

Install Node.js 22.12 or newer. Download this branch as ZIP and extract it, or clone the frontend branch.

```sh
git clone --branch frontend --single-branch https://github.com/Usaim-12Junaid/policy-auditor-fixed.git
cd policy-auditor-fixed
npm install
npm run dev
```

Open the Local URL printed by Vite. Select **Explore sample workspace** to use the dashboard and proof lab with bundled sample data. The sample profile and audit history are labeled in the interface. Live sign-in uses an independently running API.

## Build and test

```sh
npm test
npm run build
npm run preview
```

The build produces `dist/`. `npm run build:preview` also creates a single self-contained `ComplianceOS_Preview.html` for offline demonstrations. Bundled reference fixtures let the local proof and tests run with Node.js alone.

## Deploy on Vercel

1. Import `Usaim-12Junaid/policy-auditor-fixed` in Vercel.
2. Choose the **frontend** branch for the deployment. If it should serve the production domain, set the project's production branch to **frontend**.
3. Use **Vite** as the framework and **./** as the root directory.
4. Build with `npm run build` and use **dist** as the output directory. These values are also in `vercel.json`.
5. Deploy. The sample workspace is available without a backend.

Pages use hash routes such as `/#/policies` and `/#/profile`, which work on static hosting and browser refresh.

## Connect a backend

In development, Vite forwards `/api` and `/health` to `http://127.0.0.1:8000`. Copy `.env.example` to `.env.local` and adjust `COMPLIANCEOS_API_TARGET` if the server uses a different address. Restart Vite after a change.

For a deployed API, set this public build variable in the Vercel project, then redeploy:

```text
VITE_API_BASE_URL=https://your-backend.example.com/api/v1
```

Requests include cookies. The API must allow the exact frontend origin with credentials, and return session cookies that work for the chosen domain arrangement. For separate sites, the backend developer must configure HTTPS, cross-site cookies and browser cookie behavior. A same-origin reverse proxy for `/api/:path*` is another supported deployment arrangement.

The frontend reads `GET /auth/me` after `POST /auth/login`, and signs out with `POST /auth/logout`. My profile uses the account's `id`, `email`, `role`, `is_active` and `created_at`. All paths are relative to the configured API base.

`VITE_` variables are exposed in the browser bundle. Store only the public API address there.

## Screens

Dashboard, policy library, configuration scans, machine targets, risk and findings, frameworks, audit history, FYP-I presentation and My profile. The proof lab evaluates supplied JSON using bundled built-in rules. Custom policy management and host audits use the live API when connected.

## Browser checks

With Vite running, `npm run test:ui` exercises the screens using Chrome. Set `CHROME_PATH` if the executable is installed elsewhere and `POLICYOS_TEST_URL` if the dev server uses a different URL.
