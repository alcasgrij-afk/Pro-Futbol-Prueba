import { Body, Controller, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RolUsuario } from '@profutbol/shared-types';
import type { Response } from 'express';
import { UniformesService } from './uniformes.service';
import { CrearPedidoUniformeDto } from './dto/crear-pedido-uniforme.dto';
import { MarcarFaltaStockDto } from './dto/marcar-falta-stock.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { ExcelExportService } from '../reportes/exportacion/excel-export.service';

@ApiTags('uniformes')
@ApiBearerAuth()
@Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
@Controller('uniformes')
export class UniformesController {
  constructor(
    private readonly uniformesService: UniformesService,
    private readonly excelExport: ExcelExportService,
  ) {}

  @Post()
  crear(@Body() dto: CrearPedidoUniformeDto) {
    return this.uniformesService.crear(dto);
  }

  @Get()
  listar(@Query('recibido') recibido?: string, @Query('entregado') entregado?: string) {
    return this.uniformesService.listar({
      recibido: recibido === undefined ? undefined : recibido === 'true',
      entregado: entregado === undefined ? undefined : entregado === 'true',
    });
  }

  @Patch(':id/recibido')
  marcarRecibido(@Param('id') id: string) {
    return this.uniformesService.marcarRecibido(id);
  }

  @Patch(':id/entregado')
  marcarEntregado(@Param('id') id: string) {
    return this.uniformesService.marcarEntregado(id);
  }

  @Patch(':id/falta-stock')
  marcarFaltaStock(@Param('id') id: string, @Body() dto: MarcarFaltaStockDto) {
    return this.uniformesService.marcarFaltaStock(id, dto.faltaStock);
  }

  @Get('reporte/recibidos')
  reporteRecibidos() {
    return this.uniformesService.reporteRecibidos();
  }

  @Get('reporte/entregados')
  reporteEntregados() {
    return this.uniformesService.reporteEntregados();
  }

  @Get('exportar-mr')
  async exportarMr(@Res() res: Response) {
    const pendientes = await this.uniformesService.pendientesParaMR();
    const buffer = await this.excelExport.generarReporteUniformesMR({
      pedidos: pendientes.map((p) => ({
        nombreJugador: p.nombreJugador,
        numero: p.numero?.toString() ?? '',
        tallaCamiseta: p.tallaCamiseta,
        nombreEspalda: p.nombreEspalda ?? '',
        tallaGuante: p.tallaGuante ?? '',
        tallaBalon: p.tallaBalon ?? '',
        contacto: p.cliente?.telefono ?? p.telefonoContacto ?? '',
      })),
    });
    const hoy = new Date();
    const fechaHoy = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    const nombreArchivo = `Pedido Uniformes MR ${fechaHoy}.xlsx`;
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nombreArchivo}"`,
      'Content-Length': buffer.length,
    });
    res.send(buffer);
  }
}
