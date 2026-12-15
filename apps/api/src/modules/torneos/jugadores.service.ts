import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TorneosService } from './torneos.service';
import { CrearJugadorInput, JugadorDTO } from '@profutbol/shared-types';

/**
 * Roster de jugadores por equipo, con documentacion (Fase 8). torneoId se
 * denormaliza desde equipo.torneoId para que el indice unico [torneoId, dpi]
 * rechace el mismo DPI en dos equipos del MISMO torneo (un jugador puede
 * volver a jugar en otro torneo/temporada sin problema).
 */
@Injectable()
export class JugadoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly torneosService: TorneosService,
  ) {}

  private aDTO(j: {
    id: string;
    equipoId: string;
    nombre: string;
    numero: number | null;
    dpi: string;
    documentoIdUrl: string;
    esMenor: boolean;
    autorizacionMenorUrl: string | null;
    creadoEn: Date;
  }): JugadorDTO {
    return {
      id: j.id,
      equipoId: j.equipoId,
      nombre: j.nombre,
      numero: j.numero,
      dpi: j.dpi,
      documentoIdUrl: j.documentoIdUrl,
      esMenor: j.esMenor,
      autorizacionMenorUrl: j.autorizacionMenorUrl,
      creadoEn: j.creadoEn.toISOString(),
    };
  }

  async registrar(equipoId: string, dto: CrearJugadorInput): Promise<JugadorDTO> {
    if (dto.esMenor && !dto.autorizacionMenorUrl) {
      throw new BadRequestException('autorizacionMenorUrl es obligatorio cuando esMenor es true.');
    }

    const equipo = await this.prisma.equipo.findUnique({ where: { id: equipoId } });
    if (!equipo) throw new NotFoundException('Equipo no encontrado.');
    await this.torneosService.asegurarEditable(equipo.torneoId);

    const duplicado = await this.prisma.jugador.findUnique({
      where: { torneoId_dpi: { torneoId: equipo.torneoId, dpi: dto.dpi } },
    });
    if (duplicado) {
      throw new ConflictException('Este DPI ya esta registrado con otro equipo en este torneo.');
    }

    const jugador = await this.prisma.jugador.create({
      data: {
        equipoId,
        torneoId: equipo.torneoId,
        nombre: dto.nombre,
        numero: dto.numero,
        dpi: dto.dpi,
        documentoIdUrl: dto.documentoIdUrl,
        esMenor: dto.esMenor,
        autorizacionMenorUrl: dto.autorizacionMenorUrl,
      },
    });
    return this.aDTO(jugador);
  }

  async listarDeEquipo(equipoId: string): Promise<JugadorDTO[]> {
    const jugadores = await this.prisma.jugador.findMany({ where: { equipoId }, orderBy: { creadoEn: 'asc' } });
    return jugadores.map((j) => this.aDTO(j));
  }
}
