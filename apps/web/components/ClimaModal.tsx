'use client';

import { useState } from 'react';
import { GatewayPago, type ReservaDTO } from '@profutbol/shared-types';

/**
 * Caso especial de clima (clic derecho en Caja): lluvia o cancha inservible.
 * Dos salidas, ninguna con penalidad para el cliente:
 *  - Cancelar dejando el motivo CLIMA registrado (no cuenta como no-show), y
 *    registrando un Reembolso si la reserva ya tenia algo cobrado.
 *  - Reprogramar a otra fecha disponible, que reusa el flujo de "Modificar"
 *    (el pago se traslada con la reserva, no se reembolsa).
 */
export default function ClimaModal({
  reserva,
  cargando,
  onClose,
  onCancelar,
  onReprogramar,
}: {
  reserva: ReservaDTO;
  cargando: boolean;
  onClose: () => void;
  onCancelar: (metodoPago?: GatewayPago.EFECTIVO | GatewayPago.TARJETA) => void;
  onReprogramar: () => void;
}) {
  const pagadoQ = reserva.pagadoQ ?? 0;
  const [metodoReembolso, setMetodoReembolso] = useState<GatewayPago.EFECTIVO | GatewayPago.TARJETA>(GatewayPago.EFECTIVO);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div
        className="bg-white rounded-xl shadow-xl p-6 max-w-sm w-full mx-4 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2 className="text-base font-bold text-navy">Caso especial: clima</h2>
          <p className="text-xs text-gray-500 mt-1">
            {reserva.cliente?.nombre ?? 'Cliente'} · {reserva.cancha?.nombre ?? ''} · {reserva.horaInicio}–
            {reserva.horaFin}
          </p>
        </div>

        <p className="text-sm text-gray-700">
          ¿Qué se hace con esta reserva? Ninguna de las dos opciones aplica penalidad al cliente.
        </p>

        {pagadoQ > 0 && (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-2 space-y-2">
            <p className="text-xs text-amber-800">
              Esta reserva ya tiene Q{pagadoQ} cobrados. Si la cancelás, se reembolsará; si la reprogramás, el pago se
              traslada con ella.
            </p>
            <label className="block text-xs font-medium text-amber-900">
              Reembolsar por
              <div className="mt-1 flex gap-1 bg-white border border-amber-300 rounded-md p-1">
                {([GatewayPago.EFECTIVO, GatewayPago.TARJETA] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMetodoReembolso(m)}
                    className={`flex-1 min-h-9 text-xs font-semibold rounded ${metodoReembolso === m ? 'bg-navy text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                  >
                    {m === GatewayPago.EFECTIVO ? 'Efectivo' : 'Tarjeta'}
                  </button>
                ))}
              </div>
            </label>
          </div>
        )}

        <div className="space-y-2">
          <button
            onClick={onReprogramar}
            disabled={cargando}
            className="w-full min-h-12 px-4 text-sm font-semibold text-white bg-navy rounded-md disabled:opacity-50"
          >
            Reprogramar a otra fecha
          </button>
          <button
            onClick={() => onCancelar(pagadoQ > 0 ? metodoReembolso : undefined)}
            disabled={cargando}
            className="w-full min-h-12 px-4 text-sm font-semibold text-sky-800 bg-sky-50 border border-sky-300 rounded-md hover:bg-sky-100 disabled:opacity-50"
          >
            {cargando ? 'Cancelando...' : 'Cancelar por clima'}
          </button>
          <button
            onClick={onClose}
            disabled={cargando}
            className="w-full min-h-11 px-4 text-sm font-medium text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50"
          >
            Volver
          </button>
        </div>
      </div>
    </div>
  );
}
