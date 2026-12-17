// APORTE: MORA
import React, { useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Download, ShieldCheck, Ticket as TicketIcon } from 'lucide-react';
import { Inscripcion } from '../../types/cupoya';

interface TicketViewPageProps {
  registration: Inscripcion;
  studentName: string;
  organizerName: string | null;
  onBack: () => void;
}

export const TicketViewPage: React.FC<TicketViewPageProps> = ({
  registration,
  studentName,
  organizerName,
  onBack,
}) => {
  const qrWrapperRef = useRef<HTMLDivElement>(null);
  const ticketCode = registration.ticket_codigo;

  if (!ticketCode) {
    return (
      <div className="max-w-xl mx-auto space-y-6">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B4F9F] hover:text-[#003366]"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver a mis inscripciones
        </button>
        <div role="alert" className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-600">
          Esta reserva no tiene un ticket vigente (está en lista de espera, fue cancelada o el evento se canceló).
        </div>
      </div>
    );
  }

  const handleDownloadTicket = () => {
    const svgElement = qrWrapperRef.current?.querySelector('svg');
    if (!svgElement) return;

    const svgData = new XMLSerializer().serializeToString(svgElement);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();

    canvas.width = 600;
    canvas.height = 760;

    img.onload = () => {
      if (!ctx) return;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#003366';
      ctx.fillRect(0, 0, canvas.width, 160);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('CUPOYA · TICKET OFICIAL DE EVENTO ESPOL', 36, 52);

      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(registration.evento_nombre.slice(0, 42), 36, 105);

      ctx.fillStyle = '#0F172A';
      ctx.font = '18px sans-serif';
      ctx.fillText(`Estudiante: ${studentName}`, 36, 210);
      ctx.fillText(`Fecha y hora: ${registration.evento_fecha} · ${registration.evento_hora}`, 36, 245);
      ctx.fillText(`Lugar: ${registration.evento_lugar}`, 36, 280);

      ctx.drawImage(img, 170, 320, 260, 260);

      ctx.font = 'bold 22px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(ticketCode, 300, 625);

      ctx.fillStyle = '#15803D';
      ctx.font = '15px sans-serif';
      ctx.fillText('Código de un solo uso · Firmado digitalmente (HMAC-SHA256)', 300, 665);

      const link = document.createElement('a');
      link.download = `${ticketCode}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };

    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
  };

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
            <p className="font-semibold text-slate-800 mt-0.5">{organizerName ?? '—'}</p>
          </div>
        </div>

        <div className="p-6 flex flex-col items-center text-center space-y-4 bg-slate-50/50">
          <div
            ref={qrWrapperRef}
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

          <button
            onClick={handleDownloadTicket}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#003366] hover:bg-[#0B4F9F] text-white text-sm font-semibold shadow-sm transition"
          >
            <Download className="w-4 h-4" />
            Descargar ticket (PNG)
          </button>
        </div>
      </div>
    </div>
  );
};
