-- AlterEnum
ALTER TYPE "FormatoTorneo" ADD VALUE 'RELAMPAGO';

-- CreateEnum
CREATE TYPE "EstadoApelacion" AS ENUM ('PENDIENTE', 'APROBADA', 'RECHAZADA');

-- AlterTable: capitan -> representante, ahora obligatorios
ALTER TABLE "equipos" RENAME COLUMN "capitanNombre" TO "representanteNombre";
ALTER TABLE "equipos" RENAME COLUMN "capitanTelefono" TO "representanteTelefono";
UPDATE "equipos" SET "representanteNombre" = '' WHERE "representanteNombre" IS NULL;
UPDATE "equipos" SET "representanteTelefono" = '' WHERE "representanteTelefono" IS NULL;
ALTER TABLE "equipos" ALTER COLUMN "representanteNombre" SET NOT NULL;
ALTER TABLE "equipos" ALTER COLUMN "representanteTelefono" SET NOT NULL;
ALTER TABLE "equipos" ADD COLUMN "cancelado" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "torneos" ADD COLUMN "tarifaArbitroQ" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "partidos" ADD COLUMN "horaInicio" TEXT;

-- AlterTable
ALTER TABLE "conceptos_pago" ADD COLUMN "montoQ" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "alumnos" ADD COLUMN "tipoSangre" TEXT,
ADD COLUMN "contactoAgregadoWhatsapp" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "jugadores" (
    "id" TEXT NOT NULL,
    "equipoId" TEXT NOT NULL,
    "torneoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "numero" INTEGER,
    "dpi" TEXT NOT NULL,
    "documentoIdUrl" TEXT NOT NULL,
    "esMenor" BOOLEAN NOT NULL DEFAULT false,
    "autorizacionMenorUrl" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "jugadores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reportes_partido" (
    "id" TEXT NOT NULL,
    "partidoId" TEXT NOT NULL,
    "equipoId" TEXT NOT NULL,
    "arbitroId" TEXT NOT NULL,
    "faltas" INTEGER NOT NULL,
    "tarjetasAmarillas" INTEGER NOT NULL,
    "tarjetasRojas" INTEGER NOT NULL,
    "expulsiones" INTEGER NOT NULL,
    "fotoUrl" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reportes_partido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "apelaciones" (
    "id" TEXT NOT NULL,
    "equipoId" TEXT NOT NULL,
    "partidoId" TEXT,
    "motivo" TEXT NOT NULL,
    "estado" "EstadoApelacion" NOT NULL DEFAULT 'PENDIENTE',
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "apelaciones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "jugadores_torneoId_dpi_key" ON "jugadores"("torneoId", "dpi");

-- CreateIndex
CREATE UNIQUE INDEX "reportes_partido_partidoId_equipoId_key" ON "reportes_partido"("partidoId", "equipoId");

-- AddForeignKey
ALTER TABLE "jugadores" ADD CONSTRAINT "jugadores_equipoId_fkey" FOREIGN KEY ("equipoId") REFERENCES "equipos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reportes_partido" ADD CONSTRAINT "reportes_partido_partidoId_fkey" FOREIGN KEY ("partidoId") REFERENCES "partidos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reportes_partido" ADD CONSTRAINT "reportes_partido_equipoId_fkey" FOREIGN KEY ("equipoId") REFERENCES "equipos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reportes_partido" ADD CONSTRAINT "reportes_partido_arbitroId_fkey" FOREIGN KEY ("arbitroId") REFERENCES "arbitros"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "apelaciones" ADD CONSTRAINT "apelaciones_equipoId_fkey" FOREIGN KEY ("equipoId") REFERENCES "equipos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "apelaciones" ADD CONSTRAINT "apelaciones_partidoId_fkey" FOREIGN KEY ("partidoId") REFERENCES "partidos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
