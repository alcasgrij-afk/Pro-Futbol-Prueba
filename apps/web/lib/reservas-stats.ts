import { EstadoReserva, ReservaDTO } from '@profutbol/shared-types';

export function calcularStatsReservas(reservas: ReservaDTO[]) {
  let pendientesPago = 0;
  let pendientesSede = 0;
  let confirmadas = 0;
  let liberadas = 0;
  let canceladas = 0;
  let montoTotal = 0;

  for (const r of reservas) {
    switch (r.estado) {
      case EstadoReserva.PENDIENTE_PAGO: pendientesPago++; break;
      case EstadoReserva.PENDIENTE_SEDE: pendientesSede++; break;
      case EstadoReserva.CONFIRMADA: confirmadas++; montoTotal += Number(r.precioTotalQ); break;
      case EstadoReserva.LIBERADA: liberadas++; break;
      case EstadoReserva.CANCELADA: canceladas++; break;
    }
  }
  return { pendientesPago, pendientesSede, confirmadas, liberadas, canceladas, montoTotal, total: reservas.length };
}

export const formatQ = (v: number) => `Q${v.toLocaleString('es-GT', { minimumFractionDigits: 0 })}`;
