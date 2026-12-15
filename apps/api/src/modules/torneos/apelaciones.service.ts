import { Injectable, NotFoundException } from '@nestjs/common';
import { ApelacionDTO, CrearApelacionInput, EstadoApelacion } from '@profutbol/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { PagosService } from '../pagos/pagos.service';
import { TorneosService } from './torneos.service';

/**
 * Apelacion de un equipo (Fase 8). La tarifa (ConceptoPago.codigo=APELACION)
 * se cobra al presentarla, sin importar el resultado.
 */
@Injectable()
export class ApelacionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pagosService: PagosService,
    private readonly torneosService: TorneosService,
  ) {}

  private aDTO(a: any): ApelacionDTO {
    return {
      id: a.id,
      equipoId: a.equipoId,
      partidoId: a.partidoId,
      motivo: a.motivo,
      estado: a.estado,
      creadoEn: a.creadoEn.toISOString(),
    };
  }

  async presentar(dto: CrearApelacionInput): Promise<ApelacionDTO> {
    const equipo = await this.prisma.equipo.findUnique({ where: { id: dto.equipoId } });
    if (!equipo) throw new NotFoundException('Equipo no encontrado.');
    await this.torneosService.asegurarEditable(equipo.torneoId);

    const apelacion = await this.prisma.apelacion.create({
      data: { equipoId: dto.equipoId, partidoId: dto.partidoId, motivo: dto.motivo },
    });

    await this.pagosService.cobrarConceptoPorCodigo('APELACION', 1, `Equipo ${equipo.nombre}`);

    return this.aDTO(apelacion);
  }

  async resolver(id: string, estado: EstadoApelacion.APROBADA | EstadoApelacion.RECHAZADA): Promise<ApelacionDTO> {
    const apelacion = await this.prisma.apelacion.findUnique({ where: { id }, include: { equipo: true } });
    if (!apelacion) throw new NotFoundException('Apelacion no encontrada.');
    await this.torneosService.asegurarEditable(apelacion.equipo.torneoId);
    const actualizada = await this.prisma.apelacion.update({ where: { id }, data: { estado } });
    return this.aDTO(actualizada);
  }

  async listarDeEquipo(equipoId: string): Promise<ApelacionDTO[]> {
    const apelaciones = await this.prisma.apelacion.findMany({ where: { equipoId }, orderBy: { creadoEn: 'desc' } });
    return apelaciones.map((a) => this.aDTO(a));
  }
}
