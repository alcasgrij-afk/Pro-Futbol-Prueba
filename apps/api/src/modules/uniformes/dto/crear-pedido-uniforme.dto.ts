import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TallaGuante, TallaBalon } from '@profutbol/shared-types';
import { IsEnum, IsInt, IsOptional, IsString, MinLength } from 'class-validator';

export class CrearPedidoUniformeDto {
  @ApiPropertyOptional({ example: 'c1' })
  @IsOptional()
  @IsString()
  clienteId?: string;

  @ApiProperty({ example: 'Juan Perez' })
  @IsString()
  @MinLength(1)
  nombreJugador: string;

  @ApiPropertyOptional({ example: '55551234' })
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'El telefono no parece valido.' })
  telefonoContacto?: string;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  numero?: number;

  @ApiProperty({ example: 'M' })
  @IsString()
  @MinLength(1)
  tallaCamiseta: string;

  @ApiPropertyOptional({ example: 'PERE Z' })
  @IsOptional()
  @IsString()
  nombreEspalda?: string;

  @ApiPropertyOptional({ enum: TallaGuante })
  @IsOptional()
  @IsEnum(TallaGuante)
  tallaGuante?: TallaGuante;

  @ApiPropertyOptional({ enum: TallaBalon })
  @IsOptional()
  @IsEnum(TallaBalon)
  tallaBalon?: TallaBalon;
}
