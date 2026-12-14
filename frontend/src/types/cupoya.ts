export type UserRole = 'estudiante' | 'organizador';

export type EventCategory =
  | 'tecnologia'
  | 'academico'
  | 'cultura'
  | 'deportes'
  | 'emprendimiento';

export type EventStatus = 'activo' | 'cancelado';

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
  fecha: string; // YYYY-MM-DD
  hora: string;  // HH:MM
  lugar: string;
  cupos_totales: number;
  cupos_ocupados: number;
  cupos_disponibles: number;
  en_espera: number;
  estado: EventStatus;
}

// APORTE: BURGOS
export type RegistrationStatus =
  | 'inscrito'
  | 'en_espera'
  | 'cancelado'
  | 'evento_cancelado';

export interface Inscripcion {
  id: number;
  evento_id: number;
  evento_nombre: string;
  evento_fecha: string;
  evento_hora: string;
  evento_lugar: string;
  evento_categoria: EventCategory;
  organizador_nombre: string;
  estado: RegistrationStatus;
  posicion_en_espera: number | null;
  promovido_automaticamente?: boolean;
  ticket_codigo: string | null;
}

// APORTE: MORA
export interface CheckInRecord {
  id: string;
  asistente_nombre: string;
  codigo: string;
  hora: string;
}

export interface EventReport {
  evento_id: number;
  evento_nombre: string;
  cupos_totales: number;
  inscritos: number;
  asistieron: number;
  ausentes: number;
  en_espera: number;
  cancelados: number;
  porcentaje_ocupacion_real: number;
  porcentaje_asistencia: number;
  ultimos_asistentes: CheckInRecord[];
}
