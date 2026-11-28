# ShopSphere – Project Documentation

ShopSphere is a **multi-vendor e-commerce platform** (MERN-style): a React + Vite storefront/dashboard (`client/`) and a Node.js + Express + MongoDB API (`server/`). It has four roles (customer, vendor, admin, super admin), Razorpay payments, Cloudinary image storage, Socket.IO chat/notifications, and per-portal isolated login sessions.

> These docs were produced by reading the source code only. **No application code was modified for this documentation.**

## Document index

| # | File | What it covers |
|---|------|----------------|
| 01 | [01-OVERVIEW-AND-ARCHITECTURE.md](01-OVERVIEW-AND-ARCHITECTURE.md) | Tech stack, architecture, roles, deployment, high-level data flow |
| 02 | [02-BACKEND.md](02-BACKEND.md) | Server layers, config, middlewares, services, integrations, jobs, sockets, route mounting |
| 03 | [03-FRONTEND.md](03-FRONTEND.md) | Client structure, routing, Redux store, API layer, auth/portal sessions, pages |
| 04 | [04-DATABASE-MODELS.md](04-DATABASE-MODELS.md) | All 36 Mongoose models (auto-extracted) |
| 05 | [05-API-REFERENCE.md](05-API-REFERENCE.md) | Every REST endpoint per route file (auto-extracted) |
| 06 | [06-BUSINESS-FLOWS.md](06-BUSINESS-FLOWS.md) | Auth, cart, coupons, order, payment, vendor, refunds, support, chat, jobs |
| 07 | [07-SETUP-DEPLOYMENT-ENV.md](07-SETUP-DEPLOYMENT-ENV.md) | Install/run, scripts, env variables, Vercel + Render deploy, tests |
| 08 | [08-FILE-STRUCTURE.md](08-FILE-STRUCTURE.md) | Complete file listing of `server/` and `client/` |
| 09 | [09-OBSERVATIONS-AND-CHANGELOG.md](09-OBSERVATIONS-AND-CHANGELOG.md) | Things noticed in code (not changed) + fixes done earlier |

## Repository layout (top level)

```text
shopsShere/
├─ client/   React 19 + Vite 8 + Tailwind 4 + Redux Toolkit frontend (deployed on Vercel)
├─ server/   Express 4 + Mongoose 8 backend (deployed on Render)
├─ docs/     This documentation
├─ AUTH_SESSION_ISOLATION_REPORT.md        (pre-existing report)
└─ FINAL_PRODUCTION_READINESS_REPORT.md    (pre-existing report)
```

Pre-existing reports inside `client/`: `API_MAPPING_REPORT.md`, `FRONTEND_BACKEND_INTEGRATION_REPORT.md`, `README.md`, and a standalone `shopsphere-interactive-demo.html`.
