import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EquiposService } from './equipos.service';
import { EstadoPago, FormatoTorneo, TipoPagoReferencia } from '@prisma/client';
import { GatewayPago } from '@profutbol/shared-types';

describe('EquiposService', () => {
  let service: EquiposService;
  const mockPrisma = {
    torneo: { findUnique: jest.fn() },
    equipo: { count: jest.fn(), findUnique: jest.fn(), create: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    pago: { findMany: jest.fn(), findFirst: jest.fn() },
    reembolso: { create: jest.fn() },
  };
  const pagosService = {
    crearPagoEquipo: jest.fn(),
  };
  const torneosService = { asegurarEditable: jest.fn().mockResolvedValue(undefined) };

  const torneoLiga = {
    id: 't1',
    nombre: 'Apertura',
    cuotaInscripcionQ: '100',
    maxEquipos: 8,
    estado: 'INSCRIPCIONES_ABIERTAS',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new EquiposService(mockPrisma as any, pagosService as any, torneosService as any);
  });

  const datosRepresentante = { representanteNombre: 'Juan Perez', representanteTelefono: '5555-1234' };

  describe('inscribir', () => {
    it('lanza si torneo no existe', async () => {
      mockPrisma.torneo.findUnique.mockResolvedValue(null);
      await expect(service.inscribir({ torneoId: 'x', nombre: 'Los Canarios', ...datosRepresentante })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('lanza si torneo no acepta inscripciones', async () => {
      mockPrisma.torneo.findUnique.mockResolvedValue({ ...torneoLiga, estado: 'EN_CURSO' });
      await expect(service.inscribir({ torneoId: 't1', nombre: 'Los Canarios', ...datosRepresentante })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('lanza si se alcanzo el cupo maximo', async () => {
      mockPrisma.torneo.findUnique.mockResolvedValue(torneoLiga);
      mockPrisma.equipo.count.mockResolvedValue(8);
      await expect(service.inscribir({ torneoId: 't1', nombre: 'Los Canarios', ...datosRepresentante })).rejects.toThrow('cupo maximo');
    });

    it('lanza si el nombre ya existe', async () => {
      mockPrisma.torneo.findUnique.mockResolvedValue(torneoLiga);
      mockPrisma.equipo.count.mockResolvedValue(1);
      mockPrisma.equipo.findUnique.mockResolvedValue({ id: 'e1', nombre: 'Los Canarios' });
      await expect(service.inscribir({ torneoId: 't1', nombre: 'Los Canarios', ...datosRepresentante })).rejects.toThrow('Ya existe un equipo');
    });

    it('cuota Q0 -> crea equipo sin generar pago', async () => {
      mockPrisma.torneo.findUnique.mockResolvedValue({ ...torneoLiga, cuotaInscripcionQ: '0' });
      mockPrisma.equipo.count.mockResolvedValue(0);
      mockPrisma.equipo.findUnique.mockResolvedValue(null);
      mockPrisma.equipo.create.mockResolvedValue({ id: 'e1', torneoId: 't1', nombre: 'Los Canarios', ...datosRepresentante, cancelado: false, creadoEn: new Date() });

      const res = await service.inscribir({ torneoId: 't1', nombre: 'Los Canarios', ...datosRepresentante });
      expect(pagosService.crearPagoEquipo).not.toHaveBeenCalled();
      expect(res.redirectUrl).toBeNull();
      expect(res.equipo.cuotaPagada).toBe(false);
    });

    it('cuota > 0 -> crea pago de equipo y devuelve redirectUrl', async () => {
      mockPrisma.torneo.findUnique.mockResolvedValue(torneoLiga);
      mockPrisma.equipo.count.mockResolvedValue(0);
      mockPrisma.equipo.findUnique.mockResolvedValue(null);
      mockPrisma.equipo.create.mockResolvedValue({ id: 'e1', torneoId: 't1', nombre: 'Los Canarios', ...datosRepresentante, cancelado: false, creadoEn: new Date() });
      pagosService.crearPagoEquipo.mockResolvedValue({ paymentId: 'p1', redirectUrl: 'http://gateway/pago' });

      const res = await service.inscribir({ torneoId: 't1', nombre: 'Los Canarios', ...datosRepresentante });
      expect(pagosService.crearPagoEquipo).toHaveBeenCalledWith('BAC', {
        equipoId: 'e1',
        torneoNombre: 'Apertura',
        cuotaQ: 100,
      });
      expect(res.redirectUrl).toBe('http://gateway/pago');
    });
  });

  describe('cancelarInscripcion', () => {
    const equipoRelampago = { id: 'e1', cancelado: false, torneo: { formato: FormatoTorneo.RELAMPAGO } };

    it('lanza si el equipo no existe', async () => {
      mockPrisma.equipo.findUnique.mockResolvedValue(null);
      await expect(service.cancelarInscripcion('e1', { metodoPago: GatewayPago.EFECTIVO })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('lanza si el torneo no es relampago', async () => {
      mockPrisma.equipo.findUnique.mockResolvedValue({ ...equipoRelampago, torneo: { formato: FormatoTorneo.LIGA } });
      await expect(service.cancelarInscripcion('e1', { metodoPago: GatewayPago.EFECTIVO })).rejects.toThrow('relampago');
    });

    it('lanza si ya estaba cancelado', async () => {
      mockPrisma.equipo.findUnique.mockResolvedValue({ ...equipoRelampago, cancelado: true });
      await expect(service.cancelarInscripcion('e1', { metodoPago: GatewayPago.EFECTIVO })).rejects.toThrow('ya esta cancelado');
    });

    it('sin pago completado: cancela sin crear reembolso', async () => {
      mockPrisma.equipo.findUnique.mockResolvedValue(equipoRelampago);
      mockPrisma.pago.findFirst.mockResolvedValue(null);
      mockPrisma.equipo.update.mockResolvedValue({ ...equipoRelampago, ...datosRepresentante, nombre: 'A', torneoId: 't1', cancelado: true, creadoEn: new Date() });

      await service.cancelarInscripcion('e1', { metodoPago: GatewayPago.EFECTIVO });
      expect(mockPrisma.reembolso.create).not.toHaveBeenCalled();
      expect(mockPrisma.equipo.update).toHaveBeenCalledWith({ where: { id: 'e1' }, data: { cancelado: true } });
    });

    it('con pago completado: crea el reembolso por el monto pagado', async () => {
      mockPrisma.equipo.findUnique.mockResolvedValue(equipoRelampago);
      mockPrisma.pago.findFirst.mockResolvedValue({ montoQ: 100 });
      mockPrisma.equipo.update.mockResolvedValue({ ...equipoRelampago, ...datosRepresentante, nombre: 'A', torneoId: 't1', cancelado: true, creadoEn: new Date() });

      await service.cancelarInscripcion('e1', { metodoPago: GatewayPago.TARJETA, nota: 'se retiro' });
      expect(mockPrisma.reembolso.create).toHaveBeenCalledWith({
        data: { tipoReferencia: TipoPagoReferencia.EQUIPO, referenciaId: 'e1', montoQ: 100, metodoPago: GatewayPago.TARJETA, nota: 'se retiro' },
      });
    });
  });

  describe('listarDeTorneo', () => {
    it('marca cuotaPagada segun pagos COMPLETADO', async () => {
      mockPrisma.equipo.findMany.mockResolvedValue([
        { id: 'e1', torneoId: 't1', nombre: 'A', representanteNombre: null, representanteTelefono: null, creadoEn: new Date() },
        { id: 'e2', torneoId: 't1', nombre: 'B', representanteNombre: null, representanteTelefono: null, creadoEn: new Date() },
      ]);
      mockPrisma.pago.findMany.mockResolvedValue([{ referenciaId: 'e1' }]);

      const res = await service.listarDeTorneo('t1');
      expect(mockPrisma.pago.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ tipoReferencia: TipoPagoReferencia.EQUIPO, estado: EstadoPago.COMPLETADO }) }),
      );
      expect(res.find((e) => e.id === 'e1')!.cuotaPagada).toBe(true);
      expect(res.find((e) => e.id === 'e2')!.cuotaPagada).toBe(false);
    });
  });

  describe('estadoCuenta', () => {
    it('filtra por torneoId y/o equipoId al consultar equipos', async () => {
      mockPrisma.equipo.findMany.mockResolvedValue([]);
      await service.estadoCuenta({ torneoId: 't1', equipoId: 'e1' });
      expect(mockPrisma.equipo.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { torneoId: 't1', id: 'e1' } }),
      );
    });

    it('devuelve monto/estado/fechas del ultimo pago, o null si el equipo no tiene pago', async () => {
      mockPrisma.equipo.findMany.mockResolvedValue([
        { id: 'e1', torneoId: 't1', nombre: 'A', torneo: { nombre: 'Apertura' } },
        { id: 'e2', torneoId: 't1', nombre: 'B', torneo: { nombre: 'Apertura' } },
      ]);
      mockPrisma.pago.findMany.mockResolvedValue([
        { referenciaId: 'e1', montoQ: '100', estado: EstadoPago.COMPLETADO, creadoEn: new Date('2026-01-01'), confirmadoEn: new Date('2026-01-02') },
      ]);

      const res = await service.estadoCuenta({ torneoId: 't1' });
      const e1 = res.find((f) => f.equipoId === 'e1')!;
      expect(e1.montoQ).toBe(100);
      expect(e1.estado).toBe(EstadoPago.COMPLETADO);
      expect(e1.confirmadoEn).toBe(new Date('2026-01-02').toISOString());

      const e2 = res.find((f) => f.equipoId === 'e2')!;
      expect(e2.montoQ).toBe(0);
      expect(e2.estado).toBeNull();
      expect(e2.creadoEn).toBeNull();
    });
  });
});