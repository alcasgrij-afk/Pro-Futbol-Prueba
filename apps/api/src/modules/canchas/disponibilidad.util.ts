import { BloqueHorario } from '@profutbol/shared-types';

// ponytail: ventana publica de finde hardcodeada (Cancha solo modela una
// ventana apertura-cierre por dia, no dos) — si se vuelve a pedir otro ajuste
// de horario publico, mover esto a columnas propias en Cancha en vez de
// seguir hardcodeando constantes aca.
const VENTANA_PUBLICA_FINDE = {
  aperturaMin: 8 * 60, // 08:00
  cierreMin: 22 * 60, // 22:00
  bloqueadoInicioMin: 13 * 60, // 13:00
  bloqueadoFinMin: 16 * 60, // 16:00
};

export interface RangoOcupado {
  horaInicioMin: number;
  horaFinMin: number;
  categoriaAcademia?: string; // ej. "Academia U-7"; solo para bloqueos tipo ACADEMIA
}

export interface ReglasCancha {
  horaAperturaMin: number;
  horaCierreMin: number;
  duracionBloqueMin: number;
}

export interface HorarioCancha {
  horaAperturaMinSemana: number;
  horaCierreMinSemana: number;
  horaAperturaMinFinde: number;
  horaCierreMinFinde: number;
}

/**
 * Resuelve el horario de apertura/cierre segun el dia de la semana de
 * `fecha` (YYYY-MM-DD, se interpreta como fecha local). Sabado/domingo usan
 * el horario de finde; lunes-viernes el de semana.
 */
export function resolverHorario(
  cancha: HorarioCancha,
  fecha: string,
): { horaAperturaMin: number; horaCierreMin: number } {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const diaSemana = new Date(anio, mes - 1, dia).getDay(); // 0=domingo, 6=sabado
  const esFinde = diaSemana === 0 || diaSemana === 6;
  return esFinde
    ? { horaAperturaMin: cancha.horaAperturaMinFinde, horaCierreMin: cancha.horaCierreMinFinde }
    : { horaAperturaMin: cancha.horaAperturaMinSemana, horaCierreMin: cancha.horaCierreMinSemana };
}

/**
 * Calcula los bloques de horario de una cancha para un dia dado, marcando
 * cuales estan libres y cuales ocupados.
 *
 * DECISION DE DISENO (ver Plan Tecnico, seccion 4): la disponibilidad NO se
 * guarda en una tabla propia. Se deriva en tiempo real restando las reservas
 * activas del horario de operacion de la cancha. Esto evita que la
 * disponibilidad mostrada y las reservas reales se desincronicen.
 *
 * Es una funcion pura (sin dependencias externas) a proposito, para poder
 * testearla exhaustivamente sin necesidad de una base de datos.
 */
export function calcularBloquesDisponibilidad(
  reglas: ReglasCancha,
  reservasActivas: RangoOcupado[],
): BloqueHorario[] {
  const { horaAperturaMin, horaCierreMin, duracionBloqueMin } = reglas;

  if (duracionBloqueMin <= 0) {
    throw new Error('duracionBloqueMin debe ser mayor a 0.');
  }
  if (horaCierreMin <= horaAperturaMin) {
    throw new Error('horaCierreMin debe ser mayor que horaAperturaMin.');
  }

  const bloques: BloqueHorario[] = [];

  for (
    let inicio = horaAperturaMin;
    inicio + duracionBloqueMin <= horaCierreMin;
    inicio += duracionBloqueMin
  ) {
    const fin = inicio + duracionBloqueMin;

    const reservaSolapada = reservasActivas.find((r) =>
      seSolapan(inicio, fin, r.horaInicioMin, r.horaFinMin),
    );

    bloques.push({
      horaInicio: minutosAHora(inicio),
      horaFin: minutosAHora(fin),
      disponible: !reservaSolapada,
      ...(reservaSolapada?.categoriaAcademia ? { categoriaAcademia: reservaSolapada.categoriaAcademia } : {}),
    });
  }

  return bloques;
}

function seSolapan(aInicio: number, aFin: number, bInicio: number, bFin: number): boolean {
  return aInicio < bFin && bInicio < aFin;
}

export function minutosAHora(minutos: number): string {
  const h = Math.floor(minutos / 60)
    .toString()
    .padStart(2, '0');
  const m = (minutos % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

/**
 * Solo para el canal publico (bot/sitio web, ver CanchasController): el
 * horario real de operacion de la cancha (admin/caja) sigue siendo continuo
 * (05:00-23:00), pero el canal publico de finde solo acepta reservas online
 * 08:00-13:00 y 16:00-22:00 -- 13:00-16:00 queda fuera (atencion por
 * WhatsApp) y el resto del dia (antes de 8am, despues de 10pm) no se ofrece
 * para autoreserva. Entre semana no aplica ningun recorte.
 */
export function aplicarVentanaPublicaFinde(bloques: BloqueHorario[], fecha: string): BloqueHorario[] {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const diaSemana = new Date(anio, mes - 1, dia).getDay(); // 0=domingo, 6=sabado
  if (diaSemana !== 0 && diaSemana !== 6) return bloques;

  const { aperturaMin, cierreMin, bloqueadoInicioMin, bloqueadoFinMin } = VENTANA_PUBLICA_FINDE;

  return bloques
    .filter((b) => horaAMinutos(b.horaInicio) >= aperturaMin && horaAMinutos(b.horaFin) <= cierreMin)
    .map((b) => {
      const inicio = horaAMinutos(b.horaInicio);
      const fin = horaAMinutos(b.horaFin);
      if (inicio < bloqueadoFinMin && fin > bloqueadoInicioMin) {
        return { horaInicio: b.horaInicio, horaFin: b.horaFin, disponible: false, contactoWhatsapp: true };
      }
      return b;
    });
}

export function horaAMinutos(hora: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hora);
  if (!match) {
    throw new Error(`Formato de hora invalido: "${hora}". Se espera "HH:mm".`);
  }
  const [, h, m] = match;
  const horas = parseInt(h, 10);
  const minutos = parseInt(m, 10);
  if (horas < 0 || horas > 23 || minutos < 0 || minutos > 59) {
    throw new Error(`Hora fuera de rango: "${hora}".`);
  }
  return horas * 60 + minutos;
}
