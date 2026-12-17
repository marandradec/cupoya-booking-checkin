// Funciones tipadas para cada endpoint de la API Core. Aquí se adaptan las respuestas del backend
// (hora "HH:MM:SS", estados de la reserva afectada por una cancelación, etc.) a los tipos de la interfaz.
import { request } from './client';
import {
  Asistente,
  EventCategory,
  EventReport,
  EventStatus,
  Evento,
  EventoEntrada,
  Inscripcion,
  Pagina,
  UserSession,
} from '../types/cupoya';

// ------------------------------------------------------------------ autenticación
interface TokenResponse {
  access_token: string;
  expira_en_segundos: number;
  usuario: UserSession;
}

export function login(correo: string, contrasena: string): Promise<TokenResponse> {
  // OAuth2PasswordRequestForm: el correo viaja en el campo "username".
  return request<TokenResponse>('POST', '/auth/login', { form: { username: correo, password: contrasena } });
}

export function registerStudent(datos: { nombre_completo: string; correo: string; contrasena: string }): Promise<UserSession> {
  return request<UserSession>('POST', '/auth/register', { json: datos });
}

// ------------------------------------------------------------------ eventos (ANDRADE)
type RawEvento = Omit<Evento, 'hora'> & { hora: string };

const toEvento = (raw: RawEvento): Evento => ({ ...raw, hora: raw.hora.slice(0, 5) });

export interface EventFilters {
  q?: string;
  categoria?: EventCategory | '';
  fecha_desde?: string;
  fecha_hasta?: string;
  solo_con_cupos?: boolean;
  mios?: boolean;
  pagina?: number;
  tamano?: number;
}

export async function listEvents(filters: EventFilters = {}): Promise<Pagina<Evento>> {
  const page = await request<Pagina<RawEvento>>('GET', '/events', { query: { ...filters } });
  return { ...page, items: page.items.map(toEvento) };
}

/** Todos los eventos del organizador (recorre las páginas del backend, máximo 250). */
export async function listAllMyEvents(): Promise<Evento[]> {
  const all: Evento[] = [];
  for (let pagina = 1; pagina <= 5; pagina += 1) {
    const page = await listEvents({ mios: true, pagina, tamano: 50 });
    all.push(...page.items);
    if (pagina >= page.paginas) break;
  }
  return all;
}

export async function getEvent(id: number): Promise<Evento> {
  return toEvento(await request<RawEvento>('GET', `/events/${id}`));
}

export async function createEvent(datos: EventoEntrada): Promise<Evento> {
  return toEvento(await request<RawEvento>('POST', '/events', { json: datos }));
}

export async function updateEvent(id: number, datos: EventoEntrada): Promise<Evento> {
  return toEvento(await request<RawEvento>('PUT', `/events/${id}`, { json: datos }));
}

export async function cancelEvent(id: number): Promise<{ mensaje: string; inscripciones_afectadas: number; evento: Evento }> {
  const r = await request<{ mensaje: string; inscripciones_afectadas: number; evento: RawEvento }>(
    'PATCH',
    `/events/${id}/cancel`
  );
  return { ...r, evento: toEvento(r.evento) };
}

// ------------------------------------------------------------------ inscripciones (BURGOS)
export interface ResultadoInscripcion {
  mensaje: string;
  inscripcion_id: number;
  evento_id: number;
  estado: 'inscrito' | 'en_espera';
  posicion_en_espera: number | null;
  ticket_codigo: string | null;
}

export function registerToEvent(eventoId: number): Promise<ResultadoInscripcion> {
  return request<ResultadoInscripcion>('POST', `/events/${eventoId}/registrations`);
}

export function cancelRegistration(
  inscripcionId: number
): Promise<{ mensaje: string; inscripcion_id: number; estado: string; cupo_reasignado: boolean }> {
  return request('DELETE', `/registrations/${inscripcionId}`);
}

interface RawInscripcion {
  id: number;
  estado: 'inscrito' | 'en_espera' | 'cancelado';
  posicion_en_espera: number | null;
  ticket_codigo: string | null;
  afectada_por_cancelacion: boolean;
  puede_cancelar: boolean;
  evento: { id: number; nombre: string; fecha: string; hora: string; lugar: string; estado: EventStatus };
}

function toInscripcion(raw: RawInscripcion): Inscripcion {
  // Si el organizador canceló el evento, la reserva queda "afectada" y su ticket anulado.
  const afectada = raw.estado !== 'cancelado' && (raw.afectada_por_cancelacion || raw.evento.estado === 'cancelado');
  return {
    id: raw.id,
    evento_id: raw.evento.id,
    evento_nombre: raw.evento.nombre,
    evento_fecha: raw.evento.fecha,
    evento_hora: raw.evento.hora.slice(0, 5),
    evento_lugar: raw.evento.lugar,
    evento_estado: raw.evento.estado,
    estado: afectada ? 'evento_cancelado' : raw.estado,
    posicion_en_espera: afectada ? null : raw.posicion_en_espera,
    promovido_automaticamente: false,
    ticket_codigo: afectada ? null : raw.ticket_codigo,
    puede_cancelar: raw.puede_cancelar,
  };
}

/** Todas las reservas del estudiante autenticado (máximo 250). */
export async function listAllMyRegistrations(): Promise<Inscripcion[]> {
  const all: Inscripcion[] = [];
  for (let pagina = 1; pagina <= 5; pagina += 1) {
    const page = await request<Pagina<RawInscripcion>>('GET', '/me/registrations', {
      query: { pagina, tamano: 50 },
    });
    all.push(...page.items.map(toInscripcion));
    if (pagina >= page.paginas) break;
  }
  return all;
}

// ------------------------------------------------------------------ check-in y reporte (MORA)
export function checkIn(
  eventoId: number,
  codigo: string
): Promise<{ resultado: 'valido'; mensaje: string; asistente_nombre: string; registrado_en: string }> {
  return request('POST', `/events/${eventoId}/check-in`, { json: { codigo } });
}

interface RawReporte {
  evento: { id: number; nombre: string; fecha: string; hora: string; lugar: string; estado: EventStatus };
  cupos_totales: number;
  inscritos: number;
  asistieron: number;
  ausentes: number;
  en_espera: number;
  cancelados: number;
  porcentaje_ocupacion_real: number;
  porcentaje_asistencia: number;
  evento_ya_inicio: boolean;
  ultimos_asistentes: Asistente[];
}

export async function getReport(eventoId: number): Promise<EventReport> {
  const r = await request<RawReporte>('GET', `/events/${eventoId}/report`);
  return {
    evento_id: r.evento.id,
    evento_nombre: r.evento.nombre,
    evento_fecha: r.evento.fecha,
    evento_hora: r.evento.hora.slice(0, 5),
    evento_estado: r.evento.estado,
    cupos_totales: r.cupos_totales,
    inscritos: r.inscritos,
    asistieron: r.asistieron,
    ausentes: r.ausentes,
    en_espera: r.en_espera,
    cancelados: r.cancelados,
    porcentaje_ocupacion_real: r.porcentaje_ocupacion_real,
    porcentaje_asistencia: r.porcentaje_asistencia,
    evento_ya_inicio: r.evento_ya_inicio,
    ultimos_asistentes: r.ultimos_asistentes,
  };
}
