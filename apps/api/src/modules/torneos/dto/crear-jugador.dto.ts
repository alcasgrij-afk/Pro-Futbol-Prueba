import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, IsUrl, MaxLength, Min } from 'class-validator';

export class CrearJugadorDto {
  @ApiProperty({ example: 'Juan Perez' })
  @IsString()
  @MaxLength(80)
  nombre: string;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  @Min(0)
  numero?: number;

  @ApiProperty({ example: '1234567890101' })
  @IsString()
  @MaxLength(30)
  dpi: string;

  @ApiProperty({ description: 'URL de Vercel Blob del DPI/cedula depositado.' })
  @IsUrl()
  documentoIdUrl: string;

  @ApiProperty({ example: false })
  @IsBoolean()
  esMenor: boolean;

  @ApiPropertyOptional({ description: 'Obligatorio si esMenor=true: URL de Vercel Blob de la autorizacion/relevo de responsabilidad.' })
  @IsOptional()
  @IsUrl()
  autorizacionMenorUrl?: string;
}
