// APORTE: MORA
import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, ShieldCheck, Ticket as TicketIcon } from 'lucide-react';
import { Inscripcion } from '../../types/cupoya';

interface TicketViewPageProps {
  registration: Inscripcion;
  studentName: string;
  onBack: () => void;
}

export const TicketViewPage: React.FC<TicketViewPageProps> = ({
  registration,
  studentName,
  onBack,
}) => {
  const ticketCode = registration.ticket_codigo ?? 'CY-0000-0000-0000-0000';


  return (
    <div className="max-w-xl mx-auto space-y-6">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B4F9F] hover:text-[#003366]"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a mis inscripciones
      </button>

      <div className="text-center">
        <h1 className="text-2xl font-bold text-slate-900">Tu ticket digital</h1>
        <p className="text-xs text-slate-500 mt-1">
          Preséntalo al organizador al ingresar al auditorio.
        </p>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
        <div className="bg-gradient-to-r from-[#003366] to-[#0B4F9F] p-6 text-white">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-sky-200">
            <span>CupoYa · Ticket de Evento</span>
            <TicketIcon className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-bold mt-2 leading-snug">{registration.evento_nombre}</h2>
        </div>

        <div className="p-6 grid grid-cols-2 gap-4 text-sm border-b-2 border-dashed border-slate-200 relative">
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-400">Fecha y hora</p>
            <p className="font-semibold text-slate-800 mt-0.5">
              {registration.evento_fecha} · {registration.evento_hora}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-400">Lugar</p>
            <p className="font-semibold text-slate-800 mt-0.5">{registration.evento_lugar}</p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-400">Estudiante</p>
            <p className="font-semibold text-slate-800 mt-0.5">{studentName}</p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-400">Organizador</p>
            <p className="font-semibold text-slate-800 mt-0.5">{registration.organizador_nombre}</p>
          </div>
        </div>

        <div className="p-6 flex flex-col items-center text-center space-y-4 bg-slate-50/50">
          <div
            className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs"
          >
            <QRCodeSVG
              value={JSON.stringify({
                evento_id: registration.evento_id,
                codigo: ticketCode,
              })}
              size={180}
              fgColor="#003366"
              level="M"
            />
          </div>

          <div>
            <p className="font-mono text-base sm:text-lg font-bold tracking-widest text-slate-900">
              {ticketCode}
            </p>
            <div className="mt-2 inline-flex items-center gap-2 text-xs text-slate-500">
              <span>Código de un solo uso</span>
              <span>|</span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <ShieldCheck className="w-4 h-4" />
                Firmado digitalmente
              </span>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};
