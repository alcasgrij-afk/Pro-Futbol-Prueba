import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CrearApelacionDto {
  @ApiProperty()
  @IsString()
  equipoId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  partidoId?: string;

  @ApiProperty({ example: 'Jugador no estaba habilitado para jugar.' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  motivo: string;
}
