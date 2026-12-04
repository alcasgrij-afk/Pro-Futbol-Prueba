import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CrearItemEquipoDto, ActualizarItemEquipoDto } from './dto/item-equipo.dto';

@Injectable()
export class ItemsEquipoService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(soloActivos = false) {
    return this.prisma.itemEquipo.findMany({
      where: soloActivos ? { activo: true } : {},
      orderBy: { nombre: 'asc' },
    });
  }

  async obtenerPorId(id: string) {
    const item = await this.prisma.itemEquipo.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Item de equipo no encontrado.');
    return item;
  }

  crear(dto: CrearItemEquipoDto) {
    return this.prisma.itemEquipo.create({
      data: { nombre: dto.nombre, categoria: dto.categoria, stock: dto.stock ?? 0 },
    });
  }

  async actualizar(id: string, dto: ActualizarItemEquipoDto) {
    await this.obtenerPorId(id);
    return this.prisma.itemEquipo.update({ where: { id }, data: dto });
  }
}
