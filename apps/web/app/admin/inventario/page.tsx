'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ItemEquipoDTO, MovimientoInventarioDTO, ProductoDTO } from '@profutbol/shared-types';
import { TipoItemInventario, TipoMovimientoInventario } from '@profutbol/shared-types';
import { api, ApiError } from '../../../lib/api-client';

const UMBRAL_STOCK_BAJO = 5;

export default function InventarioPage() {
  const [tab, setTab] = useState<'productos' | 'equipo'>('productos');

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-bold text-navy">Inventario</h1>

      <div className="flex gap-1 bg-gray-50 border border-gray-300 rounded-md p-1 w-fit">
        {(['productos', 'equipo'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`min-h-9 px-4 text-sm font-semibold rounded ${tab === t ? 'bg-navy text-white' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            {t === 'productos' ? 'Productos' : 'Equipo'}
          </button>
        ))}
      </div>

      {tab === 'productos' ? <ProductosTab /> : <EquipoTab />}
    </div>
  );
}

function ProductosTab() {
  const [productos, setProductos] = useState<ProductoDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [movimiento, setMovimiento] = useState<{ tipoItem: TipoItemInventario.PRODUCTO; itemId: string; nombre: string } | null>(null);
  const [historialDe, setHistorialDe] = useState<{ tipoItem: TipoItemInventario.PRODUCTO; itemId: string; nombre: string } | null>(null);

  const cargar = useCallback(() => {
    api
      .listarProductos()
      .then(setProductos)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'No se pudieron cargar los productos.'));
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 divide-y divide-gray-100">
        {productos === null ? (
          <p className="px-4 py-3 text-sm text-gray-500">Cargando...</p>
        ) : productos.length === 0 ? (
          <p className="px-4 py-3 text-sm text-gray-500">Sin productos registrados.</p>
        ) : (
          productos.map((p) => (
            <div key={p.id} className="flex items-center gap-2 px-4 py-2 text-sm">
              <span className={`flex-1 ${p.activo ? '' : 'text-gray-400 line-through'}`}>{p.nombre}</span>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded ${p.stock <= UMBRAL_STOCK_BAJO ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
                Stock: {p.stock}
              </span>
              <button
                onClick={() => setHistorialDe({ tipoItem: TipoItemInventario.PRODUCTO, itemId: p.id, nombre: p.nombre })}
                className="min-h-9 px-3 text-xs font-semibold text-navy hover:underline"
              >
                Historial
              </button>
              <button
                onClick={() => setMovimiento({ tipoItem: TipoItemInventario.PRODUCTO, itemId: p.id, nombre: p.nombre })}
                className="min-h-9 px-3 text-xs font-semibold text-navy hover:underline"
              >
                Restock/Ajustar
              </button>
            </div>
          ))
        )}
      </div>

      {movimiento && (
        <MovimientoModal
          tipoItem={movimiento.tipoItem}
          itemId={movimiento.itemId}
          nombre={movimiento.nombre}
          onClose={() => setMovimiento(null)}
          onGuardado={() => {
            setMovimiento(null);
            cargar();
          }}
        />
      )}
      {historialDe && (
        <HistorialModal
          tipoItem={historialDe.tipoItem}
          itemId={historialDe.itemId}
          nombre={historialDe.nombre}
          onClose={() => setHistorialDe(null)}
        />
      )}
    </div>
  );
}

function EquipoTab() {
  const [items, setItems] = useState<ItemEquipoDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nombreNuevo, setNombreNuevo] = useState('');
  const [categoriaNueva, setCategoriaNueva] = useState('');
  const [movimiento, setMovimiento] = useState<{ tipoItem: TipoItemInventario.EQUIPO; itemId: string; nombre: string } | null>(null);
  const [historialDe, setHistorialDe] = useState<{ tipoItem: TipoItemInventario.EQUIPO; itemId: string; nombre: string } | null>(null);

  const cargar = useCallback(() => {
    api
      .listarItemsEquipo()
      .then(setItems)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'No se pudo cargar el equipo.'));
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function agregar() {
    setError(null);
    try {
      await api.crearItemEquipo({
        nombre: nombreNuevo.trim(),
        ...(categoriaNueva.trim() ? { categoria: categoriaNueva.trim() } : {}),
      });
      setNombreNuevo('');
      setCategoriaNueva('');
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo agregar el item.');
    }
  }

  async function alternarActivo(item: ItemEquipoDTO) {
    try {
      await api.actualizarItemEquipo(item.id, { activo: !item.activo });
      cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo actualizar el item.');
    }
  }

  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          placeholder="Nombre (ej. Balon No. 5)"
          value={nombreNuevo}
          onChange={(e) => setNombreNuevo(e.target.value)}
          className="min-h-11 flex-1 min-w-[180px] rounded-md border border-gray-400 px-3 text-sm"
        />
        <input
          type="text"
          placeholder="Categoria (opcional)"
          value={categoriaNueva}
          onChange={(e) => setCategoriaNueva(e.target.value)}
          className="min-h-11 w-48 rounded-md border border-gray-400 px-3 text-sm"
        />
        <button
          onClick={agregar}
          disabled={nombreNuevo.trim().length < 2}
          className="min-h-11 px-4 bg-navy text-white rounded-md text-sm font-semibold disabled:opacity-50"
        >
          Agregar
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 divide-y divide-gray-100">
        {items === null ? (
          <p className="px-4 py-3 text-sm text-gray-500">Cargando...</p>
        ) : items.length === 0 ? (
          <p className="px-4 py-3 text-sm text-gray-500">Sin equipo registrado.</p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="flex items-center gap-2 px-4 py-2 text-sm">
              <span className={`flex-1 ${item.activo ? '' : 'text-gray-400 line-through'}`}>
                {item.nombre}
                {item.categoria ? <span className="text-gray-500"> · {item.categoria}</span> : null}
              </span>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded ${item.stock <= UMBRAL_STOCK_BAJO ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
                Stock: {item.stock}
              </span>
              <button
                onClick={() => setHistorialDe({ tipoItem: TipoItemInventario.EQUIPO, itemId: item.id, nombre: item.nombre })}
                className="min-h-9 px-3 text-xs font-semibold text-navy hover:underline"
              >
                Historial
              </button>
              <button
                onClick={() => setMovimiento({ tipoItem: TipoItemInventario.EQUIPO, itemId: item.id, nombre: item.nombre })}
                className="min-h-9 px-3 text-xs font-semibold text-navy hover:underline"
              >
                Restock/Ajustar
              </button>
              <button
                onClick={() => alternarActivo(item)}
                className="min-h-9 px-3 text-xs font-semibold text-gray-600 hover:underline"
              >
                {item.activo ? 'Desactivar' : 'Activar'}
              </button>
            </div>
          ))
        )}
      </div>

      {movimiento && (
        <MovimientoModal
          tipoItem={movimiento.tipoItem}
          itemId={movimiento.itemId}
          nombre={movimiento.nombre}
          onClose={() => setMovimiento(null)}
          onGuardado={() => {
            setMovimiento(null);
            cargar();
          }}
        />
      )}
      {historialDe && (
        <HistorialModal
          tipoItem={historialDe.tipoItem}
          itemId={historialDe.itemId}
          nombre={historialDe.nombre}
          onClose={() => setHistorialDe(null)}
        />
      )}
    </div>
  );
}

function MovimientoModal({
  tipoItem,
  itemId,
  nombre,
  onClose,
  onGuardado,
}: {
  tipoItem: TipoItemInventario;
  itemId: string;
  nombre: string;
  onClose: () => void;
  onGuardado: () => void;
}) {
  const [tipoMovimiento, setTipoMovimiento] = useState<
    TipoMovimientoInventario.RESTOCK | TipoMovimientoInventario.AJUSTE | TipoMovimientoInventario.PERDIDA
  >(TipoMovimientoInventario.RESTOCK);
  const [cantidad, setCantidad] = useState('');
  const [motivo, setMotivo] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [signoAjuste, setSignoAjuste] = useState<'+' | '-'>('+');
  const requiereMotivo = tipoMovimiento !== TipoMovimientoInventario.RESTOCK;

  // Convencion del backend (MovimientosInventarioService.crear): RESTOCK y
  // PERDIDA mandan una magnitud positiva (PERDIDA se decrementa internamente
  // en el servidor); AJUSTE manda un delta con signo, porque una correccion
  // puede ir en cualquier direccion (ej. un recuento encuentra mas stock del
  // registrado).
  async function guardar() {
    setCargando(true);
    setError(null);
    try {
      const cantidadMagnitud = Math.abs(Number(cantidad));
      const cantidadFinal =
        tipoMovimiento === TipoMovimientoInventario.AJUSTE
          ? signoAjuste === '+' ? cantidadMagnitud : -cantidadMagnitud
          : cantidadMagnitud;
      await api.crearMovimientoInventario({
        tipoItem,
        itemId,
        tipoMovimiento,
        cantidad: cantidadFinal,
        ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
      });
      onGuardado();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl p-6 max-w-sm w-full mx-4 space-y-3" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-base font-bold text-navy">Movimiento de stock — {nombre}</h2>

        <label className="block text-xs font-medium text-gray-600">
          Tipo
          <div className="mt-1 flex gap-1 bg-gray-50 border border-gray-300 rounded-md p-1">
            {(
              [TipoMovimientoInventario.RESTOCK, TipoMovimientoInventario.AJUSTE, TipoMovimientoInventario.PERDIDA] as const
            ).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTipoMovimiento(t)}
                className={`flex-1 min-h-9 text-xs font-semibold rounded ${tipoMovimiento === t ? 'bg-navy text-white' : 'text-gray-600 hover:bg-gray-100'}`}
              >
                {t === TipoMovimientoInventario.RESTOCK ? 'Restock' : t === TipoMovimientoInventario.AJUSTE ? 'Ajuste' : 'Perdida'}
              </button>
            ))}
          </div>
        </label>

        <label className="block text-xs font-medium text-gray-600">
          Cantidad
          <input
            type="number"
            inputMode="numeric"
            min="1"
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            className="mt-1 w-full min-h-11 rounded-md border border-gray-400 px-3 text-sm"
          />
        </label>

        {tipoMovimiento === TipoMovimientoInventario.AJUSTE && (
          <label className="block text-xs font-medium text-gray-600">
            Direccion del ajuste
            <div className="mt-1 flex gap-1 bg-gray-50 border border-gray-300 rounded-md p-1">
              {(['+', '-'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSignoAjuste(s)}
                  className={`flex-1 min-h-9 text-xs font-semibold rounded ${signoAjuste === s ? 'bg-navy text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                >
                  {s === '+' ? 'Sumar (encontrado)' : 'Restar (faltante)'}
                </button>
              ))}
            </div>
          </label>
        )}

        <label className="block text-xs font-medium text-gray-600">
          Motivo{requiereMotivo ? '' : ' (opcional)'}
          <input
            type="text"
            maxLength={200}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            className="mt-1 w-full min-h-11 rounded-md border border-gray-400 px-3 text-sm"
          />
        </label>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} disabled={cargando} className="min-h-11 px-3 text-sm font-medium text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50">
            Cancelar
          </button>
          <button
            onClick={guardar}
            disabled={cargando || !cantidad || Number(cantidad) <= 0 || (requiereMotivo && motivo.trim().length < 2)}
            className="min-h-11 px-4 text-sm font-semibold text-white bg-navy rounded-md disabled:opacity-50"
          >
            {cargando ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  );
}

function HistorialModal({
  tipoItem,
  itemId,
  nombre,
  onClose,
}: {
  tipoItem: TipoItemInventario;
  itemId: string;
  nombre: string;
  onClose: () => void;
}) {
  const [movimientos, setMovimientos] = useState<MovimientoInventarioDTO[] | null>(null);

  useEffect(() => {
    api
      .listarMovimientosInventario({ tipoItem, itemId })
      .then(setMovimientos)
      .catch(() => setMovimientos([]));
  }, [tipoItem, itemId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl p-6 max-w-md w-full mx-4 space-y-3 max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-base font-bold text-navy">Historial — {nombre}</h2>
        {movimientos === null ? (
          <p className="text-sm text-gray-500">Cargando...</p>
        ) : movimientos.length === 0 ? (
          <p className="text-sm text-gray-500">Sin movimientos registrados.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {movimientos.map((m) => (
              <div key={m.id} className="py-2 text-sm">
                <span className="font-semibold">{m.tipoMovimiento}</span>{' '}
                <span className={m.cantidad < 0 ? 'text-red-600' : 'text-green-600'}>
                  {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}
                </span>
                {m.motivo ? <p className="text-xs text-gray-500">{m.motivo}</p> : null}
                <p className="text-xs text-gray-400">{new Date(m.creadoEn).toLocaleString('es-GT')}</p>
              </div>
            ))}
          </div>
        )}
        <div className="flex justify-end pt-2">
          <button onClick={onClose} className="min-h-11 px-4 text-sm font-medium text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
