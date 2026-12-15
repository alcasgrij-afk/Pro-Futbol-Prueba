import { ApiPropertyOptional } from '@nestjs/swagger';
import { RolUsuario } from '@profutbol/shared-types';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import type { HorarioAcceso } from '../horario-acceso.util';

export class ActualizarUsuarioDto {
  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @ApiPropertyOptional({ enum: RolUsuario })
  @IsOptional()
  @IsEnum(RolUsuario)
  rol?: RolUsuario;

  // Forma dinamica (clave = dia 0-6): se valida a mano en el service con
  // validarHorarioAcceso, class-validator no cubre bien claves dinamicas.
  // `null` explicito limpia la restriccion; `undefined` (omitido) no la toca.
  @ApiPropertyOptional({ example: { '1': { desdeMin: 480, hastaMin: 1020 } }, nullable: true })
  @IsOptional()
  horarioAcceso?: HorarioAcceso | null;
}
