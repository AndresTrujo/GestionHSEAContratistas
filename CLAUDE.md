# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

HSEA work-permit and contractor-control app (Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4). UI text, file names and domain comments are in Spanish; identifiers in code are in English.

## Commands

- `npm run dev` — dev server
- `npm run build` / `npm start` — production build / serve
- `npm run lint` — ESLint (flat config, `eslint.config.mjs`)
- `npm run type_check` — `tsc --noEmit`

There is no test framework configured yet.

## Naming conventions (enforced by ESLint)

- Functions and methods: `snake_case` (e.g. `get_session`, `find_permit_type`, repository methods like `list_by_type`).
- Variables: `camelCase`. Classes, interfaces, type aliases: `PascalCase`.
- In `.tsx` files, functions may also be `PascalCase` (React components).
- `any` is forbidden (`@typescript-eslint/no-explicit-any: error`). Free-form payloads use `Record<string, string | number | boolean | null>`.
- Source file names are Spanish snake_case (`tipos_permiso.ts`, `proveedor_datos.ts`); components are PascalCase (`AppHeader.tsx`).
- Import alias: `@/*` → `src/*`.

## Architecture

**Routing** (`src/app`): `/` redirects to `/inicio`. `/login` is public. Everything under the `(app)` route group is authenticated — `src/app/(app)/layout.tsx` calls `get_session()` and redirects to `/login` if absent, then renders `AppHeader`. Dynamic route `params` are `Promise`s and must be awaited (Next 15).

**Auth** (`src/lib/auth`): provisional — login takes only an employee number (no password) and stores it in the httpOnly cookie `hsea_session` (8h) via server actions in `acciones.ts`. The employee number is the actor identity used throughout audit fields.

**Static configuration** (`src/config`):
- `modulos.ts` — modules shown on `/inicio` (work permits, contractors).
- `tipos_permiso.ts` — catalog of permit types, each mapped to a controlled HSEA form (`FO-xxxx` code), validity rules, checklist flag and required `signerRoles`. `/permisos-trabajo/[permitTypeSlug]` resolves against this catalog and 404s on unknown slugs. Add new permit types here, not in a database.

**Domain** (`src/domain`): pure types only.
- `auditoria.ts` — traceability rule: every persisted entity extends `AuditMetadata` (ISO timestamps + employee numbers), and every mutation must append an immutable `AuditEvent` (append-only, never edited).
- `permisos.ts` — `WorkPermit` with status lifecycle `draft → submitted → approved/rejected → closed`; type-specific data lives in `fields`.
- `contratistas.ts` — `Provider` → `ProviderEmployee` (whose `profileSlug` determines required documents) → `EmployeeDocument` with versioned `EmployeeDocumentVersion`s (old versions kept; sha256, storage path) and a review status.

**Data layer** (`src/lib/data`): `repositorios.ts` defines the repository interfaces (`DataRepositories`: `audit`, `permits`, `providers`, `documents`, ...); `proveedor_datos.ts` → `get_repositories()` is the single entry point and selects an implementation by the `DATA_PROVIDER` env var (`"memory"` — default, in-memory dummy data in `lib/data/memoria/`, lost on restart — or `"azure"`, Azure SQL Server via the `mssql` package in `lib/data/azure/`). The Azure schema is `lib/data/azure/esquema.sql` (T-SQL, batches separated by `GO`); future migrations go in `lib/data/azure/migraciones/NNN_nombre.sql` and are applied with `npm run db:migrar`. SQL in the repositories uses `$1, $2...` placeholders, which `azure/conexion.ts` translates to `@p1, @p2...`. App code must depend only on the interfaces, never on a specific provider. See `.env.example` for required env vars (`AZURE_SQL_CONNECTION_STRING`).

**Push notifications** (`src/lib/notificaciones`): Web Push (VAPID, `web-push`) for pending signatures on hot work, heights, confined spaces, JSA and STOP (not cellphone entry). Expected signatures per type/status live in `src/config/notificaciones.ts`; only the *next* signature of the sequence (`get_next_signatures`, built on `is_next_approval_signature`) is notified. Sign/create actions call `notify_permit_created` / `notify_permit_signed` (run via `after()`, never block the action). Recipients (`destinatarios.ts`): for permission-based roles only the signers with the most specific scope (subdepartment/department of the permit before command-line/global); provider users get pending-signature notices for provider roles (`requester`/`contractor`/`executor`) when they requested the permit, plus `AVANCE`/`RESULTADO`. Reminders: `PENDIENTE` then `RECORDATORIO` every 15 min (first 3), then hourly, only 08:00–18:00 America/Mexico_City (`reglas.ts`; loop started in `src/instrumentation.ts`, DB lease in `tareas_programadas` for multi-instance; permits idle > 14 days stop). Every send is logged in the immutable `notificaciones_push` table. Each subscription stores the device's app language (`suscripciones_push.idioma`, re-registered when ES/EN changes); `send_push` composes each message per locale via `PushMessage.compose(t)` (texts in `pushMessages`, helpers in `notificaciones/textos.ts`) and logs the Spanish text plus `idiomas`. "Pendientes de mi firma": `/pendientes-firma` page and card on `/inicio` (`pendientes.ts`). Service worker: `public/sw.js`; manifest: `src/app/manifest.ts`; iOS needs the app installed to the home screen (animated tutorial in `InstallTutorial.tsx`). Disabled when `VAPID_*` env vars are missing.

**Languages / i18n** (`src/config/idiomas.ts`, `src/config/mensajes/`, `src/lib/idioma/`): Spanish (base) and English via `use-intl`, no locale in the URL. The locale comes from the `hsea_idioma` cookie set by the ES/EN `LanguageToggle` (header and login), falling back to the browser's `Accept-Language`, then Spanish. UI text lives in `mensajes/es.ts`; `en.ts` is typed with the same `Messages` shape, so a missing or extra key fails the type check. Server components and actions use `await get_translator()`; client components use `useTranslations` (from `use-intl`, provided by `LanguageProvider` in the root layout). Keep stored values as ids/slugs and translate only at render; user-entered text is never translated. The whole UI is translated. Large areas keep their messages in their own module files (`mensajes/permisos_alturas_calientes.ts`, `permisos_confinados_stop_celular.ts`, `contratistas.ts`, `administracion.ts`, each exporting `...Es` and `...En: typeof ...Es`) that are spread into `es.ts`/`en.ts`. Still Spanish by design: stored data (audit details, server log, reasons, user text) and error texts thrown by the data layer. Config catalogs (`config/jsa.ts`, ...) keep their Spanish text as the source for PDFs and validation; the screen translates by id/slug (`jsa.*` messages, hazard/risk catalog in `mensajes/peligros_jsa.ts`). Controlled-form PDFs (FO-xxxx) stay in Spanish. For `?error=` codes use `is_message_key` (`lib/idioma/textos_permiso.ts`) to narrow before calling `t`.

## Styling

Tailwind v4 configured in CSS (`src/app/globals.css` `@theme`), no `tailwind.config`. Use the brand tokens (`brand-navy`, `brand-cyan`, `brand-green`, `neutral-light`, `neutral-dark`, `brand-navy-alt`) rather than arbitrary colors. Headings (`h1`–`h3`) use the display font (Helvetica Neue Condensed Black, loaded from `public/fonts/HelveticaNeue-BlackCond.otf`); body uses Arial.

# Plataforma de gestión digital HSEA

Servicio web en la nube para manejar los permisos de trabajo de colaboradores y proveedores, y llevar el control de contratistas: cada proveedor registra a sus colaboradores con su documentación del IMSS y su DC-3, con perfiles y requisitos documentales distintos según los trabajos que vayan a realizar.

## Reglas del proyecto

### Convenciones de código
- Funciones y métodos en `snake_case`.
- Clases e interfaces en `PascalCase`.
- Variables en `camelCase`.
- Los componentes React se nombran en `PascalCase` (lo exige el framework).
- Evitar `any` en TypeScript.

### Stack
- Next.js y Tailwind CSS.
- Base de datos: Azure SQL Server (`DATA_PROVIDER=azure`); `memory` solo para desarrollo con datos dummy.

### Datos y trazabilidad
- Todas las decisiones de diseño y manejo de datos deben tomar en cuenta la trazabilidad de los datos y de los documentos a guardar.

### Identidad visual
- Títulos: Helvetica Neue Condensed Black.
- Texto normal: Arial Regular.
- Colores principales: `#19243E`, `#65BDCC`, `#3AAA35`.
- Colores secundarios: `#C4C5C5`, `#737472`, `#1F2D4E`.

## Forma de trabajo
- Las pruebas las realizo yo: no ejecutes comandos de "run" (dev, build, start, test).
- No des un resumen de cada implementación nueva; solo avísame que ya quedó.