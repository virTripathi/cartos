# Admin Panel (`admin-panel`)

Laravel application with **Filament** for operational/admin UX.

## Purpose

- Provide a web admin surface for operators (separate from Medusa Admin, which is disabled in `commerce-core` for this monorepo layout).
- Host the SCRUM-11 analytics/control console (`/admin` -> `SCRUM-11 Operations Center`).

## Run locally

From this directory:

```bash
composer install
copy .env.example .env
php artisan key:generate
php artisan migrate
php artisan make:filament-user
php artisan serve --host=127.0.0.1 --port=8000
```

Filament panel path defaults to `/admin` (see `app/Providers/Filament/AdminPanelProvider.php`).

## SCRUM-11 configuration

Set these values in `apps/admin-panel/.env` to enable cross-service analytics and controls:

- `CARTOS_EVENT_ENGINE_URL`
- `CARTOS_AI_ENGINE_URL`
- `CARTOS_PAYMENTS_URL`
- `CARTOS_AUTH_URL`
- `CARTOS_MCP_URL`
- `CARTOS_AI_DASHBOARD_TOKEN`
- `CARTOS_MCP_API_KEY`

## Monorepo scripts

From repo root, this package participates in Turborepo via `package.json` scripts (`dev`, `build`, `lint`).
