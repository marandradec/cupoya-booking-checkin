// APORTE: MORA
import React, { useState } from 'react';
import { QrCode } from 'lucide-react';
import { CheckInRecord, Evento } from '../../types/cupoya';
import { normalizeTicketCode } from '../../utils/security';

interface CheckInPageProps {
  events: Evento[];
  initialAttendees: CheckInRecord[];
}

export const CheckInPage: React.FC<CheckInPageProps> = ({ events }) => {
  const [selectedEventId, setSelectedEventId] = useState<number>(events[0]?.id ?? 1);
  const [codeInput, setCodeInput] = useState<string>('CY-8F3K-29QX-7A1B-9C4D');
  const [formatValid, setFormatValid] = useState<boolean | null>(null);

  const handleValidate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanCode = normalizeTicketCode(codeInput);

    const pattern = /^CY-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
    setFormatValid(pattern.test(cleanCode));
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
            Comprueba el formato del código del ticket.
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
          </div>

          <form onSubmit={handleValidate} className="space-y-3">
            <label className="block text-xs font-bold uppercase text-slate-600">
              Código del ticket
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(normalizeTicketCode(e.target.value));
                  setFormatValid(null);
                }}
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

          {formatValid !== null && (
            <p role="status" className={formatValid ? 'text-sm text-emerald-700' : 'text-sm text-red-700'}>
              {formatValid
                ? 'Formato del código válido.'
                : 'Formato del código inválido.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
