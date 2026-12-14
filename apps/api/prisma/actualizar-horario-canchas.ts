/**
 * Script de un solo uso: expande el horario de operacion de todas las
 * canchas a 05:00-23:00 (300-1380 min), tanto entre semana como fin de
 * semana. No es parte del seed regular ni esta en package.json.
 * Uso: npx ts-node prisma/actualizar-horario-canchas.ts  (desde apps/api)
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const APERTURA_MIN = 5 * 60; // 05:00
const CIERRE_MIN = 23 * 60; // 23:00

async function main() {
  console.log('Actualizando horario de canchas...');
  const resultado = await prisma.cancha.updateMany({
    data: {
      horaAperturaMinSemana: APERTURA_MIN,
      horaCierreMinSemana: CIERRE_MIN,
      horaAperturaMinFinde: APERTURA_MIN,
      horaCierreMinFinde: CIERRE_MIN,
    },
  });
  console.log(`Listo. ${resultado.count} cancha(s) actualizadas a 05:00-23:00 (semana y finde).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
