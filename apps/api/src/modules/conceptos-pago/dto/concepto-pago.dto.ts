import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, IsString, Min, MaxLength, MinLength } from 'class-validator';

export class CrearConceptoPagoDto {
  @ApiProperty({ example: 'Alquiler de equipo' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  nombre: string;

  @ApiPropertyOptional({ example: 25, description: 'Monto fijo; si se omite, el cobro usa un monto libre.' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  montoQ?: number;
}

export class ActualizarConceptoPagoDto {
  @ApiPropertyOptional({ example: 'Alquiler de equipo' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  nombre?: string;

  @ApiPropertyOptional({ example: 'ARB-01' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  codigo?: string;

  @ApiPropertyOptional({ example: 25, description: 'Monto fijo; null para volver a monto libre.' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  montoQ?: number | null;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
