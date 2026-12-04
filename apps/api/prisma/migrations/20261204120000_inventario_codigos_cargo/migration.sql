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
