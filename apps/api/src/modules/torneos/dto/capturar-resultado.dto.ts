import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsInt, IsOptional, IsString, IsUUID, Min, ValidateNested } from 'class-validator';

export class GolJugadorDto {
  @ApiProperty({ example: 'Juan Perez' })
  @IsString()
  jugador: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  goles: number;
}

export class CapturarResultadoDto {
  @ApiProperty({ example: 'uuid-del-partido' })
  @IsString()
  partidoId: string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  @Min(0)
  golesLocal?: number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  golesVisitante?: number;

  /** Ganador por penales (requerido en eliminacion directa si el partido terminó empatado). */
  @ApiPropertyOptional({ example: 'uuid-del-equipo' })
  @IsOptional()
  @IsUUID()
  penalesGanadorId?: string;

  /** Opcional: detalle de quien anoto los goles del local. La suma debe coincidir con golesLocal. */
  @ApiPropertyOptional({ type: [GolJugadorDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GolJugadorDto)
  golesLocalDetalle?: GolJugadorDto[];

  /** Opcional: detalle de quien anoto los goles del visitante. La suma debe coincidir con golesVisitante. */
  @ApiPropertyOptional({ type: [GolJugadorDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GolJugadorDto)
  golesVisitanteDetalle?: GolJugadorDto[];
}
