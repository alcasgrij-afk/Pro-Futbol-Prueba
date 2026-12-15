import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { JugadoresService } from './jugadores.service';

describe('JugadoresService', () => {
  let service: JugadoresService;
  const mockPrisma = {
    equipo: { findUnique: jest.fn() },
    jugador: { findUnique: jest.fn(), create: jest.fn(), findMany: jest.fn() },
  };

  const torneosService = { asegurarEditable: jest.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new JugadoresService(mockPrisma as any, torneosService as any);
  });

  const dtoBase = { nombre: 'Juan Perez', dpi: '1234567890101', documentoIdUrl: 'https://blob/doc.jpg', esMenor: false };

  describe('registrar', () => {
    it('lanza si esMenor=true sin autorizacionMenorUrl', async () => {
      await expect(service.registrar('e1', { ...dtoBase, esMenor: true })).rejects.toBeInstanceOf(BadRequestException);
      expect(mockPrisma.equipo.findUnique).not.toHaveBeenCalled();
    });

    it('lanza si el equipo no existe', async () => {
      mockPrisma.equipo.findUnique.mockResolvedValue(null);
      await expect(service.registrar('e1', dtoBase)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rechaza un DPI ya registrado en otro equipo del mismo torneo', async () => {
      mockPrisma.equipo.findUnique.mockResolvedValue({ id: 'e1', torneoId: 't1' });
      mockPrisma.jugador.findUnique.mockResolvedValue({ id: 'j-existente' });
      await expect(service.registrar('e1', dtoBase)).rejects.toBeInstanceOf(ConflictException);
      expect(mockPrisma.jugador.findUnique).toHaveBeenCalledWith({ where: { torneoId_dpi: { torneoId: 't1', dpi: dtoBase.dpi } } });
    });

    it('registra correctamente y denormaliza torneoId', async () => {
      mockPrisma.equipo.findUnique.mockResolvedValue({ id: 'e1', torneoId: 't1' });
      mockPrisma.jugador.findUnique.mockResolvedValue(null);
      mockPrisma.jugador.create.mockResolvedValue({
        id: 'j1', equipoId: 'e1', numero: null, autorizacionMenorUrl: null, creadoEn: new Date(), ...dtoBase,
      });

      const res = await service.registrar('e1', dtoBase);
      expect(mockPrisma.jugador.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ equipoId: 'e1', torneoId: 't1', dpi: dtoBase.dpi }) }),
      );
      expect(res.id).toBe('j1');
    });

    it('permite el mismo DPI en otro torneo (unicidad es solo por torneoId+dpi)', async () => {
      mockPrisma.equipo.findUnique.mockResolvedValue({ id: 'e2', torneoId: 't2' });
      mockPrisma.jugador.findUnique.mockResolvedValue(null);
      mockPrisma.jugador.create.mockResolvedValue({ id: 'j2', equipoId: 'e2', numero: null, autorizacionMenorUrl: null, creadoEn: new Date(), ...dtoBase });

      await service.registrar('e2', dtoBase);
      expect(mockPrisma.jugador.findUnique).toHaveBeenCalledWith({ where: { torneoId_dpi: { torneoId: 't2', dpi: dtoBase.dpi } } });
    });
  });
});
