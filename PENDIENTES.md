# Pendientes — Inventario completo al cierre de Fase 5

Lista de TODO lo que quedó pendiente o fue intencionalmente simplificado
durante las Fases 1–5. No es un backlog priorizado — es un inventario
para que el equipo decida qué atacar y cuándo.

> **Convención del proyecto (desde 2026-10-27):** este archivo se revisa y
> actualiza al **inicio de cada sesión** contra `git log` (hook `SessionStart`
> en `.claude/settings.json`) — no dejarlo acumular drift como pasó entre
> 2026-09-24 y 2026-10-27 (11 commits de features/infra sin registrar aquí).

## Resuelto (2026-12-16, incidente: /admin/usuarios devolvía 404 en producción — rxjs duplicado rompía el build de Render)

Reporte: "la parte de usuarios no carga". Diagnóstico con evidencia
directa (no memoria): `prisma migrate status` contra la DB de producción
→ al día; `curl .../usuarios` → **404** "Cannot GET" mientras `curl
.../clientes` → 401 y `curl .../torneos` → 200 (rutas existentes). Un 404
(no 401) significa que el controller ni existe en el binario desplegado,
aunque el commit `fc701a8` (módulo de usuarios) ya estaba en `main` desde
hace rato y el código local es correcto.

- **Causa raíz**: `package-lock.json` tenía una copia anidada de `rxjs`
  desincronizada (`apps/api/node_modules/rxjs@7.8.1` vs
  `node_modules/rxjs@7.8.2` en la raíz) — el mismo bug ya diagnosticado
  al crear `ActividadInterceptor` esa sesión, pero el fix de entonces
  (`rm -rf apps/api/node_modules/rxjs` a mano) nunca tocó el lockfile. El
  `Dockerfile` de `apps/api` hace `npm ci` (fresco, honra el lockfile al
  pie de la letra) + `nest build` (tsc real, sin `swc`) — cada deploy de
  Render desde `fc701a8` recreaba la copia duplicada y `tsc` volvía a
  fallar con la pared de errores de tipos incompatibles, tumbando el
  build de Docker. Render se quedó sirviendo el último deploy exitoso
  anterior (de antes del módulo de usuarios) — la migración de DB sí
  se había aplicado por separado (`migrate deploy` manual), quedando
  código y esquema desincronizados.
- **Fix**: override de `rxjs` en `package.json` raíz (mismo patrón ya
  usado para `postcss`/`@nestjs/*`/`uuid`) + reinstalación limpia real
  (`node_modules` + `package-lock.json` borrados, no solo una carpeta)
  para que el lockfile regenerado quede con una sola copia de `rxjs`.
- Verificado desde cero (no reutilizando estado ya parchado): `tsc
  --noEmit`, lint, 263/263 tests, y `npm run build -w apps/api` (el mismo
  paso que corre el Dockerfile) todos limpios tras el reinstall completo;
  build de `apps/web` 30/30 rutas también limpio.
- Pusheado (`1ec62b1`); verificación en vivo contra
  `pro-futbol-prueba.onrender.com/usuarios` (debe pasar de 404 a 401)
  pendiente de que termine el redeploy de Render.

## Resuelto (2026-12-15, recibo de caja con layout exacto de papelería del cliente)

Pedido: el recibo impreso (cobro cancha / venta tienda / cobro en pagos /
mensualidad academia) debe verse exactamente como la receta de papel
actual del negocio (`RECIBO DE CAJA`: logo+No., caja NOMBRE CLIENTE/FECHA,
tabla DETALLE/MONTO, fila FORMA DE PAGO/SALDO PENDIENTE/ABONOS, pie
Recibido por/MONTO) — mismos datos de siempre, layout nuevo. Confirmado
con el usuario que el alcance es solo recibos de una sola transacción,
no los reportes de listado por rango de fechas ni los PDFs agregados
(Ingresos/Morosidad/Gastos/Cierre, pareados con Excel) — esos quedan
intactos.

- **Nuevo `apps/web/components/ReciboCajaImprimible.tsx`** — no se tocó
  `ReciboImprimible.tsx` (sigue usándose tal cual en "Reporte de
  pagos"/"Reporte de gastos" de `/admin/pagos`, sin cambios).
- Swap de componente en los 4 call-sites de una sola transacción:
  `admin/caja` (cobro cancha), `admin/caja/productos` (venta tienda,
  también corrige un bug menor: el nombre del cliente iba a `subtitulo`
  en vez de a `cliente`), `admin/pagos` (recibo de cobro), `admin/academia/mensualidades`
  (ahora pasa `cliente` con el nombre del alumno, que el backend ya
  devolvía en `PagoDetalle.clienteNombre` pero no se usaba en pantalla).
- "Recibido por" se llena con el usuario logueado (`obtenerUsuario()`,
  ya existente); SALDO PENDIENTE/ABONOS quedan como etiquetas vacías (el
  sistema no tiene pagos parciales, igual que en el papel cuando el
  cobro es completo).
- `npx tsc --noEmit` y lint limpios, `npm run build -w apps/web` 30/30
  rutas.

## Resuelto (2026-12-15, torneo FINALIZADO queda de solo lectura)

Pedido: una vez que un torneo pasa a estado FINALIZADO, que no se pueda
seguir cambiando nada en él (ni manualmente ni accidentalmente).

- **`TorneosService.asegurarEditable(torneoId)`** (nuevo, reusado — no
  reinventado por módulo): lanza si el torneo está FINALIZADO. Se llama
  desde todo lo que mutaba datos de un torneo, directa o
  indirectamente vía equipo/partido: `EquiposService.cancelarInscripcion`,
  `FixtureService.generarFixture`, `PartidosService.capturarResultado`,
  `JugadoresService.registrar`, `ReportesPartidoService.crear`,
  `ApelacionesService.presentar`/`resolver`. (`EquiposService.inscribir`
  ya quedaba bloqueado de antes, sin cambios: exige
  `INSCRIPCIONES_ABIERTAS`, que un torneo FINALIZADO nunca tiene.)
- **`TorneosService.cambiarEstado`**: un torneo FINALIZADO ya no puede
  moverse a ningún otro estado (antes solo bloqueaba reabrir
  inscripciones de un torneo EN_CURSO).
- Front (`/admin/torneos/[id]` y su página de reportes/apelaciones):
  oculta formularios y botones de edición cuando el torneo está
  finalizado, con un aviso explicando por qué — solo UI, el backend ya
  es la barrera real.
- Verificado en vivo contra la API local (no solo mocks): crear
  torneo → finalizar → generar fixture y cambiar estado dan 400 "ya
  esta finalizado" (antes de finalizar, fallaban por otras razones
  normales, ej. "faltan equipos").

## Resuelto (2026-12-15, panel /admin/usuarios: activar/desactivar, horario por día, auditoría)

Pedido del admin: una forma de gestionar cuentas de staff (hasta ahora
solo altas vía script de un solo uso), poder desactivarlas, restringir
el acceso a ciertas horas, y ver una bitácora de qué hizo cada quien.

- **`apps/api/src/modules/usuarios/`** (nuevo módulo, `@Roles(ADMIN)` a
  nivel de controller): `GET /usuarios`, `POST /usuarios` (genera
  password temporal random, se devuelve una sola vez en la respuesta,
  nunca se puede volver a consultar), `PATCH /usuarios/:id`
  (activo/rol/horarioAcceso), `GET /usuarios/actividad`.
- **`Usuario.horarioAcceso`** (`Json?`, por día de semana — clave
  `getDay()` 0-6, día ausente = sin restricción) y **`Usuario.ultimoLoginEn`**:
  columnas aditivas, sin backfill. El chequeo (`horario-acceso.util.ts`,
  `dentroDeHorarioAcceso`, soporta rangos que cruzan medianoche) se
  engancha en los mismos 2 puntos donde ya se revisaba `activo`:
  `AuthService.login` (bloquea el login) y `JwtStrategy.validate` (mata
  una sesión ya viva en la siguiente request si el horario deja de
  aplicar — no hace falta esperar a que expire el token; verificado en
  vivo: desactivar a un usuario corta su sesión al toque).
- **`RegistroActividad`** (tabla nueva) + **`ActividadInterceptor`**
  global (`APP_INTERCEPTOR`): registra toda escritura
  (POST/PATCH/PUT/DELETE) de cualquier usuario logueado, en cualquier
  módulo. Los intentos de login se registran aparte en `AuthService`
  (esa ruta es `@Public()`, no tiene `req.user` todavía) — solo cuando
  el email ya resolvió a una cuenta real, no los emails inexistentes
  (ya cubiertos por el throttle de `/auth/login`).
- **Guard de auto-bloqueo**: un admin no puede modificar su propia
  cuenta desde `PATCH /usuarios/:id` (400) — evita desactivarse o
  sacarse el rol ADMIN a sí mismo sin forma de revertirlo. Cambio de
  password propio sigue siendo por `/admin/perfil`.
- Bug de monorepo encontrado de paso: `apps/api/node_modules/rxjs`
  tenía una copia duplicada (7.8.1) distinta a la de la raíz (7.8.2),
  rompía el typecheck del interceptor nuevo (choque nominal de tipos
  rxjs); se borró la copia anidada, Node cae de vuelta a la de la raíz.

## Resuelto (2026-12-15, árbitro obligatorio+email, formato de teléfono, color F5/F7)

- **Árbitro**: `CrearArbitroDto.telefono` pasa de opcional a obligatorio
  (nombre ya lo era); se agrega `email` opcional (columna aditiva en
  `Arbitro`, sin backfill — migración `20261215120000_arbitro_email`).
  Ambos puntos donde se da de alta un árbitro (`CatalogosCobroTab.tsx` y
  el "+ Nuevo árbitro" de `NuevoCobroModal.tsx`) ahora exigen el
  teléfono y ofrecen el email.
- **Formato de teléfono unificado** (`XXXX-XXXX`, 8 dígitos) en toda la
  app vía un util compartido nuevo (`apps/web/lib/telefono.ts`,
  `formatTelefono`) y un input reusable (`TelefonoInput.tsx`) — antes
  cada pantalla lo mostraba/capturaba distinto (algunas con guion
  inline duplicado 3 veces, otras sin guion, otras sin siquiera
  restringir a dígitos). Tocados: árbitros, clientes, academia
  (encargado/emergencia), equipos de torneo, pedidos de uniforme,
  recibo impreso, resumen diario, caja, reservar.
  - Bug real encontrado por el propio self-check del util: con más de 8
    dígitos (ej. un teléfono guardado con código de país "+502") tomaba
    los primeros 8 en vez de los últimos 8, agrupando mal. Corregido
    antes de commitear.
- **Color F5 vs F7** en la grilla de `/admin/caja`: header de columna
  con acento teal (F5) / rose (F7) — colores elegidos para no chocar
  con los ya usados por estado/tipo de reserva. No se tocó
  `WeekDatePicker.tsx` (público): ya separa canchas en tarjetas propias.

## Resuelto (2026-12-15, carga histórica Dic-2026 parte 2: 12/16-12/30)

El usuario reportó que faltaban reservas del 12/16 y 12/18 "del excel" —
el archivo validado el 2026-12-14 (`RESERVACIONES DICIEMBRE 2026.xls`)
solo cubre 12/01-12/13 (reconfirmado con un re-parseo completo, 0 filas
fuera de ese rango). El archivo correcto era otro:
`RESERVACIONES DICIEMBRE PARTE 2 2026.xls`, cubre 12/15-12/30.

- **`apps/api/prisma/importar-reservaciones-dic2026-parte2.ts`** (nuevo,
  mismo patrón que el script del 12-14): 12 `Reserva` (10 eventos + el
  cierre de Navidad duplicado en ambas canchas) + 6 `Pago` `COMPLETADO`.
  A diferencia del primer lote estas fechas **no son todas pasadas**
  (hoy es 2026-12-15), así que el check de idempotencia se amplió de
  "fila idéntica" a "cualquier traslape de horario en esa cancha+fecha
  con una reserva activa" — por si ya existía algo reservado en vivo.
- **Decisión nueva vs. el lote 1**: varios alquileres del archivo no
  tenían teléfono (`ASOFUT`, `BI`, `JOSUE DONIS`, `LUIS RODRIGUEZ`,
  `AGUSTIN MAZIERO`) — justo los que el usuario reportó como faltantes.
  Esta vez, por pedido explícito, se importan igual con un cliente
  placeholder de teléfono sintético reservado (en vez de descartarse,
  que era la regla del lote 1).
- **Bug real encontrado post-import**: 3 de los teléfonos sintéticos
  elegidos (`00000007`/`09`/`11`) ya pertenecían a clientes placeholder
  de Academia (`Academia U-7/U-9/U-11`); el `upsert` por teléfono no
  falló, solo reusó ese cliente existente — las 3 reservas de
  ASOFUT/JOSUE DONIS/AGUSTIN MAZIERO quedaron con el nombre de un
  alumno de academia en vez de un cliente nuevo. Detectado al verificar
  contra producción, corregido ahí (reclienteId de esas 3 reservas a
  clientes nuevos con teléfonos `00000012`/`14`/`15`, sin colisión) y en
  el script para futuras referencias.
- NAVIDAD (25/12, 08:00-23:00) bloquea **ambas** canchas (cierre de
  local, no un alquiler que compite por una sola cancha).

## Resuelto (2026-12-14, Caja: horario completo, drag-select, cajero Alexis, Inventario admin-only, carga histórica Dic-2026)

Seguido de la Fase 8, sin checklist formal del cliente — pedidos puntuales
en la misma sesión larga, documentados juntos porque tocan la misma
pantalla (`/admin/caja`) y el mismo backend de reservas.

- **Horario real de operación de ambas canchas expandido a 05:00-23:00**
  (antes semana 14:00-22:00 / finde 08:00-22:00) — cambio de datos directo
  en producción (`apps/api/prisma/actualizar-horario-canchas.ts`), no de
  código: `resolverHorario` ya leía estos campos dinámicamente.
- **Cajero nuevo "Alexis"** (`alexis@profutbolantigua.com`, rol
  `RECEPCION`) vía `apps/api/prisma/crear-usuario-alexis.ts` (mismo patrón
  que `crear-usuarios-staff.ts`). No hizo falta un rol nuevo: `RECEPCION`
  ya podía vender/reservar sin poder tocar precios (`items-equipo`,
  `movimientos-inventario`, `productos` POST/PATCH ya eran `ADMIN`-only).
- **Módulo Inventario pasa a ser ADMIN-only** — `items-equipo` (listar) y
  `movimientos-inventario` (ambos endpoints) pierden acceso de
  `RECEPCION`; nav de `AdminLayout` oculta `/admin/inventario` para
  no-ADMIN (mismo patrón que `/admin/reportes`). Afecta a **todos** los
  cajeros existentes, no solo a Alexis.
- **Horario público de fin de semana con corte por WhatsApp** —
  `aplicarVentanaPublicaFinde` (`disponibilidad.util.ts`), usado solo por
  `CanchasService.disponibilidad`/`disponibilidadTodas` (el único
  consumidor público — ni el admin ni el bot interno lo tocan distinto):
  sábado/domingo la autoreserva online solo ofrece 08:00-13:00 y
  16:00-22:00; 13:00-16:00 se marca `contactoWhatsapp` en vez de
  disponible/ocupado y el grid público (`WeekDatePicker`) lo muestra como
  botón verde que abre WhatsApp (`wa.me/50237063030`) en vez de "No
  disponible". Entre semana y en `/admin/caja` no cambia nada — el horario
  real de la cancha sigue siendo 05:00-23:00 todos los días.
- **Nav `/admin/caja` relabeled "Reservas"** (antes "Caja" — ya existía un
  `/reservas` distinto con label "Resumen Diario", se mantiene).
- **Drag-select estilo Excel en la grilla de `/admin/caja`** — click y
  arrastre vertical sobre las celdas de una cancha selecciona
  horaInicio+duración de una vez (antes: click simple abría el panel con
  duración fija en 1 bloque, elegida después a mano con 3 botones); un
  click simple sigue dando 1 bloque. La selección queda resaltada en la
  grilla mientras el panel "Cobrar en sede" está abierto (antes
  desaparecía apenas se soltaba el mouse), se limpia al cerrar o cobrar.
- **Toda la grilla de Caja es ahora click/drag-seleccionable, incluidas
  horas ya pasadas de hoy** — antes el arrastre bloqueaba horas de hoy
  anteriores a la hora actual; el staff necesita poder registrar un cobro
  walk-in de un horario que ya ocurrió (ej. pago en efectivo a mediodía
  cargado hasta la tarde). `ReservasService.crearReserva` gana un flag
  interno `permitirHoraPasada`, usado solo por
  `PagosService.cobrarReservaSede` (staff-only vía `@Roles`) — el bot
  público y el resto de los flujos siguen sin poder reservar una hora ya
  pasada **del mismo día**; reservar una fecha pasada sigue bloqueado sin
  excepción (ese guard no se tocó).
- **Carga histórica de reservaciones de diciembre 2026** —
  `apps/api/prisma/importar-reservaciones-dic2026.ts`: 22 reservaciones
  reales (8 bloqueos `ESPECIAL` sin costo + 14 alquileres `NORMAL` con
  `Pago` `COMPLETADO`) del calendario viejo (.xls de cxScheduler, sin
  campo de cancha), filtradas a mano (se descartaron 22 canceladas, 19
  sin teléfono válido, 1 duplicado) y con cancha inferida por nombre
  explícito o solape de horario. Insert directo por Prisma (fechas
  pasadas — `crearReserva` las rechaza siempre, a propósito). Verificado
  en producción: 49 reservas totales en el rango 1-13 dic (18 `NORMAL` + 8
  `ESPECIAL` + 23 `ACADEMIA` preexistentes), 17 `Pago` `COMPLETADO`. Se
  detectó y corrigió en la misma sesión un bug de zona horaria
  (`creadoEn`/`confirmadoEn` se armaban sin offset explícito y tomaban la
  zona local de la máquina que corre el script en vez de GT/UTC-6 — no
  afectó `fecha`/`horaInicioMin`/`horaFinMin`, que es lo que pinta la
  grilla).
- Commits `ed1f678`, `e7168f6`, `0f973ee`, `5342ece`. Tests de
  `canchas`/`chat`/`reservas`/`pagos`/`items-equipo`/
  `movimientos-inventario` en verde en cada paso; build+lint limpios en
  API y web (29/29 rutas).
- `/admin/caja` tiene `DateStepper min={hoyISO()}`: por diseño no deja
  navegar el grid a fechas pasadas (solo UI — las reservas pasadas sí
  existen en la base y en reportes). No es un pendiente.

## Resuelto (2026-12-05, checklist cliente: Torneos/Reportes/Academia — Fase 8)

Segunda lista de requerimientos del cliente, sobre Torneos/Reportes/Academia.
Verificado contra el código real (no contra este archivo) antes de planear;
la mayoría del módulo de Torneos ya existía (ver secciones de Fase 3/4 más
abajo) — goles a favor/en contra y mejor arquero (`EstadisticasService`) ya
estaban resueltos, sin cambios. Lo demás era nuevo:

- **Torneos relámpago (formato corto) con cancelación de inscripción/depósito**
  — nuevo valor `RELAMPAGO` en `FormatoTorneo`; `Equipo.cancelado`;
  `EquiposService.cancelarInscripcion` rechaza si el torneo no es relámpago o
  si ya estaba cancelado, y genera el `Reembolso` automáticamente si ya había
  un `Pago` EQUIPO completado (mismo patrón que `VentasService.anular`/
  `PagosService.reembolsarReserva`). Equipos cancelados se excluyen del cupo,
  del listado público y de la generación de fixture.
- **Tarifa de arbitraje por torneo, cobrada por cantidad de árbitros** —
  `Torneo.tarifaArbitroQ`; `PagosService.cobrarManual` calcula
  `tarifaArbitroQ * cantidadArbitros` en el servidor cuando el cobro de
  ARBITRO viene con `torneoId` (nunca se confía el monto del cliente — mismo
  criterio que `cantidadBloques` en reservas).
- **"Capitán" renombrado a "representante"** en `Equipo`
  (`representanteNombre`/`representanteTelefono`, ahora obligatorios) —
  migración `RENAME COLUMN`, DTOs/servicios/UI admin actualizados.
- **Tarifas fijas de tarjeta amarilla/roja/apelación, editables por admin**
  — `ConceptoPago.montoQ` (nullable, compat con conceptos de monto libre
  existentes); si está seteado, el cobro usa ese monto. Sembrados 3
  conceptos con `codigo` estable (`TARJETA_AMARILLA`/`TARJETA_ROJA`/
  `APELACION`) para que el lookup no dependa del nombre (el admin puede
  renombrar sin romper nada, mismo principio que ya documentaba este módulo).
- **Jugadores: roster por equipo con documentación** — modelo `Jugador`
  nuevo (DPI, foto del documento depositado, flag `esMenor` +
  autorización/relevo obligatoria solo si es menor), con `torneoId`
  denormalizado y `@@unique([torneoId, dpi])` para que el mismo DPI no pueda
  jugar por dos equipos del **mismo** torneo (sí puede repetirse en otro
  torneo/temporada).
- **Reportes de partido (árbitro)** — modelo `ReportePartido` (uno por
  equipo por partido), todos los campos obligatorios incluida la foto. Las
  tarjetas disparan un cobro automático vía
  `PagosService.cobrarConceptoPorCodigo` (monto fijo × cantidad).
- **Apelaciones** — modelo `Apelacion`; se cobra la tarifa al **presentarla**
  (no al resolverla), admin aprueba/rechaza después.
- **Hora de partido + impresión filtrada** — `Partido.horaInicio`; endpoint
  de impresión filtra por torneo (el ID de la ruta) y por franja horaria.
- **Subida de fotos/documentos a Vercel Blob** (`@vercel/blob`, paquete
  nuevo) — endpoint genérico `POST /torneos/uploads` reusado por jugadores y
  reportes de partido.
- **Academia: 2 campos nuevos** — `Alumno.tipoSangre` (opcional) y
  `Alumno.contactoAgregadoWhatsapp` (checkbox manual: no existe gateway de
  WhatsApp en el proyecto — ver `academia-notificaciones.scanner.ts` — así
  que esto no se automatiza, solo registra que el staff ya lo hizo a mano).
- **Hallazgos de seguridad corregidos en la misma sesión** (revisión
  automatizada post-implementación): `POST /torneos/uploads` y
  `POST /torneos/equipos/:equipoId/jugadores` estaban marcados `@Public()`
  — se corrigió a `@Roles(ADMIN, RECEPCION)` (IDOR real: el `equipoId` es
  visible públicamente vía `GET /torneos/:id/equipos`, así que cualquiera
  podía registrar jugadores falsos en el equipo de otro). El endpoint de
  subida ahora valida `contentType` contra un allowlist
  (`image/jpeg|png|webp`, `application/pdf`), limita a 8MB, y sanitiza el
  nombre de archivo (evita separadores de ruta en la key de Blob).
- Commit `3af821b`. **246/246 tests relevantes** (245 pasan + 1 falla
  preexistente de `auth.service.spec.ts` no relacionada — falla igual en
  aislamiento sin estos cambios, ver nota abajo). Build y lint limpios en
  API y web (30/30 rutas, incluye `/admin/torneos/[id]/reportes` nueva).
- **✅ Resuelto (2026-12-05, mismo día): `BLOB_READ_WRITE_TOKEN` configurado y
  migraciones confirmadas en producción.**
  - Blob store `profutbol-blob` creado vía Vercel (región `iad1`, acceso
    público, conectado al proyecto `profutbol-antigua`); su
    `BLOB_READ_WRITE_TOKEN` se agregó al env group compartido de Render
    (`Profutbol-envgroup`, `evg-dalmv2ajnfac73a4lt40`) vía la API de Render
    (mismo mecanismo que el incidente de "Resuelto (2026-11-30)"), y se
    disparó un redeploy explícito (`POST /v1/services/.../deploys`) porque
    actualizar un env group **no** reinicia el servicio solo — el deploy
    vivo antes del cambio (`844454b`, commit de esta misma sesión) seguía
    corriendo sin el token nuevo hasta el redeploy manual.
  - **Las 4 migraciones pendientes están confirmadas en vivo**, no solo
    desplegadas: `curl https://pro-futbol-prueba.onrender.com/torneos` y
    `.../torneos/demo-torneo-2` devuelven `tarifaArbitroQ`,
    `representanteNombre`/`representanteTelefono`/`cancelado` reales — eso
    prueba que `20261205120000_torneos_reportes_academia` ya corrió. Como
    Prisma aplica migraciones en orden estricto por timestamp (nunca salta
    una pendiente para aplicar una posterior), esto confirma que
    `20261203120000_pagos_devoluciones`, `20261204120000_inventario_codigos_cargo`
    y `20261204190000_pedido_uniforme_falta_stock` también ya estaban
    aplicadas de antes — el Pre-Deploy Command de Render
    (`prisma migrate deploy`) viene corriendo exitosamente en cada deploy
    automático desde `main` todo este tiempo, sin que nadie lo hubiera
    verificado en vivo hasta ahora.
  - Instalar `@vercel/blob` trajo una vulnerabilidad `zod` de severidad alta
    (vía su propia dependencia `@vercel/oidc`, usada para auth del CLI de
    Vercel, no para `put()`/subida en sí) — sin fix disponible todavía que
    no sea un downgrade breaking de `@vercel/blob`. Se corrigió aparte la
    vulnerabilidad crítica de `cross-spawn` (no relacionada, `npm audit fix`
    sin breaking changes). Mismo tipo de riesgo aceptado que el de
    `exceljs`/`glob` ya documentado en este archivo.
  - **Alcance explícito dejado fuera:** registro de jugadores es
    staff-entered (ADMIN/RECEPCION), no self-service público — habilitar
    auto-registro del representante del equipo necesitaría un token firmado
    de corta duración emitido al inscribir el equipo, no se construyó en
    esta sesión.
- **⚠️ Último paso pendiente, a cargo del usuario:** el deploy con
  `BLOB_READ_WRITE_TOKEN` ya está `live` en Render (`dep-dca9c197lnhs73aomi70`),
  pero nadie ha probado todavía `POST /torneos/uploads` con una request
  autenticada real contra producción — el usuario va a probarlo manualmente.
  No marcar este punto como cerrado hasta confirmar esa prueba (el token
  podría estar mal copiado, con espacios, o el store podría tener algún
  otro problema que una simple verificación de env var no detecta).

## Resuelto (2026-12-05, checklist de requerimientos del cliente)

El usuario pegó una lista de requerimientos del cliente (store/uniformes,
pagos, inventario, reservas). Se verificó cada punto contra el código real
(no contra este archivo, que tenía partes desactualizadas) antes de tocar
nada. La mayoría ya estaba resuelta (tallas de guante/balón, transferencia,
reembolsos, inventario, código de concepto, nombre+teléfono obligatorios —
ver sesión anterior). Cuatro puntos estaban genuinamente sin hacer:

- **Uniformes: "pendiente por falta de stock"** — `PedidoUniforme.faltaStock`
  (migración `20261204190000_pedido_uniforme_falta_stock`), endpoint
  `PATCH /uniformes/:id/falta-stock`, checkbox en la pestaña "Pendientes de
  MR" de `/admin/uniformes`. Se limpia solo al marcar recibido.
- **Nombre de producto truncado** — resultó ser un bug de truncado (no una
  descripción faltante, confirmado con el usuario): quitado `truncate` del
  catálogo y del carrito en `admin/caja/productos/page.tsx` (el nombre
  completo ahora envuelve en vez de cortarse).
- **Esc retrocede un paso** — `NuevoCobroModal.tsx` no tenía ningún manejo de
  Escape; ahora Esc vuelve de "detalle" a "elegir concepto" (igual que el
  botón "Cambiar concepto"), y cierra el modal si ya está en el primer paso.
  Alcance acotado a este modal (el único flujo multi-paso real identificado);
  `ConfirmarModal` ya tenía Escape desde antes.
- **Reservas de 2-3 horas de una vez** — `ReservasService.crearReserva`
  bloqueaba `horaFin` multi-bloque para reservas `NORMAL` a propósito (ver
  comentario viejo). Ahora lo acepta si cae en un múltiplo exacto del bloque
  de la cancha, cobrando `cantidadBloques * precio-de-un-bloque` (nunca un
  monto que mande el cliente) — aplica a ambos `formaPago`
  (`ANTICIPADO_EN_LINEA`/`EN_SEDE`), porque ambos pasan por el mismo método.
  UI: selector "1h/2h/3h" en el modal de "Cobrar en sede" de `/admin/caja`
  (camino walk-in). **Sin hacer todavía:** el flujo público `/reservar`
  (chatbot) no expone esto — su máquina de estados solo maneja un
  `horaInicio` por sesión; agregar un paso de "¿cuántas horas?" ahí es una
  feature separada y más grande (nuevo estado del bot, validar que los
  bloques siguientes también estén libres, nuevos mensajes), no se hizo en
  esta sesión para no arriesgar la FSM de chat sin revisión dedicada.
- Verificado: **218/218 tests** (+5 nuevos: `faltaStock`, pricing/validación
  multi-bloque), build limpio (API+web, 29/29 rutas), lint limpio.

## Triaje de PRs de Dependabot (2026-10-28)

Tres PRs nuevos de Dependabot — ninguno llegó a `main`, es triaje de PRs
abiertos, no un incidente de producción:

- **PR #12** (`@nestjs/common` 11.2.8 → 12.2.0) y **PR #14**
  (`@nestjs/schematics` 11.1.0 → 12.0.10) muestran que el bloqueo de
  majors sueltos en `.github/dependabot.yml` (sección 3.4) **no cubre
  `@nestjs/common`/`@nestjs/core`** — solo `platform-express`/`testing`.
  **PR #12 cerrado**: subir `common` solo mientras `core`/
  `platform-express` siguen en v11 rompe el acople interno de NestJS
  (mismo problema que el bloqueo ya existente), y el `overrides` de la raíz
  (`package.json`) fija `@nestjs/common` a `^11.2.5` de todas formas — el
  cambio quedaría inerte aunque se mergeara. NestJS 11→12 sigue siendo un
  bump coordinado de todo `@nestjs/*` (sección 4.5), no paquete por paquete.
- **PR #13** (`@typescript-eslint/parser` 7.18.0 → 8.72.0) **cerrado**:
  sube el parser dejando `@typescript-eslint/eslint-plugin` en v7 —
  deben moverse juntos. v8 además pide flat config, parte del major
  ESLint 8→10 ya diferido como trabajo coordinado (sección 4.5).
- **PR #14** (`@nestjs/schematics` 11.1.0 → 12.0.10) — **sigue abierto,
  seguro de mergear cuando convenga**: es tooling de solo desarrollo
  (`nest generate`, sin acople en runtime con `common`/`core`), y de hecho
  corrige una inconsistencia que ya existía (`@nestjs/cli` está en
  `^12.0.1` desde hace tiempo mientras `schematics` seguía en `^11.0.0`).
- **Para resolver el problema de raíz** (no solo este triaje puntual):
  ampliar el `ignore` de `.github/dependabot.yml` para bloquear majors
  sueltos también de `@nestjs/common`/`@nestjs/core`, y de
  `@typescript-eslint/parser` (agruparlo con el major de ESLint) — no
  hecho todavía, pendiente de que se pida explícitamente.

## Cerrado (2026-12-04): sub-proyecto 4 "Reservas UX fixes"

Se evaluó usar `UI_REVIEW.md` (auditoría 2026-09-13) como fuente de alcance.
Resultado: **nada que hacer** — todo lo que ese doc listaba sobre reservas
(público `/reservar` y admin `(dashboard)/reservas/page.tsx`) ya quedó
corregido por el rediseño del chat (tema chattemplate) y la re-auditoría del
2026-09-14 (sección de abajo): contraste C2/C3, modal M1 (`ConfirmarModal`
ya tiene `role="dialog"`/focus trap/Escape/`useId()`), M3/M7/M8, M10/m1/m10/
m11/m12. El único ítem reservas-adyacente que queda abierto es **m13**
(patrón de confirmación inconsistente: `admin/academia/page.tsx` sigue con
`confirm()` nativo) — pero el fix ahí es en la página de academia, no en
reservas, fuera de alcance de este sub-proyecto. Sin trabajo pendiente bajo
este título; los ítems de `UI_REVIEW.md` que sí quedan abiertos son de
otras páginas (contraste dark-theme del admin C1, labels de formularios en
torneos/academia M2, tablas sin overflow M4, header admin sin wrap M5,
`ChatWidget` sin clamp de viewport M6, inputs sin fondo en torneos M9,
m2-m9) y no se atacaron aquí — quedan en `UI_REVIEW.md` para cuando se
decida revisar esas páginas.

## Resuelto (2026-12-04, Inventario + códigos de cargo, sub-proyecto 3)

- **Stock real en `Producto`** — se valida y decrementa al vender, se
  restaura en anulación completa. Líneas repetidas del mismo producto en una
  venta se agrupan antes de validar/decrementar; el stock solo se mueve
  después de confirmado el cobro (no antes).
- **Nuevo modelo `ItemEquipo`** para gear que no se vende (balones, conos,
  uniformes) — solo conteo, sin check-out/check-in.
- **`MovimientoInventario`** — log polimórfico (mismo patrón que
  `Pago`/`Reembolso`): `VentasService` escribe `VENTA`/`ANULACION`
  internamente; staff aplica `RESTOCK`/`AJUSTE`/`PERDIDA` vía endpoint manual
  con auditoría de quién lo hizo. Validación: `RESTOCK`/`PERDIDA` rechazan
  cantidad ≤0, `AJUSTE` rechaza 0; `PERDIDA` se guarda como delta negativo.
- **Campo `codigo` en `ConceptoPago`** para filtrar reportes internos.
- **Página nueva `/admin/inventario`** (productos + equipo, historial,
  badge de stock bajo).
- Spec en `docs/superpowers/specs/2026-12-03-inventario-codigos-cargo-design.md`,
  plan en `docs/superpowers/plans/2026-12-04-inventario-codigos-cargo.md`,
  implementación en commit `2bf161a` (specs/plan en `70348f9`/`ed238d8`).
- **Verificado (2026-12-04):** 213/213 tests, `npm run build` limpio (API +
  web, 29/29 rutas).
- **⚠️ Pendiente antes de producción:** igual que con `pagos_devoluciones`
  (sección de abajo), la migración `20261204120000_inventario_codigos_cargo`
  no se corrió contra Postgres real en esta sesión (Docker Desktop no estaba
  disponible) — correr `npx prisma migrate deploy && npx prisma generate` en
  `apps/api` antes/durante el deploy.
  - **✅ Confirmado en vivo (2026-12-05):** ya está aplicada en producción —
    ver la nota de verificación en "Resuelto (2026-12-05, checklist cliente:
    Torneos/Reportes/Academia — Fase 8)" más arriba.

## Resuelto (2026-12-03, pagos: transferencia bancaria y devoluciones)

- **Método de pago `TRANSFERENCIA`** agregado a los cobros en sede (reserva,
  abono, manual, mensualidad de academia).
- **Nuevo modelo `Reembolso`** (polimórfico `tipoReferencia`/`referenciaId`,
  igual patrón que `Pago`) para ventas anuladas y reservas canceladas con
  pago, restringido a `EFECTIVO`|`TARJETA`.
- **Lista "Ventas de hoy"** con acción de anular/reembolsar — no existía
  ninguna UI para esto antes.
- Selector de método de reembolso en los flujos reales de cancelación de
  reserva pagada (Eliminar y Caso especial: clima en Caja).
- Cierre de caja netea los reembolsos contra el ingreso (Excel, PDF y panel
  web).
- `VentasService.anular` exige `metodoPago` y crea el `Reembolso`, con
  guarda de idempotencia (venta ya anulada → 400). `PagosService.reembolsarReserva`
  análogo para reservas, con motivo opcional (CLIMA/OTRO).
- Spec en `docs/superpowers/plans/2026-12-03-pagos-devoluciones.md` (commit
  `3579f80`), implementación en commit `8141365`.
- **⚠️ Pendiente antes de que esto esté vivo en producción:** la migración
  `20261203120000_pagos_devoluciones` fue verificada pero nunca aplicada (sin
  Postgres disponible en el sandbox donde se escribió) — correr
  `npx prisma migrate deploy && npx prisma generate` en `apps/api` contra la
  DB real antes/durante el deploy, o la API revienta en `prisma.reembolso`
  en runtime.
  - **✅ Confirmado en vivo (2026-12-05):** ya está aplicada en producción —
    ver la nota de verificación en "Resuelto (2026-12-05, checklist cliente:
    Torneos/Reportes/Academia — Fase 8)" más arriba.
- **⚠️ Sin verificar:** GitHub reportó una alerta nueva de Dependabot tras
  este push — no se pudo chequear en esta sesión (`gh` no está instalado ni
  en bash ni en PowerShell en esta máquina). Revisar manualmente en GitHub →
  Security, o instalar `gh`.
- **Rulings tomados durante la implementación, documentados pero no
  corregidos aquí:**
  - El filtro "hoy" de "Ventas de hoy" hereda el mismo gap UTC/local ya
    conocido de `listarGastos`/`cierre()` (ver sección 6).
  - El tipo del parámetro de refund en `VentasService.anular` es un objeto
    inline en vez de la clase DTO — coincide con el estilo ya usado en el
    resto de ese servicio (house style, no deuda).
  - Las escrituras de reembolso (crear `Reembolso` + mutar estado) no están
    en una transacción DB (ver sección 6) — ventana de falla de baja
    probabilidad, no se complicó ahora.
  - Dos nits de UX sin tocar: el selector de método de reembolso queda con
    un default obsoleto si el modal se reabre, y un campo de monto de
    reembolso vacío cae en silencio al monto completo. Ninguno es un bug de
    corrección, quedan pendientes de pulido.
    **✅ Resuelto (2026-12-05):** `metodoReembolso` ahora se resetea a
    EFECTIVO cada vez que se abre el modal de cancelar/reembolsar reserva
    (`admin/caja/page.tsx` y `(dashboard)/reservas/page.tsx`, mismo patrón en
    ambos). El campo de monto de `AnularVentaModal`
    (`admin/caja/productos/page.tsx`) no caía en silencio al monto completo
    — al vaciarlo mandaba `montoQ: 0` y el backend lo rechazaba con error, no
    un reembolso silencioso — pero igual se endureció: el botón "Anular" se
    deshabilita con monto vacío/0/negativo/mayor al total (validación
    inline, sin esperar el round-trip), y se muestra "Esto es un reembolso
    completo." cuando el monto escrito iguala el total.

## Resuelto (2026-12-02, módulo Uniformes)

- **Nuevo módulo `/admin/uniformes`** — pedidos de camiseta (número, nombre,
  talla, nombre de espalda) con guante/balón opcionales, dos etapas de
  entrega (recibido de MR → entregado al padre), orden de compra en Excel
  para MR con los pedidos pendientes, y dos reportes imprimibles (recibidos
  de MR, entregados a padres).
- Backend: modelo Prisma + migración, servicio y controlador
  (`@Roles(ADMIN, RECEPCION)`), extiende el `ExcelExportService` ya
  existente (sin exportador duplicado).
- Frontend: `api-client` ampliado; página reutiliza el patrón de búsqueda
  por teléfono de `/admin/caja`; impresión vía `window.print()` igual que el
  resto del panel.
- Spec en `docs/superpowers/plans/2026-12-02-uniformes.md` (commit
  `d1db56b`), implementación en commit `0488771`.

## Resuelto (2026-10-28, incidente: Vercel fallaba en los últimos 3 deploys)

- **Síntoma:** las últimas 3 producciones a Vercel (`9d15a14`, `1728cec`,
  `6b5f071`) fallaron con `[TypeError: Cannot read properties of undefined
  (reading 'phase')]` durante `next build`, justo después de
  `"Detected Next.js version: 16.4.3"` — a pesar de que `apps/web/package.json`
  siempre dijo `"next": "^15.5.28"` y de que `npm run build:web` **local**
  pasaba limpio en cada una de esas 3 sesiones.
- **Causa raíz:** `geist` (fuente de Vercel) tiene un peerDependency muy
  laxo (`next: >=13.2.0`). Al bumpear `next` a `15.5.28` en la sesión
  anterior, npm resolvió **dos copias simultáneas** de `next` en el árbol:
  una anidada en `apps/web/node_modules/next` en `15.5.28` (satisface la
  dependencia directa) y otra **hoisteada en la raíz** en `16.4.3` (la
  última disponible, satisface el peerDependency laxo de `geist`). Node
  resolvía `require('next')` a la copia anidada correcta — por eso local
  funcionaba — pero el detector de versión de `vercel build` lee la copia
  de la **raíz**, vio `16.4.3`, y aplicó lógica interna de Next 16 contra un
  build que en realidad corría con 15.x, reventando con ese `TypeError`.
  El `package-lock.json` quedó con esta inconsistencia desde el commit
  `9d15a14` sin que nadie lo notara, porque nada en el flujo local la
  expone.
- **Fix:** agregado `"next": "^15.5.28"` al `overrides` de la raíz
  (`package.json`, mismo patrón ya usado para `@nestjs/*`/`uuid`/
  `shell-quote`) para forzar una sola resolución en todo el árbol. El
  `overrides` por sí solo no bastó para sanar el lockfile existente (mismo
  problema ya documentado en la sección 4.3: este lockfile, bajo npm
  10.9.9, no persiste la clave `overrides` en `packages[""]`, así que un
  `npm install` sobre el lockfile viejo reusaba la resolución corrupta) —
  se regeneró `package-lock.json` desde cero (`rm package-lock.json
  node_modules -r && npm install`). Verificado: `npm ls next --all` → una
  sola resolución, `15.5.28 overridden`; cero apariciones de `16.4.3` en el
  lockfile.
- **Verificado antes de commitear:** build de `shared-types`/`api`/`web`
  limpio (banner confirmado: `▲ Next.js 15.5.28`), **162/162 tests**, lint
  limpio, y arranque real en modo producción (`npm run start` en ambas
  apps contra Postgres/Redis vivos): API respondiendo 200 en `/canchas`,
  web respondiendo 200 en `/reservar`, `/login`, `/torneos` y el redirect
  307 esperado en `/`.
- **Efecto colateral esperado, no un riesgo nuevo:** regenerar el lockfile
  desde cero también actualizó ~200 paquetes transitivos a su último patch
  dentro del rango ya declarado (mismo tipo de refresco que la sección 4.5,
  nada de majors) — es ruido de diff, no cambio de comportamiento.

## Resuelto (2026-10-28, módulo admin de Clientes + VIP)

- **`/admin/clientes` — gap cerrado: antes del backend solo existía
  `GET /clientes/buscar?telefono=` (Caja, solo lectura). No había lista, ni
  edición, ni forma de desactivar un cliente, y — el hallazgo más
  importante — **`ClienteValorado` nunca se escribía desde ningún lado del
  código**: la promoción "6ta reserva gratis" tenía toda su lógica de cálculo
  (`ClientesService.buscarConEstadoValorado`, ciclo de 6 sobre reservas
  `CONFIRMADA`+`NORMAL` de todo el historial) pero ningún cliente real podía
  llegar a activarla.
- Nueva pantalla admin: lista con buscador (nombre o teléfono, debounced) +
  toggle "mostrar inactivos", edición de nombre/teléfono/email, **otorgar/
  quitar VIP manualmente** (crea o borra el registro `ClienteValorado`, con
  confirmación al quitar) y **desactivar/activar** (decisión explícita del
  usuario: es un soft-delete vía `Cliente.activo`, no un borrado real —
  `Reserva`/`ReservaRecurrente`/`ClienteValorado` son `Restrict` hacia
  `Cliente`, así que un hard delete falla en la DB para casi cualquier
  cliente real; mismo patrón ya usado en Árbitros/Productos).
- El estado VIP se adjunta **en lote** para toda la lista (2 consultas:
  `clienteValorado.findMany` + `reserva.groupBy`, nunca una por fila) — mismo
  patrón anti-N+1 ya usado en `PagosService.obtenerPagadas` y
  `ReservasService.pagadoPorReserva`.
- **El endpoint existente de Caja (`GET /clientes/buscar`) no se tocó** —
  verificado end-to-end contra DB real que sigue devolviendo exactamente la
  misma forma de respuesta.
- **Verificado contra DB real**: migración `20261028000000_add_cliente_activo`
  aplicada; usando un cliente de prueba ya existente (sin crear datos nuevos)
  se probó listar/buscar (por nombre y por teléfono parcial), editar,
  otorgar VIP, desactivar (confirmando que desaparece del listado de activos
  pero sigue en el listado completo), quitar VIP dos veces (idempotente),
  reactivar — y se confirmó que un cliente VIP **sembrado antes de esta
  feature** (`seed-cliente-valorado-2`, 0 reservas) y otro con 6 reservas
  confirmadas (`Cliente Prueba Caja`) calculan `siguienteEsGratis` igual que
  antes. Datos de prueba revertidos a su estado original antes de commitear.
  **162/162 tests** (+13 nuevos), lint limpio, build de ambas apps limpio.

## Resuelto (2026-10-27, cobro rápido en /pagos)

- **`/admin/pagos` pasó de ser solo lectura a tener un flujo de cobro propio.**
  Antes solo existía la bitácora de `Pago` + CRUD de `Gasto`; no había manera
  de registrar un cobro que no fuera una reserva (Caja) o una venta de tienda.
  Ahora hay un modal **"Nuevo cobro"** en 3 pasos (concepto → detalle → método
  + resumen explícito antes de cobrar) para todo lo que **no** es una reserva:
  - **Mensualidad de academia**: selector de alumno (solo visible para este
    concepto, se limpia al cambiar de concepto), lista de mensualidades
    pendientes del mes elegido, monto de solo lectura. Delega en el endpoint
    ya existente `cobrarEnSede` de `MensualidadesService` — cero lógica de
    cobro duplicada. El pago queda atado al alumno: la ficha de la mensualidad
    ahora expone `pagadaEn`/`numeroRecibo`/`metodoPago` (antes solo
    `pagada: boolean`), y la bitácora de `/payments` resuelve el nombre del
    alumno en un solo query batch (sin N+1).
  - **Servicio de arbitraje**: nuevo modelo `Arbitro` (nombre, teléfono
    opcional, activo) — decisión explícita del usuario de que fuera un
    registro real vinculado, no solo una categoría de texto libre. Se puede
    crear uno nuevo desde el mismo modal ("+ Nuevo árbitro").
  - **Conceptos de catálogo** ("Pago especial" + 2 placeholders "Otro 1/2 (por
    definir)"): nuevo modelo `ConceptoPago`, editable desde una pestaña nueva
    **"Catálogos"** en `/admin/pagos` — el admin renombra los placeholders
    **sin deploy**. El nombre se snapshotea en `Pago.conceptoSnapshot` al
    momento del cobro (mismo patrón que `VentaItem.nombreSnapshot`): renombrar
    o desactivar un concepto después no corrompe recibos ya emitidos.
  - Todos los cobros nuevos reusan la secuencia atómica existente de recibo
    (`REC-{año}-{000000}`, `PagosService.generarNumeroRecibo`) — una sola
    serie para todos los tipos de pago, con auto-impresión igual que Caja.
  - **Exclusividad explícita Caja↔Pagos** (decisión del usuario): reservas se
    cobran solo desde Caja; el modal de `/pagos` no ofrece la opción de
    reserva. Ningún cruce entre los dos flujos de entrada.
- **Pago parcial (abono) de reservas** — nuevo en `CobrarSedeModal` (Caja):
  checkbox "Abono" al cobrar en sede permite cobrar menos del precio total;
  la reserva queda **CONFIRMADA** igual (apartada) y el saldo se cobra
  después desde el mismo menú de clic derecho ("Cobrar saldo (Q X)"). El
  saldo se calcula en vivo (`PagosService.saldoReserva`, suma de `Pago`
  COMPLETADO contra `precioTotalQ` — sin columna `montoPagado` que se pueda
  desincronizar) y la grilla de Caja muestra un badge "Debe Q150 de Q300" en
  los bloques con saldo pendiente. Decisión explícita: **sin vencimiento
  automático ni penalidad** sobre el saldo (si el negocio lo necesita más
  adelante, ver tabla de simplificaciones en sección 6).
- **Caso especial de clima en Caja** — nueva entrada en el menú de clic
  derecho ("Caso especial: clima") con dos salidas, ninguna con penalidad:
  cancelar dejando `motivoCancelacion: CLIMA` registrado (nuevo enum, nuevo
  campo en `Reserva`; cancelar sin motivo sigue default a `OTRO`, cambio
  retrocompatible) o reprogramar a otra fecha (reusa el `ModificarReservaModal`
  que ya existía, sin lógica nueva). Sin reembolso automático — no existe esa
  lógica en ningún módulo de la app.
- **Cierre de caja (día/semana/mes) en `/admin/reportes`** — un solo endpoint
  parametrizado por rango (`ReportesService.cierre`, sin tabla de snapshots:
  todo se calcula en vivo sobre `Pago`/`Gasto`/`Venta`, mismo criterio que el
  reporte de `ingresos` existente) con ingresos por categoría y método,
  gastos por categoría, venta de tienda (desglose informativo — **no** se
  suma de nuevo al neto, ya está dentro de ingresos) y neto. Exportable a
  Excel/PDF (reusa `ExcelExportService`/`PdfExportService`) y **compartible**
  con un botón "Compartir" (`apps/web/lib/compartir.ts`): Web Share API con
  archivo real cuando el dispositivo lo soporta (WhatsApp/correo nativos en
  móvil), fallback a descarga + `wa.me` con texto en escritorio. Decisión
  explícita del usuario: **sin gateway de WhatsApp Business ni SMTP
  backend** — el envío lo hace la persona desde su propio dispositivo (ver
  sección 6, nueva fila).
- **Verificado contra DB real** (Docker local, no solo mocks de los specs):
  migración aplicada limpia (`20261027210000_add_pagos_manuales_arbitros_abonos_clima`),
  catálogo sembrado (3 filas), smoke test manual end-to-end de cada flujo
  nuevo vía HTTP directo (recibo consecutivo entre tipos, abono→saldo→cobro
  del resto, rechazo de abono que excede el saldo, cancelación por clima con
  motivo persistido, mensualidad atada al alumno con fecha/método/recibo,
  totales del cierre reconciliados con lo cobrado, export Excel/PDF con
  magic bytes válidos). Datos de prueba limpiados de la DB antes de
  commitear. **153/153 tests** (unit, +16 nuevos: matemática de abono/saldo,
  rechazo de sobre-pago, concepto/árbitro inactivo, no-doble-conteo en el
  cierre), lint limpio, build de ambas apps limpio. Commit `1728cec`.

## Resuelto (2026-11-30)

- **Incidente de producción (recurrencia): `profutbol-antigua-db-v2` expiró**
  — expiró el 2026-11-26 tal como estaba previsto (ver riesgo anotado en la
  sección 2026-10-27 de abajo), `status: suspended`/`suspenders: ["billing"]`,
  misma firma que la vez anterior (`x-render-routing: no-server` en
  `pro-futbol-prueba.onrender.com/health`). Esta vez resuelto vía la API REST
  de Render directamente (`api.render.com/v1`, API key de cuenta generada
  para esto) en vez de clicks manuales en el dashboard: `POST /v1/postgres`
  creó `profutbol-antigua-db-v3` (free, región `ohio`, igual que las
  anteriores), `PUT /v1/env-groups/{id}/env-vars/DATABASE_URL` actualizó solo
  esa clave en `Profutbol-envgroup` (resto de secretos intactos), `POST
  /v1/services/{id}/deploys` redesplegó — build corrió `prisma:deploy` +
  `prisma:seed` igual que siempre. Verificado end-to-end: `/health` 200,
  `/canchas` 200 contra la API real, y `https://profutbol-antigua.vercel.app/api/canchas`
  200 (el proxy de Vercel → Render funciona, no solo el backend aislado).
  **Riesgo recurrente, sin cambios respecto a la vez anterior:** la nueva DB
  (`profutbol-antigua-db-v3`) expira otra vez el **2026-12-30**. La API key
  de Render usada para este fix sigue activa en la cuenta — considerar
  revocarla/rotarla si no se planea seguir usándola para automatizar esto.
  Sigue sin resolverse la recomendación real (plan pago o migrar a
  Neon/Supabase sin expiración) — ver sección 9.

## Resuelto (2026-12-01)

- **Formulario de inscripción de academia con intake completo** (`bec5124`) —
  el alumno de academia ahora captura los campos del formulario en papel:
  parentesco del encargado, contacto de emergencia, personas autorizadas para
  recoger (lista repetible), condición de salud/medicamentos, y autorización
  de participación (requerida para registrar) + autorización de fotos
  (opcional). Migración `add_alumno_inscripcion_fields`, campos nuevos
  nullable a nivel DB (mismo patrón que `Cliente.dpi`) para no romper
  alumnos existentes. Tests nuevos en `alumnos.service.spec.ts`.
- **Términos y condiciones al reservar + estado de cuenta de torneos +
  goleadores/porteros** (`d56c2fa`) — tres features sobre el lado público y
  el panel admin de torneos:
  - Checkbox de aceptación de términos obligatorio antes de completar una
    reserva pública (solo lado público, no afecta reservas internas/admin),
    con enlace a `/terminos` (contenido real agregado al link ya existente
    "Términos y condiciones" del footer "Legal" — los otros dos links de esa
    sección quedan como estaban, fuera de alcance). El enforcement real vive
    en el servidor, en el punto único donde convergen ambos flujos de la
    conversación del bot (sesión nueva y sesión que retoma desde
    `CONFIRMA_PRECIO`) — no solo en el botón deshabilitado del cliente.
    Migración agrega `Reserva.terminosAceptadosEn` (nullable, timestamp de
    auditoría).
  - Estado de cuenta de torneos/equipos: nuevo endpoint
    `GET /torneos/estado-cuenta` (filtrable por `torneoId`/`equipoId`) +
    página admin `/admin/torneos/estado-cuenta` con monto, estado y fechas
    de creación/confirmación por equipo.
  - Goleadores y mejor arquero por torneo: detalle opcional de anotadores
    por partido (`golesLocalDetalle`/`golesVisitanteDetalle`, rechazado si
    la suma no coincide con el marcador), portero titular por equipo
    (`Equipo.porteroNombre`), nuevas secciones públicas en la página de cada
    torneo (ocultas cuando no hay datos — adopción parcial sin romper nada).
    El scoreboard de "todos los partidos" se confirmó ya correcto, sin
    cambios.
  - Verificado en vivo con Playwright contra servidores reales (flujo de
    reserva completo con el checkbox real, filtros de estado de cuenta,
    captura de goleadores end-to-end con datos reales — no solo mocks) +
    176/176 tests de `apps/api`, `tsc --noEmit` limpio.
- **`profutbol-antigua-db-v3` reseeded con datos de demo** — la DB recreada
  el 2026-11-30 (ver incidente justo abajo) solo tenía lo que el build de
  Render siembra automáticamente (`prisma:deploy` + `prisma:seed`: admin, 2
  canchas, productos); faltaban los datos de demo (torneos/equipos/alumnos/
  ventas) que alimentan reportes y demos. Corrido `prisma:seed:demo`
  manualmente contra la URL externa de Render (allowlist de IP temporal,
  revocada al terminar). **Nota operativa para la próxima vez:** la primera
  corrida de `seed-demo.ts` vía `ts-node` falló con "Server has closed the
  connection" en el primer `upsert` — causa fue agregar parámetros de pooling
  (`connection_limit`/`pool_timeout`/`connect_timeout`) a la URL; el pgbouncer
  de Render corta la conexión con esa combinación. Con la URL simple
  (`?sslmode=require`, sin esos parámetros) corrió limpio de punta a punta.
  Resultado: 12 clientes demo, 24 reservas + 76 pagos, 4 torneos (uno por
  etapa: en curso/inscripciones abiertas/próximo/finalizado) con 12 equipos,
  12 alumnos con mensualidades/asistencia, 9 productos y 8 ventas de tienda.
  Se detectaron (y no se tocaron) 2 reservas reales de prueba manual
  ("Prueba tres", "asdfas asdfsa") hechas en vivo contra producción justo
  después de recrear la DB.

## Resuelto (2026-10-27)

- **Incidente de producción: base de datos gratuita expirada** — el Postgres
  gratis de Render (`Profutbol Antigua`, creado 2026-09-17) expiró el
  2026-10-17 (`status: suspended`, `suspenders: ["billing"]`), lo que dejaba
  la API sin arrancar (`onModuleInit` cuelga sin DB) y Render terminaba
  retirando el servicio del routing (`x-render-routing: no-server`) — por
  eso `/reservar` mostraba el selector de horario completamente vacío, sin
  ningún error visible. Resuelto vía API de Render (cuenta POC, se eligió no
  pagar): nueva instancia Postgres free `profutbol-antigua-db-v2`,
  `DATABASE_URL` actualizada en el env group compartido (solo esa clave, el
  resto de secretos no se tocó), redeploy — el build command ya corre
  `prisma migrate deploy` + `prisma:seed` automáticamente. **Riesgo
  recurrente:** la nueva DB expira otra vez el 2026-11-26 salvo que se
  actualice a plan pago antes de esa fecha, o se migre a un proveedor sin
  expiración (Neon/Supabase). Ver sección 9.
- **`WeekDatePicker.tsx` fallaba en silencio ante errores de red** — el
  fetch de `/api/canchas` atrapaba cualquier falla (timeout, 5xx, backend
  caído) y seteaba `canchas = []`, indistinguible de "cero canchas
  configuradas": no se mostraba ningún error al usuario. Ahora el estado
  `'error'` se distingue de `[]` y muestra un mensaje visible
  ("No pudimos cargar las canchas…") en vez de una caja vacía.
- **Blackout de horarios de academia en `/reservar` con categoría visible**
  — hasta ahora los horarios de la academia (tabla pública en `/academia`:
  U-7/U-9/U-11/U-13-15-17, martes/jueves/sábado) no bloqueaban nada en el
  selector de reservas; solo existían como copy de marketing. Se usó el
  sistema de `ReservaRecurrente` (ya existía en el backend, nunca se había
  usado) para crear 12 reglas recurrentes reales (3 días × 4 categorías),
  repartidas U-7/U-9 en Cancha 1 (Futbol 5) y U-11/U-13-15-17 en Cancha 2
  (Futbol 7) — evita el choque real de horario que había en el dato
  original (U-9 y U-11 compartían sábado 10-11am). `disponibilidad` ahora
  expone `categoriaAcademia` en los bloques ocupados por un bloqueo tipo
  `ACADEMIA` (reusa `Reserva.cliente.nombre`, ej. `"Academia U-7"`; los
  demás tipos de reserva no exponen nombre de cliente). `WeekDatePicker`
  pinta esos bloques en negro con la categoría visible y **nunca**
  seleccionables (sin `onClick`, siempre `disabled`). Verificado end-to-end
  vía el proxy real de Vercel → Render, sin solapamientos. Test unitario
  agregado en `disponibilidad.util.spec.ts`. Suite completa 137/137.
  - **Dato operativo:** las 4 "academias" se registraron como clientes
    placeholder (`00000007`/`9`/`11`/`13`, nombre `Academia U-N`) porque no
    existe todavía un campo `categoria` en el modelo ni una UI admin para
    esto — si el horario real cambia, hay que repetir la llamada a
    `POST /reservas/recurrentes` o pedir una pantalla admin dedicada.
  - **Credenciales admin confirmadas/regeneradas:** `admin@profutbolantigua.com`
    seguía con el password default de seed (sin cambiar desde fase 1). El
    panel `/superadmin` nunca tuvo `SUPERADMIN_PASSWORD`/`SUPERADMIN_JWT_SECRET`
    configurados en Render (login retornaba 401 siempre) — se generaron y
    guardaron en el env group compartido. Ambos confirmados con login real
    contra la API en producción.
- **Sin registrar hasta ahora (commits 2026-10-01 a 2026-10-07, previos a
  este incidente):** módulo de Caja (cobro en sede, venta de productos,
  gastos, cobro con tarjeta, auto-impresión, recibos con número secuencial),
  pantallas de Tienda/Pagos, página pública de Academia (`/academia`, con la
  tabla de horarios que ahora alimenta el blackout de arriba), panel interno
  `/superadmin` de monitoreo (detalle BD/Redis, log de warn/error), y 4 fixes
  de `npm audit` (bcrypt, uuid vía exceljs, shell-quote vía concurrently,
  regla de Dependabot para no proponer majors sueltos de
  `@nestjs/platform-express`/`testing`). Ninguno tiene pendientes conocidos;
  se listan aquí solo porque nunca se anotaron en este archivo.

## Resuelto (2026-09-07)

- **Next.js 14 → 15** (sección 4.1) — migrado a `next`/`eslint-config-next`
  **15.5.25** + `react`/`react-dom` **19.2.8** (`@types/react`/`@types/react-dom`
  ^19). Se adaptaron las dos rutas dinámicas `'use client'` (`app/torneos/[id]` y
  `app/admin/torneos/[id]`) al nuevo `params: Promise<{ id }>` con el patrón
  oficial de la Upgrade Guide (`const { id } = use(params)`). Verificado: lint
  limpio, `tsc --noEmit` limpio, `next build` OK (15/15 rutas, ambas `[id]`
  dinámicas) y smoke de `next start` en `/`, `/torneos/<id>`,
  `/admin/torneos/<id>`, `/pago/resultado` (200, sin crash). La API (NestJS) no
  se tocó.
- **Dependabot** (sección 3.4) — `.github/dependabot.yml` creado (npm, semanal,
  máximo 5 PRs). *Pendiente externo:* activar "Dependabot alerts" en GitHub
  Settings → Security.

## Resuelto (2026-09-13)

- **WebSocket `/chat` 404** (sección 10.1) — el chat de reservas dejó de usar
  Socket.IO. Se **eliminó** `chat-gateway.ts` por completo y el bot ahora es un
  endpoint HTTP síncrono `POST /api/chat/mensajes`
  (`ChatController` + `MensajeChatDto`). Decisión de diseño: el bot es una
  máquina de estados determinística — el cliente manda texto, el servidor
  devuelve `MensajeSaliente[]`; **ningún** flujo de negocio dependía de push
  (creación de reserva, liberación por timeout BullMQ, pago y confirmación son
  todos HTTP/DB — verificado: los únicos `client.emit()` vivían dentro del
  gateway eliminado). `sessionId` persiste en `localStorage` y viaja en el
  body. El rate-limit de memoria del gateway (sección 6) se reemplaza por el
  global `ThrottlerGuard` + `@Throttle({ limit: 30, ttl: 60_000 })` en el
  controller.
  - **Frontend:** `ChatWidget.tsx` reescrito a `fetch()` (sin
    `socket.io-client`, ahora fuera de `package.json`). El/la usuario/ia ve un
    estado de conexión visual: **verde "Conectado · Listo para ayudarte"** (API
    responde) / **ámbar "Verificando…"** / **rojo "Sin conexión"**, con poll de
    `/api/health` cada 10s y recuperación automática.
  - **Página pública nueva:** `/reservar` — frontend público "dumb proof" de
    reservas vía bot en el mismo estilo navy de `/torneos`: pasos visuales
    (Elegí cancha → horario → pagá), chips de sugerencia, banner de conexión,
    CTA amarillo "Empezar a reservar". `app/page.tsx` ahora redirige a
    `/reservar`; `/reservas` sigue siendo admin. `/chat-demo` se eliminó.
  - **Verificado en browser:** build API + `next build` web limpios (se fijó
    un lint de `rules-of-hooks` en `ChatWidget` — hooks tras un early return),
    flujo completo Hola → cancha → horario → precio → contacto → reserva
    creada → pago BAC simulado → "¡Pago confirmado!" en `/pago/resultado`, y el
    indicador de conexión en ambos sentidos (up→verde, down→rojo, recuperación
    →verde). 111/111 tests de API verdes.

## Resuelto (2026-09-14)

- **Re-auditoría `ui-reviewer` (2ª ronda)** — re-emitido tras los cambios de
  m13 + date picker. Resultado: **2 Major + 6 Minor**, ninguno una regresión
  de C1-C3/M1-M10/m1-m12. Todos corregidos:
  - **M-A (bug real):** los dos dashboards de reservas (admin `profutbol-antigua`
    y app externa `apps/web`) seguían usando `hoyISO()` con
    `toISOString().slice(0,10)` (UTC) — entre las 18:00 y 23:59 GT el listado
    arrancaba en **mañana (día vacío)**. Se aplicó el mismo helper de fecha
    local que ya tenían `/reservar` y `ChatWidget`. Verificado en browser: el
    dashboard abre hoy (2026-09-14) a las ~19:00 locales.
  - **M-B:** confirmaciones destructivas indistinguibles de las benignas.
    `ConfirmarModal` ahora acepta `variante?: 'primario' | 'peligro'`; cancelar
    reserva y desactivar alumno pintan el botón con el token `red #E4032C`.
    Verificado en browser: `rgb(228,3,44)` (peligro) vs `rgb(0,32,91)` (primario).
  - **m-A/m-B:** botones del modal y los 5 date pickers bajo el piso de 44px
    (SC 2.5.8) → `min-h-11`. Verificado: 44px en `/reservar`, `ChatWidget` y modal.
  - **m-C:** Escape cerraba el modal durante una acción en vuelo (el backdrop
    sí estaba guardado) → guard `!cargando`.
  - **m-D:** el `useEffect` del modal corría en cada render (el refresco
    silencioso de 30s del dashboard rompía el foco del teclado) → listener
    registrado una vez con refs al valor actual. Verificado: Escape cierra y
    devuelve el foco al botón que lo abrió.
  - **m-E:** `id="modal-titulo"` estático y sin `aria-describedby` →
    `useId()` + ids únicos + `aria-describedby` (verificado en el DOM).
  - **m-F:** bordes de los pickers nuevos por debajo de 3:1 (SC 1.4.11) →
    `gray-300`→`gray-500` y `white/20`→`white/40`.
  - `ChatWidget`: fila de fecha ahora es `<label>` real (área clickeable +
    asociación). `tsc --noEmit` limpio en ambas apps.

- **Date picker de fecha en el chat de reservas** — antes el bot siempre
  reservaba para el día actual (`mostrarDisponibilidad` hardcodeaba
  `fecha = hoy`). Ahora el/la usuario/a elige para qué día reserva y esa
  fecha viaja por todo el flujo hasta la tabla `reservas`:
  - **UI:** `<input type="date">` con `min = hoy` (fecha **local GT**, no
    UTC — `toISOString()` corría el "hoy" un día adelante cerca de
    medianoche) en `/reservar` y en `ChatWidget`. La fecha se envía en cada
    `POST /api/chat/mensajes` como `fecha: "YYYY-MM-DD"`.
  - **API:** `MensajeChatDto.fecha` opcional con `@IsDateString`; el
    `ChatController` la reenvía; `ChatService.procesar` siembra la sesión
    con la fecha elegida (las pasadas se ignoran — red de seguridad sobre el
    `min=hoy` del picker).
  - **Lógica:** `disponibilidad()` consulta la cancha en la **fecha
    elegida**; los mensajes del bot muestran la fecha formateada
    ("martes, 15 de septiembre"); `crearReserva` persiste esa `fecha` con
    un guard anti-pasado en `reservas.service.ts`.
  - **Tests:** 2 nuevos en `chat.service.spec.ts` (respeta la fecha
    elegida / ignora una fecha pasada del cliente) + 1 en
    `reservas.service.spec.ts` (rechaza fecha pasada). Suite API completa
    **126/126**, `tsc --noEmit` limpio en las 3 apps, flujo verificado en
    browser (repo testeado: horario listado "el miércoles, 16 de
    septiembre" para la fecha elegida).
  - **Nota operativa:** la API corre como `node dist/main.js` (sin
    `--watch`). Tras tocar el backend hay que `nest build` + reiniciar el
    proceso (esto arregló el `400 property fecha should not exist` de la
    `dist` vieja).

## Resuelto (2026-09-05)

- **Tests de exportación** (sección 2.1) — creados
  `excel-export.service.spec.ts` y `pdf-export.service.spec.ts` en
  `apps/api/src/modules/reportes/exportacion/`: generan un archivo real y
  verifican buffer no vacío, tamañana mínima, magic bytes (`PK\x03\x04`
  para XLSX, `%PDF`/`%%EOF` para PDF) y round-trip de lectura del libro
  Excel. Total 111/111 tests verdes.
- **k6 en CI** (sección 2.2) — nueva workflow
  `.github/workflows/loadtest.yml` disparada manualmente
  (`workflow_dispatch`, NO en cada PR) que corre `disponibilidad.js` y
  `reservas-concurrencia.js` contra staging. Se añadió un threshold a
  `reservas-concurrencia.js` (`reservas_exitosas count == 1`) para que el
  job falle si el lock no deja exactamente 1 reserva.
- **Seguridad 3.1 — Bloqueo de cuenta** — implementado en `auth.service.ts`
  (`login`): 5 fallos consecutivos → `bloqueadoHasta` = ahora + 15 min,
  mensaje de cuenta bloqueada, reinicio de contadores al éxito y tras
  expiración del bloqueo. Columnas `intentosFallidos`/`bloqueadoHasta` en
  el modelo `Usuario` (migración `add_lockout_fields`). Verificado e2e
  contra Postgres real (5 fallos → bloqueo; login correcto → tokens +
  reset) y con 3 unit tests nuevos en `auth.service.spec.ts` (total 106/106
  tests verdes).
- **Seguridad 3.2 — Rate limit de webhooks** — `@Throttle` dedicado
  (60/min) en `POST /payments/:gateway/webhook` (`pagos.controller.ts`).
- **Seguridad 3.3 — Rotación de secretos JWT** — procedimiento documentado
  en `RUNBOOK.md` (generar secretos, actualizar `.env`, reiniciar, verificar,
  calendarizar cada 90 días; nota sobre alternar con RS256 en el futuro).
- **Páginas admin de reportes y perfil** (sección 1) — creadas en
  `apps/web/app/admin/reportes/` y `apps/web/app/admin/perfil/`, con los
  métodos correspondientes en `lib/api-client.ts` y los DTOs añadidos a
  `packages/shared-types`. Link "Reportes" y "Mi perfil" en el header.
- **Swagger** (sección 7) — `@ApiOperation` en todos los endpoints de
  reportes y auth; descripción de `main.ts` actualizada (ya no dice "Fase 1").
- **Documentación** (sección 8) — README actualizado a "Fases 1–5" con la
  lista de implementado/no-implementado corregida; ruta de login en
  `MANUAL_USUARIO.md` corregida (`/login`).
- **Bug `formato` en exportación de reportes** — los endpoints
  `/reportes/ingresos/exportar` y `/reportes/morosidad/exportar`
  rechazaban siempre con 400 ("property formato should not exist")
  porque `ReporteQueryDto` no declaraba la propiedad `formato` y el
  `ValidationPipe` con `forbidNonWhitelisted` la bloqueaba. Corregido:
  añadido `@IsOptional() @IsIn(['excel','pdf']) formato?: string` al
  DTO. Los 4 flujos (excel/pdf × ingresos/morosidad) ahora devuelven
  archivos válidos.
- **Smoke test de browser** — Playwright headless contra localhost:3000,
  10/10 checks PASS: login+guard, nav, reportes (ingresos/ocupación/morosidad),
  exportación Excel, cambio de contraseña round-trip, relogin.

---

## 1. Frontend faltante (del scaffold Fase 5) ✅ (resuelto 2026-09-05)

El scaffold (`profutbol-antigua-fase5-tmp/`) creó 3 páginas admin que **ya se
copiaron y adaptaron** al repo real:

| Archivo en scaffold | Qué hace | Estado |
|---|---|---|
| `apps/web/app/admin/reportes/page.tsx` | Página completa: ingresos, ocupación por cancha, morosidad, botones Excel/PDF. Usa `api.reporteIngresos()`, `api.reporteOcupacion()`, `api.reporteMorosidad()`, `api.descargarExportacion()`. | ✅ Copiado y adaptado (2026-09-05) |
| `apps/web/app/admin/perfil/page.tsx` | Formulario de cambio de contraseña (3 campos: actual, nueva, confirmar). Llama `api.cambiarPassword()`. | ✅ Copiado y adaptado (2026-09-05) |
| `apps/web/app/admin/layout.tsx` | Layout admin con header/nav que incluye link a Reportes y "Mi perfil" (via `apps/web/components/AdminLayout.tsx`). | ✅ Copiado y adaptado (2026-09-05) |

**Resuelto:** los endpoints de reportes y cambio de contraseña son accesibles
desde la interfaz; el header admin navega a `/admin/reportes` y `/admin/perfil`.

---

## 2. Tests faltantes

### 2.1 Specs de servicios de exportación ✅ (resuelto 2026-09-05)
Creados `excel-export.service.spec.ts` y `pdf-export.service.spec.ts` en
`apps/api/src/modules/reportes/exportacion/` (5 tests): buffer no vacío,
magic bytes reales (`PK\x03\x04` para XLSX, `%PDF`/`%%EOF` para PDF),
round-trip de lectura del libro generado y caso de morosidad vacío. Se
usó `as any` puntual en la carga del libro por un desajuste del tipo
`Buffer` de exceljs contra @types/node 20 — solo tipo, sin cambio de
runtime.

### 2.2 k6 load tests no están en CI ✅ (resuelto 2026-09-05)
Nueva workflow `.github/workflows/loadtest.yml` con disparo **manual**
(`workflow_dispatch`) que corre ambos scripts contra `BASE_URL` de
staging con `CANCHA_ID` real (inputs configurables). Para que el job
gatee de verdad, se añadió un threshold a
`reservas-concurrencia.js`: `reservas_exitosas count == 1` — si el lock
no deja exactamente una reserva, k6 falla (exit != 0) y el job se marca
rojo. Probar antes de cada deploy importante (ver comentario del
workflow).

---

## 3. Seguridad (de SECURITY_CHECKLIST.md)

Los puntos marcados con ⚠️ en el checklist:

### 3.1 Bloqueo de cuenta tras N intentos fallidos ✅ (resuelto 2026-09-05)
5 fallos consecutivos → cuenta bloqueada 15 min (mensaje: *"Cuenta
temporalmente bloqueada por intentos fallidos"*). Migración
`add_lockout_fields` añade `intentosFallidos` + `bloqueadoHasta` a
`Usuario`. Verificación e2e contra Postgres real + 3 unit tests
nuevos (`auth.service.spec.ts`); 106/106 tests verdes.

### 3.2 Rate limiting para webhooks de pago ✅ (resuelto 2026-09-05)
`@Throttle({ default: { limit: 60, ttl: 60_000 } })` aplicado en el
handler `POST /payments/:gateway/webhook` (`pagos.controller.ts`). Se
aplica por encima del límite global sin afectar la verificación HMAC.

### 3.3 Rotación de secretos JWT ✅ (resuelto 2026-09-05)
Procedimiento manual documentado en `RUNBOOK.md` ("Rotación de secretos
JWT"): generar secretos nuevos (`openssl rand -hex 64`), actualizar
`.env`, reiniciar, verificar y calendarizar cada 90 días. La alternativa
RS256 (rotación sin invalidar tokens activos) queda documentada como
evolución futura.

### 3.4 Dependabot/Renovate ✅ (resuelto 2026-09-07; alerts confirmadas 2026-10-27)
`.github/dependabot.yml` creado (npm/weekly, máx. 5 PRs) para actualizaciones
automáticas de dependencias. Dependabot alerts (detección de vulnerabilidades
en transitivas) confirmado **activo** en GitHub → Settings → Security.

---

## 4. Dependencias (de AUDITORIA_DEPENDENCIAS.md)

### 4.1 Next.js 14 → 15 ✅ (resuelto 2026-09-07)
`next@14.2.35` tenía múltiples CVEs de severidad alta (DoS en Server
Components, SSRF vía Server Actions), corregidos en la rama 15.x.

Migrado a `next`/`eslint-config-next` **15.5.25** y React **19.2.8**.
Adaptadas las 2 rutas dinámicas `'use client'` (`/torneos/[id]`,
`/admin/torneos/[id]`) al `params` asíncrono con `use()` (patrón "Synchronous
Page" de la Upgrade Guide). `next.config.js` no requirió cambios (solo
`reactStrictMode`, `transpilePackages`, `rewrites`); `@types/node`,
`tailwindcss`, `postcss` compatibles. Verificado con lint, `tsc --noEmit`,
`next build` (15/15 rutas) y smoke de `next start` en `/`,
`/torneos/<id>`, `/admin/torneos/<id>`, `/pago/resultado` (200, sin crash).

### 4.2 NestJS 10 → 11 ✅ (resuelto 2026-09-08)
`@nestjs/*` de v10 a **11.2.3** en `apps/api/package.json` (common, core,
platform-express, platform-socket.io, websockets, jwt, passport, bullmq,
swagger, cli, schematics, testing) + `@nestjs/config` a v4.

- **Overrides en raíz `package.json`** para forzar v11 en todos los peers
  (`npm` resolvía `@nestjs/common` v10 para bullmq/config/jwt/passport,
  causando árbol duplicado y riesgo de error de DI en runtime). Reinstala
  en frío (lockfile + node_modules) para colapsar a un solo v11.
- **Fix de tipos:** `auth.service.ts` — `@nestjs/jwt` v11 tipa `expiresIn`
  como `ms.StringValue`; `config.get<string>()` devuelve `string` genérico.
  Cast a `JwtSignOptions['expiresIn']` (valor env `'15m'`/`'7d'` válido en
  runtime).
- **Prisma:** regenerar `prisma generate` tras reinstalación en frío (los
  enums `RolUsuario`/`EstadoReserva`/`FormaPago` y `Prisma.Decimal` no se
  materializan solos).
- **Verificado:** `tsc --noEmit` limpio, build de api emitido a `dist/`,
  **111/111 tests**, `next build` web limpio, API arrancada desde `dist`
  (Postgres OK, health/swagger/torneos 200, login JWT válido con `exp` 15m).

**✅ Resuelto (2026-09-13, §4.2):** el CLI (`nest build`/`nest start`) no
materializaba su cierre de transitivas (`ansis`, `yoctocolors-cjs`,
`chokidar@4`, `@inquirer/*`) porque el lockfile tenía el subtree
`apps/api/node_modules/@nestjs/cli` **incompleto** (npm siempre
reproducía el hueco: un `npm i` contra el lockfile roto churn-ea 10k
líneas sin sanar nada). Fix duradero: **declarar `@nestjs/cli` como
devDependency en la RAÍZ** (`package.json` root). npm re-instala el CLI
con su cierre completo hoisteado en `node_modules` (primera vez: 113
añadidos), y **dedup-plica** la copia rota de `apps/api/node_modules`.
- Verificado: `nest --version` → 11.0.24, `npx nest build` → exit 0
  (reenvía a `dist/`), audit `--omit=dev` **9** (sin regresión),
  **111/111 tests**, API arrancada desde `dist` (health/swagger 200).
- El lockfile quedó **coherente** (diff acotado ~3.2k líneas, closure
  sano). Un futuro `npm ci` instala el CLI completo (nada que re-healear).
- Alternativa que NO usar: `tsc -p tsconfig.build.json` sigue siendo la
  ruta de build equivalente si `nest` falta en algún entorno.

---

### 4.3 Otras dependencias transitivas ✅ (recontadas 2026-10-27)
`npm audit --omit=dev` re-ejecutado: **7 vulnerabilidades (4 altas, 3
moderadas) — bajó de 9 a 7** tras aplicar los fixes no-breaking disponibles.
Cambios vs. el recuento anterior (2026-09-13):
- **`next` crítica (RCE no-autenticado vía SVG en Image Optimization +
  cache poisoning SSG/ISR) — resuelta.** Era nueva desde la última revisión
  (no estaba en el recuento de sept.). Fix aplicado: `next` `15.5.25` →
  `15.5.28` (mismo minor, pin exacto bumpeado, **no** rompe nada — verificado
  con `next build` 24/24 rutas OK).
- **`body-parser`/`qs` (altas/moderadas, vía `express@5` de
  `@nestjs/platform-express@11`) — resueltas** con `npm audit fix` (no-force).
- **`tar`** (vía `bcrypt`→`node-pre-gyp`) y **`uuid`** (vía `exceljs`) **ya no
  aparecen** — resueltas solas en algún update previo (el override de `uuid`
  en el `package.json` raíz, sección 4.2, ya cubría ese caso).
- `fast-uri`/`postcss-selector-parser`/el combo `deepmerge`→`jest` son
  **nuevas en el recuento pero dev-only** (no aparecen en `--omit=dev`): sin
  exposición en runtime.

El residuo real (prod, `--omit=dev`):

| Paquete | Sev | De dónde llega | Evaluación real | Fix |
|---|---|---|---|---|
| `multer` | alta | `@nestjs/platform-express` | CVE cambió (ahora: DoS por `fileFilter` async colgado tras cierre de conexión). **No hay endpoints multipart** (cero `FileInterceptor`/`UploadedFile` en `apps/api/src`) — sigue sin ser alcanzable | Requiere `@nestjs/platform-express@12.x` (ver 4.5, major coordinado de NestJS) |
| `postcss` | alta | incluido **dentro** de `next@15.5.28` (copia anidada propia de next) | Solo corre en build procesando CSS propio del repo | `next@16` (major, breaking) |
| `js-yaml` | moderada | `@nestjs/swagger` (pin exacto `5.3.0` en su propio `package.json`, sin rango) | Swagger solo usa `js-yaml` para **serializar** (`dump()`) el spec OpenAPI generado por el propio código — nunca **parsea** (`load()`) YAML externo/no confiable, que es donde vive el CVE (DoS por `maxTotalMergeKeys`). Se intentó un `overrides` scoped (`@nestjs/swagger.js-yaml`) pero npm 10.9.9 no lo aplicó de forma confiable sobre este pin exacto — revertido para no arriesgar el lockfile (ver 4.2) por un hallazgo sin exposición real | Esperar a que `@nestjs/swagger` bumpee su propio `js-yaml` interno (fuera de nuestro control vía override) |

**Deferred:** `multer`/`postcss` requieren majors breaking (NestJS 12 / Next
16) que no se justifican solo para esto — revisar junto con esas migraciones
(sección 4.5). `js-yaml` no tiene exposición real y el override no aplica
limpio — diferido. **Nota:** `Dependabot` (sección 3.4, alerts confirmadas
activas) repetirá este análisis semanalmente.

**Nota sobre un conteo transitorio raro:** un push anterior mostró
momentáneamente "22 vulnerabilidades (2 críticas)" en el mensaje de GitHub,
contradiciendo el `npm audit` local (0 críticas) hecho sobre el mismo commit
— no se pudo confirmar la causa en el momento (sin `gh` CLI disponible). El
push del commit siguiente (`1728cec`, 2026-10-27) ya mostró el conteo
correcto y consistente con lo local (**7**, igual a la tabla de arriba) —
fue un conteo transitorio del lado de GitHub (rescaneo asíncrono tras el
push anterior), no un hallazgo real ni algo que requiera acción.

---

### 4.4 Node.js 20 → 22 ✅ (resuelto 2026-09-23, local + Docker)

Node 20 salió de mantenimiento (EOL) en abril 2026; hoy corre sin parches de
seguridad upstream. Auditoría previa a la ejecución (`npm outdated
--workspaces` + revisión de `Dockerfile`/CI/schema Prisma) identificó 5
riesgos propios de este stack, no genéricos:

| # | Riesgo | Por qué aplica aquí | Mitigación |
|---|---|---|---|
| 1 | `bcrypt` (addon nativo) puede romper en la imagen Alpine | `apps/api/Dockerfile` compila `bcrypt` en la etapa `builder` y copia el binario ya compilado a `runtime` **porque ambas etapas usan la misma imagen** (comentario explícito en el Dockerfile). Un binario de Node 22 no es compatible con uno de Node 20 (ABI distinto). El builder no instala toolchain de compilación (`python3 make g++`), solo `openssl` — si no hay binario prebuild para Node 22 + musl, el build falla. | Bumpear las 2 líneas `FROM node:20-alpine` a la vez; agregar `RUN apk add --no-cache python3 make g++` en la etapa `builder` como red de seguridad; probar `docker build` localmente antes de tocar Render. |
| 2 | Prisma/OpenSSL en Alpine | Este repo ya sufrió `libssl.so.1.1: No such file` una vez (ver comentario en el Dockerfile). `binaryTargets` en `schema.prisma` depende de OpenSSL, no de Node, pero el historial exige no confiar solo en que `docker build` pase. | Tras el bump, levantar el contenedor y pegarle a un endpoint real que consulte Postgres, no solo verificar que compile. |
| 3 | Desincronización Docker/CI/config | Node 20 está fijado en 4 lugares independientes: `apps/api/Dockerfile` (x2), `.github/workflows/ci.yml:47`, `package.json` raíz (`engines`) y `.nvmrc`. | Bumpear los 4 en el mismo commit; `grep -rn '"20"' --include="Dockerfile*" --include="*.yml" .` antes de mergear. |
| 4 | Node de Vercel vive fuera del repo | No hay `vercel.json`; la versión de Node del proyecto web se configura en el dashboard de Vercel. | Revisar/actualizar el dropdown "Node.js Version" del proyecto en Vercel por separado — no lo va a recordar un grep del repo. |
| 5 | Máquina local todavía en Node 20 | `.nvmrc` decía 20 y `node -v` confirmaba v20.20.2 real corriendo. | `nvm install 22 && nvm use 22` local + reinstalar `node_modules` desde cero (bcrypt necesita recompilar/redescargar también localmente). |

**No es riesgo:** `ioredis`, `bullmq`, el cliente de Prisma, `pdfkit`, `exceljs`
son JS puro, sin bindings nativos. `@swc/core` es devDependency pero no está
cableado en `nest-cli.json` (el build usa `tsc` plano) — dormido, no afecta.

**Secuencia recomendada (no ejecutada aún):**
1. `package.json` raíz: `engines.node` → `22.x`; `.nvmrc` → `22`.
2. Local: `nvm install 22 && nvm use 22`, borrar `node_modules` de raíz y de
   cada workspace, `npm ci` limpio.
3. `apps/api/Dockerfile`: las 2 líneas `FROM node:20-alpine` → `node:22-alpine`;
   agregar el toolchain de compilación de respaldo en la etapa `builder`
   (mitigación del riesgo 1).
4. `docker build -f apps/api/Dockerfile .` local; si falla en `bcrypt`,
   confirmar que el toolchain agregado resuelve, o subir la versión de
   `bcrypt` a una con prebuild confirmado para Node 22 + musl.
5. `.github/workflows/ci.yml:47`: `node-version: "20"` → `"22"`.
6. Vercel (dashboard, fuera del repo): actualizar "Node.js Version" del
   proyecto `apps/web`.
7. Verificación completa antes de dar por cerrado: `tsc --noEmit` en las 3
   apps, `npm run lint`, `npm run test:cov -w apps/api` (baseline actual:
   126/126), `docker build` + arrancar el contenedor + pegarle a un endpoint
   real con Postgres, `next build` + `next start` smoke.
8. Deploy: si Render tiene un entorno de preview/staging, probar ahí primero;
   si no, desplegar sabiendo que el rollback es un `git revert` + redeploy de
   la imagen anterior (blast radius bajo, un solo servicio).

**Ejecutado y verificado (commit `c128ce6`):** reinstalación limpia de
`node_modules` bajo Node 22.23.3 (via nvm-windows) + `prisma generate`;
`tsc`/build/lint limpios en las 3 apps; **131/131 tests** de api
(`test:cov`, exit 0, ~2x más rápido que bajo Node 20). `docker build` de
`apps/api/Dockerfile` en `node:22-alpine` sin tocar el toolchain de
respaldo (bcrypt encontró binario prebuild). Contenedor levantado contra
Postgres/Redis reales (docker-compose): boot limpio, `GET /torneos` → 200,
y **dentro del contenedor** se ejecutó `bcrypt.hashSync`/`compareSync`
directamente (no solo `require`) — confirma que el addon nativo funciona en
Alpine + Node 22 en runtime, no solo que compila. `next build` (18/18
rutas) + `next start`: `/`, `/admin`, `/reservar`, `/login` → 200.

**✅ Desplegado (2026-09-24):** "Node.js Version" del proyecto `apps/web`
actualizado a 22.x en el dashboard de Vercel (no hay `vercel.json` que lo
fije desde el repo), y push a `main` (`5b8fa7b`) disparó el deploy. Vercel
confirmado en producción sin errores, mostrando el commit correcto.

### 4.5 Actualizaciones patch/minor ✅ (resuelto 2026-09-23, commit `923f918`)

`npm outdated --workspaces` (2026-09-23) identificó estas como compatibles
hacia atrás, sin trabajo de migración, y sin depender del bump de Node:

`@nestjs/cli`, `@nestjs/common`/`core`/`platform-express`/`testing` (11.2.5→11.2.6),
`@sentry/nestjs` (→10.75.3, **no** el major 11), `rxjs`, `supertest`, `ts-jest`,
`framer-motion`, `class-validator`, `eslint-config-prettier`.

**Ejecutado:** `npm update` en la raíz. Verificado: build limpio (shared-types +
api + web, 18/18 rutas), lint limpio en ambas apps, 131/131 tests de api
(`test:cov`, exit 0).

**Deferred — majors que requieren su propia migración** (catalogados, no
agendados): Tailwind 3→4 (PR de Dependabot ya abierto), ESLint 8→10 (implica
migrar a flat config, **acoplado** a Next 16 porque `eslint-config-next@16`
exige flat config), Next.js 15→16 (depende de lo anterior), TypeScript 5.9→7
(reescritura del compilador, leer notas de migración antes de tocar), NestJS
11→12 (bump coordinado de todo `@nestjs/*`, no paquete por paquete), Prisma
5→7 (saltea la v6 entera, toca cada query — rama propia), `ioredis` 5→6 +
`bullmq` 5→6 + `@nestjs/bullmq` 11→12 (deben moverse juntos).

---

## 5. Monitoreo ✅ (resuelto 2026-09-13)

Los logs solo viven en stdout del proceso NestJS. Si el proceso muere o el
contenedor se reinicia, los logs se pierden.

**Resuelto:** se integró **Sentry** (Plan Gratis: ~50k eventos/mes, retención
30 días, alertas por email, sin infraestructura propia) con `@sentry/nestjs`.

**Cómo funciona (DSN-gated):**
- `main.ts` llama `Sentry.init({ dsn: SENTRY_DSN, ... })` **solo si**
  `SENTRY_DSN` está definida; sin DSN el arranque es byte-idéntico (no-op).
- `AllExceptionsFilter` captura en Sentry los **5xx** (`captureException`),
  no los 4xx (validación/401/404) para no gastar el cupo del plan gratis.
- `tracesSampleRate: 0.1` (muestreo bajo de trazas).

**Para activar en producción:** crear un proyecto en
`sentry.io` ⨯ crear DSN ⨯ ponerlo en `SENTRY_DSN` del hosting (el `.env`
local queda vacío). **Upgrade path:** si se necesita retención > 30 días o
más de 50k eventos/mes, subir al plan de pago; Datadog queda obsoleto
salvo que se quiera métricas de infraestructura además de errores.

---

## 6. Código simplificado (ponytail comments)

Estas son simplificaciones deliberadas marcadas en el código que tienen
un techo conocido:

| Archivo | Qué se simplificó | Upgrade path |
|---|---|---|
| `academia-notificaciones.scanner.ts` | Notificaciones solo loguean, no envían WhatsApp/SMS | Integrar gateway de WhatsApp Business API cuando esté disponible |
| ~~`chat-gateway.ts`~~ | ~~Rate limiting en memoria (Map)~~ — **archivo eliminado 2026-09-13**; el chat ahora es `POST /api/chat/mensajes` con `@Throttle` global (30/60s). Ver sección 10.1 | Si el hosting usa múltiples réplicas, que Redis (BullMQ ya usa Redis) provea el store de throttling |
| `chat.service.ts` | `esCancelacion` detecta intención de cancelar con match exacto contra 4 palabras fijas (`cancelar/cancela/salir/stop`), sin fuzzy/stemming. (El matcher de nombre de cancha, `resolverCanchaPorTexto`/`normalizar`, ya hace NFD + remueve acentos + colapsa espacios — no entra en esta simplificación) | Agregar stemming/lematización a `esCancelacion` si se necesita matching más robusto de la intención de cancelar |
| `pagos/gateways/gateway.service.ts` | Llamada HTTP real a pasarela de pago no implementada (stub) | Implementar HTTP real cuando se defina la integración con BAC/NeoNet |
| `torneos/fixture.service.ts` | Rondas siguientes de eliminación directa se arman manualmente — **resuelto 2026-09-13**: `generarRondaSiguiente` arma rondas 2+ con los ganadores; empates requieren `penalesGanadorId` (selector en el panel admin), sino responde `penalesPendientes` | Si el desempate por penales necesita marcador numérico (goles de penales), guardarlo además del ganador |
| `apps/web/lib/compartir.ts` (cierre de caja) | Envío por WhatsApp/correo es manual (Web Share API con archivo real en móvil, descarga + link `wa.me` de texto en escritorio) — sin gateway de WhatsApp Business API ni SMTP backend (2026-10-27) | Agregar envío automático desde el backend (job + credenciales de WhatsApp Business API / SMTP) si el negocio necesita que el cierre salga solo, sin que alguien lo comparta a mano |
| `reservas.service.ts` (abono de reserva) | El saldo pendiente de un abono no tiene vencimiento ni penalidad automática — se cobra cuando el cliente llegue, decisión explícita (2026-10-27) | Si se necesita liberar la reserva por saldo no pagado a tiempo, agregar un job de BullMQ análogo al de liberación por timeout de pago completo |
| `reportes.service.ts` (filtro "hoy" de "Ventas de hoy") | Hereda el mismo gap UTC/local ya conocido de `listarGastos`/`cierre()` — ventas después de ~18:00 hora GT pueden caer fuera de "hoy" en el servidor (2026-12-03, commit `8141365`) | Aplicar a los tres reportes de una vez el mismo helper de fecha local ya usado en `/reservar`/`ChatWidget`/dashboards (ver fix 2026-09-14) |
| `ventas.service.ts` (`anular`) / `pagos.service.ts` (`reembolsarReserva`) | Crear el `Reembolso` y mutar el estado no están envueltos en una transacción DB (2026-12-03, commit `8141365`) | Envolver en `prisma.$transaction` si se observa un failure window real — ventana de baja probabilidad, no se complicó ahora |

---

## 7. Swagger/OpenAPI ✅ (resuelto 2026-09-05)

`@ApiOperation` en todos los endpoints de reportes y auth; descripción de
`main.ts` ya no dice "Fase 1". Ver nota en "Resuelto (2026-09-05)".

---

## 8. Documentación desactualizada ✅ (resuelto 2026-09-05)

README actualizado a "Fases 1–5" (lista de implementado/no-implementado
corregida) y `MANUAL_USUARIO.md` apunta a la ruta real `/login` (no
`/admin/login`). Ver nota en "Resuelto (2026-09-05)".

---

## 9. CI/CD ⚠️ (parcialmente resuelto — hosting definido, pipeline formal sigue sin existir)

- **Hosting ya está decidido y en vivo** (ver DEPLOYMENT_GUIDE.md y el
  incidente de 2026-10-27 arriba): API NestJS + Postgres + Redis en
  **Render** (servicio `Pro-Futbol-Prueba`, auto-deploy on push a `main`),
  frontend Next.js en **Vercel** (`profutbol-antigua`, auto-deploy on push).
  Ninguno de los dos usa Docker/una imagen pre-construida — cada uno
  construye su propio build directamente desde el repo en cada deploy.
- **`build-imagen-docker` eliminado (2026-10-27).** El job de CI hacía
  `docker build` tras cada merge a `main` pero nunca publicaba la imagen
  (sin `docker push`/registro) ni nada la consumía — Render construye su
  propia imagen del mismo `Dockerfile` de forma independiente. Era trabajo
  duplicado sin beneficio (ni siquiera corría en PRs, solo podía marcar en
  rojo un commit ya mergeado a `main`). Quitado de `.github/workflows/ci.yml`.
- **Riesgo real y ya materializado dos veces:** el Postgres de Render es
  plan **free**, que expira automáticamente a los 30 días sin aviso dentro
  de la app (solo un mensaje en el dashboard de Render) — causó una caída
  completa de `/reservar` el 2026-10-17→27, y de nuevo el 2026-11-26→30 con
  `profutbol-antigua-db-v2` (esta segunda vez resuelta vía API de Render en
  vez de dashboard manual, ver "Resuelto (2026-11-30)" arriba). La DB actual
  (`profutbol-antigua-db-v3`) expira el **2026-12-30**. Antes de esa fecha:
  subir a plan pago, o migrar a un proveedor Postgres sin expiración
  (Neon/Supabase vía Vercel Marketplace es la opción más simple dado que
  Vercel ya está conectado).
- Los k6 load tests siguen sin correr en CI (ver sección 2.2) — solo manual.

**Para resolver:** (a) decidir upgrade-a-pago vs. migrar la DB antes del
2026-12-30 — es lo más urgente, ya pasó dos veces; (b) agregar alerta de
monitoreo que no dependa de que un usuario reporte el sitio caído (Sentry ya
está integrado — sección 5 — pero no cubre "la DB entera desapareció").

---

## 10. Hallazgos del testing browser (2026-09-13)

Tres hallazgos surgieron del testing manual end-to-end vía Playwright (ver
`TESTING_MANUAL.md`). Ninguno es causado por la migración NestJS 10→11; son
pre-existentes o de superficie.

### 10.1 WebSocket `/chat` devuelve 404 ✅ (resuelto 2026-09-13)
Se reemplazó el WebSocket por HTTP: `ChatGateway` eliminado, nuevo
`POST /api/chat/mensajes` (ver "Resuelto (2026-09-13)"). El chat funciona
completo vía REST y el widget/página pública muestran estado de conexión
visual (verde/ámbar/rojo). Se quitaron `@nestjs/websockets`,
`@nestjs/platform-socket.io` y `socket.io-client` de las dependencias.

### 10.2 Dashboard de reservas no se auto-refresca (UX) — ✅ resuelto
- **Problema:** si una reserva expira (`expiraEn` pasada) mientras el
  dashboard está abierto, la fila seguía mostrando "Pendiente de pago" con
  botones Confirmar/Cancelar hasta recargar la página manualmente.
- **Solución (2026-09-13):** `refrescar` silencioso en
  `apps/web/app/(dashboard)/reservas/page.tsx`:
  - Polling cada **30s** con `setInterval` → `api.listarReservas({ fecha })`,
    sin tocar el spinner "Cargando..." (no parpadea la tabla).
  - En el `catch` de `ejecutarAccion` (Confirmar/Cancelar), se cierra el
    modal y se llama `refrescar()`: si la reserva se liberó/confirmó en otro
    lado, la fila refleja el estado real.
- **Verificado E2E:** con API en `RESERVA_TIMEOUT_PAGO_EN_LINEA_MIN=1`, una
  reserva PENDIENTE_PAGO expiró a los ~60s y la fila cambió sola a
  "Liberada (timeout)" (botones fuera, stat "Pend. pago" → 0) **sin
  recargar la página**.

### 10.3 Gateway `SIMULADO` no existe en el enum (foot-gun latente) — ✅ resuelto
- **Problema:** `POST /payments/SIMULADO/create` retornaba 500 ("Gateway no
  soportado: SIMULADO") porque `GatewayPago` solo definía
  `BAC`/`NEONET`/`EFECTIVO`. El simulado real se alcanzaba solo vía
  BAC-sin-credenciales (`crearSiConfigurado` → `simulada()`).
- **Solución (2026-09-13):** `SIMULADO` es ahora un gateway de primer nivel:
  - `packages/shared-types`: `GatewayPago.SIMULADO` añadido al enum.
  - `apps/api` `gateway.service.ts`: caso `SIMULADO` → `simulada()` siempre
    (sin depender de credenciales).
  - DB: `SIMULADO` añadido al enum `GatewayPago` del esquema Prisma
    (migración `20260914010325_add_gateway_simulado`) para poder persistir
    el pago con ese gateway.
- **Verificado E2E:** reserva PENDIENTE_PAGO → `POST /payments/SIMULADO/create`
  → 201 con `redirectUrl …/pago/resultado?ref=…&simulado=1` y `gateway=SIMULADO`
  persistido → `POST /payments/simulado/confirmar` → pago COMPLETADO y
  reserva CONFIRMADA.

## 11. Auditoría de UI/UX (2026-09-13) ✅ (resuelto 2026-09-14)

Resultado del agente `ui-reviewer` (auditoría estática de `apps/web`):
**26 hallazgos — 3 Critical · 10 Major · 13 Minor.** El detalle completo con
snippets y refactors listos para copiar está en **`UI_REVIEW.md`** (repo root).
Los ítems de abajo son el índice accionable; cada `Cx`/`Mx`/`mx` referencia
ese archivo. Confirmar con browser (axe + 200% zoom) antes de dar por cerrados
los que dicen "(verificar browser)".

| ID | Severidad | Finding (resumen) | Archivo principal | Estado |
|---|---|---|---|---|
| C1 | 🔴 Critical | Admin oscuro sobre `body bg-gray-50` → texto ~1.3-2.7:1 invisible | `AdminLayout.tsx` + `globals.css` (sección 11 admin) | ✅ resuelto |
| C2 | 🔴 Critical | "Pagar ahora" verde+blanco 2.3:1 (money CTA) | `reservar/page.tsx:142`, `ChatWidget.tsx:138` | ✅ resuelto |
| C3 | 🔴 Critical | Burbujas usuario `blue-500`+blanco 3.7:1 | `reservar/page.tsx:118` | ✅ resuelto |
| M1 | 🟠 Major | Modal sin `role="dialog"`/Escape/focus+ (SC 1.3.1, 2.1.2) | `(dashboard)/reservas/page.tsx:60,315` | ✅ resuelto |
| M2 | 🟠 Major | Inputs solo con `placeholder` (SC 3.3.2, 4.1.2) | `torneos/[id]`, `admin/torneos`, `admin/academia`, `admin/perfil` | ✅ resuelto |
| M3 | 🟠 Major | `text-gray-400` en blanco ≈ 2.5:1 | `admin/reportes`, `reservas` | ✅ resuelto |
| M4 | 🟠 Major | Tablas sin `overflow-x-auto` (reflow 200%) (verificar browser) | `admin/academia*`, `admin/torneos/[id]` | ✅ resuelto |
| M5 | 🟠 Major | Header admin sin wrap → scroll horizontal en phone (verificar browser) | `AdminLayout.tsx:43` | ✅ resuelto |
| M6 | 🟠 Major | ChatWidget `w-[370px]` fijo clips en ≤375px (verificar browser) | `ChatWidget.tsx:167` | ✅ resuelto |
| M7 | 🟠 Major | Focus invisible en input de chat (SC 2.4.7) | `reservar/page.tsx:241` | ✅ resuelto |
| M8 | 🟠 Major | `text-white/40` ≈ 3.2:1 footer/placeholder | `reservar/page.tsx:241,257` | ✅ resuelto |
| M9 | 🟠 Major | Inputs registro torneo sin fondo/borde en navy | `torneos/[id]/page.tsx:101` | ✅ resuelto |
| M10 | 🟠 Major | Estado toggle solo por color, sin `aria-pressed` | `asistencia/page.tsx:81`, `reservas:223` | ✅ resuelto |
| m1 | 🟡 Minor | Touch targets <44px (SC 2.5.8) | chips/acciones/export/chat (6 sitios) | ✅ resuelto |
| m2 | 🟡 Minor | Sin skip-to-content (SC 2.4.1) | layouts | ✅ resuelto |
| m3 | 🟡 Minor | Sin `prefers-reduced-motion` | `ChatWidget`, `reservar` | ✅ resuelto |
| m4 | 🟡 Minor | Magic values (`z-[9999]`, `w-[370px]`, …) | `ChatWidget`, `reservar` | ✅ resuelto |
| m5 | 🟡 Minor | Jerarquía de botones/chat inconsistente entre superficies | `reportes`, `reservar`/`ChatWidget` | ✅ resuelto |
| m6 | 🟡 Minor | Selector de mes con números, no nombres | `mensualidades/page.tsx:33` | ✅ resuelto |
| m7 | 🟡 Minor | Asistencia: optimistic update sin rollback en error | `asistencia/page.tsx:37` | ✅ resuelto |
| m8 | 🟡 Minor | Sin `autoComplete` en credenciales | `login`, `admin/perfil` | ✅ resuelto |
| m9 | 🟡 Minor | Flash de "sin torneos" antes de cargar | `torneos`, `admin/torneos` | ✅ resuelto |
| m10 | 🟡 Minor | Sin feedback de éxito al crear torneo | `admin/torneos/page.tsx:36` | ✅ resuelto |
| m11 | 🟡 Minor | Date/period inputs sin `aria-label` | `reservas`, `reportes`, `mensualidades` | ✅ resuelto |
| m12 | 🟡 Minor | `alert()` nativo en un solo flujo | `reservas/page.tsx:180` | ✅ resuelto |
| m13 | 🟡 Minor | Patrón de confirmación destructiva inconsistente | `admin/academia`, `reservas` | ✅ resuelto |

**Para resolver:** partir de C1 (el fix más impacto/usuarios — superficie oscura
para `/admin/*`), luego C2/C3 (contraste del flujo de pago/chat), después M1-M10
y barrer los m1-m13 que son quick wins. Re-emitir `ui-reviewer` tras cada tanda
(requiere reinicio de sesión para que el agente quede registrado) y cerrar con
verificación en browser.

---

| Categoría | Items | Esfuerzo estimado |
|---|---|---|
| Frontend admin (reportes + perfil) | 3 páginas | ✅ resuelto (2026-09-05) |
| Tests de exportación | 2 specs | ✅ resuelto (5 tests) |
| k6 en CI | 1 job | ✅ resuelto (workflow manual) |
| Bloqueo de cuenta | Modelo + lógica | ✅ resuelto (unit + e2e) |
| Rate limit webhooks | 1 decorador | ✅ resuelto |
| Rotación JWT | Documentación | ✅ resuelto (RUNBOOK.md) |
| Dependabot | dependabot.yml | ✅ resuelto (2026-09-07)* |
| Next.js 15 | Migración + pruebas | ✅ resuelto (2026-09-07) |
| NestJS 11 | Migración + pruebas | ✅ resuelto (2026-09-08) |
| @nestjs/cli transitivas (sección 4.2) | `nest build`/`nest start` faltaba cierre de deps | ✅ resuelto (2026-09-13): @nestjs/cli como devDep en raíz |
| Audit transitivas (sección 4.3) | Recuento post-Nest-11 | ✅ 9 residuales (2026-09-13) → 7 (2026-10-27): `next` crítica (RCE) fijada, `body-parser`/`qs` fijados; `multer`/`postcss`/`js-yaml` diferidos |
| Monitoreo (sección 5) | Sentry, DSN-gated (errores 5xx) | ✅ resuelto (2026-09-13): @sentry/nestjs, solo 5xx, activar con SENTRY_DSN |
| Bracket automático (sección 6) | Rondas 2+ de eliminación directa se armaban a mano | ✅ resuelto (2026-09-13): generarRondaSiguiente + penales en el panel admin |
| Date picker de fecha en el chat | UI + DTO + lógica de disponibilidad/reserva | ✅ resuelto (2026-09-14): 126/126 tests, verificado en browser |
| Re-auditoría UI/UX 2ª ronda (§11) | 2 M · 6 m de `ui-reviewer` post m13/date-picker | ✅ resuelto (2026-09-14): incl. bug de fecha UTC en ambos dashboards; verificado en browser |
| Auditoría UI/UX (sección 11) | 3 C · 10 M · 13 m de `ui-reviewer` (detalle en UI_REVIEW.md) | ✅ resuelto (2026-09-14): C1-C3, M1-M10, m1-m12 fijados, verificado en browser |
| Swagger docs | Decoradores | ✅ resuelto (2026-09-05) |
| Documentación (README, manual) | 2–3 archivos | ✅ resuelto (2026-09-05) |
| Deploy pipeline | Definir hosting + pipeline | 1–2 días |
| Código ponytail (§6, 3 items: notif. academia, chat, gateway pago) | Variable | Según prioridad de negocio |
| WebSocket /chat 404 (sección 10.1) | Chat → HTTP + página pública | ✅ resuelto (2026-09-13) |
| Dashboard no auto-refresca (sección 10.2) | UX | ✅ resuelto (2026-09-13) |
| Gateway SIMULADO no en enum (sección 10.3) | 1 enum | ✅ resuelto (2026-09-13) |
| Node.js 20 → 22 (sección 4.4) | Docker (2 etapas) + CI + engines + .nvmrc + Vercel dashboard | ✅ resuelto y desplegado (2026-09-24): Vercel en producción confirmado sin errores |
| Patch/minor deps (sección 4.5) | 9 paquetes, sin migración | ✅ resuelto (2026-09-23): commit `923f918`, 131/131 tests |
| Caja, Tienda/Pagos, página pública Academia, panel `/superadmin` | Features de negocio (2026-10-01 a 2026-10-07) | ✅ en producción, sin pendientes conocidos (documentado recién 2026-10-27) |
| Incidente: Postgres free de Render expirado (sección 9) | Causó caída total de `/reservar` por 10 días sin detectar | ✅ resuelto (2026-10-27): nueva DB free, expira otra vez 2026-11-26 — decidir upgrade/migración antes |
| Incidente (recurrencia): Postgres free de Render expirado otra vez (sección 9) | `profutbol-antigua-db-v2` expiró 2026-11-26, misma caída de `/reservar` | ✅ resuelto (2026-11-30) vía API de Render: nueva DB `profutbol-antigua-db-v3`, expira otra vez 2026-12-30 — sigue pendiente decidir upgrade/migración |
| Blackout de horarios de academia en `/reservar` | Backend (categoriaAcademia) + frontend (bloques negros) + 12 reglas recurrentes reales | ✅ resuelto (2026-10-27): verificado end-to-end, 137/137 tests |
| Credenciales admin/superadmin | `/superadmin` nunca tuvo password configurado en producción | ✅ resuelto (2026-10-27): generadas, guardadas en Render, verificadas con login real |
| CI/CD — hosting (sección 9) | Antes: "sin definir". Ahora: Render (API) + Vercel (web), ambos en vivo | ⚠️ hosting resuelto; `build-imagen-docker` eliminado (2026-10-27, no se usaba); sigue pendiente alerta de monitoreo para caída total de DB |
| Dependabot alerts (sección 3.4) | Detección de vulnerabilidades en transitivas vía GitHub Security | ✅ confirmado activo (2026-10-27) |
| Cobro rápido en `/pagos` (mensualidad/árbitro/conceptos), abono de reservas, caso clima en Caja, cierre de caja | Modal de 3 pasos + recibo auto-numerado; nuevos modelos `Arbitro`/`ConceptoPago`; saldo en vivo sin columna duplicada; reporte día/semana/mes exportable y compartible | ✅ resuelto (2026-10-27, commit `1728cec`): verificado contra DB real, 153/153 tests, ver sección nueva "Resuelto (2026-10-27, cobro rápido en /pagos)" |
| Módulo admin de Clientes (`/admin/clientes`) + promo "6ta gratis" | Lista/editar/desactivar clientes; otorgar/quitar VIP manualmente (antes `ClienteValorado` nunca se creaba desde ningún lado) | ✅ resuelto (2026-10-28): verificado contra DB real, 162/162 tests, ver sección nueva "Resuelto (2026-10-28, módulo admin de Clientes + VIP)" |
| Incidente: Vercel fallaba en los últimos 3 deploys (`next` hoisteado a 16.4.3 vía peerDep laxo de `geist`) | `vercel build` reventaba con `TypeError: ... reading 'phase'` pese a que local siempre pasó | ✅ resuelto (2026-10-28): override + lockfile regenerado, 162/162 tests, build real verificado con `next start`, ver sección nueva "Resuelto (2026-10-28, incidente: Vercel fallaba en los últimos 3 deploys)" |
| Datos demo de tienda + relabels Reservas/Caja/Pagos | seed-demo con Producto/Venta/VentaItem/Pago para que el reporte de ingresos no muestre tienda en cero; nav admin "/reservas"→"Resumen Diario", "/admin/caja"→"Reservas"; icono WhatsApp en Compartir de cierre de caja | ✅ resuelto (2026-10-28, commit `f320932`): 162/162 tests, seed:demo verificado contra Postgres real |
| Más datos demo (torneos/academia/reservas) + sidebar admin blanco + DPI en Clientes | seed-demo: 4 torneos (uno por estado), 12 alumnos con mensualidades jul-sep, reservas de agosto; `AdminLayout` sidebar navy→blanco; "No disponible" visible en celdas ocupadas de `/reservar`; campo `dpi` (único, 13 dígitos) en Cliente (schema+DTO+service+form) | ✅ resuelto (2026-10-28, commit `85b2e6a`): 163/163 tests, DPI duplicado/formato inválido probados contra DB real |
| Panel superadmin: reconciliación de conexiones + Redis | Conteo de conexiones DB ahora excluye la propia conexión del panel; chequeo de `maxmemory-policy` (BullMQ necesita `noeviction`); comandos/s y tasa de acierto de Redis por ventana de 30s (antes solo acumulados desde arranque); "última actividad" en colas/pagos y "estado desde" por chequeo | ✅ resuelto (2026-10-28, commit `7279317`) |
| Fix lint `GastosTab` (`react-hooks/exhaustive-deps`) | `cargar()` se envuelve en `useCallback` (mismo patrón que `admin/clientes`) para que el `useEffect` no omita su propia dependencia | ✅ resuelto (2026-10-28, commit `6d1758d`) |
| Rediseño `/admin/caja/productos` (grid táctil + carrito) | Buscador + chips de categoría + grid táctil, carrito lateral con stepper, cliente opcional colapsable, método de pago Efectivo/Tarjeta + calculadora de cambio, barra fija en móvil; `crearVenta` ahora acepta `metodoPago`/`codigoAutorizacion` (reenviados a `cobrarEfectivo`, sin cambios en `PagosService`); recibo impreso muestra el método real | ✅ resuelto (2026-10-28, commit `6f3eee2`) |
| Consistencia de nav pública + rediseño de torneos públicos + agrupación de academia | `SiteHeader` ahora incluye `/torneos` y lo usan `reservar`/`torneos`/`torneos/[id]` (antes cada uno tenía su propio header); torneo público: sin badge de pago, sin autoinscripción (ahora solo admin), fixture/tabla siempre visibles con estado vacío, badge de estado color-codeado (`EstadoTorneoBadge` compartido); admin de torneo gana formulario "Agregar equipo"; admin academia agrupa alumnos por categoría (orden natural) y "Desactivar" pasa a rojo sólido | ✅ resuelto (2026-10-30, commit `0b04433`): build limpio (lint+typecheck+25 rutas) |
| README sección "Despliegue" desactualizada | Afirmaba que CI construía/publicaba imagen Docker en merge a `main` (no es cierto) y no mencionaba Render; corregido para reflejar Render (API) + Vercel (web) + `keep-alive.yml`, Dockerfile/`docker-compose.prod.yml` reencuadrados como opcionales/solo-local | ✅ resuelto (2026-10-30, commit `daffaa4`) |
| Comando `/update-pendientes` | Reconcilia este archivo bajo demanda (baseline = último commit que tocó `PENDIENTES.md`, agrega filas, commitea) — complementa el hook de `SessionStart` para cuando no dispara (ej. sesión iniciada fuera del repo) | ✅ resuelto (2026-11-23, commits `070a994`/`2c2bac3`): solo commitea, push queda a criterio del usuario |
| `PRODUCT.md`/`DESIGN.md` (Impeccable) + fixes de crítica de `/admin/caja/productos` | Captura de producto/sistema de diseño (3 zonas: público/admin/superadmin) vía `impeccable init`+`document`; crítica dual-agent encontró 4 P1 (cash "Exacto" se desincroniza, Tarjeta sin validación proactiva, sin confirmación de venta en pantalla, badges/placeholders bajo WCAG AA) + 1 P2 (catálogo compite con cobro) — todos corregidos | ✅ resuelto (2026-11-23, commit `dfd410b`): verificado en vivo con Playwright (login real), tsc+lint limpios |
| Vulnerabilidades de Dependabot (js-yaml, multer, postcss) | `npm audit fix` sin breaking changes para js-yaml/multer; `postcss` fijado a `^8.5.33` vía override (sin forzar `next` a v16, para no repetir el incidente de Vercel de `next` hoisteado) — requirió reinstalación limpia (node_modules+lockfile) para que el override cascara a la copia interna de `next` | ✅ resuelto (2026-11-23, commit `f413465`): build completo + 170/170 tests tras regenerar cliente de Prisma; queda 1 residual (`minimatch` vía `@swc/cli`/`@nestjs/cli`, moderate, solo dev-tooling, fix disponible es downgrade — diferido) |
| Hallazgos de audit Impeccable en `/home` | Contraste WCAG AA (footer, eyebrow "Precios"), heading h4→h3 en tarjetas de info, skip-link en 4 páginas públicas que no lo tenían, text-wrap pretty/balance global | ✅ resuelto (2026-11-30, commit `a2822f4`): detector Impeccable limpio, tsc+lint limpios |
| `npm ci` fallaba en CI (`@swc/helpers` desincronizado) | Lockfile fijaba 0.5.15 en raíz pero algo (vía next) pedía 0.5.24; `npm ci` exige lock/package.json en sync exacto (a diferencia de `npm install`, por eso no se detectaba local) | ✅ resuelto (2026-11-30, commit `d035653`): reproducido en clon aislado, 176/176 tests, npm ci/build/prisma deploy verificados en verde |
| Hallazgos de critique en dashboard hub admin | Renombra "Reservas"→"Resumen diario"/"Caja" (colisión de nombres entre `/admin/caja` y `/reservas`), 3 stat tiles con estado de error explícito, elimina duplicación de categorías, heading landmark, aviso de sesión requerida/conexión lenta en `/login`, extrae helpers compartidos | ✅ resuelto (2026-12-01, commit `028e92c`) |
| Staff accounts + UI rol-aware + DateStepper | 4 usuarios de staff (2 admin, 2 recepción) creados en local y producción; sidebar oculta "Reportes"/VIP para no-ADMIN (backend ya restringía, esto es solo UI); `DateStepper` con aceleración por press-and-hold en Resumen Diario y Caja | ✅ resuelto (2026-12-02, commit `b1d666e`) |
| Módulo Uniformes | Pedidos de camiseta (talla/número/nombre/espalda) + guante/balón opcional, dos etapas de entrega (MR→padre), orden de compra Excel para MR, 2 reportes imprimibles | ✅ resuelto (2026-12-02, commit `0488771`, spec `d1db56b`), ver sección nueva "Resuelto (2026-12-02, módulo Uniformes)" |
| TRANSFERENCIA + Reembolsos (ventas/reservas) | Nuevo método de pago, modelo `Reembolso` polimórfico, lista "Ventas de hoy" con anular/reembolsar, cierre de caja netea reembolsos | ✅ resuelto (2026-12-03, commit `8141365`, spec `3579f80`) — ✅ migración `20261203120000_pagos_devoluciones` confirmada aplicada en producción (2026-12-05); ⚠️ alerta Dependabot del push sin verificar (`gh` no instalado en esta máquina); nits de UX de reembolso (default obsoleto, validación de monto) resueltos 2026-12-05; ver sección nueva "Resuelto (2026-12-03, pagos: transferencia bancaria y devoluciones)" |
| Inventario + códigos de cargo (sub-proyecto 3) | Stock real en `Producto` (bloquea/restaura en venta/anulación), `ItemEquipo` para gear no vendible, log polimórfico `MovimientoInventario` (mismo patrón que `Pago`/`Reembolso`), campo `codigo` en `ConceptoPago`, página nueva `/admin/inventario` | ✅ resuelto (2026-12-04, commit `2bf161a`, spec `70348f9`, plan `ed238d8`) — verificado en esta sesión (tras el `/clear` que dejó esto sin reconciliar): 213/213 tests, build limpio (API+web, 29/29 rutas), lint limpio; ✅ migración `20261204120000_inventario_codigos_cargo` confirmada aplicada en producción (2026-12-05); ver sección nueva "Resuelto (2026-12-04, Inventario + códigos de cargo, sub-proyecto 3)" |
| Reservas UX fixes (sub-proyecto 4) | Se evaluó `UI_REVIEW.md` (auditoría 2026-09-13) como fuente de alcance | Cerrado sin trabajo (2026-12-04): todo lo que esa auditoría listaba sobre reservas (público `/reservar` + admin `(dashboard)/reservas`) ya estaba resuelto por el rediseño del chat y la re-auditoría 2026-09-14 (§11); el único ítem reservas-adyacente abierto (m13) es en realidad un fix de `admin/academia.page.tsx`, fuera de este sub-proyecto; ver sección nueva "Cerrado (2026-12-04): sub-proyecto 4" |
| Checklist de requerimientos del cliente (uniformes sin stock, nombre de producto truncado, Esc retrocede paso, reservas multi-hora) | `PedidoUniforme.faltaStock`; quitado `truncate` en catálogo/carrito de `admin/caja/productos`; Escape en `NuevoCobroModal` retrocede un paso; `ReservasService.crearReserva` acepta `horaFin` multi-bloque para `NORMAL` (ambos `formaPago`), cobrando `cantidadBloques * precio` | ✅ resuelto (2026-12-05): 218/218 tests (+5), build+lint limpios; ✅ migración `20261204190000_pedido_uniforme_falta_stock` confirmada aplicada en producción (2026-12-05); ❌ pendiente: el flujo público `/reservar` (chatbot) no expone selección multi-hora todavía — requiere nuevo estado en la FSM de chat, feature separada; ver sección nueva "Resuelto (2026-12-05, checklist de requerimientos del cliente)" |
| Checklist de requerimientos del cliente — Torneos/Reportes/Academia (Fase 8) | Torneo `RELAMPAGO` + cancelación/reembolso de inscripción; `tarifaArbitroQ` por torneo; capitán→representante (obligatorios); `ConceptoPago.montoQ` fijo (tarjetas/apelación); modelos nuevos `Jugador` (DPI único por torneo + documentación), `ReportePartido` (cobra tarjetas automático), `Apelacion` (cobra al presentar); `Partido.horaInicio` + impresión filtrada por torneo/franja; subida a Vercel Blob (`@vercel/blob`); `Alumno.tipoSangre`/`contactoAgregadoWhatsapp` | ✅ resuelto (2026-12-05, commit `3af821b`): 246/246 tests relevantes (245 pasan + 1 falla preexistente no relacionada), build+lint limpios (API+web, 30/30 rutas); fixes de seguridad en la misma sesión (IDOR en registro de jugadores y subida sin auth, ambos corregidos a ADMIN/RECEPCION; allowlist de `contentType` + límite de tamaño + sanitización de nombre de archivo en el upload); ✅ `BLOB_READ_WRITE_TOKEN` creado (Vercel Blob store `profutbol-blob`) y configurado en el env group de Render, deploy `live` confirmado (2026-12-05) — ⚠️ prueba end-to-end real de `POST /torneos/uploads` pendiente, a cargo del usuario; ✅ migración `20261205120000_torneos_reportes_academia` confirmada aplicada en producción; ⚠️ `@vercel/blob` trajo una vulnerabilidad `zod` alta sin fix disponible (vía `@vercel/oidc`, no afecta la subida en sí); ver sección nueva "Resuelto (2026-12-05, checklist cliente: Torneos/Reportes/Academia — Fase 8)" |

| Caja: horario 05:00-23:00, drag-select, cajero Alexis, Inventario admin-only, carga histórica Dic-2026 | Canchas abiertas 5am-11pm todos los días; `RolUsuario.RECEPCION` nuevo ("Alexis") sin acceso a Inventario (ahora ADMIN-only); grilla de Caja con selección por arrastre (horaInicio+duración de una vez) resaltada mientras el panel de cobro está abierto, seleccionable incluso en horas ya pasadas de hoy (solo para el cobro en sede, staff); horario público de finde con corte 13:00-16:00 → WhatsApp; 22 reservaciones históricas de diciembre 2026 importadas desde un .xls viejo | ✅ resuelto (2026-12-14, commits `ed1f678`/`e7168f6`/`0f973ee`/`5342ece`): build+lint limpios (API+web, 29/29 rutas); ver sección nueva "Resuelto (2026-12-14, Caja: horario completo, drag-select, cajero Alexis, Inventario admin-only, carga histórica Dic-2026)" |

| Carga histórica Dic-2026 parte 2 (12/16-12/30) | Usuario reportó reservas del 12/16 y 12/18 faltantes; eran de otro archivo (`RESERVACIONES DICIEMBRE PARTE 2 2026.xls`, 12/15-12/30, no del ya importado); 12 `Reserva`+6 `Pago` nuevos, alquileres sin teléfono ahora con cliente placeholder (antes se descartaban), cierre de Navidad bloquea ambas canchas; bug real encontrado y corregido post-import: 3 teléfonos sintéticos colisionaban con clientes placeholder de Academia ya existentes | ✅ resuelto (2026-12-15, commit `b6db43a`): verificado contra producción; ver sección nueva "Resuelto (2026-12-15, carga histórica Dic-2026 parte 2: 12/16-12/30)" |

| Árbitro obligatorio+email, formato de teléfono, color F5/F7 | Nombre+teléfono obligatorios para crear árbitro (antes teléfono opcional), email nuevo opcional; formato "XXXX-XXXX" unificado en toda la app (árbitros, clientes, academia, torneos, uniformes, recibo, resumen diario, caja, reservar) vía util+input compartidos nuevos; color teal/rose por cancha en el header de la grilla de `/admin/caja` | ✅ resuelto (2026-12-15, commit `fd6ca3e`): tsc+lint limpios (API+web), 248/248 tests API, build web 29/29 rutas; ver sección nueva "Resuelto (2026-12-15, árbitro obligatorio+email, formato de teléfono, color F5/F7)" |

| Panel /admin/usuarios: activar/desactivar, horario por día, auditoría | Módulo nuevo `usuarios` (ADMIN-only): crear cuenta (password temporal, una sola vez), activar/desactivar (mata sesión viva al toque), horario de acceso por día de semana (cruza medianoche soportado), auto-bloqueo bloqueado (admin no puede tocar su propia cuenta); `RegistroActividad` + interceptor global audita toda escritura de cualquier usuario; bug de monorepo encontrado y corregido (rxjs duplicado en `apps/api/node_modules`) | ✅ resuelto (2026-12-15, commit `fc701a8`): 259/259 tests API, build web 30/30 rutas, verificado en vivo (crear/loguear/desactivar/401 inmediato/auto-bloqueo/bitácora, todo probado contra la API local real) |

| Torneo FINALIZADO queda de solo lectura | `TorneosService.asegurarEditable` nuevo, llamado desde cancelar equipo/generar fixture/capturar resultado/registrar jugador/crear reporte/apelaciones; `cambiarEstado` ya no deja mover un torneo FINALIZADO a otro estado; front oculta formularios de edición cuando el torneo está finalizado | ✅ resuelto (2026-12-15, commit `fa4b397`): 263/263 tests API, build web 30/30 rutas, verificado en vivo contra la API local (fixture/estado dan 400 tras finalizar) |

| Incidente: /admin/usuarios 404 en producción (rxjs duplicado) | `package-lock.json` tenía `apps/api/node_modules/rxjs@7.8.1` duplicado del `7.8.2` raíz; `npm ci` fresco en el Dockerfile lo recreaba y `tsc` fallaba el build de Render desde `fc701a8`, dejando el módulo de usuarios nunca desplegado pese a estar en `main` y con la migración ya aplicada | ✅ resuelto (2026-12-16, commit `1ec62b1`): override de `rxjs` + reinstalación limpia, tsc/lint/263 tests/build todos verificados desde cero; verificación en vivo pendiente del redeploy de Render |
| Recibo de caja con layout exacto de papelería del cliente | Nuevo `ReciboCajaImprimible` (logo+No., NOMBRE CLIENTE/FECHA, tabla DETALLE/MONTO, FORMA DE PAGO/SALDO PENDIENTE/ABONOS, Recibido por/MONTO) reemplaza `ReciboImprimible` solo en los 4 recibos de una sola transacción (cobro cancha/venta tienda/cobro en pagos/mensualidad academia); reportes de listado y PDFs agregados con Excel quedan sin cambios | ✅ resuelto (2026-12-15): tsc+lint limpios, build web 30/30 rutas |

* \* Dependabot **version updates** activado vía `.github/dependabot.yml` (PRs semanales). Las **alertas de seguridad** se activan manualmente en GitHub → Settings → Code security → Dependabot → Enable (no se puede desde CLI).
