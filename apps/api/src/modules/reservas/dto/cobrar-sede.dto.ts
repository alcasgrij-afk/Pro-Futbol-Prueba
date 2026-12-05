import { ApiProperty } from '@nestjs/swagger';
import { GatewayPago } from '@profutbol/shared-types';
import { IsBoolean, IsDateString, IsIn, IsNumber, IsOptional, IsPositive, IsString, Matches, MinLength, ValidateIf } from 'class-validator';

export class CobrarSedeDto {
  @ApiProperty({ example: 'seed-cancha-futbol-5' })
  @IsString()
  canchaId: string;

  @ApiProperty({ example: '+502 5555 1234' })
  @IsString()
  @MinLength(8, { message: 'El telefono no parece valido.' })
  clienteTelefono: string;

  @ApiProperty({ example: 'Juan Perez' })
  @IsString()
  @MinLength(2)
  clienteNombre: string;

  @ApiProperty({ example: '2026-07-20' })
  @IsDateString({}, { message: 'La fecha debe tener formato YYYY-MM-DD.' })
  fecha: string;

  @ApiProperty({ example: '18:00' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'horaInicio debe tener formato HH:mm.' })
  horaInicio: string;

  // Reserva de varios bloques consecutivos (2-3 horas de una vez). Omitido =
  // un solo bloque. Debe caer en un multiplo exacto del bloque de la cancha;
  // ReservasService.crearReserva valida esto y cobra cantidadBloques * precio.
  @ApiProperty({ example: '20:00', required: false })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'horaFin debe tener formato HH:mm.' })
  horaFin?: string;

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

  // Beneficio de Cliente Valorado (VIP): staff marca la reserva como gratis
  // (6ta reserva del ciclo). Ver ClientesService.buscarConEstadoValorado.
  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  gratis?: boolean;

  // Abono: cobra solo una parte del precio y deja saldo pendiente (se cobra
  // despues desde el menu de Caja). Omitido = se cobra el precio completo.
  @ApiProperty({ example: 100, required: false })
  @IsOptional()
  @IsNumber()
  @IsPositive({ message: 'El abono debe ser mayor a 0.' })
  montoQ?: number;
}
