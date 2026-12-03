import { ApiProperty } from '@nestjs/swagger';
import { GatewayPago } from '@profutbol/shared-types';
import { IsIn, Matches, ValidateIf } from 'class-validator';

export class CobrarMensualidadSedeDto {
  @ApiProperty({ example: GatewayPago.EFECTIVO, enum: [GatewayPago.EFECTIVO, GatewayPago.TARJETA, GatewayPago.TRANSFERENCIA] })
  @IsIn([GatewayPago.EFECTIVO, GatewayPago.TARJETA, GatewayPago.TRANSFERENCIA], {
    message: 'metodoPago debe ser EFECTIVO, TARJETA o TRANSFERENCIA.',
  })
  metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA | GatewayPago.TRANSFERENCIA;

  // Tarjeta: codigo POS (6-12 digitos), requerido. Transferencia: numero de
  // referencia, opcional y sin formato fijo (varia por banco).
  @ApiProperty({ example: '123456', required: false })
  @ValidateIf((o) => o.metodoPago === GatewayPago.TARJETA)
  @Matches(/^\d{6,12}$/, { message: 'Código POS debe tener entre 6 y 12 dígitos.' })
  codigoAutorizacion?: string;
}
