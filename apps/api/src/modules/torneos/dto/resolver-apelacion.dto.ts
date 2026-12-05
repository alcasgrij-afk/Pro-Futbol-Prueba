import { ApiProperty } from '@nestjs/swagger';
import { EstadoApelacion } from '@profutbol/shared-types';
import { IsIn } from 'class-validator';

export class ResolverApelacionDto {
  @ApiProperty({ enum: [EstadoApelacion.APROBADA, EstadoApelacion.RECHAZADA] })
  @IsIn([EstadoApelacion.APROBADA, EstadoApelacion.RECHAZADA], { message: 'estado debe ser APROBADA o RECHAZADA.' })
  estado: EstadoApelacion.APROBADA | EstadoApelacion.RECHAZADA;
}
