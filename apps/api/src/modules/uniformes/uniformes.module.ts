import { Module } from '@nestjs/common';
import { UniformesController } from './uniformes.controller';
import { UniformesService } from './uniformes.service';
import { ExcelExportService } from '../reportes/exportacion/excel-export.service';

@Module({
  controllers: [UniformesController],
  providers: [UniformesService, ExcelExportService],
})
export class UniformesModule {}
