import { ApiProperty } from '@nestjs/swagger';
import { RolUsuario } from '@profutbol/shared-types';
import { IsEmail, IsEnum, IsString, MinLength } from 'class-validator';

export class CrearUsuarioDto {
  @ApiProperty({ example: 'Alexis Gomez' })
  @IsString()
  @MinLength(2)
  nombre: string;

  @ApiProperty({ example: 'alexis@profutbolantigua.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ enum: RolUsuario, example: RolUsuario.RECEPCION })
  @IsEnum(RolUsuario)
  rol: RolUsuario;
}
