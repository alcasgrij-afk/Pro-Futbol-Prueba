import { Module } from '@nestjs/common';
import { PagosModule } from '../pagos/pagos.module';
import { TorneosController } from './torneos.controller';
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

@Module({
  imports: [PagosModule],
  controllers: [TorneosController],
  providers: [
    TorneosService,
    EquiposService,
    FixtureService,
    PartidosService,
    PosicionesService,
    EstadisticasService,
    JugadoresService,
    ReportesPartidoService,
    ApelacionesService,
    UploadsService,
  ],
  exports: [TorneosService, EquiposService],
})
export class TorneosModule {}
