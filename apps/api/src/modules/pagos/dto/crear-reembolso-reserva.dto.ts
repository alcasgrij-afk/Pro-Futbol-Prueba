import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GatewayPago, MotivoCancelacion } from '@profutbol/shared-types';
import { IsIn, IsNumber, IsOptional, IsPositive, IsString, MaxLength } from 'class-validator';

/** Reembolsar y cancelar una reserva pagada (monto completo si se omite montoQ). */
export class CrearReembolsoReservaDto {
  @ApiProperty({ example: GatewayPago.EFECTIVO, enum: [GatewayPago.EFECTIVO, GatewayPago.TARJETA] })
  @IsIn([GatewayPago.EFECTIVO, GatewayPago.TARJETA], { message: 'metodoPago debe ser EFECTIVO o TARJETA.' })
  metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA;

  @ApiPropertyOptional({ example: 100, description: 'Omitir para reembolsar todo lo pagado.' })
  @IsOptional()
  @IsNumber()
  @IsPositive({ message: 'El monto debe ser mayor a 0.' })
  montoQ?: number;

  @ApiPropertyOptional({ example: 'Cliente cancelo por lluvia' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  nota?: string;

  @ApiPropertyOptional({ enum: [MotivoCancelacion.CLIMA, MotivoCancelacion.OTRO] })
  @IsOptional()
  @IsIn([MotivoCancelacion.CLIMA, MotivoCancelacion.OTRO])
  motivo?: MotivoCancelacion.CLIMA | MotivoCancelacion.OTRO;
}
