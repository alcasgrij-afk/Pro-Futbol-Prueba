/**
 * Script de un solo uso: crea la cuenta de cajero "Alexis" (rol RECEPCION,
 * sin permiso para modificar precios/catalogo - eso ya es ADMIN-only en el
 * backend). No es parte del seed regular ni esta en package.json.
 * Uso: npx ts-node prisma/crear-usuario-alexis.ts  (desde apps/api)
 */
import { PrismaClient, RolUsuario } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const EMAIL = 'alexis@profutbolantigua.com';
const NOMBRE = 'Alexis';
const PASSWORD_TEMPORAL = 'CambiarEsta123!';

async function main() {
  console.log('Creando usuario de staff...');
  const passwordHash = await bcrypt.hash(PASSWORD_TEMPORAL, 10);

  await prisma.usuario.upsert({
    where: { email: EMAIL },
    update: {},
    create: { nombre: NOMBRE, email: EMAIL, passwordHash, rol: RolUsuario.RECEPCION },
  });

  console.log(`  - ${EMAIL} (${RolUsuario.RECEPCION})`);
  console.log(`Listo. Password temporal: ${PASSWORD_TEMPORAL} (cambiar en el primer login).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
