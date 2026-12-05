import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, IsUrl, Min } from 'class-validator';

export class CrearReportePartidoDto {
  @ApiProperty()
  @IsString()
  partidoId: string;

  @ApiProperty()
  @IsString()
  equipoId: string;

  @ApiProperty()
  @IsString()
  arbitroId: string;

  @ApiProperty({ example: 8 })
  @IsInt()
  @Min(0)
  faltas: number;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(0)
  tarjetasAmarillas: number;

  @ApiProperty({ example: 0 })
  @IsInt()
  @Min(0)
  tarjetasRojas: number;

  @ApiProperty({ example: 0 })
  @IsInt()
  @Min(0)
  expulsiones: number;

  @ApiProperty({ description: 'URL de Vercel Blob de la foto del reporte (obligatoria).' })
  @IsUrl()
  fotoUrl: string;
}
