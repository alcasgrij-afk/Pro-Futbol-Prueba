'use client';

import type { ApiErrorResponse, LoginResponse, ReservaDTO, TorneoDTO, EquipoDTO, PartidoDTO, PosicionDTO, FormatoTorneo, EstadoTorneo, AlumnoDTO, AcademiaMensualidadDTO, AsistenciaDTO, ReporteIngresosDTO, ReporteOcupacionDTO, ReporteMorosidadDTO, ProductoDTO, VentaDTO, CrearVentaInput, AnularVentaInput, GastoDTO, CrearGastoInput, ResumenGastosDTO, CobrarSedeInput, ReprogramarReservaInput, CrearReservaBloqueoInput, CrearReservaRecurrenteInput, EstadoClienteValoradoDTO, GatewayPago, MotivoCancelacion, ArbitroDTO, ConceptoPagoDTO, CobrarManualInput, CobrarAbonoInput, ReembolsarReservaInput, SaldoReservaDTO, ReporteCierreDTO, TipoPagoReferencia, ClienteListadoDTO, ActualizarClienteInput, PersonaAutorizadaDTO, EstadoCuentaEquipoDTO, GoleadorDTO, PorteroDTO, PedidoUniformeDTO, CrearPedidoUniformeInput, ItemEquipoDTO, MovimientoInventarioDTO, CrearItemEquipoInput, ActualizarItemEquipoInput, CrearMovimientoInventarioInput, JugadorDTO, CrearJugadorInput, ReportePartidoDTO, CrearReportePartidoInput, ApelacionDTO, CrearApelacionInput, EstadoApelacion, UsuarioDTO, CrearUsuarioRespuesta, RegistroActividadDTO, HorarioAcceso, RolUsuario } from '@profutbol/shared-types';

const TOKEN_KEY = 'profutbol_access_token';
const REFRESH_KEY = 'profutbol_refresh_token';
const USUARIO_KEY = 'profutbol_usuario';

export function guardarToken(token: string, refreshToken?: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
  if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
}

export function obtenerToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

function obtenerRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(REFRESH_KEY);
}

export function borrarToken() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USUARIO_KEY);
}

export function guardarUsuario(usuario: LoginResponse['usuario']) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(USUARIO_KEY, JSON.stringify(usuario));
}

export function obtenerUsuario(): LoginResponse['usuario'] | null {
  if (typeof window === 'undefined') return null;
  try {
    return JSON.parse(localStorage.getItem(USUARIO_KEY) ?? 'null');
  } catch {
    return null;
  }
}

// El access token dura 15 minutos (JWT_ACCESS_EXPIRES_IN); sin esto, cualquier
// pantalla admin abierta mas de 15 min empieza a recibir 401 en todos sus
// fetches (se veia como "los datos desaparecen" hasta volver a loguearse).
// refrescando evita disparar /auth/refresh en paralelo cuando varios fetches
// 401 al mismo tiempo (ej. Promise.all de reportes).
let refrescando: Promise<string | null> | null = null;

async function refrescarAccessToken(): Promise<string | null> {
  if (!refrescando) {
    refrescando = (async () => {
      const refreshToken = obtenerRefreshToken();
      if (!refreshToken) return null;
      try {
        const r = await fetch('/api/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!r.ok) return null;
        const data: LoginResponse = await r.json();
        guardarToken(data.accessToken, data.refreshToken);
        return data.accessToken;
      } catch {
        return null;
      }
    })();
  }
  const resultado = await refrescando;
  refrescando = null;
  return resultado;
}

class ApiError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

/** Forma de la respuesta de PagosService.obtenerPago (ver pagos.service.ts). */
export interface PagoDetalle {
  paymentId: string;
  estado: string;
  tipoReferencia: string;
  referenciaId: string;
  reservaEstado?: string | null;
  canchaNombre?: string | null;
  fecha?: string | null;
  horaInicio?: string | null;
  montoQ: number;
  confirmadoEn?: string | null;
  clienteNombre?: string | null;
  clienteTelefono?: string | null;
  gateway?: string;
  codigoAutorizacion?: string | null;
  numeroRecibo?: string | null;
  descripcion?: string | null;
}

/** Forma de una fila de PagosService.listar (bitacora de /admin/pagos). */
export interface PagoLedgerItem {
  paymentId: string;
  tipoReferencia: string;
  etiqueta: string;
  gateway: string;
  estado: string;
  montoQ: number;
  descripcion: string | null;
  numeroRecibo: string | null;
  creadoEn: string;
  confirmadoEn: string | null;
}

/** Resultado de intentar avanzar el bracket de eliminacion directa (Fase 3). */
export interface BracketResultado {
  tipo: 'sin_cambios' | 'penalesPendientes' | 'avanzada' | 'campeon';
  partidosCreados?: PartidoDTO[];
  /** Solo con tipo === 'penalesPendientes': partido que necesita ganador por penales. */
  partidoId?: string;
  campeonId?: string;
  campeonNombre?: string;
}

async function request<T>(path: string, opciones: RequestInit = {}, reintentado = false): Promise<T> {
  const token = obtenerToken();

  const respuesta = await fetch(`/api${path}`, {
    ...opciones,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...opciones.headers,
    },
  });

  if (respuesta.status === 401 && !reintentado) {
    const nuevoToken = await refrescarAccessToken();
    if (nuevoToken) return request<T>(path, opciones, true);
    borrarToken();
  }

  if (!respuesta.ok) {
    const cuerpo: ApiErrorResponse = await respuesta.json().catch(() => ({
      statusCode: respuesta.status,
      message: 'Error inesperado',
    }));
    const mensaje = Array.isArray(cuerpo.message) ? cuerpo.message.join(', ') : cuerpo.message;
    throw new ApiError(respuesta.status, mensaje || 'Error inesperado');
  }

  if (respuesta.status === 204) return undefined as T;
  return respuesta.json();
}

export const api = {
  login: (email: string, password: string) =>
    request<LoginResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),

  listarReservas: (filtros: { fecha?: string; estado?: string } = {}) => {
    const params = new URLSearchParams(filtros as Record<string, string>);
    return request<ReservaDTO[]>(`/reservas?${params.toString()}`);
  },

  confirmarReserva: (id: string) => request<ReservaDTO>(`/reservas/${id}/confirmar`, { method: 'PATCH' }),

  // motivo CLIMA = caso especial de clima en Caja (sin penalidad); omitido = OTRO.
  cancelarReserva: (id: string, motivo?: MotivoCancelacion) =>
    request<ReservaDTO>(`/reservas/${id}/cancelar`, {
      method: 'PATCH',
      body: JSON.stringify(motivo ? { motivo } : {}),
    }),

  reprogramarReserva: (id: string, datos: ReprogramarReservaInput) =>
    request<ReservaDTO>(`/reservas/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),

  crearReservaBloqueo: (datos: CrearReservaBloqueoInput) =>
    request<ReservaDTO>('/reservas/bloqueo', { method: 'POST', body: JSON.stringify(datos) }),

  crearReservaRecurrente: (datos: CrearReservaRecurrenteInput) =>
    request('/reservas/recurrentes', { method: 'POST', body: JSON.stringify(datos) }),

  // Caja: estado de Cliente Valorado (VIP) por telefono, para el badge de
  // "siguiente reserva gratis" al cobrar.
  buscarClientePorTelefono: (telefono: string) =>
    request<EstadoClienteValoradoDTO>(`/clientes/buscar?telefono=${encodeURIComponent(telefono)}`),

  // ---- Clientes (admin, Fase 7) ----

  listarClientes: (filtros: { q?: string; activo?: boolean } = {}) => {
    const params = new URLSearchParams();
    if (filtros.q) params.set('q', filtros.q);
    if (filtros.activo !== undefined) params.set('activo', String(filtros.activo));
    return request<ClienteListadoDTO[]>(`/clientes?${params.toString()}`);
  },

  obtenerCliente: (id: string) => request<ClienteListadoDTO>(`/clientes/${id}`),

  actualizarCliente: (id: string, datos: ActualizarClienteInput) =>
    request<ClienteListadoDTO>(`/clientes/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),

  desactivarCliente: (id: string) => request<ClienteListadoDTO>(`/clientes/${id}/desactivar`, { method: 'PATCH' }),

  activarCliente: (id: string) => request<ClienteListadoDTO>(`/clientes/${id}/activar`, { method: 'PATCH' }),

  otorgarValorado: (id: string) => request<ClienteListadoDTO>(`/clientes/${id}/valorado`, { method: 'PATCH' }),

  quitarValorado: (id: string) => request<ClienteListadoDTO>(`/clientes/${id}/valorado`, { method: 'DELETE' }),

  // ---- Caja: cobro en sede, productos, ventas y gastos (Fase 6) ----

  cobrarReservaSede: (datos: CobrarSedeInput) =>
    request<PagoDetalle>('/payments/reservas/cobrar-sede', { method: 'POST', body: JSON.stringify(datos) }),

  listarProductos: (activo?: boolean) => {
    const params = activo !== undefined ? `?activo=${activo}` : '';
    return request<ProductoDTO[]>(`/productos${params}`);
  },

  crearProducto: (datos: { nombre: string; categoria: string; precioQ: number }) =>
    request<ProductoDTO>('/productos', { method: 'POST', body: JSON.stringify(datos) }),

  actualizarProducto: (id: string, datos: { nombre?: string; precioQ?: number; activo?: boolean }) =>
    request<ProductoDTO>(`/productos/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),

  crearVenta: (datos: CrearVentaInput) => request<VentaDTO>('/ventas', { method: 'POST', body: JSON.stringify(datos) }),

  listarVentas: (filtros: { desde?: string; hasta?: string } = {}) => {
    const params = new URLSearchParams(filtros as Record<string, string>);
    return request<VentaDTO[]>(`/ventas?${params.toString()}`);
  },

  anularVenta: (id: string, datos: AnularVentaInput) =>
    request<VentaDTO>(`/ventas/${id}/anular`, { method: 'PATCH', body: JSON.stringify(datos) }),

  crearGasto: (datos: CrearGastoInput) => request<GastoDTO>('/gastos', { method: 'POST', body: JSON.stringify(datos) }),

  listarGastos: (filtros: { desde?: string; hasta?: string } = {}) => {
    const params = new URLSearchParams(filtros as Record<string, string>);
    return request<GastoDTO[]>(`/gastos?${params.toString()}`);
  },

  eliminarGasto: (id: string) => request<{ ok: boolean }>(`/gastos/${id}`, { method: 'DELETE' }),

  resumenGastos: (desde: string, hasta: string) => request<ResumenGastosDTO>(`/gastos/resumen?desde=${desde}&hasta=${hasta}`),

  // ---- Uniformes ----

  crearPedidoUniforme: (datos: CrearPedidoUniformeInput) =>
    request<PedidoUniformeDTO>('/uniformes', { method: 'POST', body: JSON.stringify(datos) }),

  listarPedidosUniforme: (filtros: { recibido?: boolean; entregado?: boolean } = {}) => {
    const params = new URLSearchParams();
    if (filtros.recibido !== undefined) params.set('recibido', String(filtros.recibido));
    if (filtros.entregado !== undefined) params.set('entregado', String(filtros.entregado));
    return request<PedidoUniformeDTO[]>(`/uniformes?${params.toString()}`);
  },

  marcarUniformeRecibido: (id: string) => request<PedidoUniformeDTO>(`/uniformes/${id}/recibido`, { method: 'PATCH' }),

  marcarUniformeEntregado: (id: string) => request<PedidoUniformeDTO>(`/uniformes/${id}/entregado`, { method: 'PATCH' }),

  marcarUniformeFaltaStock: (id: string, faltaStock: boolean) =>
    request<PedidoUniformeDTO>(`/uniformes/${id}/falta-stock`, { method: 'PATCH', body: JSON.stringify({ faltaStock }) }),

  reporteUniformesRecibidos: () => request<PedidoUniformeDTO[]>('/uniformes/reporte/recibidos'),

  reporteUniformesEntregados: () => request<PedidoUniformeDTO[]>('/uniformes/reporte/entregados'),

  listarPagos: (filtros: { desde?: string; hasta?: string; tipoReferencia?: TipoPagoReferencia; referenciaId?: string } = {}) => {
    const params = new URLSearchParams(filtros as Record<string, string>);
    return request<PagoLedgerItem[]>(`/payments?${params.toString()}`);
  },

  // ---- Cobros manuales, abonos y catalogos (Fase 7) ----

  // Cobro manual en sede: arbitraje y conceptos del catalogo. Las reservas NO
  // se cobran por aqui (solo desde Caja) ni las mensualidades (endpoint de
  // academia, que las ata al alumno).
  cobrarManual: (datos: CobrarManualInput) =>
    request<PagoDetalle>('/payments/manual', { method: 'POST', body: JSON.stringify(datos) }),

  saldoReserva: (reservaId: string) => request<SaldoReservaDTO>(`/payments/reservas/${reservaId}/saldo`),

  cobrarAbonoReserva: (reservaId: string, datos: CobrarAbonoInput) =>
    request<PagoDetalle>(`/payments/reservas/${reservaId}/abono`, { method: 'POST', body: JSON.stringify(datos) }),

  reembolsarReserva: (reservaId: string, datos: ReembolsarReservaInput) =>
    request<ReservaDTO>(`/payments/reservas/${reservaId}/reembolso`, { method: 'POST', body: JSON.stringify(datos) }),

  listarArbitros: (activo?: boolean) =>
    request<ArbitroDTO[]>(`/arbitros${activo !== undefined ? `?activo=${activo}` : ''}`),

  crearArbitro: (datos: { nombre: string; telefono: string; email?: string }) =>
    request<ArbitroDTO>('/arbitros', { method: 'POST', body: JSON.stringify(datos) }),

  actualizarArbitro: (id: string, datos: { nombre?: string; telefono?: string; activo?: boolean }) =>
    request<ArbitroDTO>(`/arbitros/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),

  // /admin/usuarios (ADMIN-only, el backend rechaza el resto con 403).
  listarUsuarios: () => request<UsuarioDTO[]>('/usuarios'),

  crearUsuario: (datos: { nombre: string; email: string; rol: RolUsuario }) =>
    request<CrearUsuarioRespuesta>('/usuarios', { method: 'POST', body: JSON.stringify(datos) }),

  actualizarUsuario: (id: string, datos: { activo?: boolean; rol?: RolUsuario; horarioAcceso?: HorarioAcceso | null }) =>
    request<UsuarioDTO>(`/usuarios/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),

  listarActividad: (filtros?: { usuarioId?: string; limit?: number }) => {
    const params = new URLSearchParams();
    if (filtros?.usuarioId) params.set('usuarioId', filtros.usuarioId);
    if (filtros?.limit) params.set('limit', String(filtros.limit));
    const qs = params.toString();
    return request<RegistroActividadDTO[]>(`/usuarios/actividad${qs ? `?${qs}` : ''}`);
  },

  listarConceptosPago: (activo?: boolean) =>
    request<ConceptoPagoDTO[]>(`/conceptos-pago${activo !== undefined ? `?activo=${activo}` : ''}`),

  crearConceptoPago: (datos: { nombre: string; montoQ?: number }) =>
    request<ConceptoPagoDTO>('/conceptos-pago', { method: 'POST', body: JSON.stringify(datos) }),

  actualizarConceptoPago: (id: string, datos: { nombre?: string; codigo?: string; montoQ?: number | null; activo?: boolean }) =>
    request<ConceptoPagoDTO>(`/conceptos-pago/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),

  listarItemsEquipo: (activo?: boolean) =>
    request<ItemEquipoDTO[]>(`/items-equipo${activo !== undefined ? `?activo=${activo}` : ''}`),

  crearItemEquipo: (datos: CrearItemEquipoInput) =>
    request<ItemEquipoDTO>('/items-equipo', { method: 'POST', body: JSON.stringify(datos) }),

  actualizarItemEquipo: (id: string, datos: ActualizarItemEquipoInput) =>
    request<ItemEquipoDTO>(`/items-equipo/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),

  crearMovimientoInventario: (datos: CrearMovimientoInventarioInput) =>
    request<MovimientoInventarioDTO>('/movimientos-inventario', { method: 'POST', body: JSON.stringify(datos) }),

  listarMovimientosInventario: (filtros: { tipoItem?: string; itemId?: string; desde?: string; hasta?: string } = {}) => {
    const params = new URLSearchParams();
    if (filtros.tipoItem) params.set('tipoItem', filtros.tipoItem);
    if (filtros.itemId) params.set('itemId', filtros.itemId);
    if (filtros.desde) params.set('desde', filtros.desde);
    if (filtros.hasta) params.set('hasta', filtros.hasta);
    return request<MovimientoInventarioDTO[]>(`/movimientos-inventario?${params.toString()}`);
  },

  // ---- Torneos (Fase 3) ----

  listarTorneos: () => request<TorneoDTO[]>('/torneos'),

  obtenerTorneo: (id: string) =>
    request<TorneoDTO & { equipos: EquipoDTO[]; partidos: PartidoDTO[]; tabla: PosicionDTO[] }>(`/torneos/${id}`),

  listarEquiposDeTorneo: (id: string) => request<EquipoDTO[]>(`/torneos/${id}/equipos`),

  crearTorneo: (datos: {
    nombre: string;
    descripcion?: string;
    formato: FormatoTorneo;
    categoria?: string;
    maxEquipos?: number;
    cuotaInscripcionQ?: number;
    tarifaArbitroQ?: number;
    fechaLimiteInscripcion?: string;
  }) => {
    // Omite campos opcionales vacios ('' / undefined) para no romper la validacion
    // @IsDateString() del backend con strings vacios.
    const body = Object.fromEntries(Object.entries(datos).filter(([, v]) => v !== '' && v != null));
    return request<TorneoDTO>('/torneos', { method: 'POST', body: JSON.stringify(body) });
  },

  inscribirEquipo: (torneoId: string, datos: { nombre: string; representanteNombre: string; representanteTelefono: string; porteroNombre?: string; jugadores?: string[] }) =>
    request<{ equipo: EquipoDTO; redirectUrl: string | null; paymentId: string | null }>(`/torneos/${torneoId}/equipos`, {
      method: 'POST',
      body: JSON.stringify(datos),
    }),

  cancelarEquipo: (equipoId: string, datos: { metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA; nota?: string }) =>
    request<EquipoDTO>(`/torneos/equipos/${equipoId}/cancelar`, { method: 'PATCH', body: JSON.stringify(datos) }),

  generarFixture: (torneoId: string) => request<PartidoDTO[]>(`/torneos/${torneoId}/fixture`, { method: 'POST' }),

  capturarResultado: (
    torneoId: string,
    datos: {
      partidoId: string;
      golesLocal?: number;
      golesVisitante?: number;
      penalesGanadorId?: string;
      golesLocalDetalle?: { jugador: string; goles: number }[];
      golesVisitanteDetalle?: { jugador: string; goles: number }[];
    },
  ) => request<{ partido: PartidoDTO; bracket: BracketResultado }>(`/torneos/${torneoId}/resultados`, { method: 'PATCH', body: JSON.stringify(datos) }),

  cambiarEstadoTorneo: (torneoId: string, estado: EstadoTorneo) =>
    request<TorneoDTO>(`/torneos/${torneoId}/estado`, { method: 'PATCH', body: JSON.stringify({ estado }) }),

  obtenerGoleadores: (torneoId: string) => request<GoleadorDTO[]>(`/torneos/${torneoId}/goleadores`),

  obtenerPorteros: (torneoId: string) => request<PorteroDTO[]>(`/torneos/${torneoId}/porteros`),

  obtenerEstadoCuentaTorneos: (filtros: { torneoId?: string; equipoId?: string } = {}) => {
    const params = new URLSearchParams();
    if (filtros.torneoId) params.set('torneoId', filtros.torneoId);
    if (filtros.equipoId) params.set('equipoId', filtros.equipoId);
    return request<EstadoCuentaEquipoDTO[]>(`/torneos/estado-cuenta?${params.toString()}`);
  },

  // ---- Jugadores, reportes de partido, apelaciones (Fase 8) ----

  registrarJugador: (equipoId: string, datos: CrearJugadorInput) =>
    request<JugadorDTO>(`/torneos/equipos/${equipoId}/jugadores`, { method: 'POST', body: JSON.stringify(datos) }),

  listarJugadores: (equipoId: string) => request<JugadorDTO[]>(`/torneos/equipos/${equipoId}/jugadores`),

  /** Sube un archivo a Vercel Blob (foto de reporte o documento de jugador). No usa `request`: el body es FormData. */
  async subirArchivoTorneo(file: File): Promise<{ url: string }> {
    const formData = new FormData();
    formData.append('file', file);
    let token = obtenerToken();
    let respuesta = await fetch('/api/torneos/uploads', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    if (respuesta.status === 401) {
      token = await refrescarAccessToken();
      if (token) {
        respuesta = await fetch('/api/torneos/uploads', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
      } else {
        borrarToken();
      }
    }
    if (!respuesta.ok) throw new ApiError(respuesta.status, 'No se pudo subir el archivo.');
    return respuesta.json();
  },

  crearReportePartido: (datos: CrearReportePartidoInput) =>
    request<ReportePartidoDTO>('/torneos/reportes-partido', { method: 'POST', body: JSON.stringify(datos) }),

  listarReportesPartido: (torneoId: string, horaInicio?: string) =>
    request<(ReportePartidoDTO & { jornada: number; fechaJuego: string | null; horaInicio: string | null; equipoNombre: string; arbitroNombre: string })[]>(
      `/torneos/${torneoId}/reportes-partido${horaInicio ? `?horaInicio=${horaInicio}` : ''}`,
    ),

  presentarApelacion: (datos: CrearApelacionInput) =>
    request<ApelacionDTO>('/torneos/apelaciones', { method: 'POST', body: JSON.stringify(datos) }),

  resolverApelacion: (id: string, estado: EstadoApelacion.APROBADA | EstadoApelacion.RECHAZADA) =>
    request<ApelacionDTO>(`/torneos/apelaciones/${id}/resolver`, { method: 'PATCH', body: JSON.stringify({ estado }) }),

  listarApelaciones: (equipoId: string) => request<ApelacionDTO[]>(`/torneos/equipos/${equipoId}/apelaciones`),

  // ---- Academia (Fase 4) ----

  listarAlumnos: (filtros: { categoria?: string; activo?: boolean } = {}) => {
    const params = new URLSearchParams();
    if (filtros.categoria) params.set('categoria', filtros.categoria);
    if (filtros.activo !== undefined) params.set('activo', String(filtros.activo));
    return request<AlumnoDTO[]>(`/academia/alumnos?${params.toString()}`);
  },

  crearAlumno: (datos: {
    nombres: string;
    apellidos: string;
    fechaNacimiento: string;
    categoria?: string;
    encargadoNombre: string;
    encargadoTelefono: string;
    encargadoParentesco: string;
    contactoEmergenciaNombre: string;
    contactoEmergenciaTelefono: string;
    personasAutorizadasRecoger?: PersonaAutorizadaDTO[];
    tieneCondicionSalud?: boolean;
    condicionSaludDetalle?: string;
    medicamentosPlanApoyo?: string;
    autorizaFotos?: boolean | null;
    autorizaParticipacion: boolean;
    tipoSangre?: string;
    contactoAgregadoWhatsapp?: boolean;
  }) => {
    const body = Object.fromEntries(Object.entries(datos).filter(([, v]) => v !== '' && v != null));
    return request<AlumnoDTO>('/academia/alumnos', { method: 'POST', body: JSON.stringify(body) });
  },

  desactivarAlumno: (id: string) => request<AlumnoDTO>(`/academia/alumnos/${id}/desactivar`, { method: 'PATCH' }),

  actualizarAlumno: (
    id: string,
    datos: {
      nombres?: string;
      apellidos?: string;
      fechaNacimiento?: string;
      categoria?: string;
      encargadoNombre?: string;
      encargadoTelefono?: string;
      encargadoParentesco?: string;
      contactoEmergenciaNombre?: string;
      contactoEmergenciaTelefono?: string;
      personasAutorizadasRecoger?: PersonaAutorizadaDTO[];
      tieneCondicionSalud?: boolean;
      condicionSaludDetalle?: string;
      medicamentosPlanApoyo?: string;
      autorizaFotos?: boolean | null;
      autorizaParticipacion?: boolean;
      tipoSangre?: string;
      contactoAgregadoWhatsapp?: boolean;
    },
  ) => {
    const body = Object.fromEntries(Object.entries(datos).filter(([, v]) => v !== '' && v != null));
    return request<AlumnoDTO>(`/academia/alumnos/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
  },

  listarMensualidadesDelMes: (mes: number, anio: number) =>
    request<AcademiaMensualidadDTO[]>(`/academia/mensualidades?mes=${mes}&anio=${anio}`),

  cobrarMensualidadEnSede: (
    id: string,
    datos: { metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA | GatewayPago.TRANSFERENCIA; codigoAutorizacion?: string },
  ) => request<PagoDetalle>(`/academia/mensualidades/${id}/cobrar-sede`, { method: 'POST', body: JSON.stringify(datos) }),

  marcarAsistencia: (datos: { alumnoId: string; fecha: string; presente: boolean }) =>
    request<AsistenciaDTO>('/asistencia', { method: 'POST', body: JSON.stringify(datos) }),

  listarAsistenciaPorFecha: (fecha: string) =>
    request<(AsistenciaDTO & { alumno: AlumnoDTO })[]>(`/asistencia?fecha=${fecha}`),

  // ---- Reportes (Fase 5) ----

  reporteIngresos: (desde: string, hasta: string) =>
    request<ReporteIngresosDTO>(`/reportes/ingresos?desde=${desde}&hasta=${hasta}`),

  reporteOcupacion: (desde: string, hasta: string) =>
    request<ReporteOcupacionDTO>(`/reportes/ocupacion?desde=${desde}&hasta=${hasta}`),

  reporteMorosidad: (diasVencimiento = 7) =>
    request<ReporteMorosidadDTO>(`/reportes/morosidad?diasVencimiento=${diasVencimiento}`),

  reporteCierre: (desde: string, hasta: string) =>
    request<ReporteCierreDTO>(`/reportes/cierre?desde=${desde}&hasta=${hasta}`),

  cambiarPassword: (passwordActual: string, passwordNuevo: string) =>
    request('/auth/password', { method: 'PATCH', body: JSON.stringify({ passwordActual, passwordNuevo }) }),

  /**
   * Los endpoints de exportacion devuelven un archivo binario, no JSON,
   * asi que no pueden pasar por `request()` (que siempre espera JSON) —
   * se maneja aparte, con fetch directo, para poder disparar la descarga
   * en el navegador.
   */
  async obtenerExportacion(path: string): Promise<Blob> {
    let token = obtenerToken();
    let respuesta = await fetch(`/api${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (respuesta.status === 401) {
      token = await refrescarAccessToken();
      if (token) {
        respuesta = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${token}` } });
      } else {
        borrarToken();
      }
    }
    if (!respuesta.ok) throw new ApiError(respuesta.status, 'No se pudo generar el archivo.');

    return respuesta.blob();
  },

  async descargarExportacion(path: string, nombreSugerido: string) {
    const blob = await this.obtenerExportacion(path);
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreSugerido;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },
};

export { ApiError };
