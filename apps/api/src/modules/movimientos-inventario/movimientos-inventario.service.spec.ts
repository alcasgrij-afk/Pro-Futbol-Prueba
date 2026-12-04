import { BadRequestException } from '@nestjs/common';
import { TipoItemInventario, TipoMovimientoInventario } from '@profutbol/shared-types';
import { MovimientosInventarioService } from './movimientos-inventario.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('MovimientosInventarioService', () => {
  let service: MovimientosInventarioService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      producto: {
        findUnique: jest.fn().mockResolvedValue({ id: 'prod-1', stock: 5 }),
        update: jest.fn().mockResolvedValue({}),
      },
      itemEquipo: {
        findUnique: jest.fn().mockResolvedValue({ id: 'item-1', stock: 5 }),
        update: jest.fn().mockResolvedValue({}),
      },
      movimientoInventario: {
        create: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    service = new MovimientosInventarioService(prisma as unknown as PrismaService);
  });

  it('aplica RESTOCK sumando al stock de Producto y registra el movimiento', async () => {
    await service.crear({
      tipoItem: TipoItemInventario.PRODUCTO,
      itemId: 'prod-1',
      tipoMovimiento: TipoMovimientoInventario.RESTOCK,
      cantidad: 10,
    });

    expect(prisma.producto.update).toHaveBeenCalledWith({
      where: { id: 'prod-1' },
      data: { stock: { increment: 10 } },
    });
    expect(prisma.movimientoInventario.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tipoItem: TipoItemInventario.PRODUCTO,
        itemId: 'prod-1',
        tipoMovimiento: TipoMovimientoInventario.RESTOCK,
        cantidad: 10,
      }),
    });
  });

  it('aplica PERDIDA restando del stock de ItemEquipo y guarda cantidad como delta negativo', async () => {
    await service.crear({
      tipoItem: TipoItemInventario.EQUIPO,
      itemId: 'item-1',
      tipoMovimiento: TipoMovimientoInventario.PERDIDA,
      cantidad: 2,
      motivo: 'Balon perdido en cancha 3',
    });

    expect(prisma.itemEquipo.update).toHaveBeenCalledWith({
      where: { id: 'item-1' },
      data: { stock: { decrement: 2 } },
    });
    expect(prisma.movimientoInventario.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ tipoMovimiento: TipoMovimientoInventario.PERDIDA, cantidad: -2 }),
    });
  });

  it('rechaza un AJUSTE que dejaria el stock negativo', async () => {
    await expect(
      service.crear({
        tipoItem: TipoItemInventario.PRODUCTO,
        itemId: 'prod-1',
        tipoMovimiento: TipoMovimientoInventario.AJUSTE,
        cantidad: -10,
        motivo: 'Correccion de conteo',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.producto.update).not.toHaveBeenCalled();
    expect(prisma.movimientoInventario.create).not.toHaveBeenCalled();
  });

  it('rechaza RESTOCK/PERDIDA con cantidad menor o igual a 0', async () => {
    await expect(
      service.crear({
        tipoItem: TipoItemInventario.PRODUCTO,
        itemId: 'prod-1',
        tipoMovimiento: TipoMovimientoInventario.RESTOCK,
        cantidad: -3,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.crear({
        tipoItem: TipoItemInventario.EQUIPO,
        itemId: 'item-1',
        tipoMovimiento: TipoMovimientoInventario.PERDIDA,
        cantidad: 0,
        motivo: 'x',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.producto.update).not.toHaveBeenCalled();
    expect(prisma.itemEquipo.update).not.toHaveBeenCalled();
  });

  it('rechaza un AJUSTE con cantidad 0', async () => {
    await expect(
      service.crear({
        tipoItem: TipoItemInventario.PRODUCTO,
        itemId: 'prod-1',
        tipoMovimiento: TipoMovimientoInventario.AJUSTE,
        cantidad: 0,
        motivo: 'x',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('guarda registradoPorUsuarioId cuando se provee', async () => {
    await service.crear({
      tipoItem: TipoItemInventario.PRODUCTO,
      itemId: 'prod-1',
      tipoMovimiento: TipoMovimientoInventario.RESTOCK,
      cantidad: 5,
      registradoPorUsuarioId: 'usuario-1',
    });

    expect(prisma.movimientoInventario.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ registradoPorUsuarioId: 'usuario-1' }),
    });
  });
});

describe('MovimientosInventarioService.listar', () => {
  let service: MovimientosInventarioService;
  let prisma: any;

  beforeEach(() => {
    prisma = { movimientoInventario: { findMany: jest.fn().mockResolvedValue([]) } };
    service = new MovimientosInventarioService(prisma as unknown as PrismaService);
  });

  it('rechaza un tipoItem invalido', async () => {
    await expect(service.listar({ tipoItem: 'NO_EXISTE' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.movimientoInventario.findMany).not.toHaveBeenCalled();
  });

  it('limita el resultado a 100 filas', async () => {
    await service.listar({});
    expect(prisma.movimientoInventario.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 100 }),
    );
  });
});
