import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ReportesPartidoService } from './reportes-partido.service';

describe('ReportesPartidoService', () => {
  let service: ReportesPartidoService;
  const mockPrisma = {
    partido: { findUnique: jest.fn() },
    equipo: { findUnique: jest.fn() },
    arbitro: { findUnique: jest.fn() },
    reportePartido: { findUnique: jest.fn(), create: jest.fn(), findMany: jest.fn() },
  };
  const pagosService = { cobrarConceptoPorCodigo: jest.fn() };
  const torneosService = { asegurarEditable: jest.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ReportesPartidoService(mockPrisma as any, pagosService as any, torneosService as any);
  });

  const dto = {
    partidoId: 'p1',
    equipoId: 'e1',
    arbitroId: 'a1',
    faltas: 5,
    tarjetasAmarillas: 0,
    tarjetasRojas: 0,
    expulsiones: 0,
    fotoUrl: 'https://blob/foto.jpg',
  };

  describe('crear', () => {
    it('lanza si el partido no existe', async () => {
      mockPrisma.partido.findUnique.mockResolvedValue(null);
      await expect(service.crear(dto)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('lanza si el equipo no pertenece al torneo del partido', async () => {
      mockPrisma.partido.findUnique.mockResolvedValue({ id: 'p1', torneoId: 't1' });
      mockPrisma.equipo.findUnique.mockResolvedValue({ id: 'e1', torneoId: 't2' });
      await expect(service.crear(dto)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('lanza si el arbitro no existe o esta inactivo', async () => {
      mockPrisma.partido.findUnique.mockResolvedValue({ id: 'p1', torneoId: 't1' });
      mockPrisma.equipo.findUnique.mockResolvedValue({ id: 'e1', torneoId: 't1', nombre: 'Los Tigres' });
      mockPrisma.arbitro.findUnique.mockResolvedValue({ id: 'a1', activo: false });
      await expect(service.crear(dto)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rechaza un segundo reporte del mismo equipo para el mismo partido', async () => {
      mockPrisma.partido.findUnique.mockResolvedValue({ id: 'p1', torneoId: 't1' });
      mockPrisma.equipo.findUnique.mockResolvedValue({ id: 'e1', torneoId: 't1', nombre: 'Los Tigres' });
      mockPrisma.arbitro.findUnique.mockResolvedValue({ id: 'a1', activo: true });
      mockPrisma.reportePartido.findUnique.mockResolvedValue({ id: 'existente' });
      await expect(service.crear(dto)).rejects.toBeInstanceOf(ConflictException);
    });

    it('sin tarjetas: no cobra nada', async () => {
      mockPrisma.partido.findUnique.mockResolvedValue({ id: 'p1', torneoId: 't1' });
      mockPrisma.equipo.findUnique.mockResolvedValue({ id: 'e1', torneoId: 't1', nombre: 'Los Tigres' });
      mockPrisma.arbitro.findUnique.mockResolvedValue({ id: 'a1', activo: true });
      mockPrisma.reportePartido.findUnique.mockResolvedValue(null);
      mockPrisma.reportePartido.create.mockResolvedValue({ id: 'r1', ...dto, creadoEn: new Date() });

      await service.crear(dto);
      expect(pagosService.cobrarConceptoPorCodigo).not.toHaveBeenCalled();
    });

    it('con tarjetas: cobra cada tipo por su cantidad', async () => {
      const dtoConTarjetas = { ...dto, tarjetasAmarillas: 2, tarjetasRojas: 1 };
      mockPrisma.partido.findUnique.mockResolvedValue({ id: 'p1', torneoId: 't1' });
      mockPrisma.equipo.findUnique.mockResolvedValue({ id: 'e1', torneoId: 't1', nombre: 'Los Tigres' });
      mockPrisma.arbitro.findUnique.mockResolvedValue({ id: 'a1', activo: true });
      mockPrisma.reportePartido.findUnique.mockResolvedValue(null);
      mockPrisma.reportePartido.create.mockResolvedValue({ id: 'r1', ...dtoConTarjetas, creadoEn: new Date() });

      await service.crear(dtoConTarjetas);
      expect(pagosService.cobrarConceptoPorCodigo).toHaveBeenCalledWith('TARJETA_AMARILLA', 2, 'Equipo Los Tigres');
      expect(pagosService.cobrarConceptoPorCodigo).toHaveBeenCalledWith('TARJETA_ROJA', 1, 'Equipo Los Tigres');
    });
  });
});
