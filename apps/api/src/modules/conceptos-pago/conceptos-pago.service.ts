import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ActualizarConceptoPagoDto, CrearConceptoPagoDto } from './dto/concepto-pago.dto';

@Injectable()
export class ConceptosPagoService {
  constructor(private readonly prisma: PrismaService) {}

  private aDTO<T extends { montoQ: unknown }>(c: T) {
    return { ...c, montoQ: c.montoQ == null ? null : Number(c.montoQ) };
  }

  async listar(soloActivos = false) {
    const conceptos = await this.prisma.conceptoPago.findMany({
      where: soloActivos ? { activo: true } : {},
      orderBy: { creadoEn: 'asc' },
    });
    return conceptos.map((c) => this.aDTO(c));
  }

  async obtenerPorId(id: string) {
    const concepto = await this.prisma.conceptoPago.findUnique({ where: { id } });
    if (!concepto) throw new NotFoundException('Concepto de pago no encontrado.');
    return concepto;
  }

  async crear(dto: CrearConceptoPagoDto) {
    return this.aDTO(await this.prisma.conceptoPago.create({ data: dto }));
  }

  async actualizar(id: string, dto: ActualizarConceptoPagoDto) {
    await this.obtenerPorId(id);
    return this.aDTO(await this.prisma.conceptoPago.update({ where: { id }, data: dto }));
  }
}
