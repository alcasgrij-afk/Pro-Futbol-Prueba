import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { TipoItemInventario, TipoMovimientoInventario } from '@profutbol/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { CrearMovimientoInventarioDto } from './dto/crear-movimiento-inventario.dto';

@Injectable()
export class MovimientosInventarioService {
  constructor(private readonly prisma: PrismaService) {}

  async crear(dto: CrearMovimientoInventarioDto) {
    const esAjuste = dto.tipoMovimiento === TipoMovimientoInventario.AJUSTE;
    if (!esAjuste && dto.cantidad <= 0) {
      throw new BadRequestException('cantidad debe ser mayor a 0 en RESTOCK y PERDIDA.');
    }
    if (esAjuste && dto.cantidad === 0) {
      throw new BadRequestException('cantidad no puede ser 0 en un AJUSTE.');
    }

    const esPerdida = dto.tipoMovimiento === TipoMovimientoInventario.PERDIDA;
    const stockActual = await this.obtenerStockActual(dto.tipoItem, dto.itemId);
    const stockResultante = stockActual + (esPerdida ? -dto.cantidad : dto.cantidad);
    if (stockResultante < 0) {
      throw new BadRequestException(
        `El movimiento dejaria el stock en ${stockResultante} (actual: ${stockActual}).`,
      );
    }

    const data = esPerdida ? { stock: { decrement: dto.cantidad } } : { stock: { increment: dto.cantidad } };
    if (dto.tipoItem === TipoItemInventario.PRODUCTO) {
      await this.prisma.producto.update({ where: { id: dto.itemId }, data });
    } else {
      await this.prisma.itemEquipo.update({ where: { id: dto.itemId }, data });
    }

    return this.prisma.movimientoInventario.create({
      data: {
        tipoItem: dto.tipoItem,
        itemId: dto.itemId,
        tipoMovimiento: dto.tipoMovimiento,
        cantidad: esPerdida ? -dto.cantidad : dto.cantidad,
        motivo: dto.motivo,
        registradoPorUsuarioId: dto.registradoPorUsuarioId,
      },
    });
  }

  async listar(filtros: { tipoItem?: string; itemId?: string; desde?: string; hasta?: string }) {
    if (filtros.tipoItem && !Object.values(TipoItemInventario).includes(filtros.tipoItem as TipoItemInventario)) {
      throw new BadRequestException(`tipoItem invalido: ${filtros.tipoItem}`);
    }
    return this.prisma.movimientoInventario.findMany({
      where: {
        ...(filtros.tipoItem ? { tipoItem: filtros.tipoItem as TipoItemInventario } : {}),
        ...(filtros.itemId ? { itemId: filtros.itemId } : {}),
        ...(filtros.desde || filtros.hasta
          ? {
              creadoEn: {
                ...(filtros.desde ? { gte: new Date(filtros.desde) } : {}),
                ...(filtros.hasta ? { lte: this.finDelDia(filtros.hasta) } : {}),
              },
            }
          : {}),
      },
      orderBy: { creadoEn: 'desc' },
      take: 100,
    });
  }

  private async obtenerStockActual(tipoItem: TipoItemInventario, itemId: string): Promise<number> {
    if (tipoItem === TipoItemInventario.PRODUCTO) {
      const producto = await this.prisma.producto.findUnique({ where: { id: itemId } });
      if (!producto) throw new NotFoundException('Producto no encontrado.');
      return producto.stock;
    }
    const item = await this.prisma.itemEquipo.findUnique({ where: { id: itemId } });
    if (!item) throw new NotFoundException('Item de equipo no encontrado.');
    return item.stock;
  }

  private finDelDia(fecha: string): Date {
    const d = new Date(fecha);
    d.setHours(23, 59, 59, 999);
    return d;
  }
}
