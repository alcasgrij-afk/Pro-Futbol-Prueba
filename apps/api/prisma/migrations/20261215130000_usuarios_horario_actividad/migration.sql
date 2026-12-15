-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "horarioAcceso" JSONB,
ADD COLUMN     "ultimoLoginEn" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "registros_actividad" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT,
    "metodo" TEXT NOT NULL,
    "ruta" TEXT NOT NULL,
    "exitoso" BOOLEAN NOT NULL DEFAULT true,
    "detalle" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registros_actividad_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "registros_actividad_usuarioId_idx" ON "registros_actividad"("usuarioId");

-- CreateIndex
CREATE INDEX "registros_actividad_creadoEn_idx" ON "registros_actividad"("creadoEn");

-- AddForeignKey
ALTER TABLE "registros_actividad" ADD CONSTRAINT "registros_actividad_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
