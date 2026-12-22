// Transversal: barra de navegación institucional CupoYa. El menú depende del rol que devuelve el
// servidor al iniciar sesión (no hay selector de rol: nadie puede "elegir" ser organizador).
import React from 'react';
import { Ticket, LogIn, UserPlus } from 'lucide-react';
import { UserRole, UserSession } from '../types/cupoya';

export type ActiveTab =
  | 'eventos'
  | 'mis-inscripciones'
  | 'detalle-evento'
  | 'ticket'
  | 'crear-evento'
  | 'check-in'
  | 'reportes';

interface NavbarProps {
  activeTab: ActiveTab;
  role: UserRole;
  user: UserSession | null;
  onNavigate: (tab: ActiveTab) => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onLogout: () => void;
}

interface NavItem {
  tab: ActiveTab;
  label: string;
  also?: ActiveTab[];
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  role,
  user,
  onNavigate,
  onOpenLogin,
  onOpenRegister,
  onLogout,
}) => {
  const items: NavItem[] =
    role === 'organizador'
      ? [
          { tab: 'eventos', label: 'Mis eventos', also: ['detalle-evento'] },
          { tab: 'crear-evento', label: 'Crear evento' },
          { tab: 'check-in', label: 'Check-in' },
          { tab: 'reportes', label: 'Reportes' },
        ]
      : [
          { tab: 'eventos', label: 'Eventos', also: ['detalle-evento'] },
          { tab: 'mis-inscripciones', label: 'Mis inscripciones', also: ['ticket'] },
        ];

  const linkClass = (item: NavItem) =>
    `px-3.5 py-2 rounded-lg text-sm font-semibold transition whitespace-nowrap ${
      activeTab === item.tab || item.also?.includes(activeTab)
        ? 'bg-sky-50 text-[#003366]'
        : 'text-slate-600 hover:bg-slate-50'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-2xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <button
            onClick={() => onNavigate('eventos')}
            className="flex items-center gap-2.5 text-left focus:outline-none"
            aria-label="Ir al inicio de CupoYa"
          >
            <div className="w-9 h-9 rounded-xl bg-[#003366] text-white flex items-center justify-center shadow-xs">
              <Ticket className="w-5 h-5 text-[#0099CC]" />
            </div>
            <div>
              <span className="font-extrabold text-lg tracking-tight text-[#003366]">
                Cupo<span className="text-[#0099CC]">Ya</span>
              </span>
              <span className="hidden sm:block text-[10px] font-semibold uppercase tracking-widest text-slate-400 -mt-1">
                Eventos ESPOL
              </span>
            </div>
          </button>

          <nav className="hidden md:flex items-center gap-1" aria-label="Navegación principal">
            {items.map((item) => (
              <button key={item.tab} onClick={() => onNavigate(item.tab)} className={linkClass(item)}>
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline text-[11px] font-bold uppercase tracking-wide text-[#0B4F9F] bg-sky-50 px-2 py-1 rounded-md">
                {user.rol}
              </span>
              <div
                title={`${user.nombre_completo} (${user.correo})`}
                className="w-9 h-9 rounded-full bg-[#003366] text-white text-xs font-bold flex items-center justify-center"
              >
                {user.nombre_completo
                  .split(' ')
                  .slice(0, 2)
                  .map((n) => n[0])
                  .join('')
                  .toUpperCase()}
              </div>
              <button onClick={onLogout} className="text-xs font-semibold text-slate-500 hover:text-red-600">
                Salir
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={onOpenRegister}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Crear cuenta
              </button>
              <button
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003366] hover:bg-[#0B4F9F] text-white text-xs font-semibold transition"
              >
                <LogIn className="w-3.5 h-3.5" />
                Iniciar sesión
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Menú para pantallas pequeñas (antes no existía y el menú desaparecía en el celular). */}
      <nav
        className="md:hidden flex items-center gap-1 px-3 pb-2 overflow-x-auto border-t border-slate-100 pt-2"
        aria-label="Navegación móvil"
      >
        {items.map((item) => (
          <button key={item.tab} onClick={() => onNavigate(item.tab)} className={linkClass(item)}>
            {item.label}
          </button>
        ))}
      </nav>
    </header>
  );
};
