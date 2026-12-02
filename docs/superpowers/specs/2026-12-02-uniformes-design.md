# Uniformes — Design

## Context

Profutbol orders jerseys (and sometimes goalkeeper gloves / balls) from an
external vendor ("MR") on behalf of players. Today there is no record of
these orders anywhere in the system — no way to track what was requested,
whether MR has shipped it to Profutbol, whether it's reached the parent, or
to generate the purchase-order list MR needs to manufacture the batch. This
is sub-project 1 of 4 from the broader "uniforms, payments, inventory,
reservation UX" request; it's first because nothing else depends on it.

Goal: a `PedidoUniforme` (uniform order) record with jersey customization,
optional glove/ball sizing, two-stage delivery tracking (MR→Profutbol,
Profutbol→parent), two filtered reports with print, and an Excel export
MR can use as a purchase order.

## Data Model

New Prisma model and two small enums, in `apps/api/prisma/schema.prisma`:

```prisma
enum TallaGuante {
  GRANDE
  MEDIANO
  PEQUENO
}

enum TallaBalon {
  T3
  T4
  T5
}

model PedidoUniforme {
  id               String       @id @default(cuid())
  clienteId        String?
  cliente          Cliente?     @relation(fields: [clienteId], references: [id])
  nombreJugador    String
  telefonoContacto String?
  numero           Int?
  tallaCamiseta    String
  nombreEspalda    String?
  tallaGuante      TallaGuante?
  tallaBalon       TallaBalon?
  recibidoDeMR     Boolean      @default(false)
  fechaRecibido    DateTime?
  entregadoPadre   Boolean      @default(false)
  fechaEntregado   DateTime?
  creadoEn         DateTime     @default(now())
}
```

Notes:
- `tallaCamiseta` is a free-text string, not an enum — jersey size sets vary
  by vendor/age range ("8", "10", "S", "M", "L", "XL"); glove and ball sizes
  are fixed, small sets, so those stay enums.
- `clienteId` is nullable (walk-in case). When null, `nombreJugador` +
  `telefonoContacto` are the only contact info on the order.
- There is no separate "pending — out of stock" flag. That state is
  derived: `!recibidoDeMR` *is* "pending, MR hasn't shipped it yet."
  `entregadoPadre` can only become `true` once `recibidoDeMR` is `true` —
  enforced in the service layer (400 on violation), not the DB, since
  Prisma can't express a cross-column check constraint portably.

## Components

- Backend module `apps/api/src/modules/uniformes/` (mirrors the shape of
  the existing `gastos` module: `uniformes.controller.ts`,
  `uniformes.service.ts`, `dto/crear-pedido-uniforme.dto.ts`,
  `dto/actualizar-estado.dto.ts`).
- `@Roles(ADMIN, RECEPCION)` on every endpoint — both staff roles manage
  uniform orders day-to-day; this isn't an admin-only control like
  Reportes/VIP.
- Frontend: new `apps/web/app/admin/uniformes/page.tsx`. One form
  (cliente-picker with a "walk-in" toggle that swaps to free-text
  name+phone), one list with the two status checkboxes, two report tabs,
  and an "Exportar para MR" button.
- Reuses `ExcelExportService`
  (`apps/api/src/modules/reportes/exportacion/excel-export.service.ts`) for
  the MR export — no second Excel library or service.
- Reuses the existing report print pattern already used under
  `apps/web/app/admin/reportes/` for the two new report tabs, rather than
  building a new print mechanism.

## Endpoints

- `POST /uniformes` — create.
- `GET /uniformes` — list (filter by `recibidoDeMR`/`entregadoPadre`).
- `PATCH /uniformes/:id/recibido` — mark received from MR (sets
  `fechaRecibido`).
- `PATCH /uniformes/:id/entregado` — mark delivered to parent (sets
  `fechaEntregado`); 400 if `recibidoDeMR` is still `false`.
- `GET /uniformes/reporte/recibidos` — rows where `recibidoDeMR = true`.
- `GET /uniformes/reporte/entregados` — rows where `entregadoPadre = true`,
  joined with cliente/contact info for the parent-facing report.
- `GET /uniformes/exportar-mr` — Excel of all `recibidoDeMR = false` rows
  (number, player name, jersey size, back name, glove/ball size, contact).

## Validation

- Creation requires either `clienteId`, or both `nombreJugador` and
  `telefonoContacto` (walk-in).
- `telefonoContacto`, when present, follows the same 8-digit format already
  validated on the public booking form (`reservar/page.tsx`).
- `tallaCamiseta` and `nombreJugador` are always required (every order is
  for a jersey; glove/ball are optional add-ons).

## Testing

- Service unit test: marking `entregado` with `recibidoDeMR = false` throws
  a 400.
- Service unit test: creation fails with neither `clienteId` nor
  walk-in name+phone.
- Manual/Playwright check: create an order, mark received, confirm it
  appears in the "recibidos" report and the MR export drops it; mark
  delivered, confirm it moves to the "entregados" report instead.
