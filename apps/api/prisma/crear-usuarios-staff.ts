/**
 * Script de un solo uso: crea las 4 cuentas de staff pedidas (2 admin, 2
 * recepcion/cajero). No es parte del seed regular ni esta en package.json.
 * Uso: npx ts-node prisma/crear-usuarios-staff.ts  (desde apps/api)
 */
import { PrismaClient, RolUsuario } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const USUARIOS = [
  { email: 'mariafernanda@profutbolantigua.com', nombre: 'Maria Fernanda', rol: RolUsuario.ADMIN },
  { email: 'alejandro@profutbolantigua.com', nombre: 'Alejandro', rol: RolUsuario.ADMIN },
  { email: 'cajero1@profutbolantigua.com', nombre: 'Cajero 1', rol: RolUsuario.RECEPCION },
  { email: 'cajero2@profutbolantigua.com', nombre: 'Cajero 2', rol: RolUsuario.RECEPCION },
];

async function main() {
  console.log('Creando usuarios de staff...');
  const passwordHash = await bcrypt.hash('CambiarEsta123!', 10);

  for (const u of USUARIOS) {
    await prisma.usuario.upsert({
      where: { email: u.email },
      update: {},
      create: { nombre: u.nombre, email: u.email, passwordHash, rol: u.rol },
    });
    console.log(`  - ${u.email} (${u.rol})`);
  }

  console.log('Listo. Password temporal para los 4: CambiarEsta123! (cambiar en el primer login).');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
