import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { RolUsuario } from '@prisma/client';
import { EstadoApelacion } from '@profutbol/shared-types';
import { TorneosService } from './torneos.service';
import { EquiposService } from './equipos.service';
import { FixtureService } from './fixture.service';
import { PartidosService } from './partidos.service';
import { PosicionesService } from './posiciones.service';
import { EstadisticasService } from './estadisticas.service';
import { JugadoresService } from './jugadores.service';
import { ReportesPartidoService } from './reportes-partido.service';
import { ApelacionesService } from './apelaciones.service';
import { UploadsService } from './uploads.service';
import { CrearTorneoDto } from './dto/crear-torneo.dto';
import { InscribirEquipoDto } from './dto/inscribir-equipo.dto';
import { CancelarEquipoDto } from './dto/cancelar-equipo.dto';
import { CapturarResultadoDto } from './dto/capturar-resultado.dto';
import { CambiarEstadoDto } from './dto/cambiar-estado.dto';
import { EstadoCuentaQueryDto } from './dto/estado-cuenta-query.dto';
import { CrearJugadorDto } from './dto/crear-jugador.dto';
import { CrearReportePartidoDto } from './dto/crear-reporte-partido.dto';
import { CrearApelacionDto } from './dto/crear-apelacion.dto';
import { ResolverApelacionDto } from './dto/resolver-apelacion.dto';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('torneos')
@Controller('torneos')
export class TorneosController {
  constructor(
    private readonly torneosService: TorneosService,
    private readonly equiposService: EquiposService,
    private readonly fixtureService: FixtureService,
    private readonly partidosService: PartidosService,
    private readonly posicionesService: PosicionesService,
    private readonly estadisticasService: EstadisticasService,
    private readonly jugadoresService: JugadoresService,
    private readonly reportesPartidoService: ReportesPartidoService,
    private readonly apelacionesService: ApelacionesService,
    private readonly uploadsService: UploadsService,
  ) {}

  // ---- Publico (sitio web) ----

  @Public()
  @Get()
  listar() {
    return this.torneosService.listarTorneos();
  }

  // Declarada antes de ':id' a proposito: una ruta literal debe ir antes que
  // una ruta con param en Nest, o ':id' se traga '/torneos/estado-cuenta'.
  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
  @Get('estado-cuenta')
  estadoCuenta(@Query() query: EstadoCuentaQueryDto) {
    return this.equiposService.estadoCuenta(query);
  }

  @Public()
  @Get(':id')
  async detalle(@Param('id') id: string) {
    const [torneo, equipos, tabla] = await Promise.all([
      this.torneosService.obtenerTorneo(id),
      this.equiposService.listarDeTorneo(id),
      this.posicionesService.calcularTabla(id),
    ]);
    return { ...torneo, equipos, tabla };
  }

  @Public()
  @Get(':id/equipos')
  listarEquipos(@Param('id') id: string) {
    return this.equiposService.listarDeTorneo(id);
  }

  @Public()
  @Get(':id/goleadores')
  goleadores(@Param('id') id: string) {
    return this.estadisticasService.calcularGoleadores(id);
  }

  @Public()
  @Get(':id/porteros')
  porteros(@Param('id') id: string) {
    return this.estadisticasService.calcularMejorPortero(id);
  }

  @Public()
  @Post(':id/equipos')
  inscribir(@Param('id') id: string, @Body() dto: InscribirEquipoDto) {
    return this.equiposService.inscribir({
      torneoId: id,
      nombre: dto.nombre,
      representanteNombre: dto.representanteNombre,
      representanteTelefono: dto.representanteTelefono,
      porteroNombre: dto.porteroNombre,
      jugadores: dto.jugadores,
    });
  }

  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
  @Patch('equipos/:equipoId/cancelar')
  cancelarEquipo(@Param('equipoId') equipoId: string, @Body() dto: CancelarEquipoDto) {
    return this.equiposService.cancelarInscripcion(equipoId, dto);
  }

  // ---- Admin ----

  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN)
  @Post()
  crear(@Body() dto: CrearTorneoDto) {
    return this.torneosService.crearTorneo(dto);
  }

  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN)
  @Post(':id/fixture')
  generarFixture(@Param('id') id: string) {
    return this.fixtureService.generarFixture(id);
  }

  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN)
  @Patch(':id/resultados')
  capturarResultado(@Body() dto: CapturarResultadoDto) {
    return this.partidosService.capturarResultado({
      partidoId: dto.partidoId,
      golesLocal: dto.golesLocal,
      golesVisitante: dto.golesVisitante,
      penalesGanadorId: dto.penalesGanadorId,
      golesLocalDetalle: dto.golesLocalDetalle,
      golesVisitanteDetalle: dto.golesVisitanteDetalle,
    });
  }

  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN)
  @Patch(':id/estado')
  cambiarEstado(@Param('id') id: string, @Body() dto: CambiarEstadoDto) {
    return this.torneosService.cambiarEstado(id, dto.estado);
  }

  // ---- Jugadores: roster con documentacion (Fase 8) ----
  // Staff-entered (no publico): el equipo llega con los documentos a la sede,
  // no hay sesion propia del representante para validar que el equipoId es "suyo".

  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
  @Post('equipos/:equipoId/jugadores')
  registrarJugador(@Param('equipoId') equipoId: string, @Body() dto: CrearJugadorDto) {
    return this.jugadoresService.registrar(equipoId, dto);
  }

  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
  @Get('equipos/:equipoId/jugadores')
  listarJugadores(@Param('equipoId') equipoId: string) {
    return this.jugadoresService.listarDeEquipo(equipoId);
  }

  // ---- Subida de archivos (fotos de reporte, documentos de jugador) ----
  // Mismos roles que los endpoints que consumen la URL resultante (jugadores,
  // reportes de partido) — nunca publico: subir a Blob publico sin auth es un
  // vector de abuso (hosting gratis de archivos arbitrarios).

  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
  @ApiConsumes('multipart/form-data')
  @Post('uploads')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024 },
      fileFilter: (_req, file, callback) => {
        callback(null, UploadsService.MIME_PERMITIDOS.includes(file.mimetype));
      },
    }),
  )
  async subirArchivo(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException(`Archivo invalido. Tipos permitidos: ${UploadsService.MIME_PERMITIDOS.join(', ')}.`);
    }
    return this.uploadsService.subir(file.originalname, file.buffer, file.mimetype);
  }

  // ---- Reportes de partido (Fase 8) ----

  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
  @Post('reportes-partido')
  crearReportePartido(@Body() dto: CrearReportePartidoDto) {
    return this.reportesPartidoService.crear(dto);
  }

  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
  @Get(':id/reportes-partido')
  listarReportesParaImprimir(@Param('id') id: string, @Query('horaInicio') horaInicio?: string) {
    return this.reportesPartidoService.listarParaImprimir(id, { horaInicio });
  }

  // ---- Apelaciones (Fase 8) ----

  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
  @Post('apelaciones')
  presentarApelacion(@Body() dto: CrearApelacionDto) {
    return this.apelacionesService.presentar(dto);
  }

  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN)
  @Patch('apelaciones/:id/resolver')
  resolverApelacion(@Param('id') id: string, @Body() dto: ResolverApelacionDto) {
    return this.apelacionesService.resolver(id, dto.estado as EstadoApelacion.APROBADA | EstadoApelacion.RECHAZADA);
  }

  @ApiBearerAuth()
  @Roles(RolUsuario.ADMIN, RolUsuario.RECEPCION)
  @Get('equipos/:equipoId/apelaciones')
  listarApelaciones(@Param('equipoId') equipoId: string) {
    return this.apelacionesService.listarDeEquipo(equipoId);
  }
}
