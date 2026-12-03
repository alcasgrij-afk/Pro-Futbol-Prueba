# Pagos/Devoluciones — Design

## Context

Sub-project 2 of 4 from the broader "uniforms, payments, inventory,
reservation UX" request. Two related gaps in the existing Pago/Venta
domain: (1) no bank-transfer payment method exists anywhere — `GatewayPago`
only has `BAC|NEONET|EFECTIVO|TARJETA|SIMULADO`; (2) no refund/return
concept exists at all — `VentasService.anular()` just flips a venta's
`estado` with no money movement recorded, and reservation cancellation
(`ReservasService.cancelar()`) has never tracked a refund either (a
pre-existing comment in `ClimaModal.tsx` explicitly notes "no automatic
refund exists"). Both gaps sit in the same `Pago`-adjacent domain, so they
ship together.

Scope, per decisions made during brainstorming:
- Bank transfer applies to reservation cobro en sede, reservation abono
  (partial payment), manual charges (arbitraje/conceptos), and academy
  mensualidad payment. It does **not** apply to store checkout
  (`crearVenta`) — that stays `EFECTIVO|TARJETA` only.
- Returns apply at the whole-sale level (not per line item) for store
  purchases, **and** to reservations (refunding a paid reservation when
  it's cancelled).
- Refund method is restricted to `EFECTIVO|TARJETA` — a transfer, once
  sent, isn't something this system reverses.
- Inventory restock-on-return is explicitly deferred to sub-project 3
  (Inventario): this sub-project records the refund; incrementing stock
  back is sub-project 3's job once a stock field exists to increment.
- The existing cierre/caja report (`ReporteCierreDTO`) will net refunds
  against revenue now, rather than leaving that gap for later — a
  refunded sale should not keep counting as income.

## Data Model

```prisma
enum GatewayPago {
  BAC
  NEONET
  EFECTIVO
  TARJETA
  TRANSFERENCIA
  SIMULADO
}

model Reembolso {
  id             String              @id @default(uuid())
  tipoReferencia TipoPagoReferencia  // restricted via DTO to VENTA | RESERVA
  referenciaId   String
  montoQ         Decimal             @db.Decimal(10, 2)
  metodoPago     GatewayPago         // restricted via DTO to EFECTIVO | TARJETA
  nota           String?
  creadoEn       DateTime            @default(now())

  @@map("reembolsos")
}
```

`Reembolso` mirrors `Pago`'s existing polymorphic `tipoReferencia`/
`referenciaId` pattern rather than a dedicated FK per reference type — same
reasoning `Pago` itself uses for everything except its one dedicated
`reservaId` convenience column, which `Reembolso` doesn't need (no join
query depends on it).

## Bank Transfer — Widening

`PagosService.cobrarEfectivo` (the shared private method underlying every
in-person charge) already accepts any `GatewayPago` value — no change
needed there. Only the narrower public-facing signatures restrict to
`EFECTIVO|TARJETA` via `@IsIn([...])` + a TS union, in exactly these 4
places (same pattern, verified identical in each file):

- `apps/api/src/modules/reservas/dto/cobrar-sede.dto.ts`
- `apps/api/src/modules/pagos/dto/cobrar-abono.dto.ts`
- `apps/api/src/modules/pagos/dto/cobrar-manual.dto.ts`
- `apps/api/src/modules/academia/dto/cobrar-mensualidad-sede.dto.ts`

Each becomes `@IsIn([EFECTIVO, TARJETA, TRANSFERENCIA])` / `GatewayPago.EFECTIVO | GatewayPago.TARJETA | GatewayPago.TRANSFERENCIA`, cascaded into the
corresponding service method signatures (`pagos.service.ts` — 
`cobrarReservaSede`, `cobrarAbonoReserva`, `cobrarManual`; 
`mensualidades.service.ts` — `cobrarEnSede`) and the mirrored
`CobrarSedeInput`/`CobrarAbonoInput`/`CobrarManualInput` types plus the
inline `cobrarMensualidadEnSede` param type in `packages/shared-types` /
`apps/web/lib/api-client.ts`.

The existing optional `codigoAutorizacion` field is reused as the
transfer's reference number — no new column. `crearVenta` and its DTO
(`apps/api/src/modules/ventas/dto/crear-venta.dto.ts`) are untouched.

**Frontend:** exactly 3 files share one identical button-group pattern
(`([GatewayPago.EFECTIVO, GatewayPago.TARJETA] as const).map(...)`) that
needs a third option added, plus relabeling the method-specific detail
field (shown only for `TARJETA` today as "Código POS") to also show for
`TRANSFERENCIA` as "No. de referencia" (optional, not required — unlike
the card code's regex requirement):

- `apps/web/app/admin/caja/page.tsx:670` (reservation cobro en sede)
- `apps/web/components/CobrarSaldoModal.tsx:89` (reservation abono)
- `apps/web/components/NuevoCobroModal.tsx:393` (manual charges **and**
  academy mensualidad — this one modal already serves both flows, per
  its existing `cobrarMensualidadEnSede` call at line 153)

## Returns/Refunds

**Venta refund** — widen the existing `PATCH /ventas/:id/anular`
(`apps/api/src/modules/ventas/ventas.controller.ts:30-33`, currently takes
no body) to accept `{ metodoPago: EFECTIVO|TARJETA, montoQ?, nota? }`.
`VentasService.anular()` gains a guard it's missing today (it currently
has no idempotency check at all): reject if the venta is already
`ANULADA` (prevents a duplicate `Reembolso` row from a double-click or
retry). `montoQ` defaults to the venta's full `montoTotalQ`. Creates the
`Reembolso` row, then anulls as today.

**Frontend gap:** there is currently no UI anywhere that calls the
existing `api.anularVenta` — `/admin/caja/productos` is checkout-only (cart
→ `crearVenta`), with no sales history or void action. This sub-project
adds a minimal "Ventas de hoy" list to that page (reusing
`api.listarVentas()`, already implemented) with an "Anular / Reembolsar"
action that prompts for `metodoPago` (and an optional override amount)
before calling the widened endpoint. Without this, the returns use case
would have no way to be exercised at all.

**Reserva refund** — new `POST /payments/reservas/:id/reembolso` on the
existing `PagosController` (money-movement endpoints already live there,
not on `ReservasController` — see the existing `/payments/reservas/:id/saldo`
and `/payments/reservas/:id/abono` routes). Body: `{ metodoPago: EFECTIVO|TARJETA, montoQ?, nota? }`. Defaults `montoQ` to the reserva's paid total
(reusing the existing `saldoReserva` aggregate: sum of `COMPLETADO` pagos),
rejects an override exceeding that. Creates the `Reembolso`, then calls the
existing `ReservasService.cancelar()` to actually cancel.

**Frontend:** `apps/web/app/(dashboard)/reservas/page.tsx`'s existing
cancel flow (the `ConfirmarModal` triggered by the "Cancelar" button,
lines ~105-297) gets a conditional refund-method prompt, shown only when
`modal.reserva.pagadoQ > 0` (that field already exists on `ReservaDTO`,
no extra fetch needed). A reserva with nothing collected cancels exactly
as it does today — plain, no prompt.

## Cierre Report — Netting Refunds

`ReportesService.cierre()` (`apps/api/src/modules/reportes/reportes.service.ts:79-178`)
adds a fourth parallel query alongside its existing `pagos`/`gastos`/`ventas`
queries: `prisma.reembolso.findMany({ where: { creadoEn: { gte, lte } } })`,
summed into a `reembolsos: { totalQ, cantidad }` block on the returned
object (and `ReporteCierreDTO`/`ReporteCierreParaExportar`/the Excel
export's "Resumen" sheet — same pattern `gastos` already uses there).
`netoQ` changes from `ingresos - gastos` to `ingresos - gastos - reembolsos`.

## Validation

- `Reembolso.montoQ` must be `> 0` and must not exceed what was actually
  collected (venta's `montoTotalQ`, or the reserva's paid total via
  `saldoReserva`).
- `Reembolso.metodoPago` restricted to `EFECTIVO|TARJETA` at the DTO level
  (reuse the same `@IsIn` pattern as the cobro DTOs).
- Anulling an already-`ANULADA` venta is a 400, not a silent no-op (new
  guard, closes a latent idempotency gap while touching this method
  anyway).

## Testing

- Service unit tests: `VentasService.anular()` rejects a second anulación
  on an already-void venta; creates exactly one `Reembolso` row with the
  right `montoQ`/`metodoPago`; defaults `montoQ` to `montoTotalQ` when not
  overridden.
- Service unit tests: the new reserva-refund method rejects a `montoQ`
  exceeding the paid total; creates the `Reembolso`; calls through to
  `cancelar()`.
- `ReportesService.cierre()` unit test: a `Reembolso` row reduces `netoQ`
  by its amount and appears in the `reembolsos` block.
- Manual/Playwright check (only if asked for, per standing preference):
  widen a cobro form, select Transferencia, confirm the reference-number
  field swaps label and isn't required; anular a venta from the new list,
  confirm the cierre report's `netoQ` drops by the refunded amount.
