'use client';

import { useCallback, useEffect, useState } from 'react';
import { TallaGuante, TallaBalon, type PedidoUniformeDTO } from '@profutbol/shared-types';
import { api, ApiError } from '../../../lib/api-client';
import { formatTelefono } from '../../../lib/telefono';
import TelefonoInput from '../../../components/TelefonoInput';

type Tab = 'pendientes' | 'recibidos' | 'entregados';

const FORM_INICIAL = {
  clienteTelefono: '',
  nombreJugador: '',
  numero: '',
  tallaCamiseta: '',
  nombreEspalda: '',
  tallaGuante: '' as TallaGuante | '',
  tallaBalon: '' as TallaBalon | '',
};

export default function UniformesPage() {
  const [tab, setTab] = useState<Tab>('pendientes');
  const [pedidos, setPedidos] = useState<PedidoUniformeDTO[] | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportando, setExportando] = useState(false);

  const [form, setForm] = useState(FORM_INICIAL);
  const [clienteEncontrado, setClienteEncontrado] = useState<{ id: string; nombre: string } | null>(null);
  const [errorForm, setErrorForm] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const datos =
        tab === 'pendientes'
          ? await api.listarPedidosUniforme({ recibido: false })
          : tab === 'recibidos'
            ? await api.reporteUniformesRecibidos()
            : await api.reporteUniformesEntregados();
      setPedidos(datos);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudieron cargar los pedidos.');
    } finally {
      setCargando(false);
    }
  }, [tab]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Debounce + lookup por telefono, mismo patron que /admin/caja (buscarClientePorTelefono).
  useEffect(() => {
    setClienteEncontrado(null);
    if (form.clienteTelefono.length < 8) {
      return;
    }
    let vigente = true;
    const t = setTimeout(async () => {
      try {
        const estado = await api.buscarClientePorTelefono(form.clienteTelefono);
        if (vigente) setClienteEncontrado({ id: estado.cliente.id, nombre: estado.cliente.nombre });
      } catch {
        if (vigente) setClienteEncontrado(null);
      }
    }, 400);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [form.clienteTelefono]);

  async function crearPedido() {
    if (!form.nombreJugador.trim() || !form.tallaCamiseta.trim()) {
      setErrorForm('Nombre del jugador y talla de camiseta son obligatorios.');
      return;
    }
    if (!clienteEncontrado && form.clienteTelefono.trim().length < 8) {
      setErrorForm('Ingresa un telefono de contacto valido (8 digitos) si el cliente no esta registrado.');
      return;
    }
    setErrorForm(null);
    try {
      await api.crearPedidoUniforme({
        ...(clienteEncontrado ? { clienteId: clienteEncontrado.id } : { telefonoContacto: form.clienteTelefono.trim() }),
        nombreJugador: form.nombreJugador.trim(),
        ...(form.numero.trim() ? { numero: Number(form.numero) } : {}),
        tallaCamiseta: form.tallaCamiseta.trim(),
        ...(form.nombreEspalda.trim() ? { nombreEspalda: form.nombreEspalda.trim() } : {}),
        ...(form.tallaGuante ? { tallaGuante: form.tallaGuante } : {}),
        ...(form.tallaBalon ? { tallaBalon: form.tallaBalon } : {}),
      });
      setForm(FORM_INICIAL);
      setClienteEncontrado(null);
      if (tab === 'pendientes') await cargar();
    } catch (err) {
      setErrorForm(err instanceof ApiError ? err.message : 'No se pudo crear el pedido.');
    }
  }

  async function marcarRecibido(id: string) {
    try {
      await api.marcarUniformeRecibido(id);
      await cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo marcar como recibido.');
    }
  }

  async function marcarEntregado(id: string) {
    try {
      await api.marcarUniformeEntregado(id);
      await cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo marcar como entregado.');
    }
  }

  async function marcarFaltaStock(id: string, faltaStock: boolean) {
    try {
      await api.marcarUniformeFaltaStock(id, faltaStock);
      await cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo actualizar el estado de stock.');
    }
  }

  async function exportarMr() {
    setExportando(true);
    try {
      await api.descargarExportacion('/uniformes/exportar-mr', `Pedido Uniformes MR.xlsx`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo generar el archivo.');
    } finally {
      setExportando(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <h1 className="text-2xl font-bold">Uniformes</h1>

        <div className="mt-4 bg-white rounded-xl border border-gray-200 p-4 space-y-3">
          <h2 className="font-semibold">Nuevo pedido</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <TelefonoInput
              placeholder="Telefono de contacto (si no esta registrado)"
              value={form.clienteTelefono}
              onChange={(digitos) => setForm({ ...form, clienteTelefono: digitos })}
              className="min-h-11 rounded-md border border-gray-300 px-3 text-sm"
            />
            {clienteEncontrado && <p className="text-xs text-green-700 self-center">Cliente encontrado: {clienteEncontrado.nombre}</p>}
            <input
              placeholder="Nombre del jugador"
              value={form.nombreJugador}
              onChange={(e) => setForm({ ...form, nombreJugador: e.target.value })}
              className="min-h-11 rounded-md border border-gray-300 px-3 text-sm"
            />
            <input
              placeholder="Numero"
              inputMode="numeric"
              value={form.numero}
              onChange={(e) => setForm({ ...form, numero: e.target.value })}
              className="min-h-11 rounded-md border border-gray-300 px-3 text-sm"
            />
            <input
              placeholder="Talla de camiseta"
              value={form.tallaCamiseta}
              onChange={(e) => setForm({ ...form, tallaCamiseta: e.target.value })}
              className="min-h-11 rounded-md border border-gray-300 px-3 text-sm"
            />
            <input
              placeholder="Nombre para la espalda"
              value={form.nombreEspalda}
              onChange={(e) => setForm({ ...form, nombreEspalda: e.target.value })}
              className="min-h-11 rounded-md border border-gray-300 px-3 text-sm"
            />
            <select
              value={form.tallaGuante}
              onChange={(e) => setForm({ ...form, tallaGuante: e.target.value as TallaGuante | '' })}
              className="min-h-11 rounded-md border border-gray-300 px-3 text-sm"
            >
              <option value="">Sin guante</option>
              <option value={TallaGuante.PEQUENO}>Guante: Pequeño</option>
              <option value={TallaGuante.MEDIANO}>Guante: Mediano</option>
              <option value={TallaGuante.GRANDE}>Guante: Grande</option>
            </select>
            <select
              value={form.tallaBalon}
              onChange={(e) => setForm({ ...form, tallaBalon: e.target.value as TallaBalon | '' })}
              className="min-h-11 rounded-md border border-gray-300 px-3 text-sm"
            >
              <option value="">Sin balon</option>
              <option value={TallaBalon.T3}>Balon No. 3</option>
              <option value={TallaBalon.T4}>Balon No. 4</option>
              <option value={TallaBalon.T5}>Balon No. 5</option>
            </select>
          </div>
          {errorForm && <p className="text-sm text-red-600">{errorForm}</p>}
          <button onClick={crearPedido} className="min-h-11 px-4 bg-navy text-white rounded-md text-sm font-semibold">
            Agregar pedido
          </button>
        </div>

        <div className="mt-6 flex items-center justify-between flex-wrap gap-3">
          <div className="flex gap-2">
            <button onClick={() => setTab('pendientes')} className={tab === 'pendientes' ? 'font-bold underline' : 'text-gray-600'}>
              Pendientes de MR
            </button>
            <button onClick={() => setTab('recibidos')} className={tab === 'recibidos' ? 'font-bold underline' : 'text-gray-600'}>
              Recibidos de MR
            </button>
            <button onClick={() => setTab('entregados')} className={tab === 'entregados' ? 'font-bold underline' : 'text-gray-600'}>
              Entregados a padres
            </button>
          </div>
          <div className="flex gap-2">
            {tab === 'pendientes' && (
              <button onClick={exportarMr} disabled={exportando} className="min-h-11 px-4 border border-gray-300 rounded-md text-sm font-semibold">
                {exportando ? 'Generando...' : 'Exportar para MR'}
              </button>
            )}
            {tab !== 'pendientes' && (
              <button onClick={() => window.print()} className="min-h-11 px-4 border border-gray-300 rounded-md text-sm font-semibold">
                Imprimir
              </button>
            )}
          </div>
        </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {cargando && <p>Cargando...</p>}
      {!cargando && pedidos && (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b border-gray-300">
              <th className="py-2">Jugador</th>
              <th>Numero</th>
              <th>Talla</th>
              <th>Espalda</th>
              <th>Guante</th>
              <th>Balon</th>
              <th>Contacto</th>
              {tab === 'pendientes' && <th className="print:hidden">Sin stock MR</th>}
              <th className="print:hidden">Accion</th>
            </tr>
          </thead>
          <tbody>
            {pedidos.map((p) => (
              <tr key={p.id} className="border-b border-gray-100">
                <td className="py-2">{p.nombreJugador}</td>
                <td>{p.numero ?? '-'}</td>
                <td>{p.tallaCamiseta}</td>
                <td>{p.nombreEspalda ?? '-'}</td>
                <td>{p.tallaGuante ?? '-'}</td>
                <td>{p.tallaBalon ?? '-'}</td>
                <td>{formatTelefono(p.cliente?.telefono ?? p.telefonoContacto) || '-'}</td>
                {tab === 'pendientes' && (
                  <td className="print:hidden">
                    <label className="flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={p.faltaStock}
                        onChange={(e) => marcarFaltaStock(p.id, e.target.checked)}
                      />
                      Sin stock
                    </label>
                  </td>
                )}
                <td className="print:hidden">
                  {tab === 'pendientes' && (
                    <button onClick={() => marcarRecibido(p.id)} className="text-navy underline text-xs">
                      Marcar recibido
                    </button>
                  )}
                  {tab === 'recibidos' && !p.entregadoPadre && (
                    <button onClick={() => marcarEntregado(p.id)} className="text-navy underline text-xs">
                      Marcar entregado
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {pedidos.length === 0 && (
              <tr>
                <td colSpan={tab === 'pendientes' ? 9 : 8} className="py-4 text-center text-gray-500">
                  Sin pedidos en esta vista.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}
