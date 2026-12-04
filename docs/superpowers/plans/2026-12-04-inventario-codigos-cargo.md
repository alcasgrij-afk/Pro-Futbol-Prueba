# Inventario + códigos de cargo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add real stock tracking to `Producto` (enforced at sale/void time), a
separate inventory for non-sale equipment (`ItemEquipo`), a polymorphic
movement log (`MovimientoInventario`), and an internal `codigo` field on
`ConceptoPago` for report filtering.

**Architecture:** Mirrors the `Pago`/`Reembolso` polymorphic pattern already
in this codebase: `MovimientoInventario` references `Producto` or
`ItemEquipo` via `tipoItem`/`itemId` (plain strings, no FK), the same way
`Pago.referenciaId` already works. `VentasService` gets stock-check/
decrement/restore logic inline (no new module dependency); `ItemEquipo` and
`MovimientoInventario` each get their own small CRUD module, following the
exact file layout of the existing `productos`/`gastos` modules.

**Tech Stack:** NestJS + Prisma (API), Next.js App Router (web), shared
types in `packages/shared-types`. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-03-inventario-codigos-cargo-design.md`

## Global Constraints

- Migration is additive-only: new nullable/defaulted columns, new tables,
  new enums. No existing column is dropped or retyped.
- `itemId`/`referenciaId` on `MovimientoInventario` are plain strings, not
  FKs — matches `Pago.referenciaId`'s existing pattern.
- No barcode/camera scanning — manual text fields only.
- No check-out/check-in (who currently holds an item) for `ItemEquipo` —
  stock counts only.
- No external accounting export for `ConceptoPago.codigo` — internal
  report filtering only.
- No item-level partial returns: a partial `anular` (montoQ < montoTotalQ)
  leaves stock untouched (documented known limitation, not built).
- Low-stock badge threshold is a hardcoded constant (`5`), not
  per-item/admin-configurable.
- `VENTA`/`ANULACION` movements are only ever created internally by
  `VentasService` — never through the public `POST /movimientos-inventario`
  endpoint (same shape as `Reembolso`, which only `VentasService.anular`/
  the reservation-cancel path create, never its own public write endpoint).
- `PATCH /items-equipo/:id` never touches `stock` directly — every stock
  change goes through `POST /movimientos-inventario` so it's always logged.

---

### Task 1: Prisma schema + migration

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/20261204120000_inventario_codigos_cargo/migration.sql`

**Interfaces:**
- Produces: `Producto.stock: number` (default 0); new models `ItemEquipo`,
  `MovimientoInventario`; new enums `TipoItemInventario` (`PRODUCTO`,
  `EQUIPO`), `TipoMovimientoInventario` (`VENTA`, `ANULACION`, `RESTOCK`,
  `AJUSTE`, `PERDIDA`); `ConceptoPago.codigo: string | null`.

No live Postgres is available in this environment (confirmed via
`docker compose ps` in the prior sub-project's session) — the migration SQL
is hand-written to match exactly what `prisma migrate dev` would generate,
same approach already used for migration
`20261203120000_pagos_devoluciones`. It must be verified against a real
database (`npx prisma migrate deploy`) before this ships to production — flag
this to the user, don't attempt to run it here.

- [ ] **Step 1: Add `stock` to `Producto`**

In `apps/api/prisma/schema.prisma`, find:

```prisma
model Producto {
  id        String            @id @default(uuid())
  nombre    String
  categoria ProductoCategoria
  precioQ   Decimal           @db.Decimal(10, 2)
  activo    Boolean           @default(true)
  items     VentaItem[]
  creadoEn  DateTime          @default(now())

  @@map("productos")
}
```

Replace with:

```prisma
model Producto {
  id        String            @id @default(uuid())
  nombre    String
  categoria ProductoCategoria
  precioQ   Decimal           @db.Decimal(10, 2)
  activo    Boolean           @default(true)
  stock     Int               @default(0)
  items     VentaItem[]
  creadoEn  DateTime          @default(now())

  @@map("productos")
}
```

- [ ] **Step 2: Add `codigo` to `ConceptoPago`**

Find:

```prisma
model ConceptoPago {
  id       String   @id @default(uuid())
  nombre   String
  activo   Boolean  @default(true)
  creadoEn DateTime @default(now())

  @@map("conceptos_pago")
}
```

Replace with:

```prisma
model ConceptoPago {
  id       String   @id @default(uuid())
  nombre   String
  codigo   String?
  activo   Boolean  @default(true)
  creadoEn DateTime @default(now())

  @@map("conceptos_pago")
}
```

- [ ] **Step 3: Append the new enums and models at the end of the file**

At the very end of `apps/api/prisma/schema.prisma` (after the `ConceptoPago`
model's closing `}`), append:

```prisma

// ---------- Inventario (sub-proyecto 3) ----------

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

/// Equipo/gear que no se vende (balones, conos, uniformes de practica, etc.)
/// — solo conteo de stock, sin flujo de check-out/check-in.
model ItemEquipo {
  id        String   @id @default(uuid())
  nombre    String
  categoria String?
  stock     Int      @default(0)
  activo    Boolean  @default(true)
  creadoEn  DateTime @default(now())

  @@map("items_equipo")
}

/// Log de cambios de stock de un Producto o ItemEquipo. Reusa el patron
/// polimorfico tipoReferencia/referenciaId ya usado en Pago/Reembolso
/// (tipoItem/itemId aqui), sin FK real por la misma razon: Prisma no
/// expresa una FK polimorfica de dos columnas.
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
```

- [ ] **Step 4: Write the migration SQL**

Create `apps/api/prisma/migrations/20261204120000_inventario_codigos_cargo/migration.sql`:

```sql
-- AlterTable
ALTER TABLE "productos" ADD COLUMN "stock" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "conceptos_pago" ADD COLUMN "codigo" TEXT;

-- CreateEnum
CREATE TYPE "TipoItemInventario" AS ENUM ('PRODUCTO', 'EQUIPO');

-- CreateEnum
CREATE TYPE "TipoMovimientoInventario" AS ENUM ('VENTA', 'ANULACION', 'RESTOCK', 'AJUSTE', 'PERDIDA');

-- CreateTable
CREATE TABLE "items_equipo" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "categoria" TEXT,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "items_equipo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimientos_inventario" (
    "id" TEXT NOT NULL,
    "tipoItem" "TipoItemInventario" NOT NULL,
    "itemId" TEXT NOT NULL,
    "tipoMovimiento" "TipoMovimientoInventario" NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "motivo" TEXT,
    "referenciaId" TEXT,
    "registradoPorUsuarioId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_inventario_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "movimientos_inventario_tipoItem_itemId_idx" ON "movimientos_inventario"("tipoItem", "itemId");
```

- [ ] **Step 5: Validate the schema parses**

Run: `cd apps/api && npx prisma validate`
Expected: `The schema at prisma/schema.prisma is valid 🚀`
(This only checks syntax — it does not touch any database, so it works
without Postgres running.)

- [ ] **Step 6: Commit**

```bash
git add apps/api/prisma/schema.prisma apps/api/prisma/migrations/20261204120000_inventario_codigos_cargo/migration.sql
git commit -m "feat(inventario): stock en Producto, ItemEquipo, MovimientoInventario y codigo en ConceptoPago"
```

---

### Task 2: Shared-types

**Files:**
- Modify: `packages/shared-types/src/index.ts`

**Interfaces:**
- Consumes: nothing from other tasks (pure type definitions).
- Produces: `TipoItemInventario`, `TipoMovimientoInventario` enums;
  `ItemEquipoDTO`, `MovimientoInventarioDTO` interfaces; `CrearItemEquipoInput`,
  `ActualizarItemEquipoInput`, `CrearMovimientoInventarioInput` interfaces;
  `ProductoDTO.stock: number`; `ConceptoPagoDTO.codigo?: string | null`. Every
  later backend/frontend task imports these exact names.

- [ ] **Step 1: Add `stock` to `ProductoDTO`**

Find (around line 438):

```typescript
export interface ProductoDTO {
  id: string;
  nombre: string;
  categoria: ProductoCategoria;
  precioQ: number;
  activo: boolean;
  creadoEn: string;
}
```

Replace with:

```typescript
export interface ProductoDTO {
  id: string;
  nombre: string;
  categoria: ProductoCategoria;
  precioQ: number;
  activo: boolean;
  stock: number;
  creadoEn: string;
}
```

- [ ] **Step 2: Add `codigo` to `ConceptoPagoDTO`**

Find (around line 587):

```typescript
export interface ConceptoPagoDTO {
  id: string;
  nombre: string;
  activo: boolean;
  creadoEn: string;
}
```

Replace with:

```typescript
export interface ConceptoPagoDTO {
  id: string;
  nombre: string;
  codigo?: string | null;
  activo: boolean;
  creadoEn: string;
}
```

- [ ] **Step 3: Append the new inventario types at the end of the file**

At the very end of `packages/shared-types/src/index.ts` (after the
`ReporteCierreDTO` interface's closing `}`), append:

```typescript

// ---------- Inventario (sub-proyecto 3) ----------

export enum TipoItemInventario {
  PRODUCTO = 'PRODUCTO',
  EQUIPO = 'EQUIPO',
}

export enum TipoMovimientoInventario {
  VENTA = 'VENTA',
  ANULACION = 'ANULACION',
  RESTOCK = 'RESTOCK',
  AJUSTE = 'AJUSTE',
  PERDIDA = 'PERDIDA',
}

export interface ItemEquipoDTO {
  id: string;
  nombre: string;
  categoria?: string | null;
  stock: number;
  activo: boolean;
  creadoEn: string;
}

export interface MovimientoInventarioDTO {
  id: string;
  tipoItem: TipoItemInventario;
  itemId: string;
  tipoMovimiento: TipoMovimientoInventario;
  cantidad: number;
  motivo?: string | null;
  referenciaId?: string | null;
  registradoPorUsuarioId?: string | null;
  creadoEn: string;
}

export interface CrearItemEquipoInput {
  nombre: string;
  categoria?: string;
  stock?: number;
}

export interface ActualizarItemEquipoInput {
  nombre?: string;
  categoria?: string;
  activo?: boolean;
}

/** Movimiento manual de stock. VENTA/ANULACION los crea VentasService internamente. */
export interface CrearMovimientoInventarioInput {
  tipoItem: TipoItemInventario;
  itemId: string;
  tipoMovimiento: TipoMovimientoInventario.RESTOCK | TipoMovimientoInventario.AJUSTE | TipoMovimientoInventario.PERDIDA;
  cantidad: number;
  motivo?: string;
}
```

- [ ] **Step 4: Build shared-types to catch type errors**

Run: `npm run build -w packages/shared-types`
Expected: builds clean, no TS errors.

- [ ] **Step 5: Commit**

```bash
git add packages/shared-types/src/index.ts
git commit -m "feat(inventario): tipos compartidos para stock, ItemEquipo y movimientos"
```

---

### Task 3: `VentasService` stock integration

**Files:**
- Modify: `apps/api/src/modules/ventas/ventas.service.ts`
- Test: `apps/api/src/modules/ventas/ventas.service.spec.ts`

**Interfaces:**
- Consumes: `TipoItemInventario`, `TipoMovimientoInventario` from
  `@profutbol/shared-types` (Task 2); `Producto.stock`,
  `MovimientoInventario` model (Task 1, via `this.prisma.movimientoInventario`).
- Produces: `VentasService.crear` now rejects on insufficient stock and
  logs a `VENTA` movement per line; `VentasService.anular` restores stock
  and logs an `ANULACION` movement per line, only on a full-amount void.

Note: the spec describes this as happening "inside crear's existing
transaction" — there is no `prisma.$transaction` in the current method (it's
a plain sequence of `await`s, same as `anular`). This task keeps that exact
style rather than introducing a new transaction wrapper — it's a bigger,
unrelated change to the method's atomicity that the spec didn't actually ask
for; the stock check already runs before any write (see Step 3), so a
rejected sale still creates nothing, matching today's all-or-nothing shape
for the rejection path.

- [ ] **Step 1: Update existing test fixtures so current tests still pass**

In `apps/api/src/modules/ventas/ventas.service.spec.ts`, in the
`describe('VentasService.crear', ...)` block, change the `producto` fixture
and `prisma` mock:

```typescript
  const producto = { id: 'prod-1', nombre: 'Agua', precioQ: '10', stock: 10 };

  beforeEach(() => {
    prisma = {
      producto: {
        findMany: jest.fn().mockResolvedValue([producto]),
        update: jest.fn().mockResolvedValue({}),
      },
      venta: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: 'venta-1', clienteId: data.clienteId ?? null, montoTotalQ: data.montoTotalQ, items: [] }),
        ),
      },
      movimientoInventario: { create: jest.fn().mockResolvedValue({}) },
    };
```

(Only the `producto` constant and the `prisma` object change — everything
else in that `describe` block stays as-is.)

- [ ] **Step 2: Write the new failing tests for `crear`**

Add inside `describe('VentasService.crear', ...)`, after the existing
`'rechaza un item con producto inexistente'` test:

```typescript
  it('rechaza la venta cuando el stock es insuficiente', async () => {
    prisma.producto.findMany.mockResolvedValue([{ ...producto, stock: 1 }]);

    await expect(
      service.crear({ items: [{ productoId: 'prod-1', cantidad: 2 }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.venta.create).not.toHaveBeenCalled();
    expect(pagosService.cobrarEfectivo).not.toHaveBeenCalled();
  });

  it('decrementa el stock y registra un movimiento VENTA por cada linea', async () => {
    await service.crear({ items: [{ productoId: 'prod-1', cantidad: 2 }] });

    expect(prisma.producto.update).toHaveBeenCalledWith({
      where: { id: 'prod-1' },
      data: { stock: { decrement: 2 } },
    });
    expect(prisma.movimientoInventario.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tipoItem: TipoItemInventario.PRODUCTO,
        itemId: 'prod-1',
        tipoMovimiento: TipoMovimientoInventario.VENTA,
        cantidad: -2,
        referenciaId: 'venta-1',
      }),
    });
  });
```

Add the import at the top of the file alongside the existing
`@profutbol/shared-types` import:

```typescript
import { GatewayPago, TipoItemInventario, TipoMovimientoInventario, TipoPagoReferencia } from '@profutbol/shared-types';
```

- [ ] **Step 3: Run tests to verify the new ones fail**

Run: `npm run test -w apps/api -- ventas.service.spec.ts`
Expected: the two new tests FAIL (`producto.update`/`movimientoInventario.create` not called, or stock not checked); the pre-existing tests in this file now fail too, since the fixture changed shape but the implementation hasn't — that's expected at this step.

- [ ] **Step 4: Implement the stock check, decrement, and movement logging in `crear`**

In `apps/api/src/modules/ventas/ventas.service.ts`, replace the `crear`
method body with:

```typescript
  async crear(dto: CrearVentaDto) {
    const cliente = dto.clienteTelefono
      ? await this.clientesService.buscarOCrear(dto.clienteTelefono, dto.clienteNombre ?? '')
      : null;

    const productos = await this.prisma.producto.findMany({
      where: { id: { in: dto.items.map((i) => i.productoId) } },
    });
    const productosPorId = new Map(productos.map((p) => [p.id, p]));

    const lineas = dto.items.map((item) => {
      const producto = productosPorId.get(item.productoId);
      if (!producto) throw new BadRequestException(`Producto ${item.productoId} no encontrado.`);
      if (producto.stock < item.cantidad) {
        throw new BadRequestException(
          `Stock insuficiente de ${producto.nombre}: pedido ${item.cantidad}, disponible ${producto.stock}.`,
        );
      }
      const precioUnitarioQ = Number(producto.precioQ);
      return {
        productoId: producto.id,
        nombreSnapshot: producto.nombre,
        cantidad: item.cantidad,
        precioUnitarioQ,
        subtotalQ: precioUnitarioQ * item.cantidad,
      };
    });

    const montoTotalQ = lineas.reduce((acc, l) => acc + l.subtotalQ, 0);

    const venta = await this.prisma.venta.create({
      data: {
        clienteId: cliente?.id,
        montoTotalQ,
        notas: dto.notas,
        items: { create: lineas },
      },
      include: { items: true, cliente: true },
    });

    for (const linea of lineas) {
      await this.prisma.producto.update({
        where: { id: linea.productoId },
        data: { stock: { decrement: linea.cantidad } },
      });
      await this.prisma.movimientoInventario.create({
        data: {
          tipoItem: TipoItemInventario.PRODUCTO,
          itemId: linea.productoId,
          tipoMovimiento: TipoMovimientoInventario.VENTA,
          cantidad: -linea.cantidad,
          referenciaId: venta.id,
        },
      });
    }

    const pago = await this.pagosService.cobrarEfectivo({
      tipoReferencia: TipoPagoReferencia.VENTA,
      referenciaId: venta.id,
      montoQ: montoTotalQ,
      gateway: dto.metodoPago,
      codigoAutorizacion: dto.codigoAutorizacion,
    });

    return { ...venta, numeroRecibo: pago.numeroRecibo, gateway: pago.gateway, codigoAutorizacion: pago.codigoAutorizacion };
  }
```

- [ ] **Step 5: Run tests to verify `crear`'s tests pass**

Run: `npm run test -w apps/api -- ventas.service.spec.ts`
Expected: all tests in `describe('VentasService.crear', ...)` PASS. The
`describe('VentasService.anular', ...)` tests still fail at this point
(expected — Step 6 below hasn't happened yet).

- [ ] **Step 6: Update the `anular` test fixtures and write the new failing tests**

In `describe('VentasService.anular', ...)`, update the `beforeEach`'s
`prisma` mock to add `producto.update` and `movimientoInventario.create`,
and give the venta fixture one item with a `productoId`:

```typescript
  beforeEach(() => {
    prisma = {
      venta: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'venta-1',
          estado: 'COMPLETADA',
          montoTotalQ: '150',
          items: [{ productoId: 'prod-1', cantidad: 3 }],
          cliente: null,
        }),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'venta-1', estado: data.estado })),
      },
      reembolso: { create: jest.fn().mockResolvedValue({ id: 'reembolso-1' }) },
      producto: { update: jest.fn().mockResolvedValue({}) },
      movimientoInventario: { create: jest.fn().mockResolvedValue({}) },
    };
```

The existing 4 tests in this `describe` block already pass `montoQ: 50` or
no `montoQ` against `montoTotalQ: '150'` — those don't change. Add two new
tests after the existing `'rechaza anular una venta ya anulada'` test:

```typescript
  it('restaura el stock y registra ANULACION por cada linea cuando el reembolso es por el total', async () => {
    await service.anular('venta-1', { metodoPago: GatewayPago.EFECTIVO });

    expect(prisma.producto.update).toHaveBeenCalledWith({
      where: { id: 'prod-1' },
      data: { stock: { increment: 3 } },
    });
    expect(prisma.movimientoInventario.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tipoItem: TipoItemInventario.PRODUCTO,
        itemId: 'prod-1',
        tipoMovimiento: TipoMovimientoInventario.ANULACION,
        cantidad: 3,
        referenciaId: 'venta-1',
      }),
    });
  });

  it('no toca el stock cuando el reembolso es parcial', async () => {
    await service.anular('venta-1', { metodoPago: GatewayPago.EFECTIVO, montoQ: 50 });

    expect(prisma.producto.update).not.toHaveBeenCalled();
    expect(prisma.movimientoInventario.create).not.toHaveBeenCalled();
  });
```

- [ ] **Step 7: Run tests to verify the new `anular` tests fail**

Run: `npm run test -w apps/api -- ventas.service.spec.ts`
Expected: the two new `anular` tests FAIL (stock restore not implemented
yet); the rest of the file passes (Step 5 already made `crear` pass, and
the pre-existing `anular` tests don't touch stock).

- [ ] **Step 8: Implement stock restore in `anular`**

Replace the `anular` method body with:

```typescript
  async anular(
    id: string,
    dto: { metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA; montoQ?: number; nota?: string },
  ) {
    const venta = await this.obtenerPorId(id);
    if (venta.estado === EstadoVenta.ANULADA) {
      throw new BadRequestException('La venta ya fue anulada.');
    }

    const montoTotalQ = Number(venta.montoTotalQ);
    const montoQ = dto.montoQ ?? montoTotalQ;
    if (montoQ <= 0 || montoQ > montoTotalQ) {
      throw new BadRequestException(
        `El monto del reembolso (Q${montoQ}) debe ser mayor a 0 y no exceder el total de la venta (Q${montoTotalQ}).`,
      );
    }

    await this.prisma.reembolso.create({
      data: {
        tipoReferencia: TipoPagoReferencia.VENTA,
        referenciaId: id,
        montoQ,
        metodoPago: dto.metodoPago,
        nota: dto.nota,
      },
    });

    if (montoQ === montoTotalQ) {
      for (const item of venta.items) {
        if (!item.productoId) continue;
        await this.prisma.producto.update({
          where: { id: item.productoId },
          data: { stock: { increment: item.cantidad } },
        });
        await this.prisma.movimientoInventario.create({
          data: {
            tipoItem: TipoItemInventario.PRODUCTO,
            itemId: item.productoId,
            tipoMovimiento: TipoMovimientoInventario.ANULACION,
            cantidad: item.cantidad,
            referenciaId: id,
          },
        });
      }
    }

    return this.prisma.venta.update({ where: { id }, data: { estado: EstadoVenta.ANULADA } });
  }
```

- [ ] **Step 9: Run the full file to verify everything passes**

Run: `npm run test -w apps/api -- ventas.service.spec.ts`
Expected: all tests PASS.

- [ ] **Step 10: Commit**

```bash
git add apps/api/src/modules/ventas/ventas.service.ts apps/api/src/modules/ventas/ventas.service.spec.ts
git commit -m "feat(inventario): VentasService valida y actualiza stock en venta/anulacion"
```

---

### Task 4: `ItemEquipo` module (backend)

**Files:**
- Create: `apps/api/src/modules/items-equipo/dto/item-equipo.dto.ts`
- Create: `apps/api/src/modules/items-equipo/items-equipo.service.ts`
- Create: `apps/api/src/modules/items-equipo/items-equipo.controller.ts`
- Create: `apps/api/src/modules/items-equipo/items-equipo.module.ts`
- Create: `apps/api/src/modules/items-equipo/items-equipo.service.spec.ts`
- Modify: `apps/api/src/app.module.ts`

**Interfaces:**
- Consumes: `ItemEquipo` Prisma model (Task 1).
- Produces: `GET /items-equipo?activo=true`, `POST /items-equipo`,
  `PATCH /items-equipo/:id`. Nothing else in this plan reads
  `ItemsEquipoService` directly — Task 5's movement endpoint updates
  `ItemEquipo.stock` via `this.prisma` directly, same as it does for
  `Producto`, so there's no cross-module dependency to wire.

This mirrors `apps/api/src/modules/productos/` file-for-file — same
constructor shape, same route/role split (listing open to `RECEPCION`,
writes `ADMIN`-only).

- [ ] **Step 1: Write the DTOs**

Create `apps/api/src/modules/items-equipo/dto/item-equipo.dto.ts`:

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Min, MinLength } from 'class-validator';

export class CrearItemEquipoDto {
  @ApiProperty({ example: 'Balon No. 5' })
  @IsString()
  @MinLength(2)
  nombre: string;

  @ApiPropertyOptional({ example: 'Balones' })
  @IsOptional()
  @IsString()
  categoria?: string;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;
}

export class ActualizarItemEquipoDto {
  @ApiPropertyOptional({ example: 'Balon No. 5' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  nombre?: string;

  @ApiPropertyOptional({ example: 'Balones' })
  @IsOptional()
  @IsString()
  categoria?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
```

- [ ] **Step 2: Write the failing service test**

Create `apps/api/src/modules/items-equipo/items-equipo.service.spec.ts`:

```typescript
import { NotFoundException } from '@nestjs/common';
import { ItemsEquipoService } from './items-equipo.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('ItemsEquipoService', () => {
  let service: ItemsEquipoService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      itemEquipo: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };
    service = new ItemsEquipoService(prisma as unknown as PrismaService);
  });

  it('lista solo activos cuando se pide', async () => {
    await service.listar(true);
    expect(prisma.itemEquipo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { activo: true } }),
    );
  });

  it('crea con el stock inicial dado, o 0 si no se especifica', async () => {
    prisma.itemEquipo.create.mockResolvedValue({ id: 'item-1' });
    await service.crear({ nombre: 'Balon No. 5' });
    expect(prisma.itemEquipo.create).toHaveBeenCalledWith({
      data: { nombre: 'Balon No. 5', stock: 0 },
    });
  });

  it('lanza NotFoundException al actualizar un item inexistente', async () => {
    prisma.itemEquipo.findUnique.mockResolvedValue(null);
    await expect(service.actualizar('no-existe', { nombre: 'X' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm run test -w apps/api -- items-equipo.service.spec.ts`
Expected: FAIL — `Cannot find module './items-equipo.service'`.

- [ ] **Step 4: Implement the service**

Create `apps/api/src/modules/items-equipo/items-equipo.service.ts`:

```typescript
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CrearItemEquipoDto, ActualizarItemEquipoDto } from './dto/item-equipo.dto';

@Injectable()
export class ItemsEquipoService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(soloActivos = false) {
    return this.prisma.itemEquipo.findMany({
      where: soloActivos ? { activo: true } : {},
      orderBy: { nombre: 'asc' },
    });
  }

  async obtenerPorId(id: string) {
    const item = await this.prisma.itemEquipo.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Item de equipo no encontrado.');
    return item;
  }

  crear(dto: CrearItemEquipoDto) {
    return this.prisma.itemEquipo.create({
      data: { nombre: dto.nombre, categoria: dto.categoria, stock: dto.stock ?? 0 },
    });
  }

  async actualizar(id: string, dto: ActualizarItemEquipoDto) {
    await this.obtenerPorId(id);
    return this.prisma.itemEquipo.update({ where: { id }, data: dto });
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm run test -w apps/api -- items-equipo.service.spec.ts`
Expected: all 3 tests PASS.

- [ ] **Step 6: Write the controller**

Create `apps/api/src/modules/items-equipo/items-equipo.controller.ts`:

```typescript
import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RolUsuario } from '@profutbol/shared-types';
import { ItemsEquipoService } from './items-equipo.service';
import { CrearItemEquipoDto, ActualizarItemEquipoDto } from './dto/item-equipo.dto';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('items-equipo')
@ApiBearerAuth()
@Controller('items-equipo')
export class ItemsEquipoController {
  constructor(private readonly itemsEquipoService: ItemsEquipoService) {}

  @Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
  @Get()
  listar(@Query('activo') activo?: string) {
    return this.itemsEquipoService.listar(activo === 'true');
  }

  @Roles(RolUsuario.ADMIN)
  @Post()
  crear(@Body() dto: CrearItemEquipoDto) {
    return this.itemsEquipoService.crear(dto);
  }

  @Roles(RolUsuario.ADMIN)
  @Patch(':id')
  actualizar(@Param('id') id: string, @Body() dto: ActualizarItemEquipoDto) {
    return this.itemsEquipoService.actualizar(id, dto);
  }
}
```

- [ ] **Step 7: Write the module and register it**

Create `apps/api/src/modules/items-equipo/items-equipo.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { ItemsEquipoController } from './items-equipo.controller';
import { ItemsEquipoService } from './items-equipo.service';

@Module({
  controllers: [ItemsEquipoController],
  providers: [ItemsEquipoService],
})
export class ItemsEquipoModule {}
```

In `apps/api/src/app.module.ts`, add the import:

```typescript
import { ItemsEquipoModule } from './modules/items-equipo/items-equipo.module';
```

and add `ItemsEquipoModule` to the `imports` array (right after
`ConceptosPagoModule`):

```typescript
    ConceptosPagoModule,
    ItemsEquipoModule,
    SuperadminModule,
```

- [ ] **Step 8: Run the full API test suite**

Run: `npm run test -w apps/api`
Expected: all tests PASS (no regressions from the new module registration).

- [ ] **Step 9: Commit**

```bash
git add apps/api/src/modules/items-equipo apps/api/src/app.module.ts
git commit -m "feat(inventario): modulo ItemEquipo (CRUD de equipo no vendible)"
```

---

### Task 5: `MovimientoInventario` module (backend)

**Files:**
- Create: `apps/api/src/modules/movimientos-inventario/dto/crear-movimiento-inventario.dto.ts`
- Create: `apps/api/src/modules/movimientos-inventario/movimientos-inventario.service.ts`
- Create: `apps/api/src/modules/movimientos-inventario/movimientos-inventario.controller.ts`
- Create: `apps/api/src/modules/movimientos-inventario/movimientos-inventario.module.ts`
- Create: `apps/api/src/modules/movimientos-inventario/movimientos-inventario.service.spec.ts`
- Modify: `apps/api/src/app.module.ts`

**Interfaces:**
- Consumes: `TipoItemInventario`, `TipoMovimientoInventario` (Task 2);
  `Producto`/`ItemEquipo`/`MovimientoInventario` Prisma models (Task 1).
- Produces: `POST /movimientos-inventario`, `GET
  /movimientos-inventario?tipoItem=&itemId=&desde=&hasta=`. Dispatches by
  `tipoItem` to update either `this.prisma.producto` or
  `this.prisma.itemEquipo` — this is the one place besides `VentasService`
  that writes to either table's `stock`.

- [ ] **Step 1: Write the DTO**

Create `apps/api/src/modules/movimientos-inventario/dto/crear-movimiento-inventario.dto.ts`:

```typescript
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TipoItemInventario, TipoMovimientoInventario } from '@profutbol/shared-types';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';

export class CrearMovimientoInventarioDto {
  @ApiProperty({ enum: TipoItemInventario, example: TipoItemInventario.PRODUCTO })
  @IsEnum(TipoItemInventario)
  tipoItem: TipoItemInventario;

  @ApiProperty({ example: 'uuid-del-item' })
  @IsString()
  itemId: string;

  @ApiProperty({
    enum: [TipoMovimientoInventario.RESTOCK, TipoMovimientoInventario.AJUSTE, TipoMovimientoInventario.PERDIDA],
    example: TipoMovimientoInventario.RESTOCK,
  })
  @IsIn([TipoMovimientoInventario.RESTOCK, TipoMovimientoInventario.AJUSTE, TipoMovimientoInventario.PERDIDA], {
    message: 'tipoMovimiento debe ser RESTOCK, AJUSTE o PERDIDA.',
  })
  tipoMovimiento: TipoMovimientoInventario.RESTOCK | TipoMovimientoInventario.AJUSTE | TipoMovimientoInventario.PERDIDA;

  @ApiProperty({ example: 10 })
  @IsInt()
  cantidad: number;

  // Requerido en AJUSTE/PERDIDA (justificar el cambio); opcional en RESTOCK.
  @ApiPropertyOptional({ example: 'Conteo fisico de fin de mes' })
  @ValidateIf(
    (o) => o.tipoMovimiento === TipoMovimientoInventario.AJUSTE || o.tipoMovimiento === TipoMovimientoInventario.PERDIDA,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  motivo?: string;
}
```

- [ ] **Step 2: Write the failing service tests**

Create `apps/api/src/modules/movimientos-inventario/movimientos-inventario.service.spec.ts`:

```typescript
import { BadRequestException } from '@nestjs/common';
import { TipoItemInventario, TipoMovimientoInventario } from '@profutbol/shared-types';
import { MovimientosInventarioService } from './movimientos-inventario.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('MovimientosInventarioService', () => {
  let service: MovimientosInventarioService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      producto: {
        findUnique: jest.fn().mockResolvedValue({ id: 'prod-1', stock: 5 }),
        update: jest.fn().mockResolvedValue({}),
      },
      itemEquipo: {
        findUnique: jest.fn().mockResolvedValue({ id: 'item-1', stock: 5 }),
        update: jest.fn().mockResolvedValue({}),
      },
      movimientoInventario: {
        create: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    service = new MovimientosInventarioService(prisma as unknown as PrismaService);
  });

  it('aplica RESTOCK sumando al stock de Producto y registra el movimiento', async () => {
    await service.crear({
      tipoItem: TipoItemInventario.PRODUCTO,
      itemId: 'prod-1',
      tipoMovimiento: TipoMovimientoInventario.RESTOCK,
      cantidad: 10,
    });

    expect(prisma.producto.update).toHaveBeenCalledWith({
      where: { id: 'prod-1' },
      data: { stock: { increment: 10 } },
    });
    expect(prisma.movimientoInventario.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tipoItem: TipoItemInventario.PRODUCTO,
        itemId: 'prod-1',
        tipoMovimiento: TipoMovimientoInventario.RESTOCK,
        cantidad: 10,
      }),
    });
  });

  it('aplica PERDIDA restando del stock de ItemEquipo', async () => {
    await service.crear({
      tipoItem: TipoItemInventario.EQUIPO,
      itemId: 'item-1',
      tipoMovimiento: TipoMovimientoInventario.PERDIDA,
      cantidad: 2,
      motivo: 'Balon perdido en cancha 3',
    });

    expect(prisma.itemEquipo.update).toHaveBeenCalledWith({
      where: { id: 'item-1' },
      data: { stock: { decrement: 2 } },
    });
  });

  it('rechaza un AJUSTE que dejaria el stock negativo', async () => {
    await expect(
      service.crear({
        tipoItem: TipoItemInventario.PRODUCTO,
        itemId: 'prod-1',
        tipoMovimiento: TipoMovimientoInventario.AJUSTE,
        cantidad: -10,
        motivo: 'Correccion de conteo',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.producto.update).not.toHaveBeenCalled();
    expect(prisma.movimientoInventario.create).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm run test -w apps/api -- movimientos-inventario.service.spec.ts`
Expected: FAIL — `Cannot find module './movimientos-inventario.service'`.

- [ ] **Step 4: Implement the service**

Create `apps/api/src/modules/movimientos-inventario/movimientos-inventario.service.ts`:

```typescript
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { TipoItemInventario } from '@profutbol/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { CrearMovimientoInventarioDto } from './dto/crear-movimiento-inventario.dto';

@Injectable()
export class MovimientosInventarioService {
  constructor(private readonly prisma: PrismaService) {}

  async crear(dto: CrearMovimientoInventarioDto) {
    const stockActual = await this.obtenerStockActual(dto.tipoItem, dto.itemId);
    const stockResultante = stockActual + dto.cantidad;
    if (stockResultante < 0) {
      throw new BadRequestException(
        `El movimiento dejaria el stock en ${stockResultante} (actual: ${stockActual}).`,
      );
    }

    if (dto.tipoItem === TipoItemInventario.PRODUCTO) {
      await this.prisma.producto.update({
        where: { id: dto.itemId },
        data: { stock: { increment: dto.cantidad } },
      });
    } else {
      await this.prisma.itemEquipo.update({
        where: { id: dto.itemId },
        data: { stock: { increment: dto.cantidad } },
      });
    }

    return this.prisma.movimientoInventario.create({
      data: {
        tipoItem: dto.tipoItem,
        itemId: dto.itemId,
        tipoMovimiento: dto.tipoMovimiento,
        cantidad: dto.cantidad,
        motivo: dto.motivo,
      },
    });
  }

  async listar(filtros: { tipoItem?: string; itemId?: string; desde?: string; hasta?: string }) {
    return this.prisma.movimientoInventario.findMany({
      where: {
        ...(filtros.tipoItem ? { tipoItem: filtros.tipoItem as TipoItemInventario } : {}),
        ...(filtros.itemId ? { itemId: filtros.itemId } : {}),
        ...(filtros.desde || filtros.hasta
          ? {
              creadoEn: {
                ...(filtros.desde ? { gte: new Date(filtros.desde) } : {}),
                ...(filtros.hasta ? { lte: this.finDelDia(filtros.hasta) } : {}),
              },
            }
          : {}),
      },
      orderBy: { creadoEn: 'desc' },
    });
  }

  private async obtenerStockActual(tipoItem: TipoItemInventario, itemId: string): Promise<number> {
    if (tipoItem === TipoItemInventario.PRODUCTO) {
      const producto = await this.prisma.producto.findUnique({ where: { id: itemId } });
      if (!producto) throw new NotFoundException('Producto no encontrado.');
      return producto.stock;
    }
    const item = await this.prisma.itemEquipo.findUnique({ where: { id: itemId } });
    if (!item) throw new NotFoundException('Item de equipo no encontrado.');
    return item.stock;
  }

  private finDelDia(fecha: string): Date {
    const d = new Date(fecha);
    d.setHours(23, 59, 59, 999);
    return d;
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm run test -w apps/api -- movimientos-inventario.service.spec.ts`
Expected: all 3 tests PASS.

- [ ] **Step 6: Write the controller**

Create `apps/api/src/modules/movimientos-inventario/movimientos-inventario.controller.ts`:

```typescript
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RolUsuario } from '@profutbol/shared-types';
import { MovimientosInventarioService } from './movimientos-inventario.service';
import { CrearMovimientoInventarioDto } from './dto/crear-movimiento-inventario.dto';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('movimientos-inventario')
@ApiBearerAuth()
@Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
@Controller('movimientos-inventario')
export class MovimientosInventarioController {
  constructor(private readonly movimientosService: MovimientosInventarioService) {}

  @Post()
  crear(@Body() dto: CrearMovimientoInventarioDto) {
    return this.movimientosService.crear(dto);
  }

  @Get()
  listar(
    @Query('tipoItem') tipoItem?: string,
    @Query('itemId') itemId?: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    return this.movimientosService.listar({ tipoItem, itemId, desde, hasta });
  }
}
```

- [ ] **Step 7: Write the module and register it**

Create `apps/api/src/modules/movimientos-inventario/movimientos-inventario.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { MovimientosInventarioController } from './movimientos-inventario.controller';
import { MovimientosInventarioService } from './movimientos-inventario.service';

@Module({
  controllers: [MovimientosInventarioController],
  providers: [MovimientosInventarioService],
})
export class MovimientosInventarioModule {}
```

In `apps/api/src/app.module.ts`, add the import:

```typescript
import { MovimientosInventarioModule } from './modules/movimientos-inventario/movimientos-inventario.module';
```

and add it to the `imports` array (right after `ItemsEquipoModule`):

```typescript
    ItemsEquipoModule,
    MovimientosInventarioModule,
    SuperadminModule,
```

- [ ] **Step 8: Run the full API test suite**

Run: `npm run test -w apps/api`
Expected: all tests PASS.

- [ ] **Step 9: Commit**

```bash
git add apps/api/src/modules/movimientos-inventario apps/api/src/app.module.ts
git commit -m "feat(inventario): modulo MovimientoInventario (restock/ajuste/perdida)"
```

---

### Task 6: `ConceptoPago.codigo` (backend)

**Files:**
- Modify: `apps/api/src/modules/conceptos-pago/dto/concepto-pago.dto.ts`

**Interfaces:**
- Consumes: `ConceptoPago.codigo` column (Task 1).
- Produces: `PATCH /conceptos-pago/:id` now accepts an optional `codigo`.
  `ConceptosPagoService.actualizar` needs no change — it already does
  `this.prisma.conceptoPago.update({ where: { id }, data: dto })`, which
  passes `codigo` through once the DTO allows it.

No test file exists for `conceptos-pago` today (same as `productos` — not
every CRUD service in this codebase has a spec file), and this is a single
optional field with no new validation logic beyond the existing pattern, so
this task adds none, matching house convention.

- [ ] **Step 1: Add `codigo` to `ActualizarConceptoPagoDto`**

In `apps/api/src/modules/conceptos-pago/dto/concepto-pago.dto.ts`, find:

```typescript
export class ActualizarConceptoPagoDto {
  @ApiPropertyOptional({ example: 'Alquiler de equipo' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  nombre?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
```

Replace with:

```typescript
export class ActualizarConceptoPagoDto {
  @ApiPropertyOptional({ example: 'Alquiler de equipo' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  nombre?: string;

  @ApiPropertyOptional({ example: 'ARB-01' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  codigo?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
```

- [ ] **Step 2: Run the API build to catch any type error**

Run: `npm run build -w apps/api`
Expected: builds clean.

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/modules/conceptos-pago/dto/concepto-pago.dto.ts
git commit -m "feat(inventario): ActualizarConceptoPagoDto acepta codigo interno"
```

---

### Task 7: `api-client.ts` wiring (frontend)

**Files:**
- Modify: `apps/web/lib/api-client.ts`

**Interfaces:**
- Consumes: `ItemEquipoDTO`, `MovimientoInventarioDTO`,
  `CrearItemEquipoInput`, `ActualizarItemEquipoInput`,
  `CrearMovimientoInventarioInput` (Task 2); `GET/POST/PATCH
  /items-equipo`, `GET/POST /movimientos-inventario` (Tasks 4-5).
- Produces: `api.listarItemsEquipo`, `api.crearItemEquipo`,
  `api.actualizarItemEquipo`, `api.crearMovimientoInventario`,
  `api.listarMovimientosInventario` — Task 8's `/admin/inventario` page
  calls these exact names. `api.actualizarConceptoPago`'s inline type gains
  `codigo` — Task 9's `CatalogosCobroTab` passes it.

`ProductoDTO` already flows through `api.listarProductos`/`crearProducto`/
`actualizarProducto` with no code change needed here — it's typed from
`ProductoDTO` (Task 2 added `stock` there), so the field just starts
appearing on the already-returned objects.

- [ ] **Step 1: Add the new types to the shared-types import**

In `apps/web/lib/api-client.ts`, the import on line 3 currently ends with
`PedidoUniformeDTO, CrearPedidoUniformeInput`. Extend it:

```typescript
import type { ApiErrorResponse, LoginResponse, ReservaDTO, TorneoDTO, EquipoDTO, PartidoDTO, PosicionDTO, FormatoTorneo, EstadoTorneo, AlumnoDTO, AcademiaMensualidadDTO, AsistenciaDTO, ReporteIngresosDTO, ReporteOcupacionDTO, ReporteMorosidadDTO, ProductoDTO, VentaDTO, CrearVentaInput, AnularVentaInput, GastoDTO, CrearGastoInput, ResumenGastosDTO, CobrarSedeInput, ReprogramarReservaInput, CrearReservaBloqueoInput, CrearReservaRecurrenteInput, EstadoClienteValoradoDTO, GatewayPago, MotivoCancelacion, ArbitroDTO, ConceptoPagoDTO, CobrarManualInput, CobrarAbonoInput, ReembolsarReservaInput, SaldoReservaDTO, ReporteCierreDTO, TipoPagoReferencia, ClienteListadoDTO, ActualizarClienteInput, PersonaAutorizadaDTO, EstadoCuentaEquipoDTO, GoleadorDTO, PorteroDTO, PedidoUniformeDTO, CrearPedidoUniformeInput, ItemEquipoDTO, MovimientoInventarioDTO, CrearItemEquipoInput, ActualizarItemEquipoInput, CrearMovimientoInventarioInput } from '@profutbol/shared-types';
```

- [ ] **Step 2: Add `codigo` to `actualizarConceptoPago`'s input type**

Find (around line 309):

```typescript
  actualizarConceptoPago: (id: string, datos: { nombre?: string; activo?: boolean }) =>
    request<ConceptoPagoDTO>(`/conceptos-pago/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),
```

Replace with:

```typescript
  actualizarConceptoPago: (id: string, datos: { nombre?: string; codigo?: string; activo?: boolean }) =>
    request<ConceptoPagoDTO>(`/conceptos-pago/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),
```

- [ ] **Step 3: Add the items-equipo and movimientos-inventario calls**

Immediately after the `actualizarConceptoPago` entry from Step 2, add:

```typescript

  listarItemsEquipo: (activo?: boolean) =>
    request<ItemEquipoDTO[]>(`/items-equipo${activo !== undefined ? `?activo=${activo}` : ''}`),

  crearItemEquipo: (datos: CrearItemEquipoInput) =>
    request<ItemEquipoDTO>('/items-equipo', { method: 'POST', body: JSON.stringify(datos) }),

  actualizarItemEquipo: (id: string, datos: ActualizarItemEquipoInput) =>
    request<ItemEquipoDTO>(`/items-equipo/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),

  crearMovimientoInventario: (datos: CrearMovimientoInventarioInput) =>
    request<MovimientoInventarioDTO>('/movimientos-inventario', { method: 'POST', body: JSON.stringify(datos) }),

  listarMovimientosInventario: (filtros: { tipoItem?: string; itemId?: string; desde?: string; hasta?: string } = {}) => {
    const params = new URLSearchParams();
    if (filtros.tipoItem) params.set('tipoItem', filtros.tipoItem);
    if (filtros.itemId) params.set('itemId', filtros.itemId);
    if (filtros.desde) params.set('desde', filtros.desde);
    if (filtros.hasta) params.set('hasta', filtros.hasta);
    return request<MovimientoInventarioDTO[]>(`/movimientos-inventario?${params.toString()}`);
  },
```

- [ ] **Step 4: Run the web build to catch type errors**

Run: `npm run build -w apps/web`
Expected: builds clean (no unused-import or type errors).

- [ ] **Step 5: Commit**

```bash
git add apps/web/lib/api-client.ts
git commit -m "feat(inventario): api-client para ItemEquipo y MovimientoInventario"
```

---

### Task 8: `/admin/inventario` page (frontend)

**Files:**
- Create: `apps/web/app/admin/inventario/page.tsx`
- Modify: `apps/web/components/AdminLayout.tsx`

**Interfaces:**
- Consumes: `api.listarProductos`, `api.listarItemsEquipo`,
  `api.crearItemEquipo`, `api.actualizarItemEquipo`,
  `api.crearMovimientoInventario`, `api.listarMovimientosInventario`
  (Task 7); `ProductoDTO`, `ItemEquipoDTO`, `MovimientoInventarioDTO`,
  `TipoItemInventario`, `TipoMovimientoInventario` (Task 2).

Two tabs, same table/modal visual conventions as
`apps/web/app/admin/caja/productos/page.tsx` (card list, `min-h-11` inputs,
`bg-navy text-white` primary buttons) — no new UI primitives.

- [ ] **Step 1: Write the page**

Create `apps/web/app/admin/inventario/page.tsx`:

```tsx
'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ItemEquipoDTO, MovimientoInventarioDTO, ProductoDTO } from '@profutbol/shared-types';
import { TipoItemInventario, TipoMovimientoInventario } from '@profutbol/shared-types';
import { api, ApiError } from '../../../lib/api-client';

const UMBRAL_STOCK_BAJO = 5;

export default function InventarioPage() {
  const [tab, setTab] = useState<'productos' | 'equipo'>('productos');

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-bold text-navy">Inventario</h1>

      <div className="flex gap-1 bg-gray-50 border border-gray-300 rounded-md p-1 w-fit">
        {(['productos', 'equipo'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`min-h-9 px-4 text-sm font-semibold rounded ${tab === t ? 'bg-navy text-white' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            {t === 'productos' ? 'Productos' : 'Equipo'}
          </button>
        ))}
      </div>

      {tab === 'productos' ? <ProductosTab /> : <EquipoTab />}
    </div>
  );
}

function ProductosTab() {
  const [productos, setProductos] = useState<ProductoDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [movimiento, setMovimiento] = useState<{ tipoItem: TipoItemInventario.PRODUCTO; itemId: string; nombre: string } | null>(null);
  const [historialDe, setHistorialDe] = useState<{ tipoItem: TipoItemInventario.PRODUCTO; itemId: string; nombre: string } | null>(null);

  const cargar = useCallback(() => {
    api
      .listarProductos()
      .then(setProductos)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'No se pudieron cargar los productos.'));
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 divide-y divide-gray-100">
        {productos === null ? (
          <p className="px-4 py-3 text-sm text-gray-500">Cargando...</p>
        ) : productos.length === 0 ? (
          <p className="px-4 py-3 text-sm text-gray-500">Sin productos registrados.</p>
        ) : (
          productos.map((p) => (
            <div key={p.id} className="flex items-center gap-2 px-4 py-2 text-sm">
              <span className={`flex-1 ${p.activo ? '' : 'text-gray-400 line-through'}`}>{p.nombre}</span>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded ${p.stock <= UMBRAL_STOCK_BAJO ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
                Stock: {p.stock}
              </span>
              <button
                onClick={() => setHistorialDe({ tipoItem: TipoItemInventario.PRODUCTO, itemId: p.id, nombre: p.nombre })}
                className="min-h-9 px-3 text-xs font-semibold text-navy hover:underline"
              >
                Historial
              </button>
              <button
                onClick={() => setMovimiento({ tipoItem: TipoItemInventario.PRODUCTO, itemId: p.id, nombre: p.nombre })}
                className="min-h-9 px-3 text-xs font-semibold text-navy hover:underline"
              >
                Restock/Ajustar
              </button>
            </div>
          ))
        )}
      </div>

      {movimiento && (
        <MovimientoModal
          tipoItem={movimiento.tipoItem}
          itemId={movimiento.itemId}
          nombre={movimiento.nombre}
          onClose={() => setMovimiento(null)}
          onGuardado={() => {
            setMovimiento(null);
            cargar();
          }}
        />
      )}
      {historialDe && (
        <HistorialModal
          tipoItem={historialDe.tipoItem}
          itemId={historialDe.itemId}
          nombre={historialDe.nombre}
          onClose={() => setHistorialDe(null)}
        />
      )}
    </div>
  );
}

function EquipoTab() {
  const [items, setItems] = useState<ItemEquipoDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nombreNuevo, setNombreNuevo] = useState('');
  const [categoriaNueva, setCategoriaNueva] = useState('');
  const [movimiento, setMovimiento] = useState<{ tipoItem: TipoItemInventario.EQUIPO; itemId: string; nombre: string } | null>(null);
  const [historialDe, setHistorialDe] = useState<{ tipoItem: TipoItemInventario.EQUIPO; itemId: string; nombre: string } | null>(null);

  const cargar = useCallback(() => {
    api
      .listarItemsEquipo()
      .then(setItems)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'No se pudo cargar el equipo.'));
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function agregar() {
    setError(null);
    try {
      await api.crearItemEquipo({
        nombre: nombreNuevo.trim(),
        ...(categoriaNueva.trim() ? { categoria: categoriaNueva.trim() } : {}),
      });
      setNombreNuevo('');
      setCategoriaNueva('');
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo agregar el item.');
    }
  }

  async function alternarActivo(item: ItemEquipoDTO) {
    try {
      await api.actualizarItemEquipo(item.id, { activo: !item.activo });
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo actualizar el item.');
    }
  }

  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          placeholder="Nombre (ej. Balon No. 5)"
          value={nombreNuevo}
          onChange={(e) => setNombreNuevo(e.target.value)}
          className="min-h-11 flex-1 min-w-[180px] rounded-md border border-gray-400 px-3 text-sm"
        />
        <input
          type="text"
          placeholder="Categoria (opcional)"
          value={categoriaNueva}
          onChange={(e) => setCategoriaNueva(e.target.value)}
          className="min-h-11 w-48 rounded-md border border-gray-400 px-3 text-sm"
        />
        <button
          onClick={agregar}
          disabled={nombreNuevo.trim().length < 2}
          className="min-h-11 px-4 bg-navy text-white rounded-md text-sm font-semibold disabled:opacity-50"
        >
          Agregar
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 divide-y divide-gray-100">
        {items === null ? (
          <p className="px-4 py-3 text-sm text-gray-500">Cargando...</p>
        ) : items.length === 0 ? (
          <p className="px-4 py-3 text-sm text-gray-500">Sin equipo registrado.</p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="flex items-center gap-2 px-4 py-2 text-sm">
              <span className={`flex-1 ${item.activo ? '' : 'text-gray-400 line-through'}`}>
                {item.nombre}
                {item.categoria ? <span className="text-gray-500"> · {item.categoria}</span> : null}
              </span>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded ${item.stock <= UMBRAL_STOCK_BAJO ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
                Stock: {item.stock}
              </span>
              <button
                onClick={() => setHistorialDe({ tipoItem: TipoItemInventario.EQUIPO, itemId: item.id, nombre: item.nombre })}
                className="min-h-9 px-3 text-xs font-semibold text-navy hover:underline"
              >
                Historial
              </button>
              <button
                onClick={() => setMovimiento({ tipoItem: TipoItemInventario.EQUIPO, itemId: item.id, nombre: item.nombre })}
                className="min-h-9 px-3 text-xs font-semibold text-navy hover:underline"
              >
                Restock/Ajustar
              </button>
              <button
                onClick={() => alternarActivo(item)}
                className="min-h-9 px-3 text-xs font-semibold text-gray-600 hover:underline"
              >
                {item.activo ? 'Desactivar' : 'Activar'}
              </button>
            </div>
          ))
        )}
      </div>

      {movimiento && (
        <MovimientoModal
          tipoItem={movimiento.tipoItem}
          itemId={movimiento.itemId}
          nombre={movimiento.nombre}
          onClose={() => setMovimiento(null)}
          onGuardado={() => {
            setMovimiento(null);
            cargar();
          }}
        />
      )}
      {historialDe && (
        <HistorialModal
          tipoItem={historialDe.tipoItem}
          itemId={historialDe.itemId}
          nombre={historialDe.nombre}
          onClose={() => setHistorialDe(null)}
        />
      )}
    </div>
  );
}

function MovimientoModal({
  tipoItem,
  itemId,
  nombre,
  onClose,
  onGuardado,
}: {
  tipoItem: TipoItemInventario;
  itemId: string;
  nombre: string;
  onClose: () => void;
  onGuardado: () => void;
}) {
  const [tipoMovimiento, setTipoMovimiento] = useState<
    TipoMovimientoInventario.RESTOCK | TipoMovimientoInventario.AJUSTE | TipoMovimientoInventario.PERDIDA
  >(TipoMovimientoInventario.RESTOCK);
  const [cantidad, setCantidad] = useState('');
  const [motivo, setMotivo] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [signoAjuste, setSignoAjuste] = useState<'+' | '-'>('+');
  const requiereMotivo = tipoMovimiento !== TipoMovimientoInventario.RESTOCK;

  // Convencion del backend (MovimientosInventarioService.crear): RESTOCK y
  // PERDIDA mandan una magnitud positiva (PERDIDA se decrementa internamente
  // en el servidor); AJUSTE manda un delta con signo, porque una correccion
  // puede ir en cualquier direccion (ej. un recuento encuentra mas stock del
  // registrado).
  async function guardar() {
    setCargando(true);
    setError(null);
    try {
      const cantidadMagnitud = Math.abs(Number(cantidad));
      const cantidadFinal =
        tipoMovimiento === TipoMovimientoInventario.AJUSTE
          ? signoAjuste === '+' ? cantidadMagnitud : -cantidadMagnitud
          : cantidadMagnitud;
      await api.crearMovimientoInventario({
        tipoItem,
        itemId,
        tipoMovimiento,
        cantidad: cantidadFinal,
        ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
      });
      onGuardado();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl p-6 max-w-sm w-full mx-4 space-y-3" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-base font-bold text-navy">Movimiento de stock — {nombre}</h2>

        <label className="block text-xs font-medium text-gray-600">
          Tipo
          <div className="mt-1 flex gap-1 bg-gray-50 border border-gray-300 rounded-md p-1">
            {(
              [TipoMovimientoInventario.RESTOCK, TipoMovimientoInventario.AJUSTE, TipoMovimientoInventario.PERDIDA] as const
            ).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTipoMovimiento(t)}
                className={`flex-1 min-h-9 text-xs font-semibold rounded ${tipoMovimiento === t ? 'bg-navy text-white' : 'text-gray-600 hover:bg-gray-100'}`}
              >
                {t === TipoMovimientoInventario.RESTOCK ? 'Restock' : t === TipoMovimientoInventario.AJUSTE ? 'Ajuste' : 'Perdida'}
              </button>
            ))}
          </div>
        </label>

        <label className="block text-xs font-medium text-gray-600">
          Cantidad
          <input
            type="number"
            inputMode="numeric"
            min="1"
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            className="mt-1 w-full min-h-11 rounded-md border border-gray-400 px-3 text-sm"
          />
        </label>

        {tipoMovimiento === TipoMovimientoInventario.AJUSTE && (
          <label className="block text-xs font-medium text-gray-600">
            Direccion del ajuste
            <div className="mt-1 flex gap-1 bg-gray-50 border border-gray-300 rounded-md p-1">
              {(['+', '-'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSignoAjuste(s)}
                  className={`flex-1 min-h-9 text-xs font-semibold rounded ${signoAjuste === s ? 'bg-navy text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                >
                  {s === '+' ? 'Sumar (encontrado)' : 'Restar (faltante)'}
                </button>
              ))}
            </div>
          </label>
        )}

        <label className="block text-xs font-medium text-gray-600">
          Motivo{requiereMotivo ? '' : ' (opcional)'}
          <input
            type="text"
            maxLength={200}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            className="mt-1 w-full min-h-11 rounded-md border border-gray-400 px-3 text-sm"
          />
        </label>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} disabled={cargando} className="min-h-11 px-3 text-sm font-medium text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50">
            Cancelar
          </button>
          <button
            onClick={guardar}
            disabled={cargando || !cantidad || Number(cantidad) <= 0 || (requiereMotivo && motivo.trim().length < 2)}
            className="min-h-11 px-4 text-sm font-semibold text-white bg-navy rounded-md disabled:opacity-50"
          >
            {cargando ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  );
}

function HistorialModal({
  tipoItem,
  itemId,
  nombre,
  onClose,
}: {
  tipoItem: TipoItemInventario;
  itemId: string;
  nombre: string;
  onClose: () => void;
}) {
  const [movimientos, setMovimientos] = useState<MovimientoInventarioDTO[] | null>(null);

  useEffect(() => {
    api
      .listarMovimientosInventario({ tipoItem, itemId })
      .then(setMovimientos)
      .catch(() => setMovimientos([]));
  }, [tipoItem, itemId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl p-6 max-w-md w-full mx-4 space-y-3 max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-base font-bold text-navy">Historial — {nombre}</h2>
        {movimientos === null ? (
          <p className="text-sm text-gray-500">Cargando...</p>
        ) : movimientos.length === 0 ? (
          <p className="text-sm text-gray-500">Sin movimientos registrados.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {movimientos.map((m) => (
              <div key={m.id} className="py-2 text-sm">
                <span className="font-semibold">{m.tipoMovimiento}</span>{' '}
                <span className={m.cantidad < 0 ? 'text-red-600' : 'text-green-600'}>
                  {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}
                </span>
                {m.motivo ? <p className="text-xs text-gray-500">{m.motivo}</p> : null}
                <p className="text-xs text-gray-400">{new Date(m.creadoEn).toLocaleString('es-GT')}</p>
              </div>
            ))}
          </div>
        )}
        <div className="flex justify-end pt-2">
          <button onClick={onClose} className="min-h-11 px-4 text-sm font-medium text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Add the nav entry**

In `apps/web/components/AdminLayout.tsx`, add `Package` to the
`@phosphor-icons/react` import:

```typescript
import { CalendarBlank, ChartBar, CreditCard, GraduationCap, House, Package, Storefront, TShirt, Trophy, Users, Wallet } from '@phosphor-icons/react';
```

and add the nav entry to the `NAV` array, right after the `'Tienda'` entry:

```typescript
  { href: '/admin/caja/productos', label: 'Tienda', icon: Storefront, exacto: false },
  { href: '/admin/inventario', label: 'Inventario', icon: Package, exacto: false },
```

(Visible to both `ADMIN` and `RECEPCION` — same as every other nav entry
except `/admin/reportes`, which already has its own role filter untouched
by this change.)

- [ ] **Step 3: Run the web build**

Run: `npm run build -w apps/web`
Expected: builds clean.

- [ ] **Step 4: Commit**

```bash
git add apps/web/app/admin/inventario apps/web/components/AdminLayout.tsx
git commit -m "feat(inventario): pagina /admin/inventario (productos y equipo)"
```

---

### Task 9: `ConceptoPago.codigo` (frontend)

**Files:**
- Modify: `apps/web/components/CatalogosCobroTab.tsx`

**Interfaces:**
- Consumes: `ConceptoPagoDTO.codigo` (Task 2), `api.actualizarConceptoPago`
  with `codigo` (Task 7).

Extends the existing inline-edit pattern already used for renaming a
concept — `editando` gains an optional `codigo` field, reusing the same
input/Guardar/Cancelar flow already on screen for `nombre`.

- [ ] **Step 1: Extend the `editando` state type and display the code**

In `apps/web/components/CatalogosCobroTab.tsx`, find:

```typescript
  const [editando, setEditando] = useState<{ tipo: 'arbitro' | 'concepto'; id: string; nombre: string } | null>(null);
```

Replace with:

```typescript
  const [editando, setEditando] = useState<
    { tipo: 'arbitro'; id: string; nombre: string } | { tipo: 'concepto'; id: string; nombre: string; codigo: string } | null
  >(null);
```

- [ ] **Step 2: Wire the codigo input into the concepto edit row**

Find the concepto-editing block (inside the `conceptos.map((c) => ...)`):

```tsx
                {editando?.tipo === 'concepto' && editando.id === c.id ? (
                  <>
                    <input
                      type="text"
                      value={editando.nombre}
                      onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
                      className="min-h-9 flex-1 rounded-md border border-gray-400 px-2 text-sm"
                    />
                    <button
                      onClick={() =>
                        ejecutar(() => api.actualizarConceptoPago(c.id, { nombre: editando.nombre.trim() }))
                      }
                      className="min-h-9 px-3 bg-navy text-white rounded-md text-xs font-semibold"
                    >
                      Guardar
                    </button>
                    <button onClick={() => setEditando(null)} className="min-h-9 px-3 text-xs text-gray-600">
                      Cancelar
                    </button>
                  </>
                ) : (
                  <>
                    <span className={`flex-1 ${c.activo ? '' : 'text-gray-400 line-through'}`}>{c.nombre}</span>
                    <button
                      onClick={() => setEditando({ tipo: 'concepto', id: c.id, nombre: c.nombre })}
                      className="min-h-9 px-3 text-xs font-semibold text-navy hover:underline"
                    >
                      Renombrar
                    </button>
                    <button
                      onClick={() => ejecutar(() => api.actualizarConceptoPago(c.id, { activo: !c.activo }))}
                      className="min-h-9 px-3 text-xs font-semibold text-gray-600 hover:underline"
                    >
                      {c.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  </>
                )}
```

Replace with:

```tsx
                {editando?.tipo === 'concepto' && editando.id === c.id ? (
                  <>
                    <input
                      type="text"
                      value={editando.nombre}
                      onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
                      className="min-h-9 flex-1 rounded-md border border-gray-400 px-2 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Codigo (opcional)"
                      maxLength={30}
                      value={editando.codigo}
                      onChange={(e) => setEditando({ ...editando, codigo: e.target.value })}
                      className="min-h-9 w-32 rounded-md border border-gray-400 px-2 text-sm"
                    />
                    <button
                      onClick={() =>
                        ejecutar(() =>
                          api.actualizarConceptoPago(c.id, {
                            nombre: editando.nombre.trim(),
                            codigo: editando.codigo.trim(),
                          }),
                        )
                      }
                      className="min-h-9 px-3 bg-navy text-white rounded-md text-xs font-semibold"
                    >
                      Guardar
                    </button>
                    <button onClick={() => setEditando(null)} className="min-h-9 px-3 text-xs text-gray-600">
                      Cancelar
                    </button>
                  </>
                ) : (
                  <>
                    <span className={`flex-1 ${c.activo ? '' : 'text-gray-400 line-through'}`}>
                      {c.nombre}
                      {c.codigo ? <span className="text-gray-500"> · {c.codigo}</span> : null}
                    </span>
                    <button
                      onClick={() => setEditando({ tipo: 'concepto', id: c.id, nombre: c.nombre, codigo: c.codigo ?? '' })}
                      className="min-h-9 px-3 text-xs font-semibold text-navy hover:underline"
                    >
                      Renombrar
                    </button>
                    <button
                      onClick={() => ejecutar(() => api.actualizarConceptoPago(c.id, { activo: !c.activo }))}
                      className="min-h-9 px-3 text-xs font-semibold text-gray-600 hover:underline"
                    >
                      {c.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  </>
                )}
```

The `arbitro` edit block above it is untouched — the discriminated-union
type from Step 1 keeps `editando.codigo` unreachable when
`editando.tipo === 'arbitro'`, so no change is needed there.

- [ ] **Step 3: Run the web build**

Run: `npm run build -w apps/web`
Expected: builds clean.

- [ ] **Step 4: Commit**

```bash
git add apps/web/components/CatalogosCobroTab.tsx
git commit -m "feat(inventario): codigo interno editable en Conceptos de cobro"
```
