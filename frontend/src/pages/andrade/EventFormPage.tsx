// APORTE: ANDRADE
import React, { useState } from 'react';
import { ArrowLeft, AlertCircle, CheckCircle2, Save } from 'lucide-react';
import { Evento, EventCategory } from '../../types/cupoya';
import { isFutureDateTime, sanitizeText } from '../../utils/security';

interface EventFormPageProps {
  initialEvent?: Evento | null;
  onSave: (
    payload: Omit<
      Evento,
      'id' | 'organizador_id' | 'organizador_nombre' | 'cupos_ocupados' | 'cupos_disponibles' | 'en_espera' | 'estado'
    >,
    editingId?: number
  ) => void;
  onCancelForm: () => void;
}

export const EventFormPage: React.FC<EventFormPageProps> = ({
  initialEvent,
  onSave,
  onCancelForm,
}) => {
  const isEditing = Boolean(initialEvent);

  const [nombre, setNombre] = useState(initialEvent?.nombre ?? '');
  const [descripcion, setDescripcion] = useState(initialEvent?.descripcion ?? '');
  const [categoria, setCategoria] = useState<EventCategory>(initialEvent?.categoria ?? 'tecnologia');
  const [fecha, setFecha] = useState(initialEvent?.fecha ?? '');
  const [hora, setHora] = useState(initialEvent?.hora ?? '');
  const [lugar, setLugar] = useState(initialEvent?.lugar ?? '');
  const [cuposTotales, setCuposTotales] = useState<number>(initialEvent?.cupos_totales ?? 30);

  const [errors, setErrors] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors: string[] = [];

    const cleanNombre = sanitizeText(nombre, 120);
    const cleanDesc = sanitizeText(descripcion, 500);
    const cleanLugar = sanitizeText(lugar, 120);

    if (cleanNombre.length < 5) {
      validationErrors.push('El nombre del evento debe tener al menos 5 caracteres.');
    }
    if (cleanDesc.length < 15) {
      validationErrors.push('La descripción debe tener al menos 15 caracteres.');
    }
    if (!cleanLugar) {
      validationErrors.push('Debes indicar el lugar o auditorio del evento.');
    }
    if (!isFutureDateTime(fecha, hora)) {
      validationErrors.push('La fecha y hora del evento deben ser estrictamente futuras.');
    }
    if (!Number.isInteger(cuposTotales) || cuposTotales <= 0) {
      validationErrors.push('El número de cupos totales debe ser mayor a 0.');
    }
    if (initialEvent && cuposTotales < initialEvent.cupos_ocupados) {
      validationErrors.push(
        `No puedes reducir el aforo por debajo de los ${initialEvent.cupos_ocupados} estudiantes ya inscritos.`
      );
    }

    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      setSuccessMsg(null);
      return;
    }

    setErrors([]);
    onSave(
      {
        nombre: cleanNombre,
        descripcion: cleanDesc,
        categoria,
        fecha,
        hora,
        lugar: cleanLugar,
        cupos_totales: cuposTotales,
      },
      initialEvent?.id
    );

    setSuccessMsg(
      isEditing
        ? 'Evento actualizado correctamente. Si aumentaste cupos, la lista de espera avanzó automáticamente.'
        : 'Evento publicado correctamente y visible en el catálogo institucional.'
    );
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <button
        onClick={onCancelForm}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B4F9F] hover:text-[#003366]"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver al panel de eventos
      </button>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
        <div className="border-b border-slate-100 pb-4 mb-6">
          <span className="text-xs font-bold uppercase tracking-wider text-[#0099CC]">
            Gestión de Organizador
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            {isEditing ? 'Editar evento existente' : 'Publicar nuevo evento'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Todos los campos son validados antes de registrar la actividad en CupoYa.
          </p>
        </div>

        {errors.length > 0 && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4" />
              Corrige los siguientes datos:
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {errors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {successMsg && (
          <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
              Nombre del evento *
            </label>
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              maxLength={120}
              placeholder="Ej. Taller de Arquitectura Backend con FastAPI"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#003366]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
              Descripción *
            </label>
            <textarea
              rows={3}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              maxLength={500}
              placeholder="Describe los objetivos, requisitos y público objetivo del evento..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#003366]"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                Categoría *
              </label>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as EventCategory)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#003366]"
              >
                <option value="tecnologia">Tecnología</option>
                <option value="academico">Académico</option>
                <option value="cultura">Cultura</option>
                <option value="deportes">Deportes</option>
                <option value="emprendimiento">Emprendimiento</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                Número de cupos totales *
              </label>
              <input
                type="number"
                min={initialEvent ? initialEvent.cupos_ocupados : 1}
                max={1000}
                value={cuposTotales}
                onChange={(e) => setCuposTotales(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#003366]"
                required
              />
              {initialEvent && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Inscritos actuales: {initialEvent.cupos_ocupados} · En espera: {initialEvent.en_espera}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                Fecha *
              </label>
              <input
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#003366]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                Hora *
              </label>
              <input
                type="time"
                value={hora}
                onChange={(e) => setHora(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#003366]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                Lugar / Aula *
              </label>
              <input
                type="text"
                value={lugar}
                onChange={(e) => setLugar(e.target.value)}
                maxLength={120}
                placeholder="Ej. Auditorio FIEC"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#003366]"
                required
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancelForm}
              className="px-5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#003366] hover:bg-[#0B4F9F] text-white text-sm font-semibold shadow-sm transition"
            >
              <Save className="w-4 h-4" />
              {isEditing ? 'Guardar cambios' : 'Publicar evento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
