'use client';

import { useCallback, useEffect, useState } from 'react';
import { RolUsuario, type HorarioAcceso, type RegistroActividadDTO, type UsuarioDTO } from '@profutbol/shared-types';
import { ApiError, api, obtenerUsuario } from '../../../lib/api-client';
import ConfirmarModal from '../../../components/ConfirmarModal';
import Skeleton from '../../../components/Skeleton';

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const ETIQUETA_ROL: Record<RolUsuario, string> = {
  [RolUsuario.ADMIN]: 'Admin',
  [RolUsuario.RECEPCION]: 'Recepción',
  [RolUsuario.ENTRENADOR]: 'Entrenador',
};

function minutosAHHMM(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

function hhmmAMinutos(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function resumenHorario(horario?: HorarioAcceso | null): string {
  if (!horario || Object.keys(horario).length === 0) return 'Sin restricción';
  return Object.entries(horario)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([dia, r]) => `${DIAS[Number(dia)]} ${minutosAHHMM(r.desdeMin)}-${minutosAHHMM(r.hastaMin)}`)
    .join(', ');
}

type FilaHorario = { activo: boolean; desde: string; hasta: string };

function horarioAFormulario(horario?: HorarioAcceso | null): FilaHorario[] {
  return Array.from({ length: 7 }, (_, dia) => {
    const regla = horario?.[String(dia)];
    return regla
      ? { activo: true, desde: minutosAHHMM(regla.desdeMin), hasta: minutosAHHMM(regla.hastaMin) }
      : { activo: false, desde: '08:00', hasta: '18:00' };
  });
}

function formularioAHorario(filas: FilaHorario[]): HorarioAcceso | null {
  const horario: HorarioAcceso = {};
  filas.forEach((f, dia) => {
    if (f.activo) horario[String(dia)] = { desdeMin: hhmmAMinutos(f.desde), hastaMin: hhmmAMinutos(f.hasta) };
  });
  return Object.keys(horario).length > 0 ? horario : null;
}

const FORM_CREAR_VACIO = { nombre: '', email: '', rol: RolUsuario.RECEPCION as RolUsuario };

export default function UsuariosPage() {
  const actorId = obtenerUsuario()?.id;

  const [usuarios, setUsuarios] = useState<UsuarioDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [creando, setCreando] = useState(false);
  const [formCrear, setFormCrear] = useState(FORM_CREAR_VACIO);
  const [guardandoCrear, setGuardandoCrear] = useState(false);
  const [passwordGenerada, setPasswordGenerada] = useState<{ nombre: string; password: string } | null>(null);

  const [editandoHorario, setEditandoHorario] = useState<UsuarioDTO | null>(null);
  const [filasHorario, setFilasHorario] = useState<FilaHorario[]>([]);
  const [guardandoHorario, setGuardandoHorario] = useState(false);

  const [desactivando, setDesactivando] = useState<UsuarioDTO | null>(null);
  const [accionCargando, setAccionCargando] = useState(false);

  const [filtroActividad, setFiltroActividad] = useState('');
  const [actividad, setActividad] = useState<RegistroActividadDTO[] | null>(null);

  const cargarUsuarios = useCallback(() => {
    api
      .listarUsuarios()
      .then(setUsuarios)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'No se pudieron cargar los usuarios.'));
  }, []);

  useEffect(cargarUsuarios, [cargarUsuarios]);

  useEffect(() => {
    api
      .listarActividad({ usuarioId: filtroActividad || undefined, limit: 100 })
      .then(setActividad)
      .catch(() => setActividad([]));
  }, [filtroActividad]);

  async function crearUsuario() {
    setGuardandoCrear(true);
    setError(null);
    try {
      const { usuario, passwordTemporal } = await api.crearUsuario({
        nombre: formCrear.nombre.trim(),
        email: formCrear.email.trim(),
        rol: formCrear.rol,
      });
      setPasswordGenerada({ nombre: usuario.nombre, password: passwordTemporal });
      setCreando(false);
      setFormCrear(FORM_CREAR_VACIO);
      cargarUsuarios();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo crear el usuario.');
    } finally {
      setGuardandoCrear(false);
    }
  }

  async function cambiarRol(u: UsuarioDTO, rol: RolUsuario) {
    setError(null);
    try {
      await api.actualizarUsuario(u.id, { rol });
      cargarUsuarios();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo cambiar el rol.');
    }
  }

  async function confirmarDesactivar() {
    if (!desactivando) return;
    setAccionCargando(true);
    try {
      await api.actualizarUsuario(desactivando.id, { activo: !desactivando.activo });
      setDesactivando(null);
      cargarUsuarios();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo actualizar el estado del usuario.');
      setDesactivando(null);
    } finally {
      setAccionCargando(false);
    }
  }

  function abrirHorario(u: UsuarioDTO) {
    setEditandoHorario(u);
    setFilasHorario(horarioAFormulario(u.horarioAcceso));
  }

  async function guardarHorario() {
    if (!editandoHorario) return;
    setGuardandoHorario(true);
    setError(null);
    try {
      await api.actualizarUsuario(editandoHorario.id, { horarioAcceso: formularioAHorario(filasHorario) });
      setEditandoHorario(null);
      cargarUsuarios();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar el horario.');
    } finally {
      setGuardandoHorario(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Usuarios</h1>
        <button
          onClick={() => setCreando(true)}
          className="min-h-11 px-4 bg-navy text-white rounded-md text-sm font-semibold"
        >
          + Nuevo usuario
        </button>
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      {passwordGenerada && (
        <div className="rounded-md border border-green-300 bg-green-50 p-3 flex items-center justify-between gap-3">
          <p className="text-sm text-green-900">
            Usuario <span className="font-bold">{passwordGenerada.nombre}</span> creado. Contraseña temporal:{' '}
            <span className="font-mono font-bold">{passwordGenerada.password}</span> — copiala ahora, no se va a
            volver a mostrar.
          </p>
          <button onClick={() => setPasswordGenerada(null)} className="text-xs font-semibold text-green-800 hover:underline">
            Cerrar
          </button>
        </div>
      )}

      {creando && (
        <div className="max-w-md space-y-3 bg-white border border-gray-200 rounded-lg shadow-sm p-4">
          <h2 className="text-sm font-bold text-navy">Nuevo usuario</h2>
          <label className="block text-xs font-medium text-gray-600">
            Nombre
            <input
              value={formCrear.nombre}
              onChange={(e) => setFormCrear({ ...formCrear, nombre: e.target.value })}
              className="mt-1 w-full min-h-11 rounded-md border border-gray-400 px-3 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-gray-600">
            Email
            <input
              type="email"
              value={formCrear.email}
              onChange={(e) => setFormCrear({ ...formCrear, email: e.target.value })}
              className="mt-1 w-full min-h-11 rounded-md border border-gray-400 px-3 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-gray-600">
            Rol
            <select
              value={formCrear.rol}
              onChange={(e) => setFormCrear({ ...formCrear, rol: e.target.value as RolUsuario })}
              className="mt-1 w-full min-h-11 rounded-md border border-gray-400 px-3 text-sm bg-white"
            >
              {Object.values(RolUsuario).map((r) => (
                <option key={r} value={r}>
                  {ETIQUETA_ROL[r]}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={crearUsuario}
              disabled={guardandoCrear || formCrear.nombre.trim().length < 2 || !formCrear.email.trim()}
              className="min-h-11 px-4 bg-navy text-white rounded-md text-sm font-semibold disabled:opacity-50"
            >
              {guardandoCrear ? 'Creando...' : 'Crear usuario'}
            </button>
            <button
              onClick={() => setCreando(false)}
              disabled={guardandoCrear}
              className="min-h-11 px-4 border border-gray-300 text-gray-700 rounded-md text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {editandoHorario && (
        <div className="max-w-lg space-y-3 bg-white border border-gray-200 rounded-lg shadow-sm p-4">
          <h2 className="text-sm font-bold text-navy">Horario de acceso — {editandoHorario.nombre}</h2>
          <p className="text-xs text-gray-500">Días sin marcar quedan sin restricción (acceso cualquier hora).</p>
          <div className="space-y-2">
            {filasHorario.map((f, dia) => (
              <div key={dia} className="flex items-center gap-3">
                <label className="flex items-center gap-2 w-24 shrink-0">
                  <input
                    type="checkbox"
                    checked={f.activo}
                    onChange={(e) => {
                      const copia = [...filasHorario];
                      copia[dia] = { ...copia[dia], activo: e.target.checked };
                      setFilasHorario(copia);
                    }}
                  />
                  <span className="text-sm">{DIAS[dia]}</span>
                </label>
                <input
                  type="time"
                  value={f.desde}
                  disabled={!f.activo}
                  onChange={(e) => {
                    const copia = [...filasHorario];
                    copia[dia] = { ...copia[dia], desde: e.target.value };
                    setFilasHorario(copia);
                  }}
                  className="min-h-9 rounded-md border border-gray-400 px-2 text-sm disabled:opacity-40"
                />
                <span className="text-gray-400 text-xs">a</span>
                <input
                  type="time"
                  value={f.hasta}
                  disabled={!f.activo}
                  onChange={(e) => {
                    const copia = [...filasHorario];
                    copia[dia] = { ...copia[dia], hasta: e.target.value };
                    setFilasHorario(copia);
                  }}
                  className="min-h-9 rounded-md border border-gray-400 px-2 text-sm disabled:opacity-40"
                />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={guardarHorario}
              disabled={guardandoHorario}
              className="min-h-11 px-4 bg-navy text-white rounded-md text-sm font-semibold disabled:opacity-50"
            >
              {guardandoHorario ? 'Guardando...' : 'Guardar horario'}
            </button>
            <button
              onClick={() => setEditandoHorario(null)}
              disabled={guardandoHorario}
              className="min-h-11 px-4 border border-gray-300 text-gray-700 rounded-md text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {usuarios === null ? (
        <div className="border border-gray-200 rounded-lg overflow-x-auto" aria-busy="true">
          <table className="w-full text-sm">
            <tbody>
              {Array.from({ length: 4 }).map((_, i) => (
                <tr key={i} className="border-t border-gray-100 first:border-0">
                  <td className="px-4 py-3"><Skeleton className="h-4 w-36" /></td>
                  <td className="px-4 py-3"><Skeleton className="h-4 w-28" /></td>
                  <td className="px-4 py-3"><Skeleton className="h-5 w-16 rounded-full" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-500 text-left">
                <th className="px-4 py-2">Nombre</th>
                <th className="px-4 py-2">Email</th>
                <th className="px-4 py-2">Rol</th>
                <th className="px-4 py-2">Horario</th>
                <th className="px-4 py-2">Último acceso</th>
                <th className="px-4 py-2">Estado</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => {
                const esUnoMismo = u.id === actorId;
                return (
                  <tr key={u.id} className="border-t border-gray-100">
                    <td className="px-4 py-2 font-medium">
                      {u.nombre}
                      {esUnoMismo && <span className="ml-1 text-[11px] text-gray-400">(vos)</span>}
                    </td>
                    <td className="px-4 py-2 text-gray-500">{u.email}</td>
                    <td className="px-4 py-2">
                      {esUnoMismo ? (
                        ETIQUETA_ROL[u.rol]
                      ) : (
                        <select
                          value={u.rol}
                          onChange={(e) => cambiarRol(u, e.target.value as RolUsuario)}
                          className="min-h-9 rounded-md border border-gray-300 px-2 text-xs bg-white"
                        >
                          {Object.values(RolUsuario).map((r) => (
                            <option key={r} value={r}>
                              {ETIQUETA_ROL[r]}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-2 text-xs text-gray-600 max-w-[240px]">{resumenHorario(u.horarioAcceso)}</td>
                    <td className="px-4 py-2 text-xs text-gray-500">
                      {u.ultimoLoginEn ? new Date(u.ultimoLoginEn).toLocaleString('es-GT') : 'Nunca'}
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`text-xs rounded-full px-2 py-0.5 ${u.activo ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-500'}`}
                      >
                        {u.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right space-x-2 whitespace-nowrap">
                      {!esUnoMismo && (
                        <>
                          <button
                            onClick={() => abrirHorario(u)}
                            className="text-xs font-semibold text-gray-600 bg-white border border-gray-300 rounded px-2 py-1 hover:bg-gray-50"
                          >
                            Horario
                          </button>
                          <button
                            onClick={() => setDesactivando(u)}
                            className="text-xs font-semibold text-white bg-red-600 rounded px-2 py-1 hover:bg-red-700 active:scale-[0.98]"
                          >
                            {u.activo ? 'Desactivar' : 'Activar'}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Actividad reciente</h2>
          <select
            value={filtroActividad}
            onChange={(e) => setFiltroActividad(e.target.value)}
            className="min-h-10 rounded-md border border-gray-400 px-3 text-sm bg-white"
          >
            <option value="">Todos los usuarios</option>
            {(usuarios ?? []).map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white">
              <tr className="text-gray-500 text-left">
                <th className="px-4 py-2">Fecha/hora</th>
                <th className="px-4 py-2">Usuario</th>
                <th className="px-4 py-2">Método</th>
                <th className="px-4 py-2">Ruta</th>
                <th className="px-4 py-2">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {actividad === null ? (
                <tr>
                  <td colSpan={5} className="px-4 py-3 text-gray-500">Cargando...</td>
                </tr>
              ) : actividad.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-3 text-gray-500">Sin actividad registrada.</td>
                </tr>
              ) : (
                actividad.map((r) => (
                  <tr key={r.id} className="border-t border-gray-100">
                    <td className="px-4 py-2 text-xs whitespace-nowrap">{new Date(r.creadoEn).toLocaleString('es-GT')}</td>
                    <td className="px-4 py-2 text-xs">{r.usuario?.nombre ?? '—'}</td>
                    <td className="px-4 py-2 text-xs font-mono">{r.metodo}</td>
                    <td className="px-4 py-2 text-xs font-mono truncate max-w-[280px]">{r.ruta}</td>
                    <td className="px-4 py-2">
                      <span className={`text-xs rounded-full px-2 py-0.5 ${r.exitoso ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'}`}>
                        {r.exitoso ? 'OK' : r.detalle ?? 'Error'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {desactivando && (
        <ConfirmarModal
          titulo={desactivando.activo ? 'Desactivar usuario' : 'Activar usuario'}
          mensaje={
            desactivando.activo
              ? `¿Desactivar a ${desactivando.nombre}? Su sesión activa se corta de inmediato y no va a poder volver a entrar hasta reactivarla.`
              : `¿Reactivar a ${desactivando.nombre}?`
          }
          onConfirmar={confirmarDesactivar}
          onCancelar={() => setDesactivando(null)}
          cargando={accionCargando}
          variante={desactivando.activo ? 'peligro' : 'primario'}
        />
      )}
    </div>
  );
}
