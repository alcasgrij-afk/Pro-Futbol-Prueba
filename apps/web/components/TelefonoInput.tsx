'use client';

import { formatTelefono } from '../lib/telefono';

/**
 * Input de telefono con formato "XXXX-XXXX" visible mientras se escribe.
 * `value`/`onChange` siempre trabajan con los 8 digitos puros (lo que
 * espera el backend) — el guion es solo visual.
 */
export default function TelefonoInput({
  value,
  onChange,
  className,
  placeholder,
  disabled,
  ariaLabel,
}: {
  value: string;
  onChange: (digitos: string) => void;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <input
      type="tel"
      inputMode="numeric"
      placeholder={placeholder}
      disabled={disabled}
      aria-label={ariaLabel}
      maxLength={9}
      value={formatTelefono(value)}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 8))}
      className={className}
    />
  );
}
