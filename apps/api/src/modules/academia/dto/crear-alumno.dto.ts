import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Equals, IsArray, IsBoolean, IsDateString, IsOptional, IsString, MinLength, ValidateNested } from 'class-validator';

export class PersonaAutorizadaDto {
  @ApiProperty({ example: 'Juan Perez' })
  @IsString()
  @MinLength(2)
  nombre: string;

  @ApiProperty({ example: 'Tio' })
  @IsString()
  @MinLength(2)
  parentesco: string;
}

export class CrearAlumnoDto {
  @ApiProperty({ example: 'Mateo Andres' })
  @IsString()
  @MinLength(2)
  nombres: string;

  @ApiProperty({ example: 'Garcia Lopez' })
  @IsString()
  @MinLength(2)
  apellidos: string;

  @ApiProperty({ example: '2016-04-12' })
  @IsDateString()
  fechaNacimiento: string;

  @ApiProperty({ example: 'Sub-10', required: false, description: 'Si se omite, se sugiere automaticamente por edad.' })
  @IsOptional()
  @IsString()
  categoria?: string;

  @ApiProperty({ example: 'Ana Garcia' })
  @IsString()
  @MinLength(2)
  encargadoNombre: string;

  @ApiProperty({ example: '+502 5555 1234' })
  @IsString()
  @MinLength(8)
  encargadoTelefono: string;

  @ApiProperty({ example: 'Madre' })
  @IsString()
  @MinLength(2)
  encargadoParentesco: string;

  @ApiProperty({ example: 'Pedro Garcia' })
  @IsString()
  @MinLength(2)
  contactoEmergenciaNombre: string;

  @ApiProperty({ example: '+502 5555 4321' })
  @IsString()
  @MinLength(8)
  contactoEmergenciaTelefono: string;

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

  @ApiPropertyOptional({ example: true, description: 'Opcional: no condiciona la inscripcion.' })
  @IsOptional()
  @IsBoolean()
  autorizaFotos?: boolean;

  @ApiProperty({ example: true, description: 'Debe confirmarse para registrar al alumno.' })
  @Equals(true, { message: 'Debe confirmar la autorización de participación.' })
  autorizaParticipacion: boolean;

  @ApiPropertyOptional({ example: 'O+' })
  @IsOptional()
  @IsString()
  tipoSangre?: string;

  @ApiPropertyOptional({ example: false, description: 'Marcar cuando ya se agrego al contacto al grupo de WhatsApp.' })
  @IsOptional()
  @IsBoolean()
  contactoAgregadoWhatsapp?: boolean;
}
