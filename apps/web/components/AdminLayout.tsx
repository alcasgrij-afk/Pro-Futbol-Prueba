'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { CalendarBlank, ChartBar, CreditCard, GraduationCap, House, Package, Storefront, TShirt, Trophy, UserGear, Users, Wallet } from '@phosphor-icons/react';
import { RolUsuario } from '@profutbol/shared-types';
import { borrarToken, obtenerToken, obtenerUsuario } from '../lib/api-client';

const NAV = [
  { href: '/admin', label: 'Inicio', icon: House, exacto: true },
  { href: '/reservas', label: 'Resumen Diario', icon: CalendarBlank, exacto: false },
  { href: '/admin/caja', label: 'Reservas', icon: Wallet, exacto: true },
  { href: '/admin/caja/productos', label: 'Tienda', icon: Storefront, exacto: false },
  { href: '/admin/inventario', label: 'Inventario', icon: Package, exacto: false },
  { href: '/admin/uniformes', label: 'Uniformes', icon: TShirt, exacto: false },
  { href: '/admin/pagos', label: 'Pagos', icon: CreditCard, exacto: false },
  { href: '/admin/clientes', label: 'Clientes', icon: Users, exacto: false },
  { href: '/admin/torneos', label: 'Torneos', icon: Trophy, exacto: false },
  { href: '/admin/academia', label: 'Academia', icon: GraduationCap, exacto: false },
  { href: '/admin/reportes', label: 'Reportes', icon: ChartBar, exacto: false },
  { href: '/admin/usuarios', label: 'Usuarios', icon: UserGear, exacto: false },
] as const;

function esActivo(pathname: string, href: string, exacto: boolean): boolean {
  return exacto ? pathname === href : pathname.startsWith(href);
}

/**
 * Chrome compartido del panel admin: guarda de sesion (redirige a /login si no
 * hay token) + sidebar de navegacion. Superficie clara unica para todo el
 * admin; las paginas publicas conservan el tema navy/yellow.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [listo, setListo] = useState(false);
  // Fallback ADMIN: sesiones creadas antes de este cambio no tienen rol
  // guardado todavia. Mantiene el nav visible como hoy hasta el proximo
  // login; el bloqueo real ya lo hace el backend (@Roles), esto es solo UI.
  const [rol, setRol] = useState<RolUsuario>(RolUsuario.ADMIN);

  useEffect(() => {
    if (!obtenerToken()) {
      router.replace('/login?session=required');
      return;
    }
    setRol(obtenerUsuario()?.rol ?? RolUsuario.ADMIN);
    setListo(true);
  }, [router]);

  const SOLO_ADMIN = ['/admin/reportes', '/admin/inventario', '/admin/usuarios'];
  const navVisible = NAV.filter((item) => !SOLO_ADMIN.includes(item.href) || rol === RolUsuario.ADMIN);

  function cerrarSesion() {
    borrarToken();
    router.replace('/login');
  }

  if (!listo) return null;

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:text-navy focus:px-3 focus:py-2 rounded">Saltar al contenido</a>
      <div className="min-h-screen md:flex bg-[#eef2f8]">
        {/* Sidebar de escritorio */}
        <aside className="hidden md:flex md:flex-col md:w-64 md:shrink-0 bg-white text-navy border-r border-gray-200 relative overflow-hidden print:hidden">
          <div className="relative z-10 flex flex-col h-full">
            <div className="px-6 pt-8 pb-6">
              <Image src="/profutbollogo.png" alt="Pro Futbol Antigua" width={453} height={162} className="h-14 w-auto" priority />
            </div>
            <nav className="flex-1 px-4 space-y-1">
              {navVisible.map(({ href, label, icon: Icon, exacto }) => {
                const activo = esActivo(pathname, href, exacto);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition ${
                      activo ? 'bg-navy text-white shadow-sm' : 'text-navy/60 hover:bg-navy/5 hover:text-navy'
                    }`}
                  >
                    <Icon size={20} weight={activo ? 'fill' : 'regular'} aria-hidden="true" />
                    {label}
                  </Link>
                );
              })}
            </nav>
            <div className="px-6 py-5 text-xs text-gray-400 border-t border-gray-200">
              <p className="font-semibold text-navy/70">Pro Fútbol Antigua</p>
              <p>Panel de Administración</p>
            </div>
          </div>
        </aside>

        {/* Nav superior en movil (la sidebar solo aparece desde md) */}
        <header className="md:hidden bg-white text-navy border-b border-gray-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link href="/admin" className="flex items-center gap-2 font-bold">
            <Image src="/profutbollogo.png" alt="Pro Futbol Antigua" width={453} height={162} className="h-7 w-auto" />
          </Link>
          <nav className="flex gap-4 text-xs overflow-x-auto">
            {navVisible.map(({ href, label, exacto }) => (
              <Link
                key={href}
                href={href}
                className={esActivo(pathname, href, exacto) ? 'underline underline-offset-4 text-navy font-bold shrink-0' : 'text-navy/60 hover:text-navy shrink-0'}
              >
                {label}
              </Link>
            ))}
          </nav>
        </header>

        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex items-center justify-end gap-4 px-6 py-3 text-sm border-b border-gray-200 bg-white print:hidden">
            <Link href="/admin/perfil" className="text-gray-600 hover:text-navy font-medium">
              Mi perfil
            </Link>
            <button onClick={cerrarSesion} className="text-gray-600 hover:text-navy font-medium underline underline-offset-2">
              Cerrar sesión
            </button>
          </div>
          <main id="main" className="flex-1 p-6 max-w-5xl mx-auto w-full">
            {pathname !== '/admin' && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy hover:underline mb-4"
              >
                <span aria-hidden="true">←</span> Atras
              </Link>
            )}
            {children}
          </main>
        </div>
      </div>
    </>
  );
}
