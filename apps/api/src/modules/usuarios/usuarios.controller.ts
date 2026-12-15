import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RolUsuario } from '@profutbol/shared-types';
import type { Request } from 'express';
import { UsuariosService } from './usuarios.service';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { Roles } from '../../common/decorators/roles.decorator';

// Pantalla /admin/usuarios: solo ADMIN, nadie mas puede ni listar cuentas.
@ApiTags('usuarios')
@ApiBearerAuth()
@Roles(RolUsuario.ADMIN)
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuariosService: UsuariosService) {}

  @Get()
  listar() {
    return this.usuariosService.listar();
  }

  @Post()
  crear(@Body() dto: CrearUsuarioDto) {
    return this.usuariosService.crear(dto);
  }

  @Get('actividad')
  actividad(@Query('usuarioId') usuarioId?: string, @Query('limit') limit?: string) {
    return this.usuariosService.actividad(usuarioId, limit ? Number(limit) : undefined);
  }

  @Patch(':id')
  actualizar(@Param('id') id: string, @Req() req: Request & { user: { id: string } }, @Body() dto: ActualizarUsuarioDto) {
    return this.usuariosService.actualizar(id, req.user.id, dto);
  }
}
