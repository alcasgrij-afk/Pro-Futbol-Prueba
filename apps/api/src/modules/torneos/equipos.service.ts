import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EstadoPago, FormatoTorneo, TipoPagoReferencia } from '@prisma/client';
import { GatewayPago } from '@profutbol/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { PagosService } from '../pagos/pagos.service';
import { TorneosService } from './torneos.service';
import { EquipoDTO, EstadoCuentaEquipoDTO } from '@profutbol/shared-types';

@Injectable()
export class EquiposService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pagosService: PagosService,
    private readonly torneosService: TorneosService,
  ) {}

  private aDTO(e: { id: string; torneoId: string; nombre: string; representanteNombre: string; representanteTelefono: string; porteroNombre: string | null; cancelado: boolean; creadoEn: Date }, cuotaPagada: boolean): EquipoDTO {
    return {
      id: e.id,
      torneoId: e.torneoId,
      nombre: e.nombre,
      representanteNombre: e.representanteNombre,
      representanteTelefono: e.representanteTelefono,
      porteroNombre: e.porteroNombre,
      cancelado: e.cancelado,
      cuotaPagada,
      creadoEn: e.creadoEn.toISOString(),
    };
  }

  /**
   * Inscribe un equipo en un torneo. Si la cuota es mayor a 0, crea un Pago
   * de inscripcion (tipoReferencia=EQUIPO) por redireccion y devuelve su
   * redirectUrl; si es Q0, no genera ningun pago.
   */
  async inscribir(input: {
    torneoId: string;
    nombre: string;
    representanteNombre: string;
    representanteTelefono: string;
    porteroNombre?: string;
    jugadores?: unknown;
    gateway?: GatewayPago;
  }) {
    const torneo = await this.prisma.torneo.findUnique({ where: { id: input.torneoId } });
    if (!torneo) throw new NotFoundException('Torneo no encontrado.');
    if (torneo.estado !== 'INSCRIPCIONES_ABIERTAS') {
      throw new BadRequestException('El torneo no acepta inscripciones en este momento.');
    }

    const count = await this.prisma.equipo.count({ where: { torneoId: input.torneoId, cancelado: false } });
    if (count >= torneo.maxEquipos) {
      throw new BadRequestException('El torneo alcanzo su cupo maximo de equipos.');
    }

    const existente = await this.prisma.equipo.findUnique({
      where: { torneoId_nombre: { torneoId: input.torneoId, nombre: input.nombre } },
    });
    if (existente) {
      throw new BadRequestException('Ya existe un equipo con ese nombre en el torneo.');
    }

    const equipo = await this.prisma.equipo.create({
      data: {
        torneoId: input.torneoId,
        nombre: input.nombre,
        representanteNombre: input.representanteNombre,
        representanteTelefono: input.representanteTelefono,
        porteroNombre: input.porteroNombre,
        jugadores: (input.jugadores as object) ?? undefined,
      },
    });

    const cuota = Number(torneo.cuotaInscripcionQ);
    if (cuota > 0) {
      const pago = await this.pagosService.crearPagoEquipo(input.gateway ?? GatewayPago.BAC, {
        equipoId: equipo.id,
        torneoNombre: torneo.nombre,
        cuotaQ: cuota,
      });
      return { equipo: this.aDTO(equipo, false), redirectUrl: pago.redirectUrl, paymentId: pago.paymentId };
    }

    return { equipo: this.aDTO(equipo, false), redirectUrl: null, paymentId: null };
  }

  /** Equipos de un torneo con la cuotaPagada calculada al vuelo desde pagos. */
  async listarDeTorneo(torneoId: string): Promise<EquipoDTO[]> {
    const equipos = await this.prisma.equipo.findMany({
      where: { torneoId, cancelado: false },
      orderBy: { creadoEn: 'asc' },
    });

    const pagos = await this.prisma.pago.findMany({
      where: {
        tipoReferencia: TipoPagoReferencia.EQUIPO,
        estado: EstadoPago.COMPLETADO,
        referenciaId: { in: equipos.map((e) => e.id) },
      },
      select: { referenciaId: true },
    });
    const pagados = new Set(pagos.map((p) => p.referenciaId));

    return equipos.map((e) => this.aDTO(e, pagados.has(e.id)));
  }

  /**
   * Estado de cuenta de la cuota de inscripcion por equipo, con fecha y monto
   * reales (no solo el booleano de listarDeTorneo). Filtrable por torneo y/o
   * equipo; sin filtros, devuelve todos los equipos de todos los torneos.
   */
  async estadoCuenta(filtros: { torneoId?: string; equipoId?: string } = {}): Promise<EstadoCuentaEquipoDTO[]> {
    const equipos = await this.prisma.equipo.findMany({
      where: {
        ...(filtros.torneoId ? { torneoId: filtros.torneoId } : {}),
        ...(filtros.equipoId ? { id: filtros.equipoId } : {}),
      },
      include: { torneo: { select: { nombre: true } } },
      orderBy: { creadoEn: 'asc' },
    });
    if (equipos.length === 0) return [];

    const pagos = await this.prisma.pago.findMany({
      where: { tipoReferencia: TipoPagoReferencia.EQUIPO, referenciaId: { in: equipos.map((e) => e.id) } },
      orderBy: { creadoEn: 'desc' },
    });
    const pagoPorEquipo = new Map(pagos.map((p) => [p.referenciaId, p]));

    return equipos.map((e) => {
      const pago = pagoPorEquipo.get(e.id);
      return {
        equipoId: e.id,
        equipoNombre: e.nombre,
        torneoId: e.torneoId,
        torneoNombre: e.torneo.nombre,
        montoQ: pago ? Number(pago.montoQ) : 0,
        estado: pago?.estado ?? null,
        creadoEn: pago ? pago.creadoEn.toISOString() : null,
        confirmadoEn: pago?.confirmadoEn ? pago.confirmadoEn.toISOString() : null,
      };
    });
  }

  /**
   * Cancela la inscripcion/deposito de un equipo — solo permitido en torneos
   * "relampago" (formato corto). Si ya habia un Pago EQUIPO completado, genera
   * su Reembolso (mismo patron que VentasService.anular / PagosService.reembolsarReserva).
   */
  async cancelarInscripcion(equipoId: string, dto: { metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA; nota?: string }) {
    const equipo = await this.prisma.equipo.findUnique({ where: { id: equipoId }, include: { torneo: true } });
    if (!equipo) throw new NotFoundException('Equipo no encontrado.');
    await this.torneosService.asegurarEditable(equipo.torneoId);
    if (equipo.torneo.formato !== FormatoTorneo.RELAMPAGO) {
      throw new BadRequestException('Solo se puede cancelar la inscripcion en torneos relampago.');
    }
    if (equipo.cancelado) {
      throw new BadRequestException('Este equipo ya esta cancelado.');
    }

    const pago = await this.prisma.pago.findFirst({
      where: { tipoReferencia: TipoPagoReferencia.EQUIPO, referenciaId: equipoId, estado: EstadoPago.COMPLETADO },
    });
    if (pago) {
      await this.prisma.reembolso.create({
        data: {
          tipoReferencia: TipoPagoReferencia.EQUIPO,
          referenciaId: equipoId,
          montoQ: pago.montoQ,
          metodoPago: dto.metodoPago,
          nota: dto.nota,
        },
      });
    }

    const actualizado = await this.prisma.equipo.update({ where: { id: equipoId }, data: { cancelado: true } });
    return this.aDTO(actualizado, false);
  }
}
