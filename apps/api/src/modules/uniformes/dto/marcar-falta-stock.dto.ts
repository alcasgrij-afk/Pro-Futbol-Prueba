import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class MarcarFaltaStockDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  faltaStock: boolean;
}
