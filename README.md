# IIT Bhilai Lab Inventory — Frontend

React + TypeScript portal for staff, superadmins and requesters. The existing UI, responsive layouts, forms, sidebar, cart and printable Code 39 labels are preserved. Styles and icons are included in `src/theme/`; this repository builds independently of backend source files.

Backend: [Lab_Inventory_Backend](https://github.com/rishabhjune-22/Lab_Inventory_Backend).

## Development

Use Node 24 and pnpm 11.15.1 via Corepack:

```sh
corepack enable
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

Run Django at `http://127.0.0.1:8000` in the sibling backend repository. Vite proxies `/api/` and `/admin/` to it. Open the Vite URL (normally `http://localhost:5173`). Existing Django accounts and approval rules apply.

```sh
corepack pnpm test
corepack pnpm build
```

## Docker production

The Dockerfile builds the static portal, then serves it with Nginx. The backend repository's `compose.yaml` builds both sibling repositories and publishes this frontend on port **7000**, Django on **7001**. `BACKEND_UPSTREAM=backend:8000` is resolved inside Docker. API, admin and compatibility pages are proxied using the browser's original host/port, preserving session cookies and CSRF protection.

Frontend health check: `/healthz`. API session probe: `/api/portal/v1/session/`. Client routes support direct navigation and refresh; missing API resources retain backend JSON errors.

## Browser and visual verification

Install backend development dependencies (Playwright and Pillow) in a Python virtual environment, install Chromium, and build this frontend. Then:

```sh
PORTAL_BACKEND_DIR=../Lab_Inventory_Backend python e2e/run.py
PORTAL_BACKEND_DIR=../Lab_Inventory_Backend PORTAL_BROWSER_SCRIPT=visual_parity.py python e2e/run.py
```

Use a Python interpreter with backend dependencies installed. The runner creates its own temporary SQLite database and server; it does not modify production inventory. The default suite checks 21 workflows. Visual comparison checks 20 original-template/React screens at desktop and mobile sizes. `PORTAL_E2E_DATABASE_URL` may specify an explicitly disposable `*_browser` PostgreSQL database; `PORTAL_E2E_PRODUCTION=1` selects Gunicorn/WhiteNoise.
