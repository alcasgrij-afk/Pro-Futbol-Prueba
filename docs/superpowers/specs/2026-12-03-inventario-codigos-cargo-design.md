# Inventario + códigos de cargo — design spec

Status: approved by user in chat, pending written review.
Sub-project 3 of the queued post-pagos/devoluciones backlog (sub-project 4 is
Reservas UX fixes, not covered here).

## Objective

Today `Producto` (tienda items sold via Caja/Venta) has zero stock tracking —
any quantity can be sold regardless of what's actually on the shelf. There is
also no tracking at all for non-sale gear (balls, cones, uniform stock, field
equipment). This adds:

1. Real stock for `Producto`, enforced at sale time.
2. A separate inventory for equipment/gear that isn't sold.
3. A short internal `codigo` field on `ConceptoPago` for report filtering
   (unrelated subsystem, bundled here because it's a one-field addition the
   user asked for alongside this work).

## Out of scope (explicit)

- Barcode/camera scanning — manual text SKU field only.
- Check-out/check-in (who currently has an item) for equipment — stock counts
  only, no borrower workflow.
- External accounting export for `ConceptoPago.codigo` — internal
  reporting/filtering only, no integration with outside systems.
- Item-level partial returns — see "Known limitation" below.
- Low-stock badge threshold is a hardcoded constant (5 units), not a
  per-item/admin-configurable setting — add configurability only if it's
  actually needed later.

## Data model

```prisma
model Producto {
  // ...existing fields unchanged...
  stock Int @default(0)
}

model ItemEquipo {
  id        String   @id @default(uuid())
  nombre    String
  categoria String?
  stock     Int      @default(0)
  activo    Boolean  @default(true)
  creadoEn  DateTime @default(now())

  @@map("items_equipo")
}

enum TipoItemInventario {
  PRODUCTO
  EQUIPO
}

enum TipoMovimientoInventario {
  VENTA
  ANULACION
  RESTOCK
  AJUSTE
  PERDIDA
}

/// Log de cambios de stock, uno por Producto o ItemEquipo. Reusa el patron
/// polimorfico tipoReferencia/referenciaId ya usado en Pago/Reembolso.
model MovimientoInventario {
  id                     String                    @id @default(uuid())
  tipoItem               TipoItemInventario
  itemId                 String
  tipoMovimiento         TipoMovimientoInventario
  cantidad               Int // delta con signo: negativo en VENTA, positivo en RESTOCK/ANULACION
  motivo                 String?
  referenciaId           String? // p.ej. ventaId cuando tipoMovimiento = VENTA | ANULACION
  registradoPorUsuarioId String?
  creadoEn               DateTime                  @default(now())

  @@index([tipoItem, itemId])
  @@map("movimientos_inventario")
}

model ConceptoPago {
  // ...existing fields unchanged...
  codigo String?
}
```

Migration: additive only (new columns default/nullable, new tables/enums).
Existing `Producto` rows backfill `stock = 0` — real counts are entered once
via the new admin screen after this ships.

`itemId`/`referenciaId` are plain strings, not FKs, matching how
`Pago.referenciaId` already works in this codebase — avoids a two-column
polymorphic FK that Prisma can't express natively.

## Sale/void integration

`VentasService.crear` (inside its existing transaction):
1. For each line, load the `Producto` and check `producto.stock >= cantidad`.
   If not, throw `BadRequestException` naming the product and the shortfall
   (e.g. `"Stock insuficiente de <nombre>: pedido 5, disponible 2."`). Nothing
   is partially committed — same all-or-nothing shape the method already has.
2. On success: decrement `Producto.stock` and write one `MovimientoInventario`
   per line (`tipoItem: PRODUCTO`, `tipoMovimiento: VENTA`, `cantidad:
   -line.cantidad`, `referenciaId: venta.id`).

`VentasService.anular`:
- **Full void** (`montoQ` omitted, or equals `venta.montoTotalQ`): restore
  stock for every line (`tipoMovimiento: ANULACION`, `cantidad:
  +line.cantidad`, `referenciaId: venta.id`).
- **Partial refund** (`montoQ < montoTotalQ`): stock is left untouched.

### Known limitation (accepted, not fixed here)

A partial refund in `anular` only carries a monetary amount — it doesn't say
*which* units were returned. Restoring stock on a partial refund would be a
guess (e.g. assuming proportional return), so this ships without it. If the
business starts doing partial *item* returns regularly, that needs its own
design (likely: `anular` taking a list of `{ventaItemId, cantidad}` instead
of a flat `montoQ`) — flagged here, not built.

## Equipment (`ItemEquipo`)

Unlike `Producto`, nothing else creates these records, so this module needs
its own CRUD:
- `GET /items-equipo?activo=true` — list.
- `POST /items-equipo` — create (nombre, categoria?, stock inicial).
- `PATCH /items-equipo/:id` — edit nombre/categoria/activo.

Stock changes always go through the movement endpoint below — `PATCH` never
touches `stock` directly, so every change is logged.

## Movements endpoint (shared by Producto + ItemEquipo)

- `POST /movimientos-inventario` — body: `{ tipoItem, itemId,
  tipoMovimiento: RESTOCK | AJUSTE | PERDIDA, cantidad, motivo? }`.
  `motivo` is required (`@ValidateIf`) when `tipoMovimiento` is `AJUSTE` or
  `PERDIDA` — optional for `RESTOCK`. Applies the delta to the target's
  `stock` and writes the `MovimientoInventario` row in one transaction;
  rejects if the resulting stock would go negative.
- `GET /movimientos-inventario?tipoItem=&itemId=&desde=&hasta=` — history,
  same `desde`/`hasta` filter shape already used in `VentasService.listar`.

`VENTA`/`ANULACION` movements are never created through this endpoint — only
internally by `VentasService`, same pattern as `Reembolso` only being created
by `VentasService.anular`/the reservation cancel path, not its own public
write endpoint.

## Admin UI

New `/admin/inventario` page, two tabs (reusing the existing table/modal
styling from `/admin/caja/productos` and `/admin/pagos` — no new UI
primitives):

- **Productos**: table of existing Productos with current stock and a
  low-stock badge (red, hardcoded threshold `stock <= 5`). A "Restock/Ajustar"
  action opens a modal (tipoMovimiento select, cantidad, motivo) that calls
  the movements endpoint. Expandable/linked movement history per product.
- **Equipo**: same restock/history UI, plus create/deactivate for
  `ItemEquipo` (nothing else manages these records).

`ConceptoPago.codigo`: one new text input in the existing "Catálogos" tab of
`/admin/pagos` (`ActualizarConceptoPagoDto` gains `codigo?: string`) — no new
screen.

## Testing

- `ventas.service.spec.ts`: stock-sufficient sale decrements + logs movement;
  insufficient stock rejects and creates nothing; full `anular` restores
  stock + logs `ANULACION`; partial `anular` leaves stock untouched.
- New `movimientos-inventario.service.spec.ts`: RESTOCK/AJUSTE/PERDIDA apply
  correct deltas, negative-resulting-stock rejected, motivo required for
  AJUSTE/PERDIDA.
- New `items-equipo.service.spec.ts`: basic CRUD.
- Browser smoke (per project convention — Playwright against real
  Docker/Postgres, not mocks): sell a product to zero stock, confirm next
  sale blocked with the exact error shown in the UI; restock; void a sale and
  confirm stock restored; low-stock badge appears at the threshold.
