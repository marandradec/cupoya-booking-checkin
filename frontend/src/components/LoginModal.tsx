// Transversal: ventana de inicio de sesión y de registro de estudiantes contra la API real.
// El rol (estudiante/organizador) lo decide el servidor; el registro público solo crea estudiantes.
import React, { useEffect, useState } from 'react';
import { Ticket, X } from 'lucide-react';
import { errorMessage } from '../api/client';
import { login, registerStudent } from '../api/cupoya';
import { UserSession } from '../types/cupoya';
import { sanitizeText } from '../utils/security';

export type AuthMode = 'login' | 'register';

interface LoginModalProps {
  isOpen: boolean;
  initialMode: AuthMode;
  /** Mensaje de contexto (p. ej. "Inicia sesión para reservar tu cupo"). */
  reason?: string | null;
  onClose: () => void;
  onSuccessLogin: (session: UserSession, accessToken: string) => void;
}

const inputClass =
  'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#003366]';

export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, initialMode, reason, onClose, onSuccessLogin }) => {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError(null);
      setPassword('');
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanEmail = sanitizeText(correo, 254).toLowerCase();
    const cleanName = sanitizeText(nombre, 120);

    if (!cleanEmail.includes('@')) {
      setError('Ingresa un correo válido.');
      return;
    }
    if (mode === 'register') {
      if (cleanName.length < 2) {
        setError('Ingresa tu nombre completo.');
        return;
      }
      if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        setError('La contraseña debe tener al menos 10 caracteres, con letras y números.');
        return;
      }
    } else if (!password) {
      setError('Ingresa tu contraseña.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (mode === 'register') {
        await registerStudent({ nombre_completo: cleanName, correo: cleanEmail, contrasena: password });
      }
      const result = await login(cleanEmail, password);
      setPassword(''); // la contraseña no se conserva en memoria más de lo necesario
      onSuccessLogin(result.usuario, result.access_token);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-title"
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
          <h2 id="auth-title" className="text-lg font-bold text-slate-900 pt-1">
            {mode === 'login' ? 'Inicia sesión en CupoYa' : 'Crea tu cuenta de estudiante'}
          </h2>
          <p className="text-xs text-slate-500">
            {reason ??
              (mode === 'login'
                ? 'Accede con tu cuenta para reservar tu cupo o gestionar eventos.'
                : 'Con tu cuenta podrás reservar cupos, unirte a listas de espera y ver tus tickets.')}
          </p>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-nombre" className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Nombre completo
              </label>
              <input
                id="auth-nombre"
                type="text"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                maxLength={120}
                autoComplete="name"
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-correo" className="block text-xs font-bold uppercase text-slate-600 mb-1">
              Correo institucional
            </label>
            <input
              id="auth-correo"
              type="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              maxLength={254}
              autoComplete="email"
              placeholder="usuario@espol.edu.ec"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-bold uppercase text-slate-600 mb-1">
              Contraseña
            </label>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              maxLength={128}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder="••••••••"
              className={inputClass}
            />
            {mode === 'register' && (
              <p className="text-[11px] text-slate-500 mt-1">Mínimo 10 caracteres, con letras y números.</p>
            )}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-[#003366] hover:bg-[#0B4F9F] disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition"
          >
            {busy ? 'Un momento…' : mode === 'login' ? 'Ingresar' : 'Crear cuenta e ingresar'}
          </button>
        </form>

        <p className="text-center text-xs text-slate-500">
          {mode === 'login' ? (
            <>
              ¿Eres estudiante y no tienes cuenta?{' '}
              <button onClick={() => switchMode('register')} className="font-semibold text-[#0B4F9F] hover:underline">
                Crear cuenta
              </button>
            </>
          ) : (
            <>
              ¿Ya tienes cuenta?{' '}
              <button onClick={() => switchMode('login')} className="font-semibold text-[#0B4F9F] hover:underline">
                Iniciar sesión
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
};
