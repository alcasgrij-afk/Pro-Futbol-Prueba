'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ArbitroDTO, ConceptoPagoDTO } from '@profutbol/shared-types';
import { api, ApiError } from '../lib/api-client';
import { formatTelefono } from '../lib/telefono';
import TelefonoInput from './TelefonoInput';

/**
 * Catalogos de los cobros manuales: arbitros y conceptos de pago. Es donde el
 * admin renombra los placeholders ("Otro 1/2") sin necesidad de un deploy —
 * los recibos ya emitidos conservan el nombre con el que se cobraron
 * (Pago.conceptoSnapshot). No hay borrado: se desactiva, porque los pagos
 * historicos referencian estos registros.
 *
 * Escribir requiere rol ADMIN (lo exige el backend); recepcion ve el listado.
 */
export default function CatalogosCobroTab() {
  const [arbitros, setArbitros] = useState<ArbitroDTO[] | null>(null);
  const [conceptos, setConceptos] = useState<ConceptoPagoDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nombreArbitro, setNombreArbitro] = useState('');
  const [telefonoArbitro, setTelefonoArbitro] = useState('');
  const [emailArbitro, setEmailArbitro] = useState('');
  const [nombreConcepto, setNombreConcepto] = useState('');
  const [editando, setEditando] = useState<
    | { tipo: 'arbitro'; id: string; nombre: string }
    | { tipo: 'concepto'; id: string; nombre: string; codigo: string; montoQ: string }
    | null
  >(null);

  const cargar = useCallback(() => {
    api
      .listarArbitros()
      .then(setArbitros)
      .catch(() => setArbitros([]));
    api
      .listarConceptosPago()
      .then(setConceptos)
      .catch(() => setConceptos([]));
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function ejecutar(accion: () => Promise<unknown>) {
    setError(null);
    try {
      await accion();
      setEditando(null);
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar el cambio.');
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-bold text-navy">Catálogos de cobro</h1>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <section className="space-y-2">
        <h2 className="text-sm font-bold text-navy">Árbitros</h2>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            placeholder="Nombre del árbitro"
            value={nombreArbitro}
            onChange={(e) => setNombreArbitro(e.target.value)}
            className="min-h-11 flex-1 min-w-[180px] rounded-md border border-gray-400 px-3 text-sm"
          />
          <TelefonoInput
            placeholder="Teléfono"
            value={telefonoArbitro}
            onChange={setTelefonoArbitro}
            className="min-h-11 w-40 rounded-md border border-gray-400 px-3 text-sm"
          />
          <input
            type="email"
            placeholder="Email (opcional)"
            value={emailArbitro}
            onChange={(e) => setEmailArbitro(e.target.value)}
            className="min-h-11 flex-1 min-w-[180px] rounded-md border border-gray-400 px-3 text-sm"
          />
          <button
            onClick={() =>
              ejecutar(async () => {
                await api.crearArbitro({
                  nombre: nombreArbitro.trim(),
                  telefono: telefonoArbitro,
                  ...(emailArbitro.trim() ? { email: emailArbitro.trim() } : {}),
                });
                setNombreArbitro('');
                setTelefonoArbitro('');
                setEmailArbitro('');
              })
            }
            disabled={nombreArbitro.trim().length < 2 || telefonoArbitro.length !== 8}
            className="min-h-11 px-4 bg-navy text-white rounded-md text-sm font-semibold disabled:opacity-50"
          >
            Agregar
          </button>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 divide-y divide-gray-100">
          {arbitros === null ? (
            <p className="px-4 py-3 text-sm text-gray-500">Cargando...</p>
          ) : arbitros.length === 0 ? (
            <p className="px-4 py-3 text-sm text-gray-500">Sin árbitros registrados.</p>
          ) : (
            arbitros.map((a) => (
              <div key={a.id} className="flex items-center gap-2 px-4 py-2 text-sm">
                {editando?.tipo === 'arbitro' && editando.id === a.id ? (
                  <>
                    <input
                      type="text"
                      value={editando.nombre}
                      onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
                      className="min-h-9 flex-1 rounded-md border border-gray-400 px-2 text-sm"
                    />
                    <button
                      onClick={() => ejecutar(() => api.actualizarArbitro(a.id, { nombre: editando.nombre.trim() }))}
                      className="min-h-9 px-3 bg-navy text-white rounded-md text-xs font-semibold"
                    >
                      Guardar
                    </button>
                    <button onClick={() => setEditando(null)} className="min-h-9 px-3 text-xs text-gray-600">
                      Cancelar
                    </button>
                  </>
                ) : (
                  <>
                    <span className={`flex-1 ${a.activo ? '' : 'text-gray-400 line-through'}`}>
                      {a.nombre}
                      {a.telefono ? <span className="text-gray-500"> · {formatTelefono(a.telefono)}</span> : null}
                      {a.email ? <span className="text-gray-500"> · {a.email}</span> : null}
                    </span>
                    <button
                      onClick={() => setEditando({ tipo: 'arbitro', id: a.id, nombre: a.nombre })}
                      className="min-h-9 px-3 text-xs font-semibold text-navy hover:underline"
                    >
                      Renombrar
                    </button>
                    <button
                      onClick={() => ejecutar(() => api.actualizarArbitro(a.id, { activo: !a.activo }))}
                      className="min-h-9 px-3 text-xs font-semibold text-gray-600 hover:underline"
                    >
                      {a.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-bold text-navy">Conceptos de cobro</h2>
        <p className="text-xs text-gray-500">
          Renombrar un concepto no cambia los recibos ya emitidos: cada pago guarda el nombre con el que se cobró.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            placeholder="Nuevo concepto"
            value={nombreConcepto}
            onChange={(e) => setNombreConcepto(e.target.value)}
            className="min-h-11 flex-1 min-w-[180px] rounded-md border border-gray-400 px-3 text-sm"
          />
          <button
            onClick={() =>
              ejecutar(async () => {
                await api.crearConceptoPago({ nombre: nombreConcepto.trim() });
                setNombreConcepto('');
              })
            }
            disabled={nombreConcepto.trim().length < 2}
            className="min-h-11 px-4 bg-navy text-white rounded-md text-sm font-semibold disabled:opacity-50"
          >
            Agregar
          </button>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 divide-y divide-gray-100">
          {conceptos === null ? (
            <p className="px-4 py-3 text-sm text-gray-500">Cargando...</p>
          ) : conceptos.length === 0 ? (
            <p className="px-4 py-3 text-sm text-gray-500">Sin conceptos registrados.</p>
          ) : (
            conceptos.map((c) => (
              <div key={c.id} className="flex items-center gap-2 px-4 py-2 text-sm">
                {editando?.tipo === 'concepto' && editando.id === c.id ? (
                  <>
                    <input
                      type="text"
                      value={editando.nombre}
                      onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
                      className="min-h-9 flex-1 rounded-md border border-gray-400 px-2 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Codigo (opcional)"
                      maxLength={30}
                      value={editando.codigo}
                      onChange={(e) => setEditando({ ...editando, codigo: e.target.value })}
                      className="min-h-9 w-32 rounded-md border border-gray-400 px-2 text-sm"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Monto fijo (Q, opcional)"
                      value={editando.montoQ}
                      onChange={(e) => setEditando({ ...editando, montoQ: e.target.value })}
                      className="min-h-9 w-36 rounded-md border border-gray-400 px-2 text-sm"
                    />
                    <button
                      onClick={() =>
                        ejecutar(() =>
                          api.actualizarConceptoPago(c.id, {
                            nombre: editando.nombre.trim(),
                            codigo: editando.codigo.trim(),
                            montoQ: editando.montoQ.trim() === '' ? null : Number(editando.montoQ),
                          }),
                        )
                      }
                      className="min-h-9 px-3 bg-navy text-white rounded-md text-xs font-semibold"
                    >
                      Guardar
                    </button>
                    <button onClick={() => setEditando(null)} className="min-h-9 px-3 text-xs text-gray-600">
                      Cancelar
                    </button>
                  </>
                ) : (
                  <>
                    <span className={`flex-1 ${c.activo ? '' : 'text-gray-400 line-through'}`}>
                      {c.nombre}
                      {c.codigo ? <span className="text-gray-500"> · {c.codigo}</span> : null}
                      {c.montoQ != null ? <span className="text-gray-500"> · Q{c.montoQ} fijo</span> : null}
                    </span>
                    <button
                      onClick={() =>
                        setEditando({ tipo: 'concepto', id: c.id, nombre: c.nombre, codigo: c.codigo ?? '', montoQ: c.montoQ != null ? String(c.montoQ) : '' })
                      }
                      className="min-h-9 px-3 text-xs font-semibold text-navy hover:underline"
                    >
                      Renombrar
                    </button>
                    <button
                      onClick={() => ejecutar(() => api.actualizarConceptoPago(c.id, { activo: !c.activo }))}
                      className="min-h-9 px-3 text-xs font-semibold text-gray-600 hover:underline"
                    >
                      {c.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
