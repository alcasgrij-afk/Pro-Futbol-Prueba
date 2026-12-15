/**
 * Script de un solo uso: importa el segundo lote de reservaciones del
 * calendario viejo (archivo "RESERVACIONES DICIEMBRE PARTE 2 2026.xls"),
 * que cubre 2026-12-15 a 2026-12-30 (a diferencia del primer lote -
 * importar-reservaciones-dic2026.ts -, estas fechas NO son todas pasadas).
 * Los registros ya fueron filtrados/depurados a mano - ver el plan de la
 * sesion. No es parte del seed regular ni esta en package.json.
 *
 * A diferencia del primer lote, varios de estos alquileres no tenian
 * telefono en el archivo original; por decision del usuario se importan
 * igual con un cliente placeholder (telefono sintetico reservado, nunca
 * choca con uno real de GT que no empieza en "00").
 *
 * Como algunas fechas son futuras, se agrega un chequeo de traslape (no
 * solo de fila identica) antes de insertar, por si ya existe una reserva
 * en vivo en ese horario.
 *
 * Uso: npx ts-node prisma/importar-reservaciones-dic2026-parte2.ts  (desde apps/api)
 */
import { PrismaClient, TipoReserva, EstadoReserva, FormaPago, EstadoPago, GatewayPago, TipoPagoReferencia, TipoCancha } from '@prisma/client';
import { horaAMinutos } from '../src/modules/canchas/disponibilidad.util';

const prisma = new PrismaClient();

const ESTADOS_ACTIVOS: EstadoReserva[] = [EstadoReserva.PENDIENTE_PAGO, EstadoReserva.PENDIENTE_SEDE, EstadoReserva.CONFIRMADA];

type Registro = {
  cancha: 'F5' | 'F7';
  tipo: 'ESPECIAL' | 'NORMAL';
  fecha: string;
  horaInicio: string;
  horaFin: string;
  clienteNombre: string;
  clienteTelefono: string;
  precioTotalQ: number;
};

const REGISTROS: Registro[] = [
  { cancha: 'F5', tipo: 'ESPECIAL', fecha: '2026-12-15', horaInicio: '19:00', horaFin: '22:00', clienteNombre: 'TORNEO NAVIDEÑO', clienteTelefono: '00000004', precioTotalQ: 0 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-16', horaInicio: '17:00', horaFin: '19:00', clienteNombre: 'ASOFUT', clienteTelefono: '00000012', precioTotalQ: 350 },
  { cancha: 'F7', tipo: 'NORMAL', fecha: '2026-12-16', horaInicio: '19:00', horaFin: '21:00', clienteNombre: 'BI', clienteTelefono: '00000008', precioTotalQ: 600 },
  { cancha: 'F5', tipo: 'ESPECIAL', fecha: '2026-12-16', horaInicio: '19:00', horaFin: '21:00', clienteNombre: 'TORNEO NAVIDEÑO', clienteTelefono: '00000004', precioTotalQ: 0 },
  { cancha: 'F5', tipo: 'ESPECIAL', fecha: '2026-12-17', horaInicio: '19:00', horaFin: '21:00', clienteNombre: 'TORNEO NAVIDEÑO - FINALES', clienteTelefono: '00000005', precioTotalQ: 0 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-18', horaInicio: '19:00', horaFin: '21:00', clienteNombre: 'JOSUE DONIS', clienteTelefono: '00000014', precioTotalQ: 400 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-23', horaInicio: '19:00', horaFin: '21:00', clienteNombre: 'BI', clienteTelefono: '00000008', precioTotalQ: 400 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-24', horaInicio: '09:00', horaFin: '10:00', clienteNombre: 'LUIS RODRIGUEZ', clienteTelefono: '00000010', precioTotalQ: 150 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-24', horaInicio: '11:00', horaFin: '12:00', clienteNombre: 'AGUSTIN MAZIERO', clienteTelefono: '00000015', precioTotalQ: 150 },
  { cancha: 'F5', tipo: 'ESPECIAL', fecha: '2026-12-25', horaInicio: '08:00', horaFin: '23:00', clienteNombre: 'NAVIDAD', clienteTelefono: '00000006', precioTotalQ: 0 },
  { cancha: 'F7', tipo: 'ESPECIAL', fecha: '2026-12-25', horaInicio: '08:00', horaFin: '23:00', clienteNombre: 'NAVIDAD', clienteTelefono: '00000006', precioTotalQ: 0 },
  { cancha: 'F5', tipo: 'ESPECIAL', fecha: '2026-12-30', horaInicio: '19:00', horaFin: '21:00', clienteNombre: 'BI', clienteTelefono: '00000008', precioTotalQ: 0 },
];

async function generarNumeroRecibo(anio: number): Promise<string> {
  const contador = await prisma.reciboContador.upsert({
    where: { anio },
    create: { anio, ultimoNumero: 1 },
    update: { ultimoNumero: { increment: 1 } },
  });
  return `REC-${anio}-${String(contador.ultimoNumero).padStart(6, '0')}`;
}

async function main() {
  const canchaF5 = await prisma.cancha.findFirst({ where: { tipo: TipoCancha.FUTBOL_5 } });
  const canchaF7 = await prisma.cancha.findFirst({ where: { tipo: TipoCancha.FUTBOL_7 } });
  if (!canchaF5 || !canchaF7) throw new Error('No se encontraron las 2 canchas (FUTBOL_5/FUTBOL_7).');
  const canchaId: Record<'F5' | 'F7', string> = { F5: canchaF5.id, F7: canchaF7.id };

  let creadas = 0;
  let saltadasTraslape = 0;
  let pagosCreados = 0;

  for (const r of REGISTROS) {
    const cId = canchaId[r.cancha];
    const horaInicioMin = horaAMinutos(r.horaInicio);
    const horaFinMin = horaAMinutos(r.horaFin);
    const fechaDate = new Date(r.fecha);

    const traslape = await prisma.reserva.findFirst({
      where: {
        canchaId: cId,
        fecha: fechaDate,
        estado: { in: ESTADOS_ACTIVOS },
        horaInicioMin: { lt: horaFinMin },
        horaFinMin: { gt: horaInicioMin },
      },
    });
    if (traslape) {
      console.log(`  - SALTADA (traslapa con reserva ${traslape.id}): ${r.fecha} ${r.horaInicio}-${r.horaFin} ${r.cancha} ${r.clienteNombre}`);
      saltadasTraslape++;
      continue;
    }

    const cliente = await prisma.cliente.upsert({
      where: { telefono: r.clienteTelefono },
      update: {},
      create: { nombre: r.clienteNombre, telefono: r.clienteTelefono },
    });

    // Offset explicito de Guatemala (UTC-6), igual que el primer lote -
    // ver importar-reservaciones-dic2026.ts para el detalle del bug que
    // esto evita.
    const momentoEvento = new Date(`${r.fecha}T${r.horaInicio}:00-06:00`);

    const reserva = await prisma.reserva.create({
      data: {
        canchaId: cId,
        clienteId: cliente.id,
        fecha: fechaDate,
        horaInicioMin,
        horaFinMin,
        estado: EstadoReserva.CONFIRMADA,
        tipo: r.tipo === 'ESPECIAL' ? TipoReserva.ESPECIAL : TipoReserva.NORMAL,
        formaPago: FormaPago.EN_SEDE,
        precioTotalQ: r.precioTotalQ,
        expiraEn: null,
        creadoEn: momentoEvento,
      },
    });
    creadas++;

    if (r.tipo === 'NORMAL') {
      const numeroRecibo = await generarNumeroRecibo(fechaDate.getFullYear());
      await prisma.pago.create({
        data: {
          tipoReferencia: TipoPagoReferencia.RESERVA,
          referenciaId: reserva.id,
          reservaId: reserva.id,
          gateway: GatewayPago.EFECTIVO,
          montoQ: r.precioTotalQ,
          estado: EstadoPago.COMPLETADO,
          confirmadoEn: momentoEvento,
          creadoEn: momentoEvento,
          referenciaExterna: `backfill-dic2026-parte2-${reserva.id}`,
          numeroRecibo,
          nota: 'Importado del calendario de diciembre 2026, parte 2 (sin sistema previo).',
        },
      });
      pagosCreados++;
    }

    console.log(`  + ${r.fecha} ${r.horaInicio}-${r.horaFin} ${r.cancha} ${r.tipo} ${r.clienteNombre} Q${r.precioTotalQ}`);
  }

  console.log(`Listo. Reservas creadas: ${creadas}, saltadas por traslape: ${saltadasTraslape}, pagos creados: ${pagosCreados}.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
