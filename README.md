# Policy-to-Code Automated Auditor — Backend

A production-grade GRC (Governance, Risk & Compliance) automation platform built as a Final Year Project at Dawood University of Engineering & Technology, Karachi.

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
