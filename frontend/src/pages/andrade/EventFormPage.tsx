// APORTE: ANDRADE
// Formulario para crear o editar un evento (POST /events y PUT /events/{id}). Las reglas del cliente
// replican las del backend para dar mensajes inmediatos; el backend sigue siendo quien decide.
import React, { useState } from 'react';
import { ArrowLeft, AlertCircle, Save } from 'lucide-react';
import { Evento, EventCategory, EventoEntrada } from '../../types/cupoya';
import { isFutureDateTime, sanitizeText } from '../../utils/security';

interface EventFormPageProps {
  initialEvent?: Evento | null;
  /** Debe lanzar un Error con el mensaje a mostrar si el servidor rechaza el evento. */
  onSave: (payload: EventoEntrada, editingId?: number) => Promise<void>;
  onCancelForm: () => void;
}

const inputClass =
  'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#003366]';
const labelClass = 'block text-xs font-bold text-slate-700 uppercase mb-1.5';

export const EventFormPage: React.FC<EventFormPageProps> = ({ initialEvent, onSave, onCancelForm }) => {
  const isEditing = Boolean(initialEvent);

  const [nombre, setNombre] = useState(initialEvent?.nombre ?? '');
  const [descripcion, setDescripcion] = useState(initialEvent?.descripcion ?? '');
  const [categoria, setCategoria] = useState<EventCategory>(initialEvent?.categoria ?? 'tecnologia');
  const [fecha, setFecha] = useState(initialEvent?.fecha ?? '');
  const [hora, setHora] = useState(initialEvent?.hora ?? '');
  const [lugar, setLugar] = useState(initialEvent?.lugar ?? '');
  const [cuposTotales, setCuposTotales] = useState<number>(initialEvent?.cupos_totales ?? 30);

  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const validationErrors: string[] = [];

    const cleanNombre = sanitizeText(nombre, 150);
    const cleanDesc = sanitizeText(descripcion, 2000);
    const cleanLugar = sanitizeText(lugar, 150);

    if (cleanNombre.length < 3) validationErrors.push('El nombre del evento debe tener al menos 3 caracteres.');
    if (cleanDesc.length < 10) validationErrors.push('La descripción debe tener al menos 10 caracteres.');
    if (cleanLugar.length < 3) validationErrors.push('Debes indicar el lugar o auditorio del evento.');
    if (!isFutureDateTime(fecha, hora)) validationErrors.push('La fecha y hora del evento deben ser estrictamente futuras.');
    if (!Number.isInteger(cuposTotales) || cuposTotales <= 0) {
      validationErrors.push('El número de cupos totales debe ser mayor a 0.');
    } else if (cuposTotales > 5000) {
      validationErrors.push('El máximo permitido es 5000 cupos.');
    }
    if (initialEvent && cuposTotales < initialEvent.cupos_ocupados) {
      validationErrors.push(
        `No puedes reducir el aforo por debajo de los ${initialEvent.cupos_ocupados} estudiantes ya inscritos.`
      );
    }

    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors([]);
    setSaving(true);
    try {
      await onSave(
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
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'No se pudo guardar el evento.']);
    } finally {
      setSaving(false);
    }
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
          <span className="text-xs font-bold uppercase tracking-wider text-[#0099CC]">Gestión de Organizador</span>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            {isEditing ? 'Editar evento existente' : 'Publicar nuevo evento'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Todos los campos son validados antes de registrar la actividad en CupoYa.
          </p>
        </div>

        {errors.length > 0 && (
          <div role="alert" className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs space-y-1">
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

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div>
            <label htmlFor="ev-nombre" className={labelClass}>
              Nombre del evento *
            </label>
            <input
              id="ev-nombre"
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              maxLength={150}
              placeholder="Ej. Taller de Arquitectura Backend con FastAPI"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="ev-desc" className={labelClass}>
              Descripción *
            </label>
            <textarea
              id="ev-desc"
              rows={3}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              maxLength={2000}
              placeholder="Describe los objetivos, requisitos y público objetivo del evento..."
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ev-cat" className={labelClass}>
                Categoría *
              </label>
              <select
                id="ev-cat"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as EventCategory)}
                className={`${inputClass} bg-white`}
              >
                <option value="tecnologia">Tecnología</option>
                <option value="academico">Académico</option>
                <option value="cultura">Cultura</option>
                <option value="deportes">Deportes</option>
                <option value="emprendimiento">Emprendimiento</option>
              </select>
            </div>

            <div>
              <label htmlFor="ev-cupos" className={labelClass}>
                Número de cupos totales *
              </label>
              <input
                id="ev-cupos"
                type="number"
                min={initialEvent ? Math.max(1, initialEvent.cupos_ocupados) : 1}
                max={5000}
                value={Number.isNaN(cuposTotales) ? '' : cuposTotales}
                onChange={(e) => setCuposTotales(e.target.value === '' ? NaN : Number(e.target.value))}
                className={inputClass}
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
              <label htmlFor="ev-fecha" className={labelClass}>
                Fecha *
              </label>
              <input id="ev-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={inputClass} />
            </div>

            <div>
              <label htmlFor="ev-hora" className={labelClass}>
                Hora *
              </label>
              <input id="ev-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} className={inputClass} />
            </div>

            <div>
              <label htmlFor="ev-lugar" className={labelClass}>
                Lugar / Aula *
              </label>
              <input
                id="ev-lugar"
                type="text"
                value={lugar}
                onChange={(e) => setLugar(e.target.value)}
                maxLength={150}
                placeholder="Ej. Auditorio FIEC"
                className={inputClass}
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancelForm}
              disabled={saving}
              className="px-5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#003366] hover:bg-[#0B4F9F] disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Guardando…' : isEditing ? 'Guardar cambios' : 'Publicar evento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
