'use client';

import { formatTelefono } from '../lib/telefono';
import { obtenerUsuario } from '../lib/api-client';

/**
 * Recibo de una sola transaccion (cobro cancha, venta tienda, cobro en
 * pagos, mensualidad academia) con el layout exacto de la receta de papel
 * del cliente ("RECIBO DE CAJA"). Oculto en pantalla salvo al imprimir
 * (`print:block`); `window.print()` ya ofrece "Guardar como PDF".
 *
 * No usar para reportes de listado (rango de fechas, muchas filas, sin un
 * cliente unico) — esos siguen con ReciboImprimible, sin cambios.
 */
export default function ReciboCajaImprimible({
  titulo,
  subtitulo,
  cliente,
  metodoPago,
  numeroRecibo,
  lineas,
  totalQ,
  nota,
}: {
  titulo: string;
  subtitulo?: string;
  cliente?: { nombre?: string; telefono?: string };
  metodoPago?: string;
  numeroRecibo?: string | null;
  lineas: { label: string; detalle?: string; valor: string }[];
  totalLabel?: string;
  totalQ: number;
  nota?: string;
}) {
  const hoy = new Date();
  const dia = String(hoy.getDate()).padStart(2, '0');
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const anio = hoy.getFullYear();
  const recibidoPor = obtenerUsuario()?.nombre;

  return (
    <div className="hidden print:block fixed inset-0 bg-white text-black p-8 text-sm z-[100]">
      <div className="flex items-start justify-between mb-4">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element -- recibo solo visible al imprimir, next/image no aplica */}
          <img src="/profutbollogo.png" alt="Pro Fútbol Antigua" className="h-12" />
        </div>
        <div className="text-right">
          <p className="font-black text-2xl">RECIBO DE CAJA</p>
          <p className="font-bold text-lg text-red-600">No. {numeroRecibo ?? '—'}</p>
        </div>
      </div>

      <p className="text-xs text-gray-600 mb-3">
        {titulo}
        {subtitulo ? ` · ${subtitulo}` : ''}
      </p>

      <div className="flex gap-4 mb-3">
        <div className="flex-1 border border-black rounded px-3 py-1.5">
          <span className="text-xs font-semibold">NOMBRE CLIENTE: </span>
          <span>{cliente?.nombre ?? '—'}{cliente?.telefono ? ` · ${formatTelefono(cliente.telefono)}` : ''}</span>
        </div>
        <div className="border border-black rounded px-3 py-1.5 whitespace-nowrap">
          <span className="text-xs font-semibold">FECHA: </span>
          <span>{dia} / {mes} / {anio}</span>
        </div>
      </div>

      <table className="w-full border border-black">
        <thead>
          <tr className="border-b border-black">
            <th className="text-left px-3 py-1.5 text-xs font-semibold">DETALLE</th>
            <th className="text-right px-3 py-1.5 text-xs font-semibold w-32">MONTO:</th>
          </tr>
        </thead>
        <tbody>
          {lineas.map((l, i) => (
            <tr key={i} className="border-b border-dashed border-gray-400">
              <td className="px-3 py-1.5 align-top">
                <div className="font-medium">{l.label}</div>
                {l.detalle && <div className="text-xs text-gray-600">{l.detalle}</div>}
              </td>
              <td className="px-3 py-1.5 text-right align-top whitespace-nowrap">{l.valor}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="border border-t-0 border-black px-3 py-1.5 text-xs">
        <span className="font-semibold">FORMA DE PAGO: </span>
        <span>{metodoPago ?? '—'}</span>
        <span className="font-semibold ml-6">SALDO PENDIENTE: </span>
        <br />
        <span className="font-semibold">ABONOS: </span>
      </div>

      <div className="flex items-end justify-between mt-3">
        <p className="text-xs">
          <span className="font-semibold">Recibido por: </span>
          {recibidoPor ?? '—'}
        </p>
        <div className="border border-black rounded px-4 py-1.5 font-bold">
          MONTO: Q{totalQ.toLocaleString('es-GT', { minimumFractionDigits: 2 })}
        </div>
      </div>

      {nota && <p className="text-xs mt-4">{nota}</p>}
      <p className="text-center text-xs mt-6">¡Gracias!</p>
    </div>
  );
}
