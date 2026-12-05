import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsDateString, IsOptional, IsString, MinLength, ValidateNested } from 'class-validator';
import { PersonaAutorizadaDto } from './crear-alumno.dto';

export class ActualizarAlumnoDto {
  @ApiProperty({ example: 'Mateo Andres', required: false })
  @IsOptional()
  @IsString()
  @MinLength(2)
  nombres?: string;

  @ApiProperty({ example: 'Garcia Lopez', required: false })
  @IsOptional()
  @IsString()
  @MinLength(2)
  apellidos?: string;

  @ApiProperty({ example: '2016-04-12', required: false })
  @IsOptional()
  @IsDateString()
  fechaNacimiento?: string;

  @ApiProperty({ example: 'Sub-10', required: false })
  @IsOptional()
  @IsString()
  categoria?: string;

  @ApiProperty({ example: 'Ana Garcia', required: false })
  @IsOptional()
  @IsString()
  @MinLength(2)
  encargadoNombre?: string;

  @ApiProperty({ example: '+502 5555 1234', required: false })
  @IsOptional()
  @IsString()
  @MinLength(8)
  encargadoTelefono?: string;

  @ApiPropertyOptional({ example: 'Madre' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  encargadoParentesco?: string;

  @ApiPropertyOptional({ example: 'Pedro Garcia' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  contactoEmergenciaNombre?: string;

  @ApiPropertyOptional({ example: '+502 5555 4321' })
  @IsOptional()
  @IsString()
  @MinLength(8)
  contactoEmergenciaTelefono?: string;

  @ApiPropertyOptional({ type: [PersonaAutorizadaDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PersonaAutorizadaDto)
  personasAutorizadasRecoger?: PersonaAutorizadaDto[];

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  tieneCondicionSalud?: boolean;

  @ApiPropertyOptional({ example: 'Asma leve, usa inhalador si hace falta.' })
  @IsOptional()
  @IsString()
  condicionSaludDetalle?: string;

  @ApiPropertyOptional({ example: 'Sin medicamentos.' })
  @IsOptional()
  @IsString()
  medicamentosPlanApoyo?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  autorizaFotos?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  autorizaParticipacion?: boolean;

  @ApiPropertyOptional({ example: 'O+' })
  @IsOptional()
  @IsString()
  tipoSangre?: string;

  @ApiPropertyOptional({ example: true, description: 'Marcar cuando ya se agrego al contacto al grupo de WhatsApp.' })
  @IsOptional()
  @IsBoolean()
  contactoAgregadoWhatsapp?: boolean;
}
