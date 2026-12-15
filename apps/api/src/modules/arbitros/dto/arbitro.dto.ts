import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class CrearArbitroDto {
  @ApiProperty({ example: 'Carlos Ramirez' })
  @IsString()
  @MinLength(2)
  nombre: string;

  @ApiProperty({ example: '55551234' })
  @IsString()
  @MinLength(8, { message: 'El telefono no parece valido.' })
  telefono: string;

  @ApiPropertyOptional({ example: 'carlos@example.com' })
  @IsOptional()
  @IsEmail({}, { message: 'El email no parece valido.' })
  email?: string;
}

export class ActualizarArbitroDto {
  @ApiPropertyOptional({ example: 'Carlos Ramirez' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  nombre?: string;

  @ApiPropertyOptional({ example: '55551234' })
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'El telefono no parece valido.' })
  telefono?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
