// =============================================================================
// Tipos y contratos compartidos entre apps/api y apps/web.
// Cualquier cambio en la forma de los datos que viaja entre el backend y el
// panel admin debe reflejarse aqui primero.
// =============================================================================

// ---------- Enums de negocio (deben coincidir con prisma/schema.prisma) ----------

export enum TipoCancha {
  FUTBOL_5 = 'FUTBOL_5',
  FUTBOL_7 = 'FUTBOL_7',
}

export enum EstadoReserva {
  PENDIENTE_PAGO = 'PENDIENTE_PAGO', // eligio pagar en linea, esperando webhook/confirmacion
  PENDIENTE_SEDE = 'PENDIENTE_SEDE', // eligio pagar en sede, esperando 30 min
  CONFIRMADA = 'CONFIRMADA',
  LIBERADA = 'LIBERADA', // timeout sin pago, horario liberado
  CANCELADA = 'CANCELADA', // cancelada por el cliente o el admin
}

export enum FormaPago {
  ANTICIPADO_EN_LINEA = 'ANTICIPADO_EN_LINEA',
  EN_SEDE = 'EN_SEDE',
}

// NORMAL = reserva pagada de un cliente. ESPECIAL/ACADEMIA = bloqueo de
// horario pre-arreglado (sin cobro), creado por staff en /admin/caja.
export enum TipoReserva {
  NORMAL = 'NORMAL',
  ESPECIAL = 'ESPECIAL',
  ACADEMIA = 'ACADEMIA',
}

export enum RolUsuario {
  ADMIN = 'ADMIN',
  RECEPCION = 'RECEPCION',
  ENTRENADOR = 'ENTRENADOR',
}

export enum EstadoPago {
  PENDIENTE = 'PENDIENTE',
  COMPLETADO = 'COMPLETADO',
  FALLIDO = 'FALLIDO',
  CANCELADO = 'CANCELADO',
}

export enum GatewayPago {
  BAC = 'BAC',
  NEONET = 'NEONET',
  EFECTIVO = 'EFECTIVO',
  // Cobro con POS fisico en sede (no pasa por un gateway de redireccion).
  TARJETA = 'TARJETA',
  TRANSFERENCIA = 'TRANSFERENCIA',
  // Gateway de desarrollo explicito: siempre genera la redireccion simulada.
  SIMULADO = 'SIMULADO',
}

export enum TipoPagoReferencia {
  RESERVA = 'RESERVA',
  EQUIPO = 'EQUIPO',
  MENSUALIDAD = 'MENSUALIDAD',
  VENTA = 'VENTA',
  ARBITRO = 'ARBITRO',
  MANUAL = 'MANUAL',
}

export enum MotivoCancelacion {
  CLIMA = 'CLIMA',
  OTRO = 'OTRO',
}

export enum ProductoCategoria {
  TIENDA = 'TIENDA',
  ACADEMIA = 'ACADEMIA',
}

export enum EstadoVenta {
  COMPLETADA = 'COMPLETADA',
  ANULADA = 'ANULADA',
}

export enum GastoCategoria {
  MANTENIMIENTO = 'MANTENIMIENTO',
  SUMINISTROS = 'SUMINISTROS',
  SERVICIOS = 'SERVICIOS',
  NOMINA = 'NOMINA',
  OTROS = 'OTROS',
}

export enum TallaGuante {
  GRANDE = 'GRANDE',
  MEDIANO = 'MEDIANO',
  PEQUENO = 'PEQUENO',
}

export enum TallaBalon {
  T3 = 'T3',
  T4 = 'T4',
  T5 = 'T5',
}

export enum FormatoTorneo {
  LIGA = 'LIGA',
  ELIMINACION_DIRECTA = 'ELIMINACION_DIRECTA',
  RELAMPAGO = 'RELAMPAGO',
}

export enum EstadoApelacion {
  PENDIENTE = 'PENDIENTE',
  APROBADA = 'APROBADA',
  RECHAZADA = 'RECHAZADA',
}

export enum EstadoTorneo {
  PROXIMO = 'PROXIMO',
  INSCRIPCIONES_ABIERTAS = 'INSCRIPCIONES_ABIERTAS',
  EN_CURSO = 'EN_CURSO',
  FINALIZADO = 'FINALIZADO',
  CANCELADO = 'CANCELADO',
}

// ---------- Bot: estados de la maquina de conversacion (ver Diagrama 3) ----------

export enum BotEstado {
  INICIO = 'INICIO',
  MENU_CANCHA = 'MENU_CANCHA',
  MENU_HORARIO = 'MENU_HORARIO',
  CONFIRMA_PRECIO = 'CONFIRMA_PRECIO',
  PEDIR_CONTACTO = 'PEDIR_CONTACTO',
  ESPERA_PAGO = 'ESPERA_PAGO',
  RESERVA_PENDIENTE = 'RESERVA_PENDIENTE',
  RESERVA_CONFIRMADA = 'RESERVA_CONFIRMADA',
  RESERVA_LIBERADA = 'RESERVA_LIBERADA',
  CANCELADA = 'CANCELADA',
}

// ---------- Chat: mensajes y sesion del chatbot web (transport Socket.IO) ----------

/** Tipo de mensaje saliente que puede producir la maquina de estados. */
export type MensajeSaliente =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'lista'; texto: string; opciones: { id: string; titulo: string }[] }
  | { tipo: 'botones'; texto: string; opciones: { id: string; titulo: string }[] }
  | { tipo: 'pago'; texto: string; gateway: GatewayPago; reservaId: string; montoQ: number }
  | { tipo: 'pedir_contacto'; texto: string };

/** Sesion de chat persistida en Redis bajo la llave `session:{sessionId}`. */
export interface SesionChat {
  sessionId: string;
  nombre?: string;
  telefono?: string;
  estado: BotEstado;
  canchaId?: string;
  canchaNombre?: string;
  fecha?: string; // YYYY-MM-DD
  horaInicio?: string; // HH:mm
  formaPago?: FormaPago;
  reservaId?: string;
  aceptaTerminos?: boolean;
  actualizadoEn: string; // ISO timestamp
}

// ---------- DTOs / formas de datos que cruzan la red ----------

export interface CanchaDTO {
  id: string;
  nombre: string;
  tipo: TipoCancha;
  precioAnticipadoQ: number;
  precioSedeQ: number;
  activa: boolean;
}

export interface BloqueHorario {
  horaInicio: string; // "18:00"
  horaFin: string; // "19:00"
  disponible: boolean;
  categoriaAcademia?: string; // ej. "Academia U-7"; solo si el bloqueo es tipo ACADEMIA
  contactoWhatsapp?: boolean; // finde 1pm-4pm: no reservable online, redirige a WhatsApp
}

export interface DisponibilidadResponse {
  canchaId: string;
  fecha: string; // "2026-07-20"
  bloques: BloqueHorario[];
}

export interface ClienteDTO {
  id: string;
  nombre: string;
  telefono: string;
  email?: string | null;
  dpi?: string | null;
  activo: boolean;
  creadoEn: string;
}

/** Caja: resultado de buscar un cliente por telefono + su estado VIP. */
export interface EstadoClienteValoradoDTO {
  cliente: ClienteDTO;
  esValorado: boolean;
  totalReservas: number;
  siguienteEsGratis: boolean;
}

/** /admin/clientes: fila de la lista, con el estado VIP ya calculado en lote. */
export interface ClienteListadoDTO extends ClienteDTO {
  esValorado: boolean;
  totalReservas: number;
  siguienteEsGratis: boolean;
}

export interface ActualizarClienteInput {
  nombre?: string;
  telefono?: string;
  email?: string;
  dpi?: string;
}

export interface ReservaDTO {
  id: string;
  canchaId: string;
  cancha?: CanchaDTO;
  clienteId: string;
  cliente?: ClienteDTO;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  estado: EstadoReserva;
  tipo: TipoReserva;
  formaPago: FormaPago;
  precioTotalQ: number;
  creadoEn: string;
  expiraEn?: string | null;
  motivoCancelacion?: MotivoCancelacion | null;
  /** Suma de pagos COMPLETADOS de la reserva (abonos incluidos). */
  pagadoQ?: number;
  /** precioTotalQ - pagadoQ. > 0 = queda saldo por cobrar en caja. */
  saldoQ?: number;
}

export interface CrearReservaInput {
  canchaId: string;
  clienteTelefono: string;
  clienteNombre: string;
  fecha: string;
  horaInicio: string;
  formaPago: FormaPago;
  aceptaTerminos?: boolean;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  usuario: {
    id: string;
    nombre: string;
    rol: RolUsuario;
  };
}

export interface ApiErrorResponse {
  statusCode: number;
  message: string | string[];
  error?: string;
}

// ---------- Usuarios (gestion admin-only) ----------

export interface ReglaHorarioDia {
  desdeMin: number;
  hastaMin: number;
}

/** Clave = dia de semana ("0"=domingo.."6"=sabado); dia ausente = sin restriccion. */
export type HorarioAcceso = Record<string, ReglaHorarioDia>;

export interface UsuarioDTO {
  id: string;
  nombre: string;
  email: string;
  rol: RolUsuario;
  activo: boolean;
  ultimoLoginEn?: string | null;
  horarioAcceso?: HorarioAcceso | null;
  creadoEn: string;
}

export interface CrearUsuarioRespuesta {
  usuario: UsuarioDTO;
  passwordTemporal: string;
}

export interface RegistroActividadDTO {
  id: string;
  usuarioId: string | null;
  usuario?: { nombre: string } | null;
  metodo: string;
  ruta: string;
  exitoso: boolean;
  detalle?: string | null;
  creadoEn: string;
}

// ---------- Reportes (Fase 5) ----------

export interface ReporteIngresosDTO {
  desde: string;
  hasta: string;
  totalQ: number;
  cantidadPagos: number;
  porDia: { fecha: string; totalQ: number }[];
  porModulo: { tipoReferencia: string; etiqueta: string; totalQ: number; cantidad: number }[];
}

export interface ReporteOcupacionDTO {
  desde: string;
  hasta: string;
  porCancha: {
    canchaId: string;
    canchaNombre: string;
    bloquesOcupados: number;
    bloquesTotales: number;
    porcentajeOcupacion: number;
  }[];
}

export interface ReporteMorosidadDTO {
  diasVencimiento: number;
  totalQ: number;
  cantidad: number;
  detalle: {
    pagoId: string;
    tipoReferencia: string;
    etiqueta: string;
    montoQ: number;
    diasVencido: number;
    descripcion: string;
  }[];
}

// ---------- Torneos (Fase 3) ----------

export interface TorneoDTO {
  id: string;
  nombre: string;
  descripcion?: string | null;
  formato: FormatoTorneo;
  categoria?: string | null;
  maxEquipos: number;
  cuotaInscripcionQ: number;
  tarifaArbitroQ: number;
  fechaInicio?: string | null;
  fechaLimiteInscripcion?: string | null;
  estado: EstadoTorneo;
  equiposInscritos: number;
  creadoEn: string;
}

export interface EquipoDTO {
  id: string;
  torneoId: string;
  nombre: string;
  representanteNombre: string;
  representanteTelefono: string;
  porteroNombre?: string | null;
  cancelado: boolean;
  cuotaPagada: boolean;
  creadoEn: string;
}

export interface EstadoCuentaEquipoDTO {
  equipoId: string;
  equipoNombre: string;
  torneoId: string;
  torneoNombre: string;
  montoQ: number;
  estado: string | null;
  creadoEn: string | null;
  confirmadoEn: string | null;
}

export interface GoleadorDTO {
  jugador: string;
  equipoNombre: string;
  goles: number;
}

export interface PorteroDTO {
  porteroNombre: string;
  equipoNombre: string;
  golesContra: number;
}

export interface PartidoDTO {
  id: string;
  jornada: number;
  ronda?: number | null;
  posicion?: number;
  localId?: string | null;
  visitanteId?: string | null;
  localNombre?: string | null;
  visitanteNombre?: string | null;
  golesLocal?: number | null;
  golesVisitante?: number | null;
  /** Ganador por penales de un partido de eliminacion directa empatado. */
  penalesGanadorId?: string | null;
  penalesGanadorNombre?: string | null;
  jugado: boolean;
  horaInicio?: string | null; // "HH:mm", para el filtro de impresion por franja horaria
}

export interface PosicionDTO {
  equipoId: string;
  nombre: string;
  jugados: number;
  ganados: number;
  empatados: number;
  perdidos: number;
  gf: number;
  gc: number;
  dif: number;
  puntos: number;
}

// ---------- Torneos: jugadores, reportes de partido, apelaciones (Fase 8) ----------

export interface JugadorDTO {
  id: string;
  equipoId: string;
  nombre: string;
  numero?: number | null;
  dpi: string;
  documentoIdUrl: string;
  esMenor: boolean;
  autorizacionMenorUrl?: string | null;
  creadoEn: string;
}

export interface CrearJugadorInput {
  nombre: string;
  numero?: number;
  dpi: string;
  documentoIdUrl: string;
  esMenor: boolean;
  autorizacionMenorUrl?: string;
}

export interface ReportePartidoDTO {
  id: string;
  partidoId: string;
  equipoId: string;
  arbitroId: string;
  faltas: number;
  tarjetasAmarillas: number;
  tarjetasRojas: number;
  expulsiones: number;
  fotoUrl: string;
  creadoEn: string;
}

export interface CrearReportePartidoInput {
  partidoId: string;
  equipoId: string;
  arbitroId: string;
  faltas: number;
  tarjetasAmarillas: number;
  tarjetasRojas: number;
  expulsiones: number;
  fotoUrl: string;
}

export interface ApelacionDTO {
  id: string;
  equipoId: string;
  partidoId?: string | null;
  motivo: string;
  estado: EstadoApelacion;
  creadoEn: string;
}

export interface CrearApelacionInput {
  equipoId: string;
  partidoId?: string;
  motivo: string;
}

/** Respuesta del endpoint generico de subida (Vercel Blob) usado por jugadores y reportes de partido. */
export interface SubirArchivoResponse {
  url: string;
}

// ---------- Academia (Fase 4) ----------

export interface PersonaAutorizadaDTO {
  nombre: string;
  parentesco: string;
}

export interface AlumnoDTO {
  id: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  categoria: string;
  encargadoNombre: string;
  encargadoTelefono: string;
  encargadoParentesco: string | null;
  contactoEmergenciaNombre: string | null;
  contactoEmergenciaTelefono: string | null;
  personasAutorizadasRecoger: PersonaAutorizadaDTO[];
  tieneCondicionSalud: boolean;
  condicionSaludDetalle: string | null;
  medicamentosPlanApoyo: string | null;
  autorizaFotos: boolean | null;
  autorizaParticipacion: boolean;
  tipoSangre: string | null;
  contactoAgregadoWhatsapp: boolean;
  activo: boolean;
  creadoEn: string;
}

export interface AcademiaMensualidadDTO {
  id: string;
  alumnoId: string;
  alumno?: { id: string; nombres: string; apellidos: string } | null;
  mes: number;
  anio: number;
  montoQ: number;
  avisoVencidoEnviado: boolean;
  creadoEn: string;
  pagada: boolean;
  /** Cuando se confirmo el pago, con que metodo y con que recibo (si ya se pago). */
  pagadaEn?: string | null;
  numeroRecibo?: string | null;
  metodoPago?: GatewayPago | null;
}

export interface AsistenciaDTO {
  id: string;
  alumnoId: string;
  fecha: string;
  presente: boolean;
  creadoEn: string;
}

// ---------- Caja: productos, ventas y gastos (Fase 6) ----------

export interface ProductoDTO {
  id: string;
  nombre: string;
  categoria: ProductoCategoria;
  precioQ: number;
  activo: boolean;
  stock: number;
  creadoEn: string;
}

export interface VentaItemDTO {
  id: string;
  productoId?: string | null;
  nombreSnapshot: string;
  cantidad: number;
  precioUnitarioQ: number;
  subtotalQ: number;
}

export interface VentaDTO {
  id: string;
  clienteId?: string | null;
  cliente?: ClienteDTO | null;
  estado: EstadoVenta;
  montoTotalQ: number;
  notas?: string | null;
  items: VentaItemDTO[];
  creadoEn: string;
  numeroRecibo?: string | null;
  gateway?: GatewayPago;
  codigoAutorizacion?: string | null;
}

export interface CrearVentaInput {
  clienteTelefono?: string;
  clienteNombre?: string;
  items: { productoId: string; cantidad: number }[];
  notas?: string;
  metodoPago?: GatewayPago.EFECTIVO | GatewayPago.TARJETA;
  codigoAutorizacion?: string;
}

export interface GastoDTO {
  id: string;
  categoria: GastoCategoria;
  montoQ: number;
  descripcion?: string | null;
  fecha: string;
  creadoEn: string;
}

export interface CrearGastoInput {
  categoria: GastoCategoria;
  montoQ: number;
  descripcion?: string;
  fecha: string;
}

export interface ResumenGastosDTO {
  desde: string;
  hasta: string;
  totalQ: number;
  porCategoria: { categoria: GastoCategoria; totalQ: number; cantidad: number }[];
}

export interface PedidoUniformeDTO {
  id: string;
  clienteId?: string | null;
  cliente?: { nombre: string; telefono: string } | null;
  nombreJugador: string;
  telefonoContacto?: string | null;
  numero?: number | null;
  tallaCamiseta: string;
  nombreEspalda?: string | null;
  tallaGuante?: TallaGuante | null;
  tallaBalon?: TallaBalon | null;
  recibidoDeMR: boolean;
  fechaRecibido?: string | null;
  faltaStock: boolean;
  entregadoPadre: boolean;
  fechaEntregado?: string | null;
  creadoEn: string;
}

export interface CrearPedidoUniformeInput {
  clienteId?: string;
  nombreJugador: string;
  telefonoContacto?: string;
  numero?: number;
  tallaCamiseta: string;
  nombreEspalda?: string;
  tallaGuante?: TallaGuante;
  tallaBalon?: TallaBalon;
}

/** Igual a CrearReservaInput, sin formaPago: el cobro en sede siempre es EN_SEDE. */
export interface CobrarSedeInput {
  canchaId: string;
  clienteTelefono: string;
  clienteNombre: string;
  fecha: string;
  horaInicio: string;
  /** Varios bloques consecutivos (2-3 horas de una vez). Omitido = un solo bloque. */
  horaFin?: string;
  metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA | GatewayPago.TRANSFERENCIA;
  codigoAutorizacion?: string;
  /** Caja aplica el beneficio de Cliente Valorado: cobra Q0 (6ta reserva gratis). */
  gratis?: boolean;
  /** Abono: cobra solo una parte del precio. Omitido = se cobra completo. */
  montoQ?: number;
}

export interface ReprogramarReservaInput {
  canchaId?: string;
  fecha?: string;
  horaInicio?: string;
}

/** Bloqueo puntual (un solo dia) de cancha: Reserva Especial o Academia. */
export interface CrearReservaBloqueoInput {
  canchaId: string;
  clienteTelefono: string;
  clienteNombre: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  tipo: TipoReserva.ESPECIAL | TipoReserva.ACADEMIA;
  formaPago: FormaPago;
}

/** Regla semanal recurrente de bloqueo (Especial o Academia). */
export interface CrearReservaRecurrenteInput {
  canchaId: string;
  clienteTelefono: string;
  clienteNombre: string;
  tipo: TipoReserva.ESPECIAL | TipoReserva.ACADEMIA;
  diaSemana: number; // 0=domingo .. 6=sabado
  horaInicio: string;
  horaFin: string;
  fechaInicio: string;
  fechaFin?: string;
}

// ---------- Cobros manuales en sede: arbitros y conceptos (Fase 7) ----------

export interface ArbitroDTO {
  id: string;
  nombre: string;
  telefono?: string | null;
  email?: string | null;
  activo: boolean;
  creadoEn: string;
}

export interface ConceptoPagoDTO {
  id: string;
  nombre: string;
  codigo?: string | null;
  /** Si esta seteado, el cobro usa este monto fijo (no el que mande el cliente). */
  montoQ?: number | null;
  activo: boolean;
  creadoEn: string;
}

/**
 * Cobro manual en sede desde /admin/pagos. Solo conceptos que NO son reservas
 * (las reservas se cobran unicamente desde Caja) ni mensualidades (esas usan
 * el endpoint propio de academia, que ya las ata al alumno).
 *
 * montoQ es opcional: se ignora (y el server calcula el monto real) cuando
 * tipo=ARBITRO + torneoId (tarifaArbitroQ * cantidadArbitros) o cuando el
 * ConceptoPago referenciado tiene montoQ fijo. Sigue siendo obligatorio para
 * un concepto sin monto fijo o un cobro de arbitro sin torneo asociado.
 */
export interface CobrarManualInput {
  tipo: TipoPagoReferencia.ARBITRO | TipoPagoReferencia.MANUAL;
  /** Id del Arbitro (tipo=ARBITRO) o del ConceptoPago (tipo=MANUAL). */
  referenciaId: string;
  montoQ?: number;
  /** tipo=ARBITRO: torneo cuya tarifaArbitroQ fija el precio por arbitro. */
  torneoId?: string;
  /** tipo=ARBITRO + torneoId: multiplica tarifaArbitroQ. */
  cantidadArbitros?: number;
  metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA | GatewayPago.TRANSFERENCIA;
  codigoAutorizacion?: string;
  nota?: string;
}

/** Abono (pago parcial) de una reserva ya creada, cobrado en caja. */
export interface CobrarAbonoInput {
  montoQ: number;
  metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA | GatewayPago.TRANSFERENCIA;
  codigoAutorizacion?: string;
}

/** Anular una venta y registrar su reembolso. */
export interface AnularVentaInput {
  metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA;
  montoQ?: number;
  nota?: string;
}

/** Reembolsar y cancelar una reserva ya pagada. */
export interface ReembolsarReservaInput {
  metodoPago: GatewayPago.EFECTIVO | GatewayPago.TARJETA;
  montoQ?: number;
  nota?: string;
  motivo?: MotivoCancelacion;
}

export interface SaldoReservaDTO {
  reservaId: string;
  precioTotalQ: number;
  pagadoQ: number;
  saldoQ: number;
}

/**
 * Cierre de caja por rango de fechas: el mismo reporte sirve para el cierre de
 * dia, de semana y de mes (solo cambia el rango).
 * OJO: los pagos de VENTA ya estan incluidos en `ingresos.totalQ`; el bloque
 * `ventas` es desglose informativo, no un sumando. netoQ = ingresos - gastos - reembolsos.
 */
export interface ReporteCierreDTO {
  desde: string;
  hasta: string;
  ingresos: {
    totalQ: number;
    cantidad: number;
    porCategoria: { tipoReferencia: string; etiqueta: string; totalQ: number; cantidad: number }[];
    porMetodo: { gateway: string; totalQ: number; cantidad: number }[];
  };
  gastos: {
    totalQ: number;
    porCategoria: { categoria: GastoCategoria; totalQ: number; cantidad: number }[];
  };
  ventas: {
    totalQ: number;
    cantidad: number;
    porProducto: { nombre: string; cantidad: number; totalQ: number }[];
  };
  reembolsos: {
    totalQ: number;
    cantidad: number;
  };
  netoQ: number;
}

// ---------- Inventario (sub-proyecto 3) ----------

export enum TipoItemInventario {
  PRODUCTO = 'PRODUCTO',
  EQUIPO = 'EQUIPO',
}

export enum TipoMovimientoInventario {
  VENTA = 'VENTA',
  ANULACION = 'ANULACION',
  RESTOCK = 'RESTOCK',
  AJUSTE = 'AJUSTE',
  PERDIDA = 'PERDIDA',
}

export interface ItemEquipoDTO {
  id: string;
  nombre: string;
  categoria?: string | null;
  stock: number;
  activo: boolean;
  creadoEn: string;
}

export interface MovimientoInventarioDTO {
  id: string;
  tipoItem: TipoItemInventario;
  itemId: string;
  tipoMovimiento: TipoMovimientoInventario;
  cantidad: number;
  motivo?: string | null;
  referenciaId?: string | null;
  registradoPorUsuarioId?: string | null;
  creadoEn: string;
}

export interface CrearItemEquipoInput {
  nombre: string;
  categoria?: string;
  stock?: number;
}

export interface ActualizarItemEquipoInput {
  nombre?: string;
  categoria?: string;
  activo?: boolean;
}

/** Movimiento manual de stock. VENTA/ANULACION los crea VentasService internamente. */
export interface CrearMovimientoInventarioInput {
  tipoItem: TipoItemInventario;
  itemId: string;
  tipoMovimiento: TipoMovimientoInventario.RESTOCK | TipoMovimientoInventario.AJUSTE | TipoMovimientoInventario.PERDIDA;
  cantidad: number;
  motivo?: string;
}
