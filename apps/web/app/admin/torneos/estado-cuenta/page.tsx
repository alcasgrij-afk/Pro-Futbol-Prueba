'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { EstadoCuentaEquipoDTO, TorneoDTO } from '@profutbol/shared-types';
import { api } from '../../../../lib/api-client';

const ETIQUETA_ESTADO: Record<string, string> = {
  COMPLETADO: 'Pagado',
  PENDIENTE: 'Pendiente',
  FALLIDO: 'Fallido',
  CANCELADO: 'Cancelado',
};

function badgeEstado(estado: string | null) {
  if (!estado) return <span className="px-2 py-1 rounded text-xs bg-gray-100 text-gray-600">Sin cuota</span>;
  const estilo =
    estado === 'COMPLETADO' ? 'bg-green-100 text-green-800' : estado === 'PENDIENTE' ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800';
  return <span className={`px-2 py-1 rounded text-xs ${estilo}`}>{ETIQUETA_ESTADO[estado] ?? estado}</span>;
}

function formatoFecha(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString('es-GT', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
}

export default function EstadoCuentaTorneosPage() {
  const [torneos, setTorneos] = useState<TorneoDTO[]>([]);
  const [filas, setFilas] = useState<EstadoCuentaEquipoDTO[]>([]);
  const [torneoId, setTorneoId] = useState('');
  const [equipoId, setEquipoId] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.listarTorneos().then(setTorneos).catch(() => setTorneos([]));
  }, []);

  useEffect(() => {
    setCargando(true);
    setError('');
    api
      .obtenerEstadoCuentaTorneos({ torneoId: torneoId || undefined, equipoId: equipoId || undefined })
      .then(setFilas)
      .catch((e) => setError(e.message))
      .finally(() => setCargando(false));
  }, [torneoId, equipoId]);

  // Equipos disponibles para el selector "Equipo": solo los que ya aparecen en
  // las filas cargadas para el torneo elegido (evita un segundo fetch).
  const equiposDisponibles = useMemo(() => {
    const mapa = new Map(filas.map((f) => [f.equipoId, f.equipoNombre]));
    return [...mapa.entries()];
  }, [filas]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Estado de cuenta · Torneos</h1>
        <Link href="/admin/torneos" className="text-sm text-gray-600 hover:underline">
          Volver a torneos
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          <span className="text-gray-600">Torneo</span>
          <select
            value={torneoId}
            onChange={(e) => {
              setTorneoId(e.target.value);
              setEquipoId('');
            }}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm"
          >
            <option value="">Todos</option>
            {torneos.map((t) => (
              <option key={t.id} value={t.id}>{t.nombre}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-gray-600">Equipo</span>
          <select value={equipoId} onChange={(e) => setEquipoId(e.target.value)} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm">
            <option value="">Todos</option>
            {equiposDisponibles.map(([id, nombre]) => (
              <option key={id} value={id}>{nombre}</option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-gray-500 text-left">
              <th className="px-4 py-2">Equipo</th>
              <th className="px-4 py-2">Torneo</th>
              <th className="px-4 py-2 text-right">Monto</th>
              <th className="px-4 py-2 text-center">Estado</th>
              <th className="px-4 py-2">Fecha creación</th>
              <th className="px-4 py-2">Fecha confirmación</th>
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-500">Cargando...</td></tr>
            ) : filas.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-500">No hay equipos para este filtro.</td></tr>
            ) : (
              filas.map((f) => (
                <tr key={f.equipoId} className="border-t border-gray-100">
                  <td className="px-4 py-2 font-medium">{f.equipoNombre}</td>
                  <td className="px-4 py-2">{f.torneoNombre}</td>
                  <td className="px-4 py-2 text-right">Q{f.montoQ.toFixed(2)}</td>
                  <td className="px-4 py-2 text-center">{badgeEstado(f.estado)}</td>
                  <td className="px-4 py-2">{formatoFecha(f.creadoEn)}</td>
                  <td className="px-4 py-2">{formatoFecha(f.confirmadoEn)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
