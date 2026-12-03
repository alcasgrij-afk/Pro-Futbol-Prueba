import { BadRequestException } from '@nestjs/common';
import { GatewayPago, TipoPagoReferencia } from '@profutbol/shared-types';
import { VentasService } from './ventas.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ClientesService } from '../clientes/clientes.service';
import { PagosService } from '../pagos/pagos.service';

describe('VentasService.crear', () => {
  let service: VentasService;
  let prisma: any;
  let clientesService: any;
  let pagosService: any;

  const producto = { id: 'prod-1', nombre: 'Agua', precioQ: '10' };

  beforeEach(() => {
    prisma = {
      producto: { findMany: jest.fn().mockResolvedValue([producto]) },
      venta: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: 'venta-1', clienteId: data.clienteId ?? null, montoTotalQ: data.montoTotalQ, items: [] }),
        ),
      },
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
          items: [],
          cliente: null,
        }),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'venta-1', estado: data.estado })),
      },
      reembolso: { create: jest.fn().mockResolvedValue({ id: 'reembolso-1' }) },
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
});
