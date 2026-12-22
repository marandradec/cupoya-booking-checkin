// APORTE: MORA
// Reporte de asistencia conectado a GET /events/{id}/report: inscritos frente a asistentes por evento.
import React, { useEffect, useState } from 'react';
import { Users, UserCheck, UserX, BarChart3, Loader2, RefreshCw } from 'lucide-react';
import { errorMessage } from '../../api/client';
import { getReport } from '../../api/cupoya';
import { Evento, EventReport } from '../../types/cupoya';

interface AttendanceReportPageProps {
  /** Eventos del organizador (activos y cancelados). */
  events: Evento[];
}

// Máximo de eventos consultados a la vez: cada uno es una petición a la API y un gráfico con
// cientos de barras no se podría leer.
const MAX_EVENTOS_REPORTE = 12;

const pct = (part: number, total: number) => (total > 0 ? Math.min(100, Math.round((part / total) * 100)) : 0);
const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });

export const AttendanceReportPage: React.FC<AttendanceReportPageProps> = ({ events }) => {
  const [reports, setReports] = useState<EventReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const recientes = [...events]
      .sort((a, b) => `${b.fecha}T${b.hora}`.localeCompare(`${a.fecha}T${a.hora}`))
      .slice(0, MAX_EVENTOS_REPORTE);
    Promise.all(recientes.map((ev) => getReport(ev.id)))
      .then((result) => {
        if (cancelled) return;
        setReports(result);
        setSelectedEventId((current) =>
          current !== null && result.some((r) => r.evento_id === current) ? current : result[0]?.evento_id ?? null
        );
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [events, reloadTick]);

  const currentReport = reports.find((r) => r.evento_id === selectedEventId) ?? null;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#0099CC]">Analítica de Ocupación Real</span>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">Reporte de asistencia</h1>
          <p className="text-sm text-slate-600 mt-1">
            Compara reservas confirmadas frente a asistencia efectiva en puerta por evento.
            {events.length > MAX_EVENTOS_REPORTE && ` Se muestran los ${MAX_EVENTOS_REPORTE} eventos más recientes.`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedEventId ?? ''}
            onChange={(e) => setSelectedEventId(Number(e.target.value))}
            aria-label="Seleccionar evento para reporte"
            disabled={reports.length === 0}
            className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#003366] max-w-xs"
          >
            {reports.map((rep) => (
              <option key={rep.evento_id} value={rep.evento_id}>
                {rep.evento_nombre}
              </option>
            ))}
          </select>
          <button
            onClick={() => setReloadTick((t) => t + 1)}
            aria-label="Actualizar reporte"
            title="Actualizar"
            className="p-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 text-slate-600 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="bg-white rounded-2xl border border-red-200 p-10 text-center text-sm text-red-700">
          {error}
        </div>
      ) : loading && reports.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          Calculando reportes…
        </div>
      ) : reports.length === 0 || !currentReport ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-600">
          Aún no tienes eventos. Cuando publiques uno y haya inscripciones, verás aquí su reporte.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
                <span>Inscritos</span>
                <Users className="w-4 h-4 text-[#003366]" />
              </div>
              <p className="text-3xl font-bold text-slate-900 mt-2">{currentReport.inscritos}</p>
              <p className="text-xs text-slate-500 mt-1">
                De {currentReport.cupos_totales} cupos totales · {currentReport.en_espera} en espera
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
                <span>Asistieron</span>
                <UserCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-3xl font-bold text-emerald-700 mt-2">{currentReport.asistieron}</p>
              <p className="text-xs text-emerald-600 mt-1">{currentReport.porcentaje_asistencia}% de asistencia</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
                <span>Ausentes</span>
                <UserX className="w-4 h-4 text-red-600" />
              </div>
              <p className="text-3xl font-bold text-red-700 mt-2">{currentReport.ausentes}</p>
              <p className="text-xs text-slate-500 mt-1">
                {currentReport.evento_ya_inicio ? 'Inscritos que no asistieron' : 'Aún no ha comenzado el evento'} ·{' '}
                {currentReport.cancelados} cancelaciones
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
                <span>Ocupación real</span>
                <BarChart3 className="w-4 h-4 text-[#0099CC]" />
              </div>
              <p className="text-3xl font-bold text-[#003366] mt-2">{currentReport.porcentaje_ocupacion_real}%</p>
              <p className="text-xs text-slate-500 mt-1">Asistentes / Cupos totales</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">Comparativa: Inscritos vs. Asistentes por evento</h2>
                <div className="flex items-center gap-4 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-[#003366]" />
                    Inscritos
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-[#0099CC]" />
                    Asistieron
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                {reports.map((rep) => (
                  <div key={rep.evento_id} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold text-slate-700">
                      <span className="truncate pr-4">{rep.evento_nombre}</span>
                      <span className="shrink-0 text-slate-500">
                        {rep.asistieron}/{rep.inscritos} asistentes (Aforo: {rep.cupos_totales})
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#003366] rounded-full transition-all"
                          style={{ width: `${pct(rep.inscritos, rep.cupos_totales)}%` }}
                        />
                      </div>
                      <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0099CC] rounded-full transition-all"
                          style={{ width: `${pct(rep.asistieron, rep.cupos_totales)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
              <h2 className="text-base font-bold text-slate-900">Últimos asistentes</h2>
              {currentReport.ultimos_asistentes.length === 0 ? (
                <p className="text-xs text-slate-500">Todavía no hay asistencia registrada en este evento.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {currentReport.ultimos_asistentes.map((a, index) => (
                    <li key={`${a.registrado_en}-${index}`} className="py-2.5 flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-800 truncate">{a.nombre_completo}</span>
                      <span className="text-xs text-slate-500 shrink-0">{formatTime(a.registrado_en)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-600">
                  <th className="py-3.5 px-4">Evento</th>
                  <th className="py-3.5 px-4">Fecha</th>
                  <th className="py-3.5 px-4 text-center">Cupos</th>
                  <th className="py-3.5 px-4 text-center">Inscritos</th>
                  <th className="py-3.5 px-4 text-center">Asistieron</th>
                  <th className="py-3.5 px-4 text-center">Ausentes</th>
                  <th className="py-3.5 px-4 text-center">En espera</th>
                  <th className="py-3.5 px-4 text-right">% Ocupación real</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.map((rep) => (
                  <tr key={rep.evento_id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4 font-semibold text-slate-800">
                      {rep.evento_nombre}
                      {rep.evento_estado === 'cancelado' && (
                        <span className="ml-2 text-[10px] font-bold uppercase text-red-700 bg-red-50 px-1.5 py-0.5 rounded">
                          Cancelado
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">{rep.evento_fecha}</td>
                    <td className="py-3.5 px-4 text-center text-slate-600">{rep.cupos_totales}</td>
                    <td className="py-3.5 px-4 text-center font-medium text-[#003366]">{rep.inscritos}</td>
                    <td className="py-3.5 px-4 text-center font-semibold text-emerald-700">{rep.asistieron}</td>
                    <td className="py-3.5 px-4 text-center text-red-700">{rep.ausentes}</td>
                    <td className="py-3.5 px-4 text-center text-amber-700">{rep.en_espera}</td>
                    <td className="py-3.5 px-4 text-right font-bold text-slate-900">{rep.porcentaje_ocupacion_real}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
