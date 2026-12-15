import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { PrismaService } from '../../prisma/prisma.service';

const METODOS_AUDITADOS = ['POST', 'PATCH', 'PUT', 'DELETE'];

/**
 * Bitacora global para /admin/usuarios: registra toda escritura de un
 * usuario logueado (login se registra aparte en AuthService.login, no pasa
 * por aqui porque esa ruta es @Public() y no tiene req.user todavia).
 * Nunca tumba la respuesta real si el insert de auditoria falla.
 */
@Injectable()
export class ActividadInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request & { user?: { id: string } }>();
    if (!METODOS_AUDITADOS.includes(req.method) || !req.user?.id) {
      return next.handle();
    }
    const usuarioId = req.user.id;
    const metodo = req.method;
    const ruta = req.originalUrl ?? req.url;

    return next.handle().pipe(
      tap(() => this.registrar(usuarioId, metodo, ruta, true)),
      catchError((err) => {
        this.registrar(usuarioId, metodo, ruta, false, err instanceof Error ? err.message : undefined);
        throw err;
      }),
    );
  }

  private registrar(usuarioId: string, metodo: string, ruta: string, exitoso: boolean, detalle?: string) {
    this.prisma.registroActividad
      .create({ data: { usuarioId, metodo, ruta, exitoso, detalle: detalle?.slice(0, 300) } })
      .catch(() => {});
  }
}
