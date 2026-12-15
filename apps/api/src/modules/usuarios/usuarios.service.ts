import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import * as bcrypt from 'bcrypt';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { validarHorarioAcceso } from './horario-acceso.util';

const SELECT_SIN_PASSWORD = {
  id: true,
  nombre: true,
  email: true,
  rol: true,
  activo: true,
  ultimoLoginEn: true,
  horarioAcceso: true,
  creadoEn: true,
} satisfies Prisma.UsuarioSelect;

function generarPasswordTemporal(): string {
  // 12 caracteres legibles (base64url sin +/_ ambiguos para leer en voz alta).
  return randomBytes(9).toString('base64url');
}

@Injectable()
export class UsuariosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  listar() {
    return this.prisma.usuario.findMany({ select: SELECT_SIN_PASSWORD, orderBy: { nombre: 'asc' } });
  }

  async crear(dto: CrearUsuarioDto) {
    const existente = await this.prisma.usuario.findUnique({ where: { email: dto.email } });
    if (existente) throw new ConflictException('Ya existe un usuario con ese email.');

    const passwordTemporal = generarPasswordTemporal();
    const saltRounds = Number(this.config.get('BCRYPT_SALT_ROUNDS', 12));
    const passwordHash = await bcrypt.hash(passwordTemporal, saltRounds);

    const usuario = await this.prisma.usuario.create({
      data: { nombre: dto.nombre, email: dto.email, rol: dto.rol, passwordHash },
      select: SELECT_SIN_PASSWORD,
    });

    return { usuario, passwordTemporal };
  }

  async actualizar(id: string, actorId: string, dto: ActualizarUsuarioDto) {
    if (id === actorId) {
      throw new BadRequestException('No podes modificar tu propia cuenta desde aqui. Pedile a otro admin.');
    }
    if (dto.horarioAcceso !== undefined && !validarHorarioAcceso(dto.horarioAcceso)) {
      throw new BadRequestException('El horario de acceso no tiene un formato valido.');
    }

    await this.prisma.usuario.findUniqueOrThrow({ where: { id } });
    return this.prisma.usuario.update({
      where: { id },
      data: {
        ...(dto.activo !== undefined ? { activo: dto.activo } : {}),
        ...(dto.rol !== undefined ? { rol: dto.rol } : {}),
        ...(dto.horarioAcceso !== undefined
          ? { horarioAcceso: dto.horarioAcceso === null ? Prisma.JsonNull : (dto.horarioAcceso as Prisma.InputJsonValue) }
          : {}),
      },
      select: SELECT_SIN_PASSWORD,
    });
  }

  actividad(usuarioId?: string, limit = 100) {
    return this.prisma.registroActividad.findMany({
      where: usuarioId ? { usuarioId } : {},
      include: { usuario: { select: { nombre: true } } },
      orderBy: { creadoEn: 'desc' },
      take: Math.min(limit, 200),
    });
  }
}
