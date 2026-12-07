# Automated Policy-as-Code Framework for Continuous Governance, Risk, and Compliance (GRC) Monitoring

A GRC (Governance, Risk & Compliance) FYP demo with a FastAPI backend and a separate `frontend/` browser app. It evaluates configuration uploads and queues Linux host audits.

## Backend branch

Start this branch with the API-only command below. The API runs on port 8000 and serves its documentation at /docs. To use the dashboard, run the frontend branch separately so Vite can proxy requests to this API. The presentation launcher needs the frontend files in the same checkout.

## FYP presentation on Windows

Double-click **Start-ComplianceOS.cmd**, or run this from the project folder:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ./run_demo.ps1 -Presentation
```

Keep that terminal open. Use **http://127.0.0.1:8000/** in Chrome with the local demo credentials printed in the terminal. This mode serves the bundled frontend from the same address as the authentication API. It builds the frontend if the bundle is missing. To rebuild after a source edit, run `npm --prefix frontend run build` before relaunching. Open **FYP-I presentation** for the project walkthrough. The standalone `frontend/ComplianceOS_Preview.html` and **Explore sample workspace** provide a clearly labeled sample demonstration.

## Local Windows sign-in during frontend development

If the frontend is already running with `npm run dev`, open a second Windows PowerShell window in the project root and run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ./run_demo.ps1 -ApiOnly
```

The launcher installs demo dependencies into an isolated Python environment on first run, seeds the SQLite demo administrator, and starts FastAPI on loopback port 8000. Keep the terminal open. Sign in at http://127.0.0.1:5173/ with the email and password printed in that window. Use the demo account generated for this ComplianceOS workspace.

Omit `-ApiOnly` to start both Vite and FastAPI when neither is running. The local setup supports login and configuration evaluation. Live SSH audits require the full worker stack below.

## Run the demo

1. Copy `.env.example` to `.env` and replace every `CHANGE_ME` value. Use a valid Fernet key and distinct random secrets.
2. Start the services with `docker compose up --build`.
3. Open `http://localhost:8000`. API documentation is at `http://localhost:8000/docs`.
4. Seed administrator/auditor accounts with the credentials configured in `.env`; seed scripts are in `scripts/`.

The frontend is served by FastAPI from `frontend/` and calls the same-origin `/api/v1` API. See `frontend/README.md`.

## What It Does

Automatically audits Linux servers and infrastructure configuration files against Pakistani and international compliance frameworks:

- **PECA 2016** — Prevention of Electronic Crimes Act
- **FBR** — Federal Board of Revenue IT Security Guidelines  
- **ISO/IEC 27001:2022** — Information Security Management
- **NIST 800-53** — US National Institute of Standards & Technology

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| API | FastAPI (Python 3.12) | REST API + WebSocket streaming |
| Database | PostgreSQL 16 | Audit runs, users, compliance rules |
| Task Queue | Celery + Redis | Async audit execution |
| Execution | Ansible + ansible-runner | Agentless SSH-based compliance checks |
| Auth | JWT (python-jose) + bcrypt | Stateless authentication |
| Encryption | Fernet (cryptography) | SSH key encryption at rest |
| Containers | Docker + Docker Compose | Full stack orchestration |
| Migrations | Alembic | Database schema versioning |

## Architecture
