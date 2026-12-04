import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EstadoVenta, GatewayPago, TipoItemInventario, TipoMovimientoInventario, TipoPagoReferencia } from '@profutbol/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { ClientesService } from '../clientes/clientes.service';
import { PagosService } from '../pagos/pagos.service';
import { CrearVentaDto } from './dto/crear-venta.dto';

@Injectable()
export class VentasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clientesService: ClientesService,
    private readonly pagosService: PagosService,
  ) {}

  async crear(dto: CrearVentaDto) {
    const cliente = dto.clienteTelefono
      ? await this.clientesService.buscarOCrear(dto.clienteTelefono, dto.clienteNombre ?? '')
      : null;

    const cantidadPorProducto = new Map<string, number>();
    for (const item of dto.items) {
      cantidadPorProducto.set(item.productoId, (cantidadPorProducto.get(item.productoId) ?? 0) + item.cantidad);
    }
    const itemsAgrupados = Array.from(cantidadPorProducto, ([productoId, cantidad]) => ({ productoId, cantidad }));

    const productos = await this.prisma.producto.findMany({
      where: { id: { in: itemsAgrupados.map((i) => i.productoId) } },
    });
    const productosPorId = new Map(productos.map((p) => [p.id, p]));

    const lineas = itemsAgrupados.map((item) => {
      const producto = productosPorId.get(item.productoId);
      if (!producto) throw new BadRequestException(`Producto ${item.productoId} no encontrado.`);
      if (producto.stock < item.cantidad) {
        throw new BadRequestException(
          `Stock insuficiente de ${producto.nombre}: pedido ${item.cantidad}, disponible ${producto.stock}.`,
        );
      }
      const precioUnitarioQ = Number(producto.precioQ);
      return {
        productoId: producto.id,
        nombreSnapshot: producto.nombre,
        cantidad: item.cantidad,
        precioUnitarioQ,
        subtotalQ: precioUnitarioQ * item.cantidad,
      };
    });

    const montoTotalQ = lineas.reduce((acc, l) => acc + l.subtotalQ, 0);

    const venta = await this.prisma.venta.create({
      data: {
        clienteId: cliente?.id,
        montoTotalQ,
        notas: dto.notas,
        items: { create: lineas },
      },
      include: { items: true, cliente: true },
    });

    const pago = await this.pagosService.cobrarEfectivo({
      tipoReferencia: TipoPagoReferencia.VENTA,
      referenciaId: venta.id,
      montoQ: montoTotalQ,
      gateway: dto.metodoPago,
      codigoAutorizacion: dto.codigoAutorizacion,
    });

    for (const linea of lineas) {
      await this.prisma.producto.update({
        where: { id: linea.productoId },
        data: { stock: { decrement: linea.cantidad } },
      });
      await this.prisma.movimientoInventario.create({
        data: {
          tipoItem: TipoItemInventario.PRODUCTO,
          itemId: linea.productoId,
          tipoMovimiento: TipoMovimientoInventario.VENTA,
          cantidad: -linea.cantidad,
          referenciaId: venta.id,
        },
      });
    }

    return { ...venta, numeroRecibo: pago.numeroRecibo, gateway: pago.gateway, codigoAutorizacion: pago.codigoAutorizacion };
  }

  async listar(filtros: { desde?: string; hasta?: string }) {
    return this.prisma.venta.findMany({
      where: {
        ...(filtros.desde || filtros.hasta
          ? {
              creadoEn: {
                ...(filtros.desde ? { gte: new Date(filtros.desde) } : {}),
                ...(filtros.hasta ? { lte: this.finDelDia(filtros.hasta) } : {}),
              },
            }
          : {}),
      },
      include: { items: true, cliente: true },
      orderBy: { creadoEn: 'desc' },
    });
  }

  async obtenerPorId(id: string) {
    const venta = await this.prisma.venta.findUnique({ where: { id }, include: { items: true, cliente: true } });
    if (!venta) throw new NotFoundException('Venta no encontrada.');
    return venta;
  }

  async anular(
    id: string,
    dto: { metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA; montoQ?: number; nota?: string },
  ) {
    const venta = await this.obtenerPorId(id);
    if (venta.estado === EstadoVenta.ANULADA) {
      throw new BadRequestException('La venta ya fue anulada.');
    }

    const montoTotalQ = Number(venta.montoTotalQ);
    const montoQ = dto.montoQ ?? montoTotalQ;
    if (montoQ <= 0 || montoQ > montoTotalQ) {
      throw new BadRequestException(
        `El monto del reembolso (Q${montoQ}) debe ser mayor a 0 y no exceder el total de la venta (Q${montoTotalQ}).`,
      );
    }

    await this.prisma.reembolso.create({
      data: {
        tipoReferencia: TipoPagoReferencia.VENTA,
        referenciaId: id,
        montoQ,
        metodoPago: dto.metodoPago,
        nota: dto.nota,
      },
    });

    if (montoQ === montoTotalQ) {
      for (const item of venta.items) {
        if (!item.productoId) continue;
        await this.prisma.producto.update({
          where: { id: item.productoId },
          data: { stock: { increment: item.cantidad } },
        });
        await this.prisma.movimientoInventario.create({
          data: {
            tipoItem: TipoItemInventario.PRODUCTO,
            itemId: item.productoId,
            tipoMovimiento: TipoMovimientoInventario.ANULACION,
            cantidad: item.cantidad,
            referenciaId: id,
          },
        });
      }
    }

    return this.prisma.venta.update({ where: { id }, data: { estado: EstadoVenta.ANULADA } });
  }

  private finDelDia(fecha: string): Date {
    const d = new Date(fecha);
    d.setHours(23, 59, 59, 999);
    return d;
  }
}
