-- AlterTable
ALTER TABLE "equipos" ADD COLUMN     "porteroNombre" TEXT;

-- AlterTable
ALTER TABLE "partidos" ADD COLUMN     "golesLocalDetalle" JSONB,
ADD COLUMN     "golesVisitanteDetalle" JSONB;

-- AlterTable
ALTER TABLE "reservas" ADD COLUMN     "terminosAceptadosEn" TIMESTAMP(3);

