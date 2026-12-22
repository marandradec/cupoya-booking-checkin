// APORTE: ANDRADE
import React from 'react';
import { ArrowLeft, Calendar, Clock, MapPin, Users, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { Evento, Inscripcion, UserRole } from '../../types/cupoya';
import { hasStarted } from '../../utils/security';

const CATEGORY_NAMES: Record<Evento['categoria'], string> = {
  tecnologia: 'Tecnología',
  academico: 'Académico',
  cultura: 'Cultura',
  deportes: 'Deportes',
  emprendimiento: 'Emprendimiento',
};

interface EventDetailPageProps {
  event: Evento;
  role: UserRole;
  registration?: Inscripcion;
  busy?: boolean;
  onBack: () => void;
  onRegisterAction: (event: Evento) => void;
  onEditClick: (event: Evento) => void;
}

export const EventDetailPage: React.FC<EventDetailPageProps> = ({
  event,
  role,
  registration,
  busy = false,
  onBack,
  onRegisterAction,
  onEditClick,
}) => {
  const isFull = event.disponibilidad === 'lleno';
  const isCancelled = event.estado === 'cancelado';
  const isPast = hasStarted(event.fecha, event.hora);
  const occupancyPct = Math.min(100, Math.round((event.cupos_ocupados / event.cupos_totales) * 100));

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B4F9F] hover:text-[#003366]"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a eventos
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="h-52 rounded-2xl bg-gradient-to-r from-[#003366] via-[#0B4F9F] to-[#0099CC] p-6 flex flex-col justify-between text-white shadow-sm">
            <span className="self-start text-xs font-bold uppercase tracking-wider bg-white/20 px-3 py-1 rounded-full">
              {CATEGORY_NAMES[event.categoria]}
            </span>
            <div>
              <p className="text-xs text-sky-100">{event.organizador_nombre}</p>
              <h1 className="text-2xl sm:text-3xl font-bold mt-1">{event.nombre}</h1>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Sobre esta actividad</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{event.descripcion}</p>
            <div className="pt-4 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-[#0099CC]" />
              <span>
                Cupo personal e intransferible. Se emitirá un ticket digital con código QR firmado al confirmar tu inscripción.
              </span>
            </div>
          </div>
        </div>

        <aside className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5 h-fit">
          <h3 className="text-base font-bold text-slate-900">Información del evento</h3>

          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-3">
              <Calendar className="w-4 h-4 text-[#003366] mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-slate-400 font-semibold uppercase">Fecha</p>
                <p className="font-medium text-slate-800">{event.fecha}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock className="w-4 h-4 text-[#003366] mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-slate-400 font-semibold uppercase">Horario</p>
                <p className="font-medium text-slate-800">{event.hora} hrs</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-[#003366] mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-slate-400 font-semibold uppercase">Lugar</p>
                <p className="font-medium text-slate-800">{event.lugar}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Users className="w-4 h-4 text-[#003366] mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-slate-400 font-semibold uppercase">Organizador</p>
                <p className="font-medium text-slate-800">{event.organizador_nombre}</p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-600">Disponibilidad</span>
              <span className={isFull ? 'text-red-700' : 'text-emerald-700'}>
                {isFull ? `Lleno · ${event.en_espera} en espera` : `${event.cupos_disponibles} cupos libres`}
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${isFull ? 'bg-red-600' : 'bg-emerald-600'}`}
                style={{ width: `${occupancyPct}%` }}
              />
            </div>
          </div>

          {isCancelled && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
              Este evento fue cancelado por el organizador.
            </div>
          )}
          {!isCancelled && isPast && (
            <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
              Este evento ya comenzó: no admite inscripciones ni cambios.
            </div>
          )}

          {role === 'organizador' ? (
            <button
              onClick={() => onEditClick(event)}
              disabled={isCancelled || isPast}
              className="w-full py-3 px-4 rounded-xl bg-[#003366] hover:bg-[#0B4F9F] disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition"
            >
              Editar evento
            </button>
          ) : registration ? (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {registration.estado === 'inscrito'
                ? 'Ya tienes un cupo confirmado en este evento.'
                : `Estás en la lista de espera (Posición #${registration.posicion_en_espera}).`}
            </div>
          ) : (
            <button
              onClick={() => onRegisterAction(event)}
              disabled={busy || isCancelled || isPast}
              className={`w-full py-3 px-4 rounded-xl text-white text-sm font-semibold shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed ${
                isFull ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#003366] hover:bg-[#0B4F9F]'
              }`}
            >
              {busy ? 'Procesando…' : isFull ? 'Unirme a lista de espera' : 'Inscribirme'}
            </button>
          )}
        </aside>
      </div>
    </div>
  );
};
