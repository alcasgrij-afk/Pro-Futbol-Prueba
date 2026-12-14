/**
 * Script de un solo uso: importa las reservaciones historicas de
 * diciembre 2026 (del calendario viejo, archivo
 * "RESERVACIONES DICIEMBRE 2026.xls") que nunca quedaron en este sistema.
 * Los 22 registros de abajo ya fueron filtrados/depurados a mano (se
 * descartaron canceladas, duplicados y alquileres sin telefono valido -
 * ver el plan de la sesion). No es parte del seed regular ni esta en
 * package.json.
 *
 * Son fechas pasadas: ReservasService.crearReserva las rechaza siempre
 * (a proposito, protege el flujo en vivo), asi que este script inserta
 * directo via Prisma en vez de pasar por el servicio.
 *
 * Uso: npx ts-node prisma/importar-reservaciones-dic2026.ts  (desde apps/api)
 */
import { PrismaClient, TipoReserva, EstadoReserva, FormaPago, EstadoPago, GatewayPago, TipoPagoReferencia, TipoCancha } from '@prisma/client';
import { horaAMinutos } from '../src/modules/canchas/disponibilidad.util';

const prisma = new PrismaClient();

type RegistroEspecial = {
  cancha: 'F5' | 'F7';
  tipo: 'ESPECIAL';
  fecha: string;
  horaInicio: string;
  horaFin: string;
  clienteNombre: string;
  clienteTelefono: string; // sintetico, reservado (nunca empieza un numero real de GT)
};

type RegistroNormal = {
  cancha: 'F5' | 'F7';
  tipo: 'NORMAL';
  fecha: string;
  horaInicio: string;
  horaFin: string;
  clienteNombre: string;
  clienteTelefono: string;
  precioTotalQ: number;
};

const REGISTROS: (RegistroEspecial | RegistroNormal)[] = [
  { cancha: 'F5', tipo: 'ESPECIAL', fecha: '2026-12-01', horaInicio: '20:00', horaFin: '22:00', clienteNombre: 'TORNEO F5', clienteTelefono: '00000001' },
  { cancha: 'F5', tipo: 'ESPECIAL', fecha: '2026-12-03', horaInicio: '20:00', horaFin: '22:00', clienteNombre: 'TORNEO F5', clienteTelefono: '00000001' },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-04', horaInicio: '11:00', horaFin: '12:00', clienteNombre: 'CONVIVIO NAVIDEÑO', clienteTelefono: '57176689', precioTotalQ: 150 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-04', horaInicio: '21:00', horaFin: '22:00', clienteNombre: 'PNC DISETUR', clienteTelefono: '42482126', precioTotalQ: 200 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-05', horaInicio: '16:00', horaFin: '17:00', clienteNombre: 'DIEGO DAVID', clienteTelefono: '58425184', precioTotalQ: 100 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-05', horaInicio: '19:00', horaFin: '20:00', clienteNombre: 'EDDY CORDOVA', clienteTelefono: '45337696', precioTotalQ: 150 },
  { cancha: 'F7', tipo: 'NORMAL', fecha: '2026-12-05', horaInicio: '19:00', horaFin: '20:00', clienteNombre: 'RESERVA MILITAR', clienteTelefono: '57176689', precioTotalQ: 200 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-05', horaInicio: '21:00', horaFin: '22:00', clienteNombre: 'PNC DISETUR', clienteTelefono: '48085869', precioTotalQ: 150 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-06', horaInicio: '09:00', horaFin: '11:00', clienteNombre: 'MARIO CATALAN', clienteTelefono: '42895293', precioTotalQ: 200 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-06', horaInicio: '16:00', horaFin: '17:00', clienteNombre: 'WALTER GALICIA', clienteTelefono: '57854096', precioTotalQ: 100 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-06', horaInicio: '18:00', horaFin: '19:00', clienteNombre: 'LUIS QUINO', clienteTelefono: '59868286', precioTotalQ: 150 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-06', horaInicio: '20:00', horaFin: '21:00', clienteNombre: 'BYRON LOBOS', clienteTelefono: '49038017', precioTotalQ: 150 },
  { cancha: 'F5', tipo: 'ESPECIAL', fecha: '2026-12-07', horaInicio: '20:00', horaFin: '22:00', clienteNombre: 'TORNEO F5', clienteTelefono: '00000001' },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-08', horaInicio: '19:00', horaFin: '20:00', clienteNombre: 'HOTEL SOLEIL', clienteTelefono: '38295554', precioTotalQ: 200 },
  { cancha: 'F7', tipo: 'ESPECIAL', fecha: '2026-12-08', horaInicio: '19:00', horaFin: '23:00', clienteNombre: 'TORNEO NAVIDEÑO - FASE DE GRUPOS', clienteTelefono: '00000002' },
  { cancha: 'F5', tipo: 'ESPECIAL', fecha: '2026-12-08', horaInicio: '20:00', horaFin: '22:00', clienteNombre: 'TORNEO F5', clienteTelefono: '00000001' },
  { cancha: 'F5', tipo: 'ESPECIAL', fecha: '2026-12-10', horaInicio: '19:00', horaFin: '23:00', clienteNombre: 'TORNEO NAVIDEÑO - FASE DE GRUPOS', clienteTelefono: '00000002' },
  { cancha: 'F5', tipo: 'ESPECIAL', fecha: '2026-12-12', horaInicio: '08:00', horaFin: '14:00', clienteNombre: 'PROFUTBOL VRS XELA', clienteTelefono: '00000003' },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-12', horaInicio: '16:00', horaFin: '17:00', clienteNombre: 'JAVIER', clienteTelefono: '48124176', precioTotalQ: 100 },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-12', horaInicio: '17:00', horaFin: '18:00', clienteNombre: 'Lazaro hernandez', clienteTelefono: '53263480', precioTotalQ: 100 },
  { cancha: 'F5', tipo: 'ESPECIAL', fecha: '2026-12-12', horaInicio: '19:00', horaFin: '23:00', clienteNombre: 'TORNEO NAVIDEÑO - FASE DE GRUPOS', clienteTelefono: '00000002' },
  { cancha: 'F5', tipo: 'NORMAL', fecha: '2026-12-13', horaInicio: '17:00', horaFin: '18:00', clienteNombre: 'JOSUE GONZALES', clienteTelefono: '32771698', precioTotalQ: 100 },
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
  let saltadas = 0;
  let pagosCreados = 0;

  for (const r of REGISTROS) {
    const cId = canchaId[r.cancha];
    const horaInicioMin = horaAMinutos(r.horaInicio);
    const horaFinMin = horaAMinutos(r.horaFin);
    const fechaDate = new Date(r.fecha);

    const existente = await prisma.reserva.findFirst({
      where: { canchaId: cId, fecha: fechaDate, horaInicioMin, horaFinMin },
    });
    if (existente) {
      console.log(`  - SALTADA (ya existe): ${r.fecha} ${r.horaInicio}-${r.horaFin} ${r.cancha} ${r.clienteNombre}`);
      saltadas++;
      continue;
    }

    const cliente = await prisma.cliente.upsert({
      where: { telefono: r.clienteTelefono },
      update: {},
      create: { nombre: r.clienteNombre, telefono: r.clienteTelefono },
    });

    // Offset explicito de Guatemala (UTC-6): sin esto, el string de fecha+hora
    // se interpreta en la zona horaria LOCAL de la maquina que corre el
    // script, no en GT (asi quedo mal 2 horas la primera vez que corrio esto
    // desde una maquina en UTC-8 - fecha/horaInicioMin no se vieron afectados
    // porque esos se calculan aparte, solo creadoEn/confirmadoEn).
    const momentoEvento = new Date(`${r.fecha}T${r.horaInicio}:00-06:00`);
    const precioTotalQ = r.tipo === 'ESPECIAL' ? 0 : r.precioTotalQ;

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
        precioTotalQ,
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
          montoQ: precioTotalQ,
          estado: EstadoPago.COMPLETADO,
          confirmadoEn: momentoEvento,
          creadoEn: momentoEvento,
          referenciaExterna: `backfill-dic2026-${reserva.id}`,
          numeroRecibo,
          nota: 'Importado del calendario de diciembre 2026 (sin sistema previo).',
        },
      });
      pagosCreados++;
    }

    console.log(`  + ${r.fecha} ${r.horaInicio}-${r.horaFin} ${r.cancha} ${r.tipo} ${r.clienteNombre} Q${precioTotalQ}`);
  }

  console.log(`Listo. Reservas creadas: ${creadas}, saltadas (ya existian): ${saltadas}, pagos creados: ${pagosCreados}.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
