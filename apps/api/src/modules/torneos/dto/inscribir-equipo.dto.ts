import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

export class InscribirEquipoDto {
  @ApiProperty({ example: 'Los Canarios' })
  @IsString()
  @MaxLength(80)
  nombre: string;

  @ApiProperty({ example: 'Juan Perez' })
  @IsString()
  @MaxLength(80)
  representanteNombre: string;

  @ApiProperty({ example: '5555-1234' })
  @IsString()
  @MaxLength(20)
  representanteTelefono: string;

  @ApiPropertyOptional({ example: ['Juan', 'Pedro'], description: 'Lista de jugadores' })
  @IsArray()
  @IsOptional()
  jugadores?: string[];

  @ApiPropertyOptional({ example: 'Pedro Lopez', description: 'Portero titular del equipo' })
  @IsString()
  @IsOptional()
  @MaxLength(80)
  porteroNombre?: string;
}
