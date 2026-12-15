'use client';

import { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { EstadoApelacion, EstadoTorneo, type ApelacionDTO, type ArbitroDTO, type EquipoDTO, type JugadorDTO, type PartidoDTO } from '@profutbol/shared-types';
import { ApiError, api } from '../../../../../lib/api-client';

/**
 * Jugadores (roster + documentacion), reportes de partido (arbitro) y
 * apelaciones de un torneo, mas la impresion filtrada por franja horaria.
 */
export default function ReportesTorneoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [equipos, setEquipos] = useState<EquipoDTO[]>([]);
  const [partidos, setPartidos] = useState<PartidoDTO[]>([]);
  const [arbitros, setArbitros] = useState<ArbitroDTO[]>([]);
  const [error, setError] = useState('');
  const [finalizado, setFinalizado] = useState(false);

  useEffect(() => {
    api.listarEquiposDeTorneo(id).then(setEquipos).catch((e) => setError(e.message));
    api
      .obtenerTorneo(id)
      .then((t) => {
        setPartidos(t.partidos);
        setFinalizado(t.estado === EstadoTorneo.FINALIZADO);
      })
      .catch(() => {});
    api.listarArbitros(true).then(setArbitros).catch(() => setArbitros([]));
  }, [id]);

  // ---- Jugadores ----
  const [equipoJugadores, setEquipoJugadores] = useState('');
  const [jugadores, setJugadores] = useState<JugadorDTO[]>([]);
  const [formJugador, setFormJugador] = useState({ nombre: '', numero: '', dpi: '', esMenor: false });
  const [docIdFile, setDocIdFile] = useState<File | null>(null);
  const [docMenorFile, setDocMenorFile] = useState<File | null>(null);
  const [subiendoJugador, setSubiendoJugador] = useState(false);
  const [msgJugador, setMsgJugador] = useState('');

  useEffect(() => {
    if (!equipoJugadores) {
      setJugadores([]);
      return;
    }
    api.listarJugadores(equipoJugadores).then(setJugadores).catch(() => setJugadores([]));
  }, [equipoJugadores]);

  async function registrarJugador(e: React.FormEvent) {
    e.preventDefault();
    if (!equipoJugadores || !formJugador.nombre.trim() || !formJugador.dpi.trim() || !docIdFile) {
      setMsgJugador('Nombre, DPI y foto del documento son obligatorios.');
      return;
    }
    if (formJugador.esMenor && !docMenorFile) {
      setMsgJugador('La autorizacion/relevo es obligatoria para menores de edad.');
      return;
    }
    setSubiendoJugador(true);
    setMsgJugador('');
    try {
      const { url: documentoIdUrl } = await api.subirArchivoTorneo(docIdFile);
      const autorizacionMenorUrl = docMenorFile ? (await api.subirArchivoTorneo(docMenorFile)).url : undefined;
      await api.registrarJugador(equipoJugadores, {
        nombre: formJugador.nombre.trim(),
        numero: formJugador.numero ? Number(formJugador.numero) : undefined,
        dpi: formJugador.dpi.trim(),
        documentoIdUrl,
        esMenor: formJugador.esMenor,
        autorizacionMenorUrl,
      });
      setJugadores(await api.listarJugadores(equipoJugadores));
      setFormJugador({ nombre: '', numero: '', dpi: '', esMenor: false });
      setDocIdFile(null);
      setDocMenorFile(null);
      setMsgJugador('Jugador registrado.');
    } catch (err) {
      setMsgJugador(err instanceof ApiError ? err.message : 'No se pudo registrar al jugador.');
    } finally {
      setSubiendoJugador(false);
    }
  }

  // ---- Reporte de partido ----
  const [formReporte, setFormReporte] = useState({
    partidoId: '', equipoId: '', arbitroId: '', faltas: '0', tarjetasAmarillas: '0', tarjetasRojas: '0', expulsiones: '0',
  });
  const [fotoReporte, setFotoReporte] = useState<File | null>(null);
  const [subiendoReporte, setSubiendoReporte] = useState(false);
  const [msgReporte, setMsgReporte] = useState('');

  const partidoSeleccionado = partidos.find((p) => p.id === formReporte.partidoId);
  const equiposDelPartido = partidoSeleccionado
    ? equipos.filter((e) => e.id === partidoSeleccionado.localId || e.id === partidoSeleccionado.visitanteId)
    : [];

  async function crearReporte(e: React.FormEvent) {
    e.preventDefault();
    if (!formReporte.partidoId || !formReporte.equipoId || !formReporte.arbitroId || !fotoReporte) {
      setMsgReporte('Partido, equipo, arbitro y foto son obligatorios.');
      return;
    }
    setSubiendoReporte(true);
    setMsgReporte('');
    try {
      const { url: fotoUrl } = await api.subirArchivoTorneo(fotoReporte);
      await api.crearReportePartido({
        partidoId: formReporte.partidoId,
        equipoId: formReporte.equipoId,
        arbitroId: formReporte.arbitroId,
        faltas: Number(formReporte.faltas),
        tarjetasAmarillas: Number(formReporte.tarjetasAmarillas),
        tarjetasRojas: Number(formReporte.tarjetasRojas),
        expulsiones: Number(formReporte.expulsiones),
        fotoUrl,
      });
      setFormReporte({ partidoId: '', equipoId: '', arbitroId: '', faltas: '0', tarjetasAmarillas: '0', tarjetasRojas: '0', expulsiones: '0' });
      setFotoReporte(null);
      setMsgReporte('Reporte guardado. Las tarjetas ya se cobraron automaticamente.');
    } catch (err) {
      setMsgReporte(err instanceof ApiError ? err.message : 'No se pudo guardar el reporte.');
    } finally {
      setSubiendoReporte(false);
    }
  }

  // ---- Apelaciones ----
  const [equipoApelacion, setEquipoApelacion] = useState('');
  const [motivoApelacion, setMotivoApelacion] = useState('');
  const [apelaciones, setApelaciones] = useState<ApelacionDTO[]>([]);
  const [msgApelacion, setMsgApelacion] = useState('');

  useEffect(() => {
    if (!equipoApelacion) {
      setApelaciones([]);
      return;
    }
    api.listarApelaciones(equipoApelacion).then(setApelaciones).catch(() => setApelaciones([]));
  }, [equipoApelacion]);

  async function presentarApelacion(e: React.FormEvent) {
    e.preventDefault();
    if (!equipoApelacion || motivoApelacion.trim().length < 5) return;
    try {
      await api.presentarApelacion({ equipoId: equipoApelacion, motivo: motivoApelacion.trim() });
      setApelaciones(await api.listarApelaciones(equipoApelacion));
      setMotivoApelacion('');
      setMsgApelacion('Apelacion presentada y tarifa cobrada.');
    } catch (err) {
      setMsgApelacion(err instanceof ApiError ? err.message : 'No se pudo presentar la apelacion.');
    }
  }

  async function resolver(apId: string, estado: EstadoApelacion.APROBADA | EstadoApelacion.RECHAZADA) {
    await api.resolverApelacion(apId, estado);
    setApelaciones(await api.listarApelaciones(equipoApelacion));
  }

  // ---- Impresion filtrada ----
  const [horaInicioFiltro, setHoraInicioFiltro] = useState('');
  const [reportesImprimir, setReportesImprimir] = useState<Awaited<ReturnType<typeof api.listarReportesPartido>> | null>(null);

  async function cargarParaImprimir() {
    setReportesImprimir(await api.listarReportesPartido(id, horaInicioFiltro || undefined));
  }

  return (
    <div className="space-y-8">
      <div className="print:hidden">
        <Link href={`/admin/torneos/${id}`} className="text-sm text-navy hover:underline">
          ← Volver al torneo
        </Link>
        <h1 className="text-2xl font-bold mt-1">Jugadores, reportes y apelaciones</h1>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        {finalizado && (
          <div className="mt-3 bg-gray-100 border border-gray-300 text-gray-700 rounded-lg p-3 text-sm">
            Este torneo ya está finalizado: de solo lectura, no se pueden registrar jugadores, reportes ni apelaciones nuevas.
          </div>
        )}
      </div>

      <section className="print:hidden bg-white border border-gray-200 rounded-lg shadow-sm p-6 space-y-4">
        <h2 className="font-semibold">Jugadores por equipo</h2>
        <select value={equipoJugadores} onChange={(e) => setEquipoJugadores(e.target.value)} className="rounded-md border border-gray-300 px-3 py-2 text-sm">
          <option value="">Seleccionar equipo...</option>
          {equipos.map((eq) => (
            <option key={eq.id} value={eq.id}>{eq.nombre}</option>
          ))}
        </select>

        {equipoJugadores && (
          <>
            {jugadores.length > 0 && (
              <ul className="text-sm divide-y divide-gray-100">
                {jugadores.map((j) => (
                  <li key={j.id} className="py-1.5 flex items-center justify-between">
                    <span>{j.nombre} {j.numero != null && `#${j.numero}`} · DPI {j.dpi} {j.esMenor && '· Menor'}</span>
                    <a href={j.documentoIdUrl} target="_blank" rel="noreferrer" className="text-navy text-xs underline">Documento</a>
                  </li>
                ))}
              </ul>
            )}

            {!finalizado && (
            <form onSubmit={registrarJugador} className="flex flex-wrap items-end gap-3 pt-3 border-t border-gray-100">
              <label className="space-y-1">
                <span className="block text-xs text-gray-500">Nombre *</span>
                <input value={formJugador.nombre} onChange={(e) => setFormJugador({ ...formJugador, nombre: e.target.value })} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="block text-xs text-gray-500">Numero</span>
                <input type="number" min="0" value={formJugador.numero} onChange={(e) => setFormJugador({ ...formJugador, numero: e.target.value })} className="w-20 rounded-md border border-gray-300 px-3 py-1.5 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="block text-xs text-gray-500">DPI *</span>
                <input value={formJugador.dpi} onChange={(e) => setFormJugador({ ...formJugador, dpi: e.target.value })} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="block text-xs text-gray-500">Foto del DPI depositado *</span>
                <input type="file" accept="image/*" onChange={(e) => setDocIdFile(e.target.files?.[0] ?? null)} className="text-sm" />
              </label>
              <label className="flex items-center gap-2 text-xs text-gray-600">
                <input type="checkbox" checked={formJugador.esMenor} onChange={(e) => setFormJugador({ ...formJugador, esMenor: e.target.checked })} />
                Es menor de edad
              </label>
              {formJugador.esMenor && (
                <label className="space-y-1">
                  <span className="block text-xs text-gray-500">Autorizacion/relevo *</span>
                  <input type="file" accept="image/*" onChange={(e) => setDocMenorFile(e.target.files?.[0] ?? null)} className="text-sm" />
                </label>
              )}
              <button type="submit" disabled={subiendoJugador} className="px-3 py-1.5 bg-navy text-white rounded-md text-sm font-semibold disabled:opacity-50">
                {subiendoJugador ? 'Subiendo...' : 'Registrar jugador'}
              </button>
              {msgJugador && <p className="text-sm text-gray-600 w-full">{msgJugador}</p>}
            </form>
            )}
          </>
        )}
      </section>

      <section className="print:hidden bg-white border border-gray-200 rounded-lg shadow-sm p-6 space-y-4">
        <h2 className="font-semibold">Reporte de partido (arbitro)</h2>
        {!finalizado && (
        <form onSubmit={crearReporte} className="flex flex-wrap items-end gap-3">
          <label className="space-y-1">
            <span className="block text-xs text-gray-500">Partido *</span>
            <select value={formReporte.partidoId} onChange={(e) => setFormReporte({ ...formReporte, partidoId: e.target.value, equipoId: '' })} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm">
              <option value="">Seleccionar...</option>
              {partidos.map((p) => (
                <option key={p.id} value={p.id}>Jornada {p.jornada} — {p.localNombre ?? '?'} vs {p.visitanteNombre ?? '?'}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-gray-500">Equipo *</span>
            <select value={formReporte.equipoId} onChange={(e) => setFormReporte({ ...formReporte, equipoId: e.target.value })} disabled={!partidoSeleccionado} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm">
              <option value="">Seleccionar...</option>
              {equiposDelPartido.map((eq) => (
                <option key={eq.id} value={eq.id}>{eq.nombre}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-gray-500">Arbitro *</span>
            <select value={formReporte.arbitroId} onChange={(e) => setFormReporte({ ...formReporte, arbitroId: e.target.value })} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm">
              <option value="">Seleccionar...</option>
              {arbitros.map((a) => (
                <option key={a.id} value={a.id}>{a.nombre}</option>
              ))}
            </select>
          </label>
          {([
            ['faltas', 'Faltas'],
            ['tarjetasAmarillas', 'Amarillas'],
            ['tarjetasRojas', 'Rojas'],
            ['expulsiones', 'Expulsiones'],
          ] as const).map(([campo, etiqueta]) => (
            <label key={campo} className="space-y-1">
              <span className="block text-xs text-gray-500">{etiqueta}</span>
              <input
                type="number"
                min="0"
                value={formReporte[campo]}
                onChange={(e) => setFormReporte({ ...formReporte, [campo]: e.target.value })}
                className="w-20 rounded-md border border-gray-300 px-3 py-1.5 text-sm"
              />
            </label>
          ))}
          <label className="space-y-1">
            <span className="block text-xs text-gray-500">Foto del reporte *</span>
            <input type="file" accept="image/*" onChange={(e) => setFotoReporte(e.target.files?.[0] ?? null)} className="text-sm" />
          </label>
          <button type="submit" disabled={subiendoReporte} className="px-3 py-1.5 bg-navy text-white rounded-md text-sm font-semibold disabled:opacity-50">
            {subiendoReporte ? 'Guardando...' : 'Guardar reporte'}
          </button>
          {msgReporte && <p className="text-sm text-gray-600 w-full">{msgReporte}</p>}
        </form>
        )}
      </section>

      <section className="print:hidden bg-white border border-gray-200 rounded-lg shadow-sm p-6 space-y-4">
        <h2 className="font-semibold">Apelaciones</h2>
        <select value={equipoApelacion} onChange={(e) => setEquipoApelacion(e.target.value)} className="rounded-md border border-gray-300 px-3 py-2 text-sm">
          <option value="">Seleccionar equipo...</option>
          {equipos.map((eq) => (
            <option key={eq.id} value={eq.id}>{eq.nombre}</option>
          ))}
        </select>

        {equipoApelacion && (
          <>
            {apelaciones.length > 0 && (
              <ul className="text-sm divide-y divide-gray-100">
                {apelaciones.map((a) => (
                  <li key={a.id} className="py-2 flex items-center justify-between gap-3">
                    <span>{a.motivo} — <span className="font-semibold">{a.estado}</span></span>
                    {a.estado === EstadoApelacion.PENDIENTE && !finalizado && (
                      <span className="flex gap-2 shrink-0">
                        <button onClick={() => resolver(a.id, EstadoApelacion.APROBADA)} className="text-xs text-green-700 underline">Aprobar</button>
                        <button onClick={() => resolver(a.id, EstadoApelacion.RECHAZADA)} className="text-xs text-red-700 underline">Rechazar</button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!finalizado && (
            <form onSubmit={presentarApelacion} className="flex flex-wrap items-end gap-3 pt-3 border-t border-gray-100">
              <label className="flex-1 min-w-[260px] space-y-1">
                <span className="block text-xs text-gray-500">Motivo *</span>
                <input value={motivoApelacion} onChange={(e) => setMotivoApelacion(e.target.value)} className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm" />
              </label>
              <button type="submit" className="px-3 py-1.5 bg-navy text-white rounded-md text-sm font-semibold">
                Presentar y cobrar
              </button>
              {msgApelacion && <p className="text-sm text-gray-600 w-full">{msgApelacion}</p>}
            </form>
            )}
          </>
        )}
      </section>

      <section className="bg-white border border-gray-200 rounded-lg shadow-sm p-6 space-y-4">
        <div className="print:hidden flex flex-wrap items-end gap-3">
          <h2 className="font-semibold w-full">Imprimir reportes de partido</h2>
          <label className="space-y-1">
            <span className="block text-xs text-gray-500">Franja horaria (HH:mm, opcional)</span>
            <input type="time" value={horaInicioFiltro} onChange={(e) => setHoraInicioFiltro(e.target.value)} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm" />
          </label>
          <button onClick={cargarParaImprimir} className="px-3 py-1.5 border border-gray-300 rounded-md text-sm font-semibold">
            Cargar
          </button>
          {reportesImprimir && (
            <button onClick={() => window.print()} className="px-3 py-1.5 bg-navy text-white rounded-md text-sm font-semibold">
              Imprimir
            </button>
          )}
        </div>

        {reportesImprimir && (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-500 text-left">
                <th>Jornada</th>
                <th>Fecha</th>
                <th>Hora</th>
                <th>Equipo</th>
                <th>Arbitro</th>
                <th className="text-center">Faltas</th>
                <th className="text-center">Amarillas</th>
                <th className="text-center">Rojas</th>
                <th className="text-center">Expulsiones</th>
              </tr>
            </thead>
            <tbody>
              {reportesImprimir.map((r) => (
                <tr key={r.id} className="border-t border-gray-100">
                  <td>{r.jornada}</td>
                  <td>{r.fechaJuego ?? '—'}</td>
                  <td>{r.horaInicio ?? '—'}</td>
                  <td>{r.equipoNombre}</td>
                  <td>{r.arbitroNombre}</td>
                  <td className="text-center">{r.faltas}</td>
                  <td className="text-center">{r.tarjetasAmarillas}</td>
                  <td className="text-center">{r.tarjetasRojas}</td>
                  <td className="text-center">{r.expulsiones}</td>
                </tr>
              ))}
              {reportesImprimir.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-3 text-center text-gray-500">Sin reportes para este filtro.</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
