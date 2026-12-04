import { BadRequestException } from '@nestjs/common';
import { GatewayPago, TipoItemInventario, TipoMovimientoInventario, TipoPagoReferencia } from '@profutbol/shared-types';
import { VentasService } from './ventas.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ClientesService } from '../clientes/clientes.service';
import { PagosService } from '../pagos/pagos.service';

describe('VentasService.crear', () => {
  let service: VentasService;
  let prisma: any;
  let clientesService: any;
  let pagosService: any;

  const producto = { id: 'prod-1', nombre: 'Agua', precioQ: '10', stock: 10 };

  beforeEach(() => {
    prisma = {
      producto: {
        findMany: jest.fn().mockResolvedValue([producto]),
        update: jest.fn().mockResolvedValue({}),
      },
      venta: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: 'venta-1', clienteId: data.clienteId ?? null, montoTotalQ: data.montoTotalQ, items: [] }),
        ),
      },
      movimientoInventario: { create: jest.fn().mockResolvedValue({}) },
    };
    clientesService = { buscarOCrear: jest.fn() };
    pagosService = {
      cobrarEfectivo: jest.fn().mockResolvedValue({
        numeroRecibo: 'REC-2026-000001',
        gateway: GatewayPago.EFECTIVO,
        codigoAutorizacion: null,
      }),
    };
    service = new VentasService(
      prisma as unknown as PrismaService,
      clientesService as unknown as ClientesService,
      pagosService as unknown as PagosService,
    );
  });

  it('cobra en efectivo por defecto cuando no se especifica metodoPago', async () => {
    await service.crear({ items: [{ productoId: 'prod-1', cantidad: 2 }] });

    expect(pagosService.cobrarEfectivo).toHaveBeenCalledWith(
      expect.objectContaining({ montoQ: 20, gateway: undefined, codigoAutorizacion: undefined }),
    );
  });

  it('pasa metodoPago=TARJETA y codigoAutorizacion al cobro, y los expone en la venta devuelta', async () => {
    pagosService.cobrarEfectivo.mockResolvedValue({
      numeroRecibo: 'REC-2026-000002',
      gateway: GatewayPago.TARJETA,
      codigoAutorizacion: '123456',
    });

    const venta = await service.crear({
      items: [{ productoId: 'prod-1', cantidad: 1 }],
      metodoPago: GatewayPago.TARJETA,
      codigoAutorizacion: '123456',
    });

    expect(pagosService.cobrarEfectivo).toHaveBeenCalledWith(
      expect.objectContaining({ gateway: GatewayPago.TARJETA, codigoAutorizacion: '123456' }),
    );
    expect(venta.gateway).toBe(GatewayPago.TARJETA);
    expect(venta.codigoAutorizacion).toBe('123456');
  });

  it('rechaza un item con producto inexistente', async () => {
    await expect(
      service.crear({ items: [{ productoId: 'no-existe', cantidad: 1 }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(pagosService.cobrarEfectivo).not.toHaveBeenCalled();
  });

  it('rechaza la venta cuando el stock es insuficiente', async () => {
    prisma.producto.findMany.mockResolvedValue([{ ...producto, stock: 1 }]);

    await expect(
      service.crear({ items: [{ productoId: 'prod-1', cantidad: 2 }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.venta.create).not.toHaveBeenCalled();
    expect(pagosService.cobrarEfectivo).not.toHaveBeenCalled();
  });

  it('decrementa el stock y registra un movimiento VENTA por cada linea', async () => {
    await service.crear({ items: [{ productoId: 'prod-1', cantidad: 2 }] });

    expect(prisma.producto.update).toHaveBeenCalledWith({
      where: { id: 'prod-1' },
      data: { stock: { decrement: 2 } },
    });
    expect(prisma.movimientoInventario.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tipoItem: TipoItemInventario.PRODUCTO,
        itemId: 'prod-1',
        tipoMovimiento: TipoMovimientoInventario.VENTA,
        cantidad: -2,
        referenciaId: 'venta-1',
      }),
    });
  });

  it('agrupa lineas repetidas del mismo producto antes de validar y decrementar el stock', async () => {
    prisma.producto.findMany.mockResolvedValue([{ ...producto, stock: 3 }]);

    await service.crear({
      items: [
        { productoId: 'prod-1', cantidad: 2 },
        { productoId: 'prod-1', cantidad: 1 },
      ],
    });

    expect(prisma.producto.update).toHaveBeenCalledTimes(1);
    expect(prisma.producto.update).toHaveBeenCalledWith({
      where: { id: 'prod-1' },
      data: { stock: { decrement: 3 } },
    });
    expect(prisma.movimientoInventario.create).toHaveBeenCalledTimes(1);
    expect(prisma.movimientoInventario.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ cantidad: -3 }),
    });
  });

  it('no decrementa stock ni registra movimiento si el cobro falla', async () => {
    pagosService.cobrarEfectivo.mockRejectedValue(new Error('gateway caido'));

    await expect(service.crear({ items: [{ productoId: 'prod-1', cantidad: 2 }] })).rejects.toThrow(
      'gateway caido',
    );

    expect(prisma.producto.update).not.toHaveBeenCalled();
    expect(prisma.movimientoInventario.create).not.toHaveBeenCalled();
  });
});

describe('VentasService.anular', () => {
  let service: VentasService;
  let prisma: any;
  let clientesService: any;
  let pagosService: any;

  beforeEach(() => {
    prisma = {
      venta: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'venta-1',
          estado: 'COMPLETADA',
          montoTotalQ: '150',
          items: [{ productoId: 'prod-1', cantidad: 3 }],
          cliente: null,
        }),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'venta-1', estado: data.estado })),
      },
      reembolso: { create: jest.fn().mockResolvedValue({ id: 'reembolso-1' }) },
      producto: { update: jest.fn().mockResolvedValue({}) },
      movimientoInventario: { create: jest.fn().mockResolvedValue({}) },
    };
    clientesService = {};
    pagosService = {};
    service = new VentasService(
      prisma as unknown as PrismaService,
      clientesService as unknown as ClientesService,
      pagosService as unknown as PagosService,
    );
  });

  it('anula la venta y crea un reembolso por el total cuando no se envia montoQ', async () => {
    await service.anular('venta-1', { metodoPago: GatewayPago.EFECTIVO });

    expect(prisma.reembolso.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tipoReferencia: TipoPagoReferencia.VENTA,
        referenciaId: 'venta-1',
        montoQ: 150,
        metodoPago: GatewayPago.EFECTIVO,
      }),
    });
    expect(prisma.venta.update).toHaveBeenCalledWith({ where: { id: 'venta-1' }, data: { estado: 'ANULADA' } });
  });

  it('crea el reembolso con el monto parcial enviado', async () => {
    await service.anular('venta-1', { metodoPago: GatewayPago.TARJETA, montoQ: 50 });

    expect(prisma.reembolso.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ montoQ: 50, metodoPago: GatewayPago.TARJETA }),
    });
  });

  it('rechaza un monto mayor al total de la venta', async () => {
    await expect(
      service.anular('venta-1', { metodoPago: GatewayPago.EFECTIVO, montoQ: 200 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.reembolso.create).not.toHaveBeenCalled();
  });

  it('rechaza anular una venta ya anulada', async () => {
    prisma.venta.findUnique.mockResolvedValue({ id: 'venta-1', estado: 'ANULADA', montoTotalQ: '150', items: [], cliente: null });

    await expect(
      service.anular('venta-1', { metodoPago: GatewayPago.EFECTIVO }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.reembolso.create).not.toHaveBeenCalled();
    expect(prisma.venta.update).not.toHaveBeenCalled();
  });

  it('restaura el stock y registra ANULACION por cada linea cuando el reembolso es por el total', async () => {
    await service.anular('venta-1', { metodoPago: GatewayPago.EFECTIVO });

    expect(prisma.producto.update).toHaveBeenCalledWith({
      where: { id: 'prod-1' },
      data: { stock: { increment: 3 } },
    });
    expect(prisma.movimientoInventario.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tipoItem: TipoItemInventario.PRODUCTO,
        itemId: 'prod-1',
        tipoMovimiento: TipoMovimientoInventario.ANULACION,
        cantidad: 3,
        referenciaId: 'venta-1',
      }),
    });
  });

  it('no toca el stock cuando el reembolso es parcial', async () => {
    await service.anular('venta-1', { metodoPago: GatewayPago.EFECTIVO, montoQ: 50 });

    expect(prisma.producto.update).not.toHaveBeenCalled();
    expect(prisma.movimientoInventario.create).not.toHaveBeenCalled();
  });
});
