-- AlterTable
ALTER TABLE "alumnos" ADD COLUMN     "autorizaFotos" BOOLEAN,
ADD COLUMN     "autorizaParticipacion" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "condicionSaludDetalle" TEXT,
ADD COLUMN     "contactoEmergenciaNombre" TEXT,
ADD COLUMN     "contactoEmergenciaTelefono" TEXT,
ADD COLUMN     "encargadoParentesco" TEXT,
ADD COLUMN     "medicamentosPlanApoyo" TEXT,
ADD COLUMN     "personasAutorizadasRecoger" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "tieneCondicionSalud" BOOLEAN NOT NULL DEFAULT false;

