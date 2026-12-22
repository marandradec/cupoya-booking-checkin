// APORTE: MORA
// Check-in del organizador conectado a POST /events/{id}/check-in. El backend valida la firma HMAC
// (servicio Sinatra) y marca el ticket como usado de forma atómica; aquí solo se muestra el resultado.
import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, QrCode, UserCheck, Loader2 } from 'lucide-react';
import { ApiError, errorMessage } from '../../api/client';
import { checkIn, getReport } from '../../api/cupoya';
import { Asistente, Evento } from '../../types/cupoya';
import { extractTicketCode } from '../../utils/security';

interface CheckInPageProps {
  /** Eventos del organizador que admiten check-in (activos). */
  events: Evento[];
}

type ValidationState =
  | { status: 'idle' }
  | { status: 'valido'; attendeeName: string; code: string }
  | { status: 'ya_usado'; usedAt: string | null; code: string }
  | { status: 'anulado'; code: string }
  | { status: 'invalido'; reason: string; code: string }
  | { status: 'error'; message: string };

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });

export const CheckInPage: React.FC<CheckInPageProps> = ({ events }) => {
  const [selectedEventId, setSelectedEventId] = useState<number | null>(events[0]?.id ?? null);
  const [codeInput, setCodeInput] = useState('');
  const [validation, setValidation] = useState<ValidationState>({ status: 'idle' });
  const [recentAttendees, setRecentAttendees] = useState<Asistente[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (selectedEventId === null || !events.some((e) => e.id === selectedEventId)) {
      setSelectedEventId(events[0]?.id ?? null);
    }
  }, [events, selectedEventId]);

  const loadAttendees = useCallback(async (eventId: number) => {
    try {
      const report = await getReport(eventId);
      setRecentAttendees(report.ultimos_asistentes);
    } catch {
      setRecentAttendees([]);
    }
  }, []);

  useEffect(() => {
    setValidation({ status: 'idle' });
    setRecentAttendees([]);
    if (selectedEventId !== null) void loadAttendees(selectedEventId);
  }, [selectedEventId, loadAttendees]);

  const handleValidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedEventId === null || submitting) return;
    const code = extractTicketCode(codeInput);
    if (!code) {
      setValidation({ status: 'invalido', reason: 'Ingresa el código del ticket.', code: 'VACÍO' });
      return;
    }

    setSubmitting(true);
    try {
      const result = await checkIn(selectedEventId, code);
      setValidation({ status: 'valido', attendeeName: result.asistente_nombre, code });
      setCodeInput('');
      void loadAttendees(selectedEventId);
    } catch (error) {
      if (error instanceof ApiError && error.codigo === 'ticket_ya_usado') {
        const usedAt = typeof error.detalles?.usado_en === 'string' ? formatTime(error.detalles.usado_en) : null;
        setValidation({ status: 'ya_usado', usedAt, code });
      } else if (error instanceof ApiError && error.codigo === 'ticket_anulado') {
        setValidation({ status: 'anulado', code });
      } else if (error instanceof ApiError && error.codigo === 'ticket_invalido') {
        setValidation({ status: 'invalido', reason: error.message, code });
      } else {
        setValidation({ status: 'error', message: errorMessage(error) });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#0099CC]">
            Control de Asistencia en Puerta
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">Check-in del evento</h1>
          <p className="text-sm text-slate-600 mt-1">
            Valida el código único firmado con HMAC para registrar el ingreso del estudiante.
          </p>
        </div>

        <select
          value={selectedEventId ?? ''}
          onChange={(e) => setSelectedEventId(Number(e.target.value))}
          aria-label="Seleccionar evento para check-in"
          disabled={events.length === 0}
          className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#003366] max-w-xs"
        >
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.nombre} · {ev.fecha}
            </option>
          ))}
        </select>
      </div>

      {events.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-600">
          No tienes eventos activos para registrar asistencia. Crea uno desde “Crear evento”.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#003366]" />
              Validar ticket
            </h2>

            <form onSubmit={handleValidate} className="space-y-3">
              <label htmlFor="checkin-code" className="block text-xs font-bold uppercase text-slate-600">
                Código del ticket
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="checkin-code"
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="CY-XXXX-XXXX-YYYY-YYYY"
                  maxLength={200}
                  autoComplete="off"
                  autoFocus
                  className="flex-1 px-4 py-3 rounded-xl border border-slate-300 font-mono text-base tracking-wider uppercase focus:outline-none focus:border-[#003366]"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#003366] hover:bg-[#0B4F9F] disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Validar
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Puedes escribir el código o pegar el contenido del QR; también funciona con un lector de códigos USB.
              </p>
            </form>

            <div aria-live="polite">
              {validation.status === 'valido' && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-emerald-900">
                  <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
                  <div>
                    <p className="text-sm font-bold">Válido · Asistencia registrada</p>
                    <p className="text-xs text-emerald-700 mt-0.5">
                      {validation.attendeeName} · Código {validation.code}
                    </p>
                  </div>
                </div>
              )}

              {validation.status === 'ya_usado' && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-3 text-amber-900">
                  <AlertTriangle className="w-7 h-7 text-amber-600 shrink-0" />
                  <div>
                    <p className="text-sm font-bold">Ticket ya usado</p>
                    <p className="text-xs text-amber-800 mt-0.5">
                      El código {validation.code} ya registró ingreso
                      {validation.usedAt ? ` (a las ${validation.usedAt} hrs)` : ''}. No se permite doble acceso.
                    </p>
                  </div>
                </div>
              )}

              {validation.status === 'anulado' && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-3 text-amber-900">
                  <AlertTriangle className="w-7 h-7 text-amber-600 shrink-0" />
                  <div>
                    <p className="text-sm font-bold">Ticket anulado</p>
                    <p className="text-xs text-amber-800 mt-0.5">
                      El código {validation.code} corresponde a una reserva cancelada.
                    </p>
                  </div>
                </div>
              )}

              {validation.status === 'invalido' && (
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center gap-3 text-red-900">
                  <XCircle className="w-7 h-7 text-red-600 shrink-0" />
                  <div>
                    <p className="text-sm font-bold">Ticket inválido</p>
                    <p className="text-xs text-red-700 mt-0.5">{validation.reason}</p>
                  </div>
                </div>
              )}

              {validation.status === 'error' && (
                <div role="alert" className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center gap-3 text-red-900">
                  <XCircle className="w-7 h-7 text-red-600 shrink-0" />
                  <div>
                    <p className="text-sm font-bold">No se pudo validar</p>
                    <p className="text-xs text-red-700 mt-0.5">{validation.message}</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Últimos asistentes</h2>
                <p className="text-xs text-slate-500">Registrados recientemente</p>
              </div>
              <UserCheck className="w-5 h-5 text-[#0099CC]" />
            </div>

            {recentAttendees.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">Todavía no se ha registrado asistencia en este evento.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentAttendees.map((item, index) => (
                  <div key={`${item.registrado_en}-${index}`} className="py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                      </span>
                      <p className="text-sm font-semibold text-slate-800 truncate">{item.nombre_completo}</p>
                    </div>
                    <span className="text-xs font-medium text-slate-500 shrink-0">{formatTime(item.registrado_en)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
