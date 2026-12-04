import { NotFoundException } from '@nestjs/common';
import { ItemsEquipoService } from './items-equipo.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('ItemsEquipoService', () => {
  let service: ItemsEquipoService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      itemEquipo: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };
    service = new ItemsEquipoService(prisma as unknown as PrismaService);
  });

  it('lista solo activos cuando se pide', async () => {
    await service.listar(true);
    expect(prisma.itemEquipo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { activo: true } }),
    );
  });

  it('crea con el stock inicial dado, o 0 si no se especifica', async () => {
    prisma.itemEquipo.create.mockResolvedValue({ id: 'item-1' });
    await service.crear({ nombre: 'Balon No. 5' });
    expect(prisma.itemEquipo.create).toHaveBeenCalledWith({
      data: { nombre: 'Balon No. 5', stock: 0 },
    });
  });

  it('lanza NotFoundException al actualizar un item inexistente', async () => {
    prisma.itemEquipo.findUnique.mockResolvedValue(null);
    await expect(service.actualizar('no-existe', { nombre: 'X' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
