import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GatewayPago } from '@profutbol/shared-types';
import { IsIn, IsNumber, IsOptional, IsPositive, IsString, MaxLength } from 'class-validator';

/** Anular una venta y registrar su reembolso (monto completo si se omite montoQ). */
export class AnularVentaDto {
  @ApiProperty({ example: GatewayPago.EFECTIVO, enum: [GatewayPago.EFECTIVO, GatewayPago.TARJETA] })
  @IsIn([GatewayPago.EFECTIVO, GatewayPago.TARJETA], { message: 'metodoPago debe ser EFECTIVO o TARJETA.' })
  metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA;

  @ApiPropertyOptional({ example: 50, description: 'Omitir para reembolsar el total de la venta.' })
  @IsOptional()
  @IsNumber()
  @IsPositive({ message: 'El monto debe ser mayor a 0.' })
  montoQ?: number;

  @ApiPropertyOptional({ example: 'Producto defectuoso' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  nota?: string;
}
