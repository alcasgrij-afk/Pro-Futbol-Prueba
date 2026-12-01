import { Injectable } from '@nestjs/common';
import { GoleadorDTO, PorteroDTO } from '@profutbol/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { PosicionesService } from './posiciones.service';

interface GolDetalle {
  jugador: string;
  goles: number;
}

/**
 * Goleadores y mejor arquero de un torneo. Depende de datos opcionales
 * capturados al guardar un resultado (golesLocalDetalle/golesVisitanteDetalle)
 * y del portero designado por equipo (Equipo.porteroNombre) — partidos/equipos
 * sin esa info simplemente no aportan filas, no rompen el calculo.
 */
@Injectable()
export class EstadisticasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posicionesService: PosicionesService,
  ) {}

  async calcularGoleadores(torneoId: string): Promise<GoleadorDTO[]> {
    const partidos = await this.prisma.partido.findMany({
      where: { torneoId },
      include: { local: { select: { nombre: true } }, visitante: { select: { nombre: true } } },
    });

    const totales = new Map<string, GoleadorDTO>();
    const sumar = (detalle: unknown, equipoNombre?: string) => {
      if (!Array.isArray(detalle) || !equipoNombre) return;
      for (const g of detalle as GolDetalle[]) {
        const clave = `${equipoNombre}::${g.jugador}`;
        const actual = totales.get(clave) ?? { jugador: g.jugador, equipoNombre, goles: 0 };
        actual.goles += g.goles;
        totales.set(clave, actual);
      }
    };

    for (const p of partidos) {
      sumar(p.golesLocalDetalle, p.local?.nombre);
      sumar(p.golesVisitanteDetalle, p.visitante?.nombre);
    }

    return [...totales.values()].sort((a, b) => b.goles - a.goles);
  }

  async calcularMejorPortero(torneoId: string): Promise<PorteroDTO[]> {
    const [tabla, equipos] = await Promise.all([
      this.posicionesService.calcularTabla(torneoId),
      this.prisma.equipo.findMany({ where: { torneoId, porteroNombre: { not: null } } }),
    ]);
    const gcPorEquipo = new Map(tabla.map((f) => [f.equipoId, f.gc]));

    return equipos
      .filter((e) => gcPorEquipo.has(e.id))
      .map((e) => ({
        porteroNombre: e.porteroNombre!,
        equipoNombre: e.nombre,
        golesContra: gcPorEquipo.get(e.id)!,
      }))
      .sort((a, b) => a.golesContra - b.golesContra);
  }
}
