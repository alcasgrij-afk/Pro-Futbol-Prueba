-- AlterEnum
ALTER TYPE "GatewayPago" ADD VALUE 'TRANSFERENCIA';

-- CreateTable
CREATE TABLE "reembolsos" (
    "id" TEXT NOT NULL,
    "tipoReferencia" "TipoPagoReferencia" NOT NULL,
    "referenciaId" TEXT NOT NULL,
    "montoQ" DECIMAL(10,2) NOT NULL,
    "metodoPago" "GatewayPago" NOT NULL,
    "nota" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reembolsos_pkey" PRIMARY KEY ("id")
);
