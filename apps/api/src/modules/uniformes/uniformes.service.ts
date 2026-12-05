import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CrearPedidoUniformeDto } from './dto/crear-pedido-uniforme.dto';

const INCLUDE_CLIENTE = { cliente: { select: { nombre: true, telefono: true } } };

@Injectable()
export class UniformesService {
  constructor(private readonly prisma: PrismaService) {}

  async crear(dto: CrearPedidoUniformeDto) {
    if (!dto.clienteId && !dto.telefonoContacto) {
      throw new BadRequestException('Se requiere un cliente existente o un telefono de contacto.');
    }
    return this.prisma.pedidoUniforme.create({ data: { ...dto }, include: INCLUDE_CLIENTE });
  }

  listar(filtros: { recibido?: boolean; entregado?: boolean } = {}) {
    return this.prisma.pedidoUniforme.findMany({
      where: {
        ...(filtros.recibido !== undefined ? { recibidoDeMR: filtros.recibido } : {}),
        ...(filtros.entregado !== undefined ? { entregadoPadre: filtros.entregado } : {}),
      },
      include: INCLUDE_CLIENTE,
      orderBy: { creadoEn: 'desc' },
    });
  }

  async marcarRecibido(id: string) {
    await this.obtenerOFallar(id);
    return this.prisma.pedidoUniforme.update({
      where: { id },
      data: { recibidoDeMR: true, fechaRecibido: new Date(), faltaStock: false },
    });
  }

  async marcarFaltaStock(id: string, faltaStock: boolean) {
    await this.obtenerOFallar(id);
    return this.prisma.pedidoUniforme.update({ where: { id }, data: { faltaStock } });
  }

  async marcarEntregado(id: string) {
    const pedido = await this.obtenerOFallar(id);
    if (!pedido.recibidoDeMR) {
      throw new BadRequestException('No se puede entregar un pedido que todavia no llego de MR.');
    }
    return this.prisma.pedidoUniforme.update({
      where: { id },
      data: { entregadoPadre: true, fechaEntregado: new Date() },
    });
  }

  reporteRecibidos() {
    return this.listar({ recibido: true });
  }

  reporteEntregados() {
    return this.listar({ entregado: true });
  }

  pendientesParaMR() {
    return this.listar({ recibido: false });
  }

  private async obtenerOFallar(id: string) {
    const pedido = await this.prisma.pedidoUniforme.findUnique({ where: { id } });
    if (!pedido) throw new NotFoundException('Pedido de uniforme no encontrado.');
    return pedido;
  }
}
