import { ConflictException } from '@nestjs/common';
import { AlumnosService } from './alumnos.service';

describe('AlumnosService', () => {
  let service: AlumnosService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      alumno: {
        create: jest.fn().mockResolvedValue({ id: 'alumno-1' }),
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };
    service = new AlumnosService(prisma);
  });

  describe('crear', () => {
    it('usa la categoria explicita si se proporciona', async () => {
      await service.crear({
        nombres: 'Mateo',
        apellidos: 'Garcia',
        fechaNacimiento: '2016-04-12',
        categoria: 'Sub-12 Avanzado',
        encargadoNombre: 'Ana',
        encargadoTelefono: '50255551234',
        encargadoParentesco: 'Madre',
        contactoEmergenciaNombre: 'Pedro Garcia',
        contactoEmergenciaTelefono: '50255554321',
        autorizaParticipacion: true,
      });

      expect(prisma.alumno.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ categoria: 'Sub-12 Avanzado' }) }),
      );
    });

    it('sugiere la categoria automaticamente si no se proporciona', async () => {
      await service.crear({
        nombres: 'Mateo',
        apellidos: 'Garcia',
        fechaNacimiento: '2016-04-12',
        encargadoNombre: 'Ana',
        encargadoTelefono: '50255551234',
      } as any);

      const dataCreada = prisma.alumno.create.mock.calls[0][0].data;
      expect(dataCreada.categoria).toMatch(/^Sub-\d+$|Libre/);
    });

    it('rechaza un nombre completo duplicado (case-insensitive)', async () => {
      prisma.alumno.findFirst.mockResolvedValue({ id: 'existente' });
      await expect(
        service.crear({
          nombres: 'mateo',
          apellidos: 'garcia',
          fechaNacimiento: '2016-04-12',
          encargadoNombre: 'Ana',
          encargadoTelefono: '50255551234',
          encargadoParentesco: 'Madre',
          contactoEmergenciaNombre: 'Pedro Garcia',
          contactoEmergenciaTelefono: '50255554321',
          autorizaParticipacion: true,
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.alumno.create).not.toHaveBeenCalled();
    });

    it('persiste los campos de inscripcion (emergencia, salud, autorizaciones)', async () => {
      await service.crear({
        nombres: 'Mateo',
        apellidos: 'Garcia',
        fechaNacimiento: '2016-04-12',
        encargadoNombre: 'Ana',
        encargadoTelefono: '50255551234',
        encargadoParentesco: 'Madre',
        contactoEmergenciaNombre: 'Pedro Garcia',
        contactoEmergenciaTelefono: '50255554321',
        personasAutorizadasRecoger: [{ nombre: 'Juan Perez', parentesco: 'Tio' }],
        tieneCondicionSalud: true,
        condicionSaludDetalle: 'Asma leve',
        autorizaFotos: false,
        autorizaParticipacion: true,
      } as any);

      const dataCreada = prisma.alumno.create.mock.calls[0][0].data;
      expect(dataCreada).toMatchObject({
        encargadoParentesco: 'Madre',
        contactoEmergenciaNombre: 'Pedro Garcia',
        contactoEmergenciaTelefono: '50255554321',
        personasAutorizadasRecoger: [{ nombre: 'Juan Perez', parentesco: 'Tio' }],
        tieneCondicionSalud: true,
        condicionSaludDetalle: 'Asma leve',
        autorizaFotos: false,
        autorizaParticipacion: true,
      });
    });
  });

  describe('listar', () => {
    it('filtra por categoria cuando se especifica', async () => {
      await service.listar({ categoria: 'Sub-10' });
      expect(prisma.alumno.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ categoria: 'Sub-10' }) }),
      );
    });

    it('sin filtros, no restringe por categoria ni actividad', async () => {
      await service.listar();
      const args = prisma.alumno.findMany.mock.calls[0][0];
      expect(args.where).toEqual({});
    });
  });

  describe('desactivar', () => {
    it('marca al alumno como inactivo', async () => {
      prisma.alumno.findUnique.mockResolvedValue({ id: 'alumno-1' });
      await service.desactivar('alumno-1');
      expect(prisma.alumno.update).toHaveBeenCalledWith({
        where: { id: 'alumno-1' },
        data: { activo: false },
      });
    });

    it('lanza error si el alumno no existe', async () => {
      prisma.alumno.findUnique.mockResolvedValue(null);
      await expect(service.desactivar('no-existe')).rejects.toThrow('Alumno no encontrado.');
    });
  });

  describe('actualizar', () => {
    it('solo envia a prisma los campos incluidos en el dto', async () => {
      prisma.alumno.findUnique.mockResolvedValue({ id: 'alumno-1' });
      await service.actualizar('alumno-1', { nombres: 'Mateo', apellidos: 'Garcia' });
      expect(prisma.alumno.update).toHaveBeenCalledWith({
        where: { id: 'alumno-1' },
        data: { nombres: 'Mateo', apellidos: 'Garcia' },
      });
    });

    it('convierte fechaNacimiento a Date cuando se actualiza', async () => {
      prisma.alumno.findUnique.mockResolvedValue({ id: 'alumno-1' });
      await service.actualizar('alumno-1', { fechaNacimiento: '2016-04-12' });
      const data = prisma.alumno.update.mock.calls[0][0].data;
      expect(data.fechaNacimiento).toEqual(new Date('2016-04-12'));
    });

    it('lanza error si el alumno no existe', async () => {
      prisma.alumno.findUnique.mockResolvedValue(null);
      await expect(service.actualizar('no-existe', { nombres: 'X' })).rejects.toThrow('Alumno no encontrado.');
    });
  });
});
