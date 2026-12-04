import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TipoItemInventario, TipoMovimientoInventario } from '@profutbol/shared-types';
import { IsEnum, IsIn, IsInt, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';

export class CrearMovimientoInventarioDto {
  @ApiProperty({ enum: TipoItemInventario, example: TipoItemInventario.PRODUCTO })
  @IsEnum(TipoItemInventario)
  tipoItem: TipoItemInventario;

  @ApiProperty({ example: 'uuid-del-item' })
  @IsString()
  itemId: string;

  @ApiProperty({
    enum: [TipoMovimientoInventario.RESTOCK, TipoMovimientoInventario.AJUSTE, TipoMovimientoInventario.PERDIDA],
    example: TipoMovimientoInventario.RESTOCK,
  })
  @IsIn([TipoMovimientoInventario.RESTOCK, TipoMovimientoInventario.AJUSTE, TipoMovimientoInventario.PERDIDA], {
    message: 'tipoMovimiento debe ser RESTOCK, AJUSTE o PERDIDA.',
  })
  tipoMovimiento: TipoMovimientoInventario.RESTOCK | TipoMovimientoInventario.AJUSTE | TipoMovimientoInventario.PERDIDA;

  @ApiProperty({ example: 10 })
  @IsInt()
  cantidad: number;

  // Requerido en AJUSTE/PERDIDA (justificar el cambio); opcional en RESTOCK.
  @ApiPropertyOptional({ example: 'Conteo fisico de fin de mes' })
  @ValidateIf(
    (o) => o.tipoMovimiento === TipoMovimientoInventario.AJUSTE || o.tipoMovimiento === TipoMovimientoInventario.PERDIDA,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  motivo?: string;

  // Asignado por el controller desde req.user, no viene del body del cliente.
  registradoPorUsuarioId?: string;
}
