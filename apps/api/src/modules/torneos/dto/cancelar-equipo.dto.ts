import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GatewayPago } from '@profutbol/shared-types';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

/** Cancela la inscripcion de un equipo en un torneo relampago (reembolsa si ya habia pago). */
export class CancelarEquipoDto {
  @ApiProperty({ example: GatewayPago.EFECTIVO, enum: [GatewayPago.EFECTIVO, GatewayPago.TARJETA] })
  @IsIn([GatewayPago.EFECTIVO, GatewayPago.TARJETA], { message: 'metodoPago debe ser EFECTIVO o TARJETA.' })
  metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA;

  @ApiPropertyOptional({ example: 'Equipo se retiro del torneo' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  nota?: string;
}
