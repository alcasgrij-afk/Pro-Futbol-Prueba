import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { dentroDeHorarioAcceso } from '../../modules/usuarios/horario-acceso.util';

export interface JwtPayload {
  sub: string; // usuario id
  email: string;
  rol: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const accessSecret = config.get<string>('JWT_ACCESS_SECRET');
    if (!accessSecret) {
      throw new Error('JWT_ACCESS_SECRET must be defined');
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: accessSecret,
    });
  }

  async validate(payload: JwtPayload) {
    const usuario = await this.prisma.usuario.findUnique({ where: { id: payload.sub } });
    if (!usuario || !usuario.activo) {
      throw new UnauthorizedException('Usuario no encontrado o inactivo.');
    }
    // Mata la sesion viva en la siguiente request si el horario ya no
    // aplica (no hace falta esperar a que expire el access token).
    if (!dentroDeHorarioAcceso(usuario.horarioAcceso, new Date())) {
      throw new UnauthorizedException('Fuera del horario de acceso permitido para esta cuenta.');
    }
    // Lo que se devuelve aqui queda disponible como req.user en los controllers.
    return { id: usuario.id, email: usuario.email, nombre: usuario.nombre, rol: usuario.rol };
  }
}
