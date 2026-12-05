import { BadRequestException, Injectable } from '@nestjs/common';
import { put } from '@vercel/blob';
import { SubirArchivoResponse } from '@profutbol/shared-types';

/**
 * Subida generica a Vercel Blob, reusada por documentos de jugador (Fase 8)
 * y fotos de reporte de partido. Requiere BLOB_READ_WRITE_TOKEN (ver .env.example).
 * contentType se valida contra un allowlist (nunca se confia el mimetype del
 * cliente tal cual) y el nombre de archivo se reduce a un slug seguro para
 * que no pueda inyectar separadores de ruta en la key de Blob.
 */
@Injectable()
export class UploadsService {
  static readonly MIME_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

  private slugificar(nombreOriginal: string): string {
    const base = nombreOriginal.split(/[/\\]/).pop() ?? 'archivo';
    return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'archivo';
  }

  async subir(nombreOriginal: string, buffer: Buffer, contentType: string): Promise<SubirArchivoResponse> {
    if (!UploadsService.MIME_PERMITIDOS.includes(contentType)) {
      throw new BadRequestException(`Tipo de archivo no permitido. Tipos permitidos: ${UploadsService.MIME_PERMITIDOS.join(', ')}.`);
    }
    const blob = await put(`torneos/${this.slugificar(nombreOriginal)}`, buffer, {
      access: 'public',
      addRandomSuffix: true,
      contentType,
    });
    return { url: blob.url };
  }
}
