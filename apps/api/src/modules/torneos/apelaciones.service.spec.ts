import { NotFoundException } from '@nestjs/common';
import { EstadoApelacion } from '@profutbol/shared-types';
import { ApelacionesService } from './apelaciones.service';

describe('ApelacionesService', () => {
  let service: ApelacionesService;
  const mockPrisma = {
    equipo: { findUnique: jest.fn() },
    apelacion: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn() },
  };
  const pagosService = { cobrarConceptoPorCodigo: jest.fn() };
  const torneosService = { asegurarEditable: jest.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ApelacionesService(mockPrisma as any, pagosService as any, torneosService as any);
  });

  describe('presentar', () => {
    it('lanza si el equipo no existe', async () => {
      mockPrisma.equipo.findUnique.mockResolvedValue(null);
      await expect(service.presentar({ equipoId: 'e1', motivo: 'Jugador no habilitado' })).rejects.toBeInstanceOf(NotFoundException);
      expect(mockPrisma.apelacion.create).not.toHaveBeenCalled();
    });

    it('crea la apelacion y cobra la tarifa, sin importar el resultado futuro', async () => {
      mockPrisma.equipo.findUnique.mockResolvedValue({ id: 'e1', nombre: 'Los Tigres' });
      mockPrisma.apelacion.create.mockResolvedValue({
        id: 'ap1', equipoId: 'e1', partidoId: null, motivo: 'Jugador no habilitado', estado: EstadoApelacion.PENDIENTE, creadoEn: new Date(),
      });

      const res = await service.presentar({ equipoId: 'e1', motivo: 'Jugador no habilitado' });
      expect(pagosService.cobrarConceptoPorCodigo).toHaveBeenCalledWith('APELACION', 1, 'Equipo Los Tigres');
      expect(res.estado).toBe(EstadoApelacion.PENDIENTE);
    });
  });

  describe('resolver', () => {
    it('lanza si la apelacion no existe', async () => {
      mockPrisma.apelacion.findUnique.mockResolvedValue(null);
      await expect(service.resolver('ap1', EstadoApelacion.APROBADA)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('actualiza el estado', async () => {
      mockPrisma.apelacion.findUnique.mockResolvedValue({ id: 'ap1', equipo: { torneoId: 't1' } });
      mockPrisma.apelacion.update.mockResolvedValue({
        id: 'ap1', equipoId: 'e1', partidoId: null, motivo: 'x', estado: EstadoApelacion.APROBADA, creadoEn: new Date(),
      });

      const res = await service.resolver('ap1', EstadoApelacion.APROBADA);
      expect(mockPrisma.apelacion.update).toHaveBeenCalledWith({ where: { id: 'ap1' }, data: { estado: EstadoApelacion.APROBADA } });
      expect(res.estado).toBe(EstadoApelacion.APROBADA);
    });
  });
});
