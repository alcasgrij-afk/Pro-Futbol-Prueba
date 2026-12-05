import { BadRequestException, NotFoundException } from '@nestjs/common';
import { UniformesService } from './uniformes.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('UniformesService', () => {
  let service: UniformesService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      pedidoUniforme: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };
    service = new UniformesService(prisma as unknown as PrismaService);
  });

  it('crear() rechaza si no hay clienteId ni telefonoContacto', async () => {
    await expect(
      service.crear({ nombreJugador: 'Juan', tallaCamiseta: 'M' } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.pedidoUniforme.create).not.toHaveBeenCalled();
  });

  it('crear() acepta un walk-in con telefonoContacto', async () => {
    prisma.pedidoUniforme.create.mockResolvedValue({ id: 'p1' });
    const r = await service.crear({
      nombreJugador: 'Juan',
      telefonoContacto: '55551234',
      tallaCamiseta: 'M',
    } as any);
    expect(r).toEqual({ id: 'p1' });
    expect(prisma.pedidoUniforme.create).toHaveBeenCalled();
  });

  it('marcarEntregado() rechaza si todavia no fue recibido de MR', async () => {
    prisma.pedidoUniforme.findUnique.mockResolvedValue({ id: 'p1', recibidoDeMR: false });
    await expect(service.marcarEntregado('p1')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.pedidoUniforme.update).not.toHaveBeenCalled();
  });

  it('marcarEntregado() funciona si ya fue recibido de MR', async () => {
    prisma.pedidoUniforme.findUnique.mockResolvedValue({ id: 'p1', recibidoDeMR: true });
    prisma.pedidoUniforme.update.mockResolvedValue({ id: 'p1', entregadoPadre: true });
    const r = await service.marcarEntregado('p1');
    expect(r.entregadoPadre).toBe(true);
    expect(prisma.pedidoUniforme.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { entregadoPadre: true, fechaEntregado: expect.any(Date) },
    });
  });

  it('marcarEntregado() lanza NotFoundException si el pedido no existe', async () => {
    prisma.pedidoUniforme.findUnique.mockResolvedValue(null);
    await expect(service.marcarEntregado('nope')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('marcarFaltaStock() marca/desmarca el pedido como sin stock en MR', async () => {
    prisma.pedidoUniforme.findUnique.mockResolvedValue({ id: 'p1' });
    prisma.pedidoUniforme.update.mockResolvedValue({ id: 'p1', faltaStock: true });
    const r = await service.marcarFaltaStock('p1', true);
    expect(r.faltaStock).toBe(true);
    expect(prisma.pedidoUniforme.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { faltaStock: true } });
  });

  it('marcarRecibido() limpia faltaStock al llegar el pedido', async () => {
    prisma.pedidoUniforme.findUnique.mockResolvedValue({ id: 'p1', faltaStock: true });
    prisma.pedidoUniforme.update.mockResolvedValue({ id: 'p1', recibidoDeMR: true, faltaStock: false });
    await service.marcarRecibido('p1');
    expect(prisma.pedidoUniforme.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { recibidoDeMR: true, fechaRecibido: expect.any(Date), faltaStock: false },
    });
  });
});
