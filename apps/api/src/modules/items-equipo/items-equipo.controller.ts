import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RolUsuario } from '@profutbol/shared-types';
import { ItemsEquipoService } from './items-equipo.service';
import { CrearItemEquipoDto, ActualizarItemEquipoDto } from './dto/item-equipo.dto';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('items-equipo')
@ApiBearerAuth()
@Controller('items-equipo')
export class ItemsEquipoController {
  constructor(private readonly itemsEquipoService: ItemsEquipoService) {}

  @Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
  @Get()
  listar(@Query('activo') activo?: string) {
    return this.itemsEquipoService.listar(activo === 'true');
  }

  @Roles(RolUsuario.ADMIN)
  @Post()
  crear(@Body() dto: CrearItemEquipoDto) {
    return this.itemsEquipoService.crear(dto);
  }

  @Roles(RolUsuario.ADMIN)
  @Patch(':id')
  actualizar(@Param('id') id: string, @Body() dto: ActualizarItemEquipoDto) {
    return this.itemsEquipoService.actualizar(id, dto);
  }
}
