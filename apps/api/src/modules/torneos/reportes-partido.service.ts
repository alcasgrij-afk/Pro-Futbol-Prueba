import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PagosService } from '../pagos/pagos.service';
import { TorneosService } from './torneos.service';
import { CrearReportePartidoInput, ReportePartidoDTO } from '@profutbol/shared-types';

/**
 * Reporte de partido que el arbitro completa por cada equipo (Fase 8): faltas,
 * tarjetas, expulsiones y foto obligatoria. Las tarjetas disparan un cobro
 * automatico (ConceptoPago.codigo = TARJETA_AMARILLA / TARJETA_ROJA, monto
 * fijo * cantidad — ver PagosService.cobrarConceptoPorCodigo).
 */
@Injectable()
export class ReportesPartidoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pagosService: PagosService,
    private readonly torneosService: TorneosService,
  ) {}

  private aDTO(r: {
    id: string;
    partidoId: string;
    equipoId: string;
    arbitroId: string;
    faltas: number;
    tarjetasAmarillas: number;
    tarjetasRojas: number;
    expulsiones: number;
    fotoUrl: string;
    creadoEn: Date;
  }): ReportePartidoDTO {
    return {
      id: r.id,
      partidoId: r.partidoId,
      equipoId: r.equipoId,
      arbitroId: r.arbitroId,
      faltas: r.faltas,
      tarjetasAmarillas: r.tarjetasAmarillas,
      tarjetasRojas: r.tarjetasRojas,
      expulsiones: r.expulsiones,
      fotoUrl: r.fotoUrl,
      creadoEn: r.creadoEn.toISOString(),
    };
  }

  async crear(dto: CrearReportePartidoInput): Promise<ReportePartidoDTO> {
    const partido = await this.prisma.partido.findUnique({ where: { id: dto.partidoId } });
    if (!partido) throw new NotFoundException('Partido no encontrado.');
    await this.torneosService.asegurarEditable(partido.torneoId);

    const equipo = await this.prisma.equipo.findUnique({ where: { id: dto.equipoId } });
    if (!equipo || equipo.torneoId !== partido.torneoId) {
      throw new BadRequestException('El equipo no pertenece a este partido.');
    }

    const arbitro = await this.prisma.arbitro.findUnique({ where: { id: dto.arbitroId } });
    if (!arbitro || !arbitro.activo) throw new NotFoundException('Arbitro no encontrado o inactivo.');

    const existente = await this.prisma.reportePartido.findUnique({
      where: { partidoId_equipoId: { partidoId: dto.partidoId, equipoId: dto.equipoId } },
    });
    if (existente) throw new ConflictException('Ya existe un reporte de este equipo para este partido.');

    const reporte = await this.prisma.reportePartido.create({
      data: {
        partidoId: dto.partidoId,
        equipoId: dto.equipoId,
        arbitroId: dto.arbitroId,
        faltas: dto.faltas,
        tarjetasAmarillas: dto.tarjetasAmarillas,
        tarjetasRojas: dto.tarjetasRojas,
        expulsiones: dto.expulsiones,
        fotoUrl: dto.fotoUrl,
      },
    });

    const etiquetaDestino = `Equipo ${equipo.nombre}`;
    if (dto.tarjetasAmarillas > 0) {
      await this.pagosService.cobrarConceptoPorCodigo('TARJETA_AMARILLA', dto.tarjetasAmarillas, etiquetaDestino);
    }
    if (dto.tarjetasRojas > 0) {
      await this.pagosService.cobrarConceptoPorCodigo('TARJETA_ROJA', dto.tarjetasRojas, etiquetaDestino);
    }

    return this.aDTO(reporte);
  }

  async listarDePartido(partidoId: string): Promise<ReportePartidoDTO[]> {
    const reportes = await this.prisma.reportePartido.findMany({ where: { partidoId } });
    return reportes.map((r) => this.aDTO(r));
  }

  /** Para impresion filtrada (ver cliente): por torneo y, opcionalmente, por franja horaria del partido. */
  async listarParaImprimir(torneoId: string, filtros: { horaInicio?: string } = {}) {
    const reportes = await this.prisma.reportePartido.findMany({
      where: {
        partido: { torneoId, ...(filtros.horaInicio ? { horaInicio: filtros.horaInicio } : {}) },
      },
      include: {
        partido: { select: { jornada: true, fechaJuego: true, horaInicio: true } },
        equipo: { select: { nombre: true } },
        arbitro: { select: { nombre: true } },
      },
      orderBy: { creadoEn: 'desc' },
    });

    return reportes.map((r) => ({
      ...this.aDTO(r),
      jornada: r.partido.jornada,
      fechaJuego: r.partido.fechaJuego?.toISOString().slice(0, 10) ?? null,
      horaInicio: r.partido.horaInicio,
      equipoNombre: r.equipo.nombre,
      arbitroNombre: r.arbitro.nombre,
    }));
  }
}
