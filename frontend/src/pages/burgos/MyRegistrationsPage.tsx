// APORTE: BURGOS
import React, { useState } from 'react';
import {
  Calendar,
  MapPin,
  Ticket,
  XCircle,
  AlertTriangle,
  Sparkles,
  Clock,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { errorMessage } from '../../api/client';
import { Inscripcion, RegistrationStatus } from '../../types/cupoya';

interface MyRegistrationsPageProps {
  registrations: Inscripcion[];
  loading: boolean;
  onViewTicket: (registration: Inscripcion) => void;
  /** Cancela en el servidor y devuelve el mensaje que éste respondió. Lanza ApiError si falla. */
  onCancelRegistration: (registrationId: number) => Promise<string>;
  onExploreEvents: () => void;
}

export const MyRegistrationsPage: React.FC<MyRegistrationsPageProps> = ({
  registrations,
  loading,
  onViewTicket,
  onCancelRegistration,
  onExploreEvents,
}) => {
  const [statusFilter, setStatusFilter] = useState<'todos' | RegistrationStatus>('todos');
  const [confirmCancelTarget, setConfirmCancelTarget] = useState<Inscripcion | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const visibleRegistrations = registrations.filter((reg) => {
    if (statusFilter === 'todos') return true;
    if (statusFilter === 'cancelado') return reg.estado === 'cancelado' || reg.estado === 'evento_cancelado';
    return reg.estado === statusFilter;
  });

  const handleConfirmCancel = async () => {
    if (!confirmCancelTarget || cancelling) return;
    setCancelling(true);
    try {
      const message = await onCancelRegistration(confirmCancelTarget.id);
      setStatusFeedback({
        text:
          confirmCancelTarget.estado === 'inscrito'
            ? `${message} El ticket de "${confirmCancelTarget.evento_nombre}" fue invalidado.`
            : `Saliste de la lista de espera de "${confirmCancelTarget.evento_nombre}".`,
        isError: false,
      });
    } catch (error) {
      setStatusFeedback({ text: errorMessage(error), isError: true });
    } finally {
      setCancelling(false);
      setConfirmCancelTarget(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#0099CC]">
            Tu Agenda Universitaria
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">Mis inscripciones</h1>
          <p className="text-sm text-slate-600 mt-1">
            Consulta el estado de tus reservas, tu posición en lista de espera y accede a tus tickets QR.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
          {(['todos', 'inscrito', 'en_espera', 'cancelado'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                statusFilter === st
                  ? 'bg-[#003366] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {st === 'todos'
                ? 'Todas'
                : st === 'inscrito'
                ? 'Inscrito'
                : st === 'en_espera'
                ? 'En espera'
                : 'Canceladas'}
            </button>
          ))}
        </div>
      </div>

      {statusFeedback && (
        <div
          role={statusFeedback.isError ? 'alert' : 'status'}
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            statusFeedback.isError
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-sky-50 border-sky-200 text-[#003366]'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusFeedback.isError ? (
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#0099CC] shrink-0" />
            )}
            <span>{statusFeedback.text}</span>
          </div>
          <button
            onClick={() => setStatusFeedback(null)}
            className="text-xs underline hover:text-slate-900"
          >
            Cerrar
          </button>
        </div>
      )}

      {loading && registrations.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          Cargando tus inscripciones…
        </div>
      ) : visibleRegistrations.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <p className="text-slate-600 font-medium">No tienes inscripciones registradas en esta categoría.</p>
          <button
            onClick={onExploreEvents}
            className="px-5 py-2.5 rounded-xl bg-[#003366] text-white text-xs font-semibold hover:bg-[#0B4F9F]"
          >
            Explorar catálogo de eventos
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleRegistrations.map((reg) => {
            const isConfirmed = reg.estado === 'inscrito';
            const isWaitlist = reg.estado === 'en_espera';
            const isCancelled = reg.estado === 'cancelado' || reg.estado === 'evento_cancelado';

            return (
              <div
                key={reg.id}
                className={`bg-white rounded-2xl border ${
                  isCancelled ? 'border-slate-200 opacity-75' : 'border-slate-200'
                } p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {isConfirmed && !reg.promovido_automaticamente && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Inscrito
                      </span>
                    )}

                    {isConfirmed && reg.promovido_automaticamente && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                        <Sparkles className="w-3.5 h-3.5" />
                        Inscrito · Promovido automáticamente
                      </span>
                    )}

                    {isWaitlist && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full">
                        <Clock className="w-3.5 h-3.5" />
                        En espera · Posición #{reg.posicion_en_espera}
                      </span>
                    )}

                    {isCancelled && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold bg-slate-200 text-slate-700 px-2.5 py-0.5 rounded-full">
                        <XCircle className="w-3.5 h-3.5" />
                        {reg.estado === 'evento_cancelado' ? 'Evento cancelado' : 'Cancelado'}
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-slate-900">{reg.evento_nombre}</h3>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#0099CC]" />
                      {reg.evento_fecha} · {reg.evento_hora} hrs
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#0099CC]" />
                      {reg.evento_lugar}
                    </span>
                  </div>

                  {reg.promovido_automaticamente && isConfirmed && (
                    <p className="text-xs text-emerald-700 font-medium">
                      Se liberó un cupo y pasaste automáticamente de la lista de espera a inscrito.
                    </p>
                  )}
                </div>

                {!isCancelled && !reg.puede_cancelar && (
                  <div className="flex sm:flex-col gap-2 shrink-0 sm:items-end">
                    {isConfirmed && reg.ticket_codigo && (
                      <button
                        onClick={() => onViewTicket(reg)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#003366] hover:bg-[#0B4F9F] text-white text-xs font-semibold transition"
                      >
                        <Ticket className="w-3.5 h-3.5" />
                        Ver ticket
                      </button>
                    )}
                    <p className="text-xs text-slate-500 sm:max-w-40 sm:text-right">
                      Esta reserva ya no se puede cancelar (el evento comenzó o tu asistencia fue registrada).
                    </p>
                  </div>
                )}

                {!isCancelled && reg.puede_cancelar && (
                  <div className="flex sm:flex-col gap-2 shrink-0">
                    {isConfirmed && reg.ticket_codigo && (
                      <button
                        onClick={() => onViewTicket(reg)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#003366] hover:bg-[#0B4F9F] text-white text-xs font-semibold transition"
                      >
                        <Ticket className="w-3.5 h-3.5" />
                        Ver ticket
                      </button>
                    )}

                    <button
                      onClick={() => setConfirmCancelTarget(reg)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 hover:border-red-300 hover:bg-red-50 hover:text-red-700 text-slate-700 text-xs font-semibold transition"
                    >
                      Cancelar mi reserva
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {confirmCancelTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-full bg-amber-100 text-amber-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">¿Seguro que quieres cancelar?</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {confirmCancelTarget.estado === 'inscrito'
                    ? 'Tu ticket actual quedará anulado y tu cupo pasará automáticamente al siguiente estudiante en la lista de espera.'
                    : 'Perderás tu posición actual en la cola de espera para este evento.'}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setConfirmCancelTarget(null)}
                disabled={cancelling}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Volver
              </button>
              <button
                onClick={handleConfirmCancel}
                disabled={cancelling}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold"
              >
                {cancelling ? 'Cancelando…' : 'Sí, cancelar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
