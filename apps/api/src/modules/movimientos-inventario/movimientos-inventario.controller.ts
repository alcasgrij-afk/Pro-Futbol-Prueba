import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { RolUsuario } from '@profutbol/shared-types';
import { MovimientosInventarioService } from './movimientos-inventario.service';
import { CrearMovimientoInventarioDto } from './dto/crear-movimiento-inventario.dto';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('movimientos-inventario')
@ApiBearerAuth()
@Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
@Controller('movimientos-inventario')
export class MovimientosInventarioController {
  constructor(private readonly movimientosService: MovimientosInventarioService) {}

  @Post()
  crear(@Req() req: Request & { user: { id: string } }, @Body() dto: CrearMovimientoInventarioDto) {
    return this.movimientosService.crear({ ...dto, registradoPorUsuarioId: req.user.id });
  }

  @Get()
  listar(
    @Query('tipoItem') tipoItem?: string,
    @Query('itemId') itemId?: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    return this.movimientosService.listar({ tipoItem, itemId, desde, hasta });
  }
}
