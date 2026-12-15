// Si hay mas de 8 digitos (ej. telefono guardado con codigo de pais "+502"),
// se asume que los que sobran son un prefijo y se toman los ultimos 8 (el
// numero real), no los primeros.
/** Formatea un telefono guatemalteco de 8 digitos como "XXXX-XXXX". */
export function formatTelefono(valor?: string | null): string {
  const digitos = (valor ?? '').replace(/\D/g, '').slice(-8);
  return digitos.length > 4 ? `${digitos.slice(0, 4)}-${digitos.slice(4)}` : digitos;
}

// Self-check manual: node -e "require('ts-node/register'); require('./telefono').demo()"
export function demo() {
  console.assert(formatTelefono('') === '', 'vacio');
  console.assert(formatTelefono(null) === '', 'null');
  console.assert(formatTelefono('555') === '555', '<=4 digitos sin guion');
  console.assert(formatTelefono('55551234') === '5555-1234', '8 digitos con guion');
  console.assert(formatTelefono('+502 5555-1234') === '5555-1234', 'limpia no-digitos y descarta codigo de pais');
  console.assert(formatTelefono('50255551234') === '5555-1234', 'descarta prefijo 502 de 11 digitos');
}
