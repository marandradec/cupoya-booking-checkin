// APORTE: ANDRADE
// Catálogo de eventos conectado a GET /events: filtros, paginación y vista de calendario se resuelven
// en el servidor. El estudiante (o el visitante sin sesión) ve los eventos activos; el organizador ve los suyos.
import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  MapPin,
  Clock,
  Users,
  CheckCircle2,
  Plus,
  Edit3,
  XCircle,
  FilterX,
  List,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { errorMessage } from '../../api/client';
import { listEvents } from '../../api/cupoya';
import { Evento, EventCategory, Inscripcion, UserRole } from '../../types/cupoya';
import { hasStarted, sanitizeText } from '../../utils/security';

interface EventsCatalogPageProps {
  role: UserRole;
  isAuthenticated: boolean;
  registrations: Inscripcion[];
  /** Cambia cuando hay que volver a consultar el catálogo (tras inscribirse, cancelar, editar…). */
  refreshKey: number;
  busyEventId: number | null;
  onSelectEvent: (event: Evento) => void;
  onRegisterAction: (event: Evento) => void;
  onCreateNewClick: () => void;
  onEditEventClick: (event: Evento) => void;
  onCancelEventClick: (event: Evento) => void;
}

const CATEGORY_LABELS: Record<EventCategory, { label: string; badgeClass: string; headerGradient: string }> = {
  tecnologia: { label: 'Tecnología', badgeClass: 'bg-sky-100 text-[#003366]', headerGradient: 'from-[#003366] to-[#0B4F9F]' },
  academico: { label: 'Académico', badgeClass: 'bg-indigo-100 text-indigo-900', headerGradient: 'from-[#0B4F9F] to-[#0099CC]' },
  cultura: { label: 'Cultura', badgeClass: 'bg-teal-100 text-teal-900', headerGradient: 'from-[#004D73] to-[#0099CC]' },
  deportes: { label: 'Deportes', badgeClass: 'bg-emerald-100 text-emerald-900', headerGradient: 'from-[#064E3B] to-[#047857]' },
  emprendimiento: { label: 'Emprendimiento', badgeClass: 'bg-amber-100 text-amber-900', headerGradient: 'from-[#1E3A8A] to-[#0284C7]' },
};

const PAGE_SIZE = 12;
const CALENDAR_PAGE_SIZE = 50; // máximo que acepta la API

const pad = (n: number) => String(n).padStart(2, '0');
const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const EventsCatalogPage: React.FC<EventsCatalogPageProps> = ({
  role,
  isAuthenticated,
  registrations,
  refreshKey,
  busyEventId,
  onSelectEvent,
  onRegisterAction,
  onCreateNewClick,
  onEditEventClick,
  onCancelEventClick,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('todas');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(false);
  const [view, setView] = useState<'lista' | 'calendario'>('lista');
  const [month, setMonth] = useState<Date>(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [page, setPage] = useState(1);

  const [events, setEvents] = useState<Evento[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const requestId = useRef(0);

  // Búsqueda con retardo para no consultar la API en cada tecla.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(sanitizeText(searchQuery, 100)), 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Cualquier cambio de filtros vuelve a la primera página.
  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, selectedCategory, selectedDate, onlyAvailable, view, month, role]);

  useEffect(() => {
    const current = ++requestId.current;
    setLoading(true);
    setLoadError(null);

    const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    listEvents({
      q: debouncedQuery,
      categoria: selectedCategory === 'todas' ? '' : (selectedCategory as EventCategory),
      fecha_desde: view === 'calendario' ? toISODate(month) : selectedDate,
      fecha_hasta: view === 'calendario' ? toISODate(monthEnd) : selectedDate,
      solo_con_cupos: onlyAvailable,
      mios: role === 'organizador',
      pagina: view === 'calendario' ? 1 : page,
      tamano: view === 'calendario' ? CALENDAR_PAGE_SIZE : PAGE_SIZE,
    })
      .then((result) => {
        if (current !== requestId.current) return; // llegó una respuesta vieja: se ignora
        setEvents(result.items);
        setTotal(result.total);
        setPages(result.paginas);
      })
      .catch((error) => {
        if (current !== requestId.current) return;
        setEvents([]);
        setTotal(0);
        setPages(0);
        setLoadError(errorMessage(error));
      })
      .finally(() => {
        if (current === requestId.current) setLoading(false);
      });
  }, [debouncedQuery, selectedCategory, selectedDate, onlyAvailable, view, month, page, role, refreshKey, reloadTick]);

  const hasFilters = Boolean(searchQuery || selectedCategory !== 'todas' || selectedDate || onlyAvailable);

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedCategory('todas');
    setSelectedDate('');
    setOnlyAvailable(false);
  };

  const getRegistrationForEvent = (eventId: number) =>
    registrations.find((r) => r.evento_id === eventId && (r.estado === 'inscrito' || r.estado === 'en_espera'));

  const renderCard = (ev: Evento) => {
    const catMeta = CATEGORY_LABELS[ev.categoria];
    const isFull = ev.disponibilidad === 'lleno';
    const isCancelled = ev.estado === 'cancelado';
    const isPast = hasStarted(ev.fecha, ev.hora);
    const occupancyPct = Math.min(100, Math.round((ev.cupos_ocupados / ev.cupos_totales) * 100));
    const existingReg = isAuthenticated ? getRegistrationForEvent(ev.id) : undefined;
    const busy = busyEventId === ev.id;

    return (
      <article
        key={ev.id}
        className={`bg-white rounded-2xl border ${
          isCancelled ? 'border-red-200 opacity-80' : 'border-slate-200'
        } shadow-sm hover:shadow-md transition flex flex-col overflow-hidden`}
      >
        <div className={`h-28 bg-gradient-to-r ${catMeta.headerGradient} p-4 flex flex-col justify-between text-white`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider bg-white/20 backdrop-blur-sm px-2.5 py-1 rounded-md">
              {ev.fecha}
            </span>
            {isCancelled ? (
              <span className="text-xs font-bold bg-red-600 text-white px-2.5 py-1 rounded-full">Cancelado</span>
            ) : isPast ? (
              <span className="text-xs font-bold bg-slate-700 text-white px-2.5 py-1 rounded-full">Finalizado</span>
            ) : isFull ? (
              <span className="text-xs font-bold bg-amber-500 text-slate-950 px-2.5 py-1 rounded-full">Lleno</span>
            ) : (
              <span className="text-xs font-semibold bg-emerald-500/90 text-white px-2.5 py-1 rounded-full">
                Cupos abiertos
              </span>
            )}
          </div>
          <p className="text-xs text-sky-100 truncate">{ev.organizador_nombre}</p>
        </div>

        <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
          <div>
            <span className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full ${catMeta.badgeClass}`}>
              {catMeta.label}
            </span>
            <h3
              onClick={() => onSelectEvent(ev)}
              className="mt-2 text-base font-bold text-slate-900 hover:text-[#0B4F9F] cursor-pointer line-clamp-2"
            >
              {ev.nombre}
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">{ev.descripcion}</p>

            <div className="mt-4 space-y-1.5 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#0099CC] shrink-0" />
                <span className="truncate">{ev.lugar}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-[#0099CC] shrink-0" />
                <span>{ev.hora} hrs</span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-1">
                {isFull ? (
                  <span className="text-red-700 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    Lleno · {ev.en_espera} en espera
                  </span>
                ) : (
                  <span className="text-emerald-700">
                    {ev.cupos_disponibles} de {ev.cupos_totales} cupos disponibles
                  </span>
                )}
                <span className="text-slate-400">{ev.cupos_ocupados} inscritos</span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    isFull ? 'bg-red-600' : occupancyPct > 75 ? 'bg-amber-500' : 'bg-emerald-600'
                  }`}
                  style={{ width: `${occupancyPct}%` }}
                />
              </div>
            </div>

            {existingReg && role === 'estudiante' && (
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-lg">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {existingReg.estado === 'inscrito'
                  ? 'Inscripción realizada'
                  : `En lista de espera (Posición #${existingReg.posicion_en_espera})`}
              </div>
            )}

            {role === 'estudiante' ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => onSelectEvent(ev)}
                  className="py-2 px-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Ver más
                </button>

                {existingReg ? (
                  <button
                    disabled
                    className="py-2 px-3 rounded-xl bg-emerald-700 text-white text-xs font-semibold opacity-95 cursor-default"
                  >
                    {existingReg.estado === 'inscrito' ? 'Confirmado' : 'En espera'}
                  </button>
                ) : (
                  <button
                    onClick={() => onRegisterAction(ev)}
                    disabled={busy || isCancelled || isPast}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold text-white transition disabled:opacity-50 disabled:cursor-not-allowed ${
                      isFull ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#003366] hover:bg-[#0B4F9F]'
                    }`}
                  >
                    {busy ? 'Procesando…' : isFull ? 'Unirme a espera' : 'Inscribirme'}
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => onEditEventClick(ev)}
                  disabled={isCancelled || isPast}
                  className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl border border-[#003366] text-xs font-semibold text-[#003366] hover:bg-sky-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Editar
                </button>
                <button
                  onClick={() => onCancelEventClick(ev)}
                  disabled={isCancelled || isPast}
                  className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl border border-red-300 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-r from-[#003366] via-[#0B4F9F] to-[#0077B6] p-6 sm:p-8 text-white shadow-md">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="inline-block text-xs font-semibold uppercase tracking-wider bg-white/15 px-3 py-1 rounded-full mb-2">
              Campus Gustavo Galindo · ESPOL
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {role === 'organizador' ? 'Panel de Gestión de Eventos' : 'Encuentra tu próximo evento universitario'}
            </h1>
            <p className="text-sky-100 text-sm sm:text-base mt-1 max-w-2xl">
              {role === 'organizador'
                ? 'Crea actividades, administra aforos en tiempo real y controla el estado de tus eventos.'
                : 'Explora actividades académicas, tecnológicas y culturales, aparta tu cupo o únete a la lista de espera.'}
            </p>
          </div>

          {role === 'organizador' && (
            <button
              onClick={onCreateNewClick}
              className="inline-flex items-center justify-center gap-2 bg-[#0099CC] hover:bg-[#0082B3] text-white font-semibold px-5 py-3 rounded-xl shadow-sm transition shrink-0"
            >
              <Plus className="w-5 h-5" />
              Nuevo evento
            </button>
          )}
        </div>

        <div className="mt-6 bg-white rounded-xl p-2 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-2 text-slate-800">
          <div className={`${view === 'lista' ? 'md:col-span-5' : 'md:col-span-7'} relative flex items-center`}>
            <Search className="w-4 h-4 text-slate-400 ml-3 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre, tema o auditorio..."
              aria-label="Buscar eventos"
              maxLength={100}
              className="w-full px-3 py-2 text-sm bg-transparent focus:outline-none"
            />
          </div>

          <div className="md:col-span-3 border-t md:border-t-0 md:border-l border-slate-200 px-2 flex items-center">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filtrar por categoría"
              className="w-full py-2 text-sm bg-transparent focus:outline-none text-slate-700"
            >
              <option value="todas">Todas las categorías</option>
              <option value="tecnologia">Tecnología</option>
              <option value="academico">Académico</option>
              <option value="cultura">Cultura</option>
              <option value="deportes">Deportes</option>
              <option value="emprendimiento">Emprendimiento</option>
            </select>
          </div>

          {view === 'lista' && (
            <div className="md:col-span-2 border-t md:border-t-0 md:border-l border-slate-200 px-2 flex items-center">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                aria-label="Filtrar por fecha"
                className="w-full py-2 text-sm bg-transparent focus:outline-none text-slate-700"
              />
            </div>
          )}

          <div className="md:col-span-2 border-t md:border-t-0 md:border-l border-slate-200 px-2 flex items-center justify-center">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
                className="rounded border-slate-300 text-[#003366] focus:ring-[#0099CC]"
              />
              Solo con cupos
            </label>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {role === 'organizador' ? 'Mis eventos' : 'Próximos eventos'}
          </h2>
          <p className="text-xs text-slate-500" aria-live="polite">
            {loading ? 'Cargando…' : `${total} ${total === 1 ? 'actividad' : 'actividades'}`}
            {view === 'calendario' && total > CALENDAR_PAGE_SIZE ? ` (se muestran las primeras ${CALENDAR_PAGE_SIZE}; usa los filtros)` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasFilters && (
            <button
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B4F9F] hover:text-[#003366] px-3 py-1.5 rounded-lg bg-sky-50"
            >
              <FilterX className="w-3.5 h-3.5" />
              Limpiar filtros
            </button>
          )}
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1" role="group" aria-label="Tipo de vista">
            <button
              onClick={() => setView('lista')}
              aria-pressed={view === 'lista'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                view === 'lista' ? 'bg-[#003366] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Lista
            </button>
            <button
              onClick={() => setView('calendario')}
              aria-pressed={view === 'calendario'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                view === 'calendario' ? 'bg-[#003366] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Calendario
            </button>
          </div>
        </div>
      </div>

      {loadError ? (
        <div role="alert" className="bg-white rounded-2xl border border-red-200 p-10 text-center space-y-3">
          <p className="text-red-700 font-medium text-sm">{loadError}</p>
          <button
            onClick={() => setReloadTick((t) => t + 1)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#003366] text-white text-xs font-semibold hover:bg-[#0B4F9F]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reintentar
          </button>
        </div>
      ) : view === 'calendario' ? (
        <CalendarView month={month} events={events} loading={loading} onMonthChange={setMonth} onSelectEvent={onSelectEvent} />
      ) : loading && events.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          Cargando eventos…
        </div>
      ) : events.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <p className="text-slate-600 font-medium">
            {hasFilters
              ? 'No se encontraron eventos con los filtros seleccionados.'
              : role === 'organizador'
              ? 'Aún no has creado eventos. Usa “Nuevo evento” para publicar el primero.'
              : 'Por ahora no hay eventos disponibles. Vuelve a revisar pronto.'}
          </p>
          {hasFilters && (
            <button onClick={clearFilters} className="mt-3 text-sm font-semibold text-[#0099CC] hover:underline">
              Restablecer búsqueda
            </button>
          )}
        </div>
      ) : (
        <>
          <div
            className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 transition-opacity ${
              loading ? 'opacity-60' : ''
            }`}
          >
            {events.map(renderCard)}
          </div>

          {pages > 1 && (
            <nav className="flex items-center justify-center gap-3" aria-label="Paginación del catálogo">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
                Anterior
              </button>
              <span className="text-xs font-semibold text-slate-600">
                Página {page} de {pages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
                disabled={page >= pages || loading}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Siguiente
                <ChevronRight className="w-4 h-4" />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
};

// ------------------------------------------------------------------ vista de calendario
interface CalendarViewProps {
  month: Date;
  events: Evento[];
  loading: boolean;
  onMonthChange: (month: Date) => void;
  onSelectEvent: (event: Evento) => void;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const CalendarView: React.FC<CalendarViewProps> = ({ month, events, loading, onMonthChange, onSelectEvent }) => {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const leadingBlanks = (new Date(year, monthIndex, 1).getDay() + 6) % 7; // semana que empieza en lunes
  const todayISO = toISODate(new Date());

  const byDay = new Map<string, Evento[]>();
  for (const ev of events) {
    const list = byDay.get(ev.fecha) ?? [];
    list.push(ev);
    byDay.set(ev.fecha, list);
  }

  const cells: (number | null)[] = [
    ...Array<null>(leadingBlanks).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const monthLabel = month.toLocaleDateString('es-EC', { month: 'long', year: 'numeric' });

  const chipClass = (ev: Evento) =>
    ev.estado === 'cancelado'
      ? 'bg-red-50 text-red-700 line-through'
      : ev.disponibilidad === 'lleno'
      ? 'bg-amber-100 text-amber-900'
      : 'bg-emerald-50 text-emerald-800';

  return (
    <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 ${loading ? 'opacity-60' : ''}`}>
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={() => onMonthChange(new Date(year, monthIndex - 1, 1))}
          aria-label="Mes anterior"
          className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <h3 className="text-base font-bold text-slate-900 capitalize">{monthLabel}</h3>
        <button
          onClick={() => onMonthChange(new Date(year, monthIndex + 1, 1))}
          aria-label="Mes siguiente"
          className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[640px]">
          <div className="grid grid-cols-7 text-center text-[11px] font-bold uppercase text-slate-400 mb-1">
            {WEEKDAYS.map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-px bg-slate-200 border border-slate-200 rounded-xl overflow-hidden">
            {cells.map((day, index) => {
              if (day === null) return <div key={`b${index}`} className="bg-slate-50 min-h-24" />;
              const iso = `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
              const dayEvents = byDay.get(iso) ?? [];
              return (
                <div key={iso} className="bg-white min-h-24 p-1.5 space-y-1">
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 text-xs font-semibold rounded-full ${
                      iso === todayISO ? 'bg-[#003366] text-white' : 'text-slate-600'
                    }`}
                  >
                    {day}
                  </span>
                  {dayEvents.slice(0, 3).map((ev) => (
                    <button
                      key={ev.id}
                      onClick={() => onSelectEvent(ev)}
                      title={`${ev.hora} · ${ev.nombre}`}
                      className={`block w-full text-left truncate text-[11px] font-semibold px-1.5 py-0.5 rounded ${chipClass(ev)}`}
                    >
                      {ev.hora} {ev.nombre}
                    </button>
                  ))}
                  {dayEvents.length > 3 && (
                    <p className="text-[10px] font-semibold text-slate-500 px-1">+{dayEvents.length - 3} más</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {!loading && events.length === 0 && (
        <p className="text-center text-xs text-slate-500 mt-4">No hay eventos este mes con los filtros actuales.</p>
      )}
    </div>
  );
};
