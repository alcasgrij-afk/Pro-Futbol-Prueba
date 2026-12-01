import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class EstadoCuentaQueryDto {
  @ApiPropertyOptional({ example: 'uuid-del-torneo' })
  @IsOptional()
  @IsString()
  torneoId?: string;

  @ApiPropertyOptional({ example: 'uuid-del-equipo' })
  @IsOptional()
  @IsString()
  equipoId?: string;
}
