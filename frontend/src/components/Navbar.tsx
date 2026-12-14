// Transversal: Barra de navegación institucional CupoYa + Selector de Rol Demo
import React from 'react';
import { Ticket, LogIn } from 'lucide-react';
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
  onSwitchRole: (role: UserRole) => void;
  onOpenLogin: () => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  role,
  user,
  onNavigate,
  onSwitchRole,
  onOpenLogin,
  onLogout,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-2xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Logo CupoYa + Links de Navegación */}
        <div className="flex items-center gap-6">
          <button
            onClick={() => onNavigate('eventos')}
            className="flex items-center gap-2.5 text-left focus:outline-none"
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

          <nav className="hidden md:flex items-center gap-1">
            {role === 'estudiante' ? (
              <>
                <button
                  onClick={() => onNavigate('eventos')}
                  className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition ${
                    activeTab === 'eventos' || activeTab === 'detalle-evento'
                      ? 'bg-sky-50 text-[#003366]'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Eventos
                </button>
                <button
                  onClick={() => onNavigate('mis-inscripciones')}
                  className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition ${
                    activeTab === 'mis-inscripciones' || activeTab === 'ticket'
                      ? 'bg-sky-50 text-[#003366]'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Mis inscripciones
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => onNavigate('eventos')}
                  className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition ${
                    activeTab === 'eventos'
                      ? 'bg-sky-50 text-[#003366]'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Mis eventos
                </button>
                <button
                  onClick={() => onNavigate('crear-evento')}
                  className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition ${
                    activeTab === 'crear-evento'
                      ? 'bg-sky-50 text-[#003366]'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Crear evento
                </button>
                <button
                  onClick={() => onNavigate('check-in')}
                  className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition ${
                    activeTab === 'check-in'
                      ? 'bg-sky-50 text-[#003366]'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Check-in
                </button>
                <button
                  onClick={() => onNavigate('reportes')}
                  className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition ${
                    activeTab === 'reportes'
                      ? 'bg-sky-50 text-[#003366]'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Reportes
                </button>
              </>
            )}
          </nav>
        </div>

        {/* Derecha: Selector Modo Demostración + Sesión */}
        <div className="flex items-center gap-3">
          <div className="hidden lg:flex items-center gap-2 bg-slate-100 p-1 rounded-xl border border-slate-200">
            <span className="text-[11px] font-medium text-slate-500 pl-2">Modo demo:</span>
            <button
              onClick={() => onSwitchRole('estudiante')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                role === 'estudiante' ? 'bg-white text-[#003366] shadow-2xs' : 'text-slate-600'
              }`}
            >
              Estudiante
            </button>
            <button
              onClick={() => onSwitchRole('organizador')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                role === 'organizador' ? 'bg-white text-[#003366] shadow-2xs' : 'text-slate-600'
              }`}
            >
              Organizador
            </button>
          </div>

          {user ? (
            <div className="flex items-center gap-2">
              <div
                title={`${user.nombre_completo} (${user.correo})`}
                className="w-9 h-9 rounded-full bg-[#003366] text-white text-xs font-bold flex items-center justify-center"
              >
                {user.nombre_completo
                  .split(' ')
                  .slice(0, 2)
                  .map((n) => n[0])
                  .join('')}
              </div>
              <button
                onClick={onLogout}
                className="text-xs font-semibold text-slate-500 hover:text-red-600"
              >
                Salir
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenLogin}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003366] hover:bg-[#0B4F9F] text-white text-xs font-semibold transition"
            >
              <LogIn className="w-3.5 h-3.5" />
              Iniciar sesión
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
