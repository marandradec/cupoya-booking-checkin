// Transversal: cliente HTTP de la API Core (FastAPI).
// El token JWT vive SOLO en memoria: al abrir o recargar la página no hay ninguna sesión iniciada
// y nunca se guarda en localStorage (así un XSS no puede robarlo del almacenamiento del navegador).

const RAW_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://127.0.0.1:8000';
export const API_BASE_URL = RAW_BASE.replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  codigo: string;
  detalles?: Record<string, unknown>;
  campos?: { campo: string; mensaje: string }[];

  constructor(
    status: number,
    codigo: string,
    mensaje: string,
    detalles?: Record<string, unknown>,
    campos?: { campo: string; mensaje: string }[]
  ) {
    super(mensaje);
    this.name = 'ApiError';
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
    this.campos = campos;
  }
}

let accessToken: string | null = null;
let onUnauthorized: ((error: ApiError) => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function hasAccessToken(): boolean {
  return accessToken !== null;
}

/** Se invoca cuando una petición con sesión recibe 401 (token vencido o inválido). */
export function setUnauthorizedHandler(handler: ((error: ApiError) => void) | null): void {
  onUnauthorized = handler;
}

type Query = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  query?: Query;
  json?: unknown;
  form?: Record<string, string>;
}

function buildUrl(path: string, query?: Query): string {
  const url = new URL(API_BASE_URL + path);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '' || value === false) continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

export async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  let body: BodyInit | undefined;
  if (options.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.json);
  } else if (options.form) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(options.form).toString();
  }
  const hadToken = accessToken !== null;
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), { method, headers, body });
  } catch {
    throw new ApiError(
      0,
      'sin_conexion',
      'No se pudo conectar con el servidor. Verifica que la API esté encendida e inténtalo de nuevo.'
    );
  }

  if (response.status === 204) return undefined as T;

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const payload = (data as { error?: Record<string, unknown> } | null)?.error;
    const error = new ApiError(
      response.status,
      typeof payload?.codigo === 'string' ? payload.codigo : 'error_desconocido',
      typeof payload?.mensaje === 'string' ? payload.mensaje : `Error inesperado del servidor (${response.status}).`,
      (payload?.detalles as Record<string, unknown> | undefined) ?? undefined,
      (payload?.campos as { campo: string; mensaje: string }[] | undefined) ?? undefined
    );
    if (response.status === 401 && hadToken && onUnauthorized) onUnauthorized(error);
    throw error;
  }
  return data as T;
}

/** Texto listo para mostrar al usuario a partir de cualquier error. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.codigo === 'datos_invalidos' && error.campos?.length) {
      return error.campos.map((c) => `${c.campo}: ${c.mensaje}`).join(' · ');
    }
    return error.message;
  }
  return 'Ocurrió un error inesperado. Inténtalo de nuevo.';
}
