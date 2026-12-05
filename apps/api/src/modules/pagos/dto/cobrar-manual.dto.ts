import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GatewayPago, TipoPagoReferencia } from '@profutbol/shared-types';
import { IsIn, IsInt, IsNumber, IsOptional, IsPositive, IsString, Matches, MaxLength, Min, ValidateIf } from 'class-validator';

/**
 * Cobro manual en sede (/admin/pagos). Solo arbitraje y conceptos del catalogo:
 * las reservas se cobran unicamente desde Caja y las mensualidades por el
 * endpoint de academia (que las ata al alumno).
 */
export class CobrarManualDto {
  @ApiProperty({ enum: [TipoPagoReferencia.ARBITRO, TipoPagoReferencia.MANUAL] })
  @IsIn([TipoPagoReferencia.ARBITRO, TipoPagoReferencia.MANUAL], {
    message: 'tipo debe ser ARBITRO o MANUAL.',
  })
  tipo: TipoPagoReferencia.ARBITRO | TipoPagoReferencia.MANUAL;

  @ApiProperty({ description: 'Id del Arbitro (tipo=ARBITRO) o del ConceptoPago (tipo=MANUAL).' })
  @IsString()
  referenciaId: string;

  @ApiPropertyOptional({ example: 150, description: 'Ignorado si tipo=ARBITRO+torneoId o el ConceptoPago tiene montoQ fijo.' })
  @IsOptional()
  @IsNumber()
  @IsPositive({ message: 'El monto debe ser mayor a 0.' })
  montoQ?: number;

  @ApiPropertyOptional({ description: 'tipo=ARBITRO: torneo cuya tarifaArbitroQ fija el precio por arbitro.' })
  @IsOptional()
  @IsString()
  torneoId?: string;

  @ApiPropertyOptional({ example: 2, description: 'tipo=ARBITRO + torneoId: multiplica tarifaArbitroQ.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  cantidadArbitros?: number;

  @ApiProperty({ example: GatewayPago.EFECTIVO, enum: [GatewayPago.EFECTIVO, GatewayPago.TARJETA, GatewayPago.TRANSFERENCIA] })
  @IsIn([GatewayPago.EFECTIVO, GatewayPago.TARJETA, GatewayPago.TRANSFERENCIA], {
    message: 'metodoPago debe ser EFECTIVO, TARJETA o TRANSFERENCIA.',
  })
  metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA | GatewayPago.TRANSFERENCIA;

  // Tarjeta: codigo POS (6-12 digitos), requerido. Transferencia: numero de
  // referencia, opcional y sin formato fijo (varia por banco).
  @ApiPropertyOptional({ example: '123456' })
  @ValidateIf((o) => o.metodoPago === GatewayPago.TARJETA)
  @Matches(/^\d{6,12}$/, { message: 'Código POS debe tener entre 6 y 12 dígitos.' })
  codigoAutorizacion?: string;

  @ApiPropertyOptional({ example: 'Partido F7 18:00 — liga interna' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  nota?: string;
}
