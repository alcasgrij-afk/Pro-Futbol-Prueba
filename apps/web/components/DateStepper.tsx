'use client';

import { useEffect, useRef } from 'react';
import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import { sumarDias } from '../lib/fechas';

// Retrasos del "press-and-hold": arranca lento y acelera mientras el boton
// sigue presionado. setTimeout (no setInterval) porque el delay cambia
// segun cuanto tiempo lleva presionado.
const RETRASO_INICIAL_MS = 400;
const VELOCIDAD_LENTA_MS = 250;
const VELOCIDAD_MEDIA_MS = 100;
const VELOCIDAD_RAPIDA_MS = 50;
const TIER_1_LIMITE_MS = 1500;
const TIER_2_LIMITE_MS = 4000;

export default function DateStepper({
  fecha,
  onCambiar,
  min,
  max,
  ariaLabel,
}: {
  fecha: string;
  onCambiar: (fechaISO: string) => void;
  min?: string;
  max?: string;
  ariaLabel: string;
}) {
  // Refs para que el timeout en curso siempre lea el valor actual, no el
  // que estaba vigente cuando empezo el press-and-hold (evita closures
  // viejas mientras el usuario sigue manteniendo presionado el boton).
  const fechaRef = useRef(fecha);
  const minRef = useRef(min);
  const maxRef = useRef(max);
  useEffect(() => {
    fechaRef.current = fecha;
    minRef.current = min;
    maxRef.current = max;
  }, [fecha, min, max]);

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inicioRef = useRef(0);
  const porPointerRef = useRef(false);

  useEffect(() => () => detener(), []);

  function detener() {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  }

  function paso(direccion: 1 | -1) {
    const siguiente = sumarDias(fechaRef.current, direccion);
    if (minRef.current && siguiente < minRef.current) return;
    if (maxRef.current && siguiente > maxRef.current) return;
    onCambiar(siguiente);
  }

  function programarSiguiente(direccion: 1 | -1) {
    const transcurrido = Date.now() - inicioRef.current;
    const velocidad =
      transcurrido < TIER_1_LIMITE_MS ? VELOCIDAD_LENTA_MS : transcurrido < TIER_2_LIMITE_MS ? VELOCIDAD_MEDIA_MS : VELOCIDAD_RAPIDA_MS;
    timeoutRef.current = setTimeout(() => {
      paso(direccion);
      programarSiguiente(direccion);
    }, velocidad);
  }

  function iniciar(direccion: 1 | -1) {
    porPointerRef.current = true;
    inicioRef.current = Date.now();
    paso(direccion);
    timeoutRef.current = setTimeout(() => programarSiguiente(direccion), RETRASO_INICIAL_MS);
  }

  function manejarClick(direccion: 1 | -1) {
    // El click que el navegador dispara despues de pointerup ya se conto
    // como el primer paso en iniciar(); si no vino de un pointerdown previo
    // (ej. Enter/Space por teclado), este es el unico paso y hay que darlo.
    if (porPointerRef.current) {
      porPointerRef.current = false;
      return;
    }
    paso(direccion);
  }

  const puedeRetroceder = !min || sumarDias(fecha, -1) >= min;
  const puedeAvanzar = !max || sumarDias(fecha, 1) <= max;

  const claseBoton =
    'min-h-11 min-w-11 grid place-items-center rounded-md border border-gray-300 bg-white text-gray-600 hover:bg-gray-100 disabled:opacity-60 disabled:cursor-not-allowed';

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label="Día anterior"
        disabled={!puedeRetroceder}
        onPointerDown={() => iniciar(-1)}
        onPointerUp={detener}
        onPointerLeave={detener}
        onPointerCancel={detener}
        onClick={() => manejarClick(-1)}
        className={claseBoton}
      >
        <CaretLeft size={16} weight="bold" aria-hidden="true" />
      </button>
      <input
        type="date"
        aria-label={ariaLabel}
        value={fecha}
        min={min}
        max={max}
        onChange={(e) => onCambiar(e.target.value)}
        suppressHydrationWarning
        className="min-h-11 rounded-md border border-gray-500 px-3 text-sm"
      />
      <button
        type="button"
        aria-label="Día siguiente"
        disabled={!puedeAvanzar}
        onPointerDown={() => iniciar(1)}
        onPointerUp={detener}
        onPointerLeave={detener}
        onPointerCancel={detener}
        onClick={() => manejarClick(1)}
        className={claseBoton}
      >
        <CaretRight size={16} weight="bold" aria-hidden="true" />
      </button>
    </div>
  );
}
