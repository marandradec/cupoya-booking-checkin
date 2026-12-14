// Transversal: Modal de inicio de sesión institucional (sin almacenar contraseñas)
import React, { useState } from 'react';
import { Ticket, X } from 'lucide-react';
import { UserRole, UserSession } from '../types/cupoya';
import { sanitizeText } from '../utils/security';

interface LoginModalProps {
  isOpen: boolean;
  defaultRole: UserRole;
  onClose: () => void;
  onSuccessLogin: (session: UserSession) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  defaultRole,
  onClose,
  onSuccessLogin,
}) => {
  const [correo, setCorreo] = useState('marcrand@espol.edu.ec');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole>(defaultRole);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = sanitizeText(correo, 120).toLowerCase();
    if (!cleanEmail.includes('@') || password.length < 4) {
      setError('Ingresa un correo válido y una contraseña de al menos 4 caracteres.');
      return;
    }

    // Seguridad: la contraseña nunca se guarda en estado global ni localStorage
    setPassword('');
    setError(null);

    onSuccessLogin({
      id: selectedRole === 'organizador' ? 10 : 1,
      nombre_completo:
        selectedRole === 'organizador' ? 'Organizador FIEC' : 'María Cristina Andrade',
      correo: cleanEmail,
      rol: selectedRole,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-5 relative">
        <button
          onClick={onClose}
          aria-label="Cerrar ventana"
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-700"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center space-y-1">
          <div className="w-11 h-11 rounded-2xl bg-[#003366] text-white flex items-center justify-center mx-auto">
            <Ticket className="w-6 h-6 text-[#0099CC]" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 pt-1">Inicia sesión en CupoYa</h2>
          <p className="text-xs text-slate-500">
            Accede con tu cuenta para reservar tu cupo o gestionar eventos.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setSelectedRole('estudiante')}
              className={`py-2 rounded-lg text-xs font-semibold transition ${
                selectedRole === 'estudiante' ? 'bg-white text-[#003366] shadow-2xs' : 'text-slate-600'
              }`}
            >
              Estudiante
            </button>
            <button
              type="button"
              onClick={() => setSelectedRole('organizador')}
              className={`py-2 rounded-lg text-xs font-semibold transition ${
                selectedRole === 'organizador' ? 'bg-white text-[#003366] shadow-2xs' : 'text-slate-600'
              }`}
            >
              Organizador
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
              Correo institucional
            </label>
            <input
              type="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#003366]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
              Contraseña
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#003366]"
              required
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-[#003366] hover:bg-[#0B4F9F] text-white text-sm font-semibold shadow-sm transition"
          >
            Ingresar
          </button>
        </form>
      </div>
    </div>
  );
};
