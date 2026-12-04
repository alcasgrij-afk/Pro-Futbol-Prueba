import { Module } from '@nestjs/common';
import { ItemsEquipoController } from './items-equipo.controller';
import { ItemsEquipoService } from './items-equipo.service';

@Module({
  controllers: [ItemsEquipoController],
  providers: [ItemsEquipoService],
})
export class ItemsEquipoModule {}
