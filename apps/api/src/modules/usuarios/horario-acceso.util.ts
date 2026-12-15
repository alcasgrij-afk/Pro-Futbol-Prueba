export type ReglaHorarioDia = { desdeMin: number; hastaMin: number };
export type HorarioAcceso = Record<string, ReglaHorarioDia>;

/**
 * true si `ahora` cae dentro del horario permitido para ese dia de semana.
 * Sin horario (null/no-objeto) o sin regla para ese dia = sin restriccion.
 * desdeMin > hastaMin se interpreta como un rango que cruza medianoche
 * (ej. desde=22:00 hasta=06:00).
 */
export function dentroDeHorarioAcceso(horario: unknown, ahora: Date): boolean {
  if (!horario || typeof horario !== 'object') return true;
  const regla = (horario as HorarioAcceso)[String(ahora.getDay())];
  if (!regla) return true;

  const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes();
  return regla.desdeMin <= regla.hastaMin
    ? minutosAhora >= regla.desdeMin && minutosAhora <= regla.hastaMin
    : minutosAhora >= regla.desdeMin || minutosAhora <= regla.hastaMin;
}

const DIAS_VALIDOS = ['0', '1', '2', '3', '4', '5', '6'];

/** Valida la forma de un horarioAcceso recibido del cliente antes de guardarlo. */
export function validarHorarioAcceso(horario: unknown): horario is HorarioAcceso {
  if (horario === null) return true;
  if (typeof horario !== 'object') return false;
  for (const [dia, regla] of Object.entries(horario as Record<string, unknown>)) {
    if (!DIAS_VALIDOS.includes(dia)) return false;
    if (!regla || typeof regla !== 'object') return false;
    const { desdeMin, hastaMin } = regla as Record<string, unknown>;
    if (!Number.isInteger(desdeMin) || (desdeMin as number) < 0 || (desdeMin as number) > 1439) return false;
    if (!Number.isInteger(hastaMin) || (hastaMin as number) < 0 || (hastaMin as number) > 1439) return false;
  }
  return true;
}
