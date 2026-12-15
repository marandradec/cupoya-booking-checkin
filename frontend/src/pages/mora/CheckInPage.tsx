// APORTE: MORA
import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, QrCode, UserCheck } from 'lucide-react';
import { CheckInRecord, Evento } from '../../types/cupoya';
import { normalizeTicketCode } from '../../utils/security';

interface CheckInPageProps {
  events: Evento[];
  initialAttendees: CheckInRecord[];
}

type ValidationState =
  | { status: 'idle' }
  | { status: 'valido'; attendeeName: string; code: string }
  | { status: 'ya_usado'; usedAt: string; code: string }
  | { status: 'invalido'; reason: string; code: string };

export const CheckInPage: React.FC<CheckInPageProps> = ({ events, initialAttendees }) => {
  const [selectedEventId, setSelectedEventId] = useState<number>(events[0]?.id ?? 1);
  const [codeInput, setCodeInput] = useState<string>('CY-8F3K-29QX-7A1B-9C4D');
  const [validation, setValidation] = useState<ValidationState>({ status: 'idle' });
  const [recentAttendees, setRecentAttendees] = useState<CheckInRecord[]>(initialAttendees);
  const [usedCodes, setUsedCodes] = useState<Set<string>>(new Set(['CY-4P7L-82MW-3E9F-1D2C']));

  const handleValidate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanCode = normalizeTicketCode(codeInput);

    const pattern = /^CY-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
    if (!pattern.test(cleanCode)) {
      setValidation({
        status: 'invalido',
        reason: 'Firma HMAC inválida o el ticket no pertenece a este evento.',
        code: cleanCode || 'VACÍO',
      });
      return;
    }

    if (usedCodes.has(cleanCode)) {
      setValidation({
        status: 'ya_usado',
        usedAt: 'Hoy a las 10:38 hrs',
        code: cleanCode,
      });
      return;
    }

    const mockStudent = cleanCode === 'CY-8F3K-29QX-7A1B-9C4D' ? 'María Cristina Andrade' : 'Estudiante Verificado';
    const nowTime = new Date().toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });

    setUsedCodes((prev) => new Set(prev).add(cleanCode));
    setRecentAttendees((prev) => [
      {
        id: String(Date.now()),
        asistente_nombre: mockStudent,
        codigo: cleanCode,
        hora: nowTime,
      },
      ...prev,
    ]);
    setValidation({
      status: 'valido',
      attendeeName: mockStudent,
      code: cleanCode,
    });
  };

  const triggerDemoState = (mode: 'valido' | 'ya_usado' | 'invalido') => {
    if (mode === 'valido') {
      setCodeInput('CY-9K2M-44LP-8Z1X-3W7Q');
      setValidation({
        status: 'valido',
        attendeeName: 'Valeria Mendoza',
        code: 'CY-9K2M-44LP-8Z1X-3W7Q',
      });
    } else if (mode === 'ya_usado') {
      setCodeInput('CY-4P7L-82MW-3E9F-1D2C');
      setValidation({
        status: 'ya_usado',
        usedAt: '10:38 hrs',
        code: 'CY-4P7L-82MW-3E9F-1D2C',
      });
    } else {
      setCodeInput('CY-AAAA-BBBB-CCCC-DDDD');
      setValidation({
        status: 'invalido',
        reason: 'Firma HMAC inválida: el código fue alterado o es de otro evento.',
        code: 'CY-AAAA-BBBB-CCCC-DDDD',
      });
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
          value={selectedEventId}
          onChange={(e) => setSelectedEventId(Number(e.target.value))}
          aria-label="Seleccionar evento para check-in"
          className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#003366]"
        >
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.nombre}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#003366]" />
              Validar ticket
            </h2>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => triggerDemoState('valido')}
                className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold"
              >
                Ver válido
              </button>
              <button
                type="button"
                onClick={() => triggerDemoState('ya_usado')}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold"
              >
                Ver ya usado
              </button>
              <button
                type="button"
                onClick={() => triggerDemoState('invalido')}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold"
              >
                Ver inválido
              </button>
            </div>
          </div>

          <form onSubmit={handleValidate} className="space-y-3">
            <label className="block text-xs font-bold uppercase text-slate-600">
              Código del ticket
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(normalizeTicketCode(e.target.value))}
                placeholder="CY-XXXX-XXXX-YYYY-YYYY"
                maxLength={24}
                className="flex-1 px-4 py-3 rounded-xl border border-slate-300 font-mono text-base tracking-wider uppercase focus:outline-none focus:border-[#003366]"
              />
              <button
                type="submit"
                className="px-6 py-3 rounded-xl bg-[#003366] hover:bg-[#0B4F9F] text-white text-sm font-semibold shadow-sm transition"
              >
                Validar
              </button>
            </div>
          </form>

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
                <p className="text-sm font-bold">Ticket ya usado (HTTP 409)</p>
                <p className="text-xs text-amber-800 mt-0.5">
                  El código {validation.code} ya registró ingreso ({validation.usedAt}). No se permite doble acceso.
                </p>
              </div>
            </div>
          )}

          {validation.status === 'invalido' && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center gap-3 text-red-900">
              <XCircle className="w-7 h-7 text-red-600 shrink-0" />
              <div>
                <p className="text-sm font-bold">Ticket inválido (HTTP 400)</p>
                <p className="text-xs text-red-700 mt-0.5">{validation.reason}</p>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Últimos asistentes</h2>
              <p className="text-xs text-slate-500">Registrados recientemente</p>
            </div>
            <UserCheck className="w-5 h-5 text-[#0099CC]" />
          </div>

          <div className="divide-y divide-slate-100">
            {recentAttendees.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <div className="truncate">
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      {item.asistente_nombre}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400">{item.codigo}</p>
                  </div>
                </div>
                <span className="text-xs font-medium text-slate-500 shrink-0">{item.hora}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
