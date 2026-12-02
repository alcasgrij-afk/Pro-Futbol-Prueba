'use client';

import { Suspense, useState, FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, guardarToken, guardarUsuario, ApiError } from '../../lib/api-client';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sesionRequerida = searchParams.get('session') === 'required';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [tardando, setTardando] = useState(false);

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setCargando(true);
    const avisoId = setTimeout(() => setTardando(true), 3000);
    try {
      const respuesta = await api.login(email, password);
      guardarToken(respuesta.accessToken, respuesta.refreshToken);
      guardarUsuario(respuesta.usuario);
      router.push('/admin');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo iniciar sesion.');
    } finally {
      clearTimeout(avisoId);
      setTardando(false);
      setCargando(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white rounded-xl shadow-md p-8">
        <div className="text-center mb-6">
          <h1 className="text-xl font-bold text-navy">Pro Futbol Antigua</h1>
          <p className="text-sm text-gray-500">Panel administrativo</p>
        </div>

        <form onSubmit={manejarSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="email">
              Correo
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy"
              placeholder="admin@profutbolantigua.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="password">
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy"
              placeholder="********"
            />
          </div>

          {sesionRequerida && !error && <p className="text-sm text-gray-500">Inicia sesión para continuar.</p>}
          {error && <p className="text-sm text-red">{error}</p>}
          {cargando && tardando && <p className="text-sm text-gray-500">Conectando con el servidor…</p>}

          <button
            type="submit"
            disabled={cargando}
            className="w-full rounded-md bg-navy text-white py-2 text-sm font-semibold hover:bg-navy/90 disabled:opacity-60"
          >
            {cargando ? 'Ingresando...' : 'Ingresar'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
