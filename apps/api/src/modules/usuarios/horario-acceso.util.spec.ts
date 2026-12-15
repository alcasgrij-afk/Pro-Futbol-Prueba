import { dentroDeHorarioAcceso, validarHorarioAcceso } from './horario-acceso.util';

// Jueves 2026-12-17 (getDay() === 4).
function fechaHora(hora: number, minuto: number): Date {
  return new Date(2026, 11, 17, hora, minuto);
}

describe('dentroDeHorarioAcceso', () => {
  it('permite cuando no hay horario definido', () => {
    expect(dentroDeHorarioAcceso(null, fechaHora(3, 0))).toBe(true);
  });

  it('permite cuando el dia actual no tiene regla', () => {
    expect(dentroDeHorarioAcceso({ '1': { desdeMin: 480, hastaMin: 1020 } }, fechaHora(3, 0))).toBe(true);
  });

  it('permite dentro de un rango normal (no cruza medianoche)', () => {
    const horario = { '4': { desdeMin: 480, hastaMin: 1020 } }; // 08:00-17:00
    expect(dentroDeHorarioAcceso(horario, fechaHora(9, 0))).toBe(true);
  });

  it('rechaza fuera de un rango normal', () => {
    const horario = { '4': { desdeMin: 480, hastaMin: 1020 } };
    expect(dentroDeHorarioAcceso(horario, fechaHora(20, 0))).toBe(false);
  });

  it('permite dentro de un rango que cruza medianoche', () => {
    const horario = { '4': { desdeMin: 1320, hastaMin: 360 } }; // 22:00-06:00
    expect(dentroDeHorarioAcceso(horario, fechaHora(23, 0))).toBe(true);
    expect(dentroDeHorarioAcceso(horario, fechaHora(2, 0))).toBe(true);
  });

  it('rechaza fuera de un rango que cruza medianoche', () => {
    const horario = { '4': { desdeMin: 1320, hastaMin: 360 } };
    expect(dentroDeHorarioAcceso(horario, fechaHora(12, 0))).toBe(false);
  });
});

describe('validarHorarioAcceso', () => {
  it('acepta null (limpia la restriccion)', () => {
    expect(validarHorarioAcceso(null)).toBe(true);
  });

  it('acepta un horario valido', () => {
    expect(validarHorarioAcceso({ '0': { desdeMin: 0, hastaMin: 1439 } })).toBe(true);
  });

  it('rechaza una clave de dia invalida', () => {
    expect(validarHorarioAcceso({ '7': { desdeMin: 0, hastaMin: 60 } })).toBe(false);
  });

  it('rechaza minutos fuera de rango', () => {
    expect(validarHorarioAcceso({ '1': { desdeMin: -1, hastaMin: 60 } })).toBe(false);
    expect(validarHorarioAcceso({ '1': { desdeMin: 0, hastaMin: 1440 } })).toBe(false);
  });
});
