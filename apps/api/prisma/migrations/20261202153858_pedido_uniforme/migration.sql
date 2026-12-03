-- CreateEnum
CREATE TYPE "TallaGuante" AS ENUM ('GRANDE', 'MEDIANO', 'PEQUENO');

-- CreateEnum
CREATE TYPE "TallaBalon" AS ENUM ('T3', 'T4', 'T5');

-- CreateTable
CREATE TABLE "pedidos_uniforme" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT,
    "nombreJugador" TEXT NOT NULL,
    "telefonoContacto" TEXT,
    "numero" INTEGER,
    "tallaCamiseta" TEXT NOT NULL,
    "nombreEspalda" TEXT,
    "tallaGuante" "TallaGuante",
    "tallaBalon" "TallaBalon",
    "recibidoDeMR" BOOLEAN NOT NULL DEFAULT false,
    "fechaRecibido" TIMESTAMP(3),
    "entregadoPadre" BOOLEAN NOT NULL DEFAULT false,
    "fechaEntregado" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pedidos_uniforme_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "pedidos_uniforme" ADD CONSTRAINT "pedidos_uniforme_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "clientes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
