export type UserRole = 'estudiante' | 'organizador';

export type EventCategory =
  | 'tecnologia'
  | 'academico'
  | 'cultura'
  | 'deportes'
  | 'emprendimiento';

export type EventStatus = 'activo' | 'cancelado';
export type Availability = 'disponible' | 'lleno' | 'cancelado';

export interface UserSession {
  id: number;
  nombre_completo: string;
  correo: string;
  rol: UserRole;
}

// APORTE: ANDRADE
export interface Evento {
  id: number;
  organizador_id: number;
  organizador_nombre: string;
  nombre: string;
  descripcion: string;
  categoria: EventCategory;
  fecha: string; // YYYY-MM-DD (hora local de Guayaquil)
  hora: string; // HH:MM
  lugar: string;
  cupos_totales: number;
  cupos_ocupados: number;
  cupos_disponibles: number;
  en_espera: number;
  estado: EventStatus;
  disponibilidad: Availability;
  mi_inscripcion: { id: number; estado: string; posicion_en_espera: number | null } | null;
}

/** Datos que el organizador envía al crear o editar un evento. */
export type EventoEntrada = Pick<
  Evento,
  'nombre' | 'descripcion' | 'categoria' | 'fecha' | 'hora' | 'lugar' | 'cupos_totales'
>;

// APORTE: BURGOS
export type RegistrationStatus = 'inscrito' | 'en_espera' | 'cancelado' | 'evento_cancelado';

export interface Inscripcion {
  id: number;
  evento_id: number;
  evento_nombre: string;
  evento_fecha: string;
  evento_hora: string;
  evento_lugar: string;
  evento_estado: EventStatus;
  estado: RegistrationStatus;
  posicion_en_espera: number | null;
  /** Se calcula en el cliente: la reserva estaba en lista de espera y ahora está inscrita. */
  promovido_automaticamente: boolean;
  ticket_codigo: string | null;
  puede_cancelar: boolean;
}

// APORTE: MORA
export interface Asistente {
  nombre_completo: string;
  registrado_en: string; // ISO 8601
}

export interface EventReport {
  evento_id: number;
  evento_nombre: string;
  evento_fecha: string;
  evento_hora: string;
  evento_estado: EventStatus;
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

export interface Pagina<T> {
  items: T[];
  total: number;
  pagina: number;
  tamano: number;
  paginas: number;
}
