// Seguridad transversal: sanitización y validación defensiva en el cliente.
// Las validaciones del cliente solo mejoran la experiencia: la autoridad es siempre el backend.
// (React escapa el texto al renderizar, por lo que no se usa dangerouslySetInnerHTML en ninguna parte.)

/** Elimina caracteres de control y etiquetas HTML y limita la longitud. */
export function sanitizeText(input: string, maxLength = 300): string {
  return input
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

/** Normaliza un código de ticket al formato CY-XXXX-XXXX-YYYY-YYYY (el backend vuelve a validarlo). */
export function normalizeTicketCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').trim().slice(0, 24);
}

/**
 * El QR del ticket contiene {"evento_id":..,"codigo":".."}. Si el organizador pega o escanea ese
 * contenido (por ejemplo con un lector USB que "teclea" el texto), se extrae solo el código.
 */
export function extractTicketCode(raw: string): string {
  const text = raw.trim();
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text) as { codigo?: unknown };
      if (typeof parsed.codigo === 'string') return normalizeTicketCode(parsed.codigo);
    } catch {
      /* no era JSON válido: se trata como texto normal */
    }
  }
  return normalizeTicketCode(text);
}

/** Valida que la fecha y hora seleccionadas sean estrictamente futuras. */
export function isFutureDateTime(dateStr: string, timeStr: string): boolean {
  if (!dateStr || !timeStr) return false;
  const target = new Date(`${dateStr}T${timeStr.slice(0, 5)}:00`);
  return !Number.isNaN(target.getTime()) && target.getTime() > Date.now();
}

/** ¿El evento ya empezó? (fecha YYYY-MM-DD y hora HH:MM en hora local). */
export function hasStarted(dateStr: string, timeStr: string): boolean {
  const start = new Date(`${dateStr}T${timeStr.slice(0, 5)}:00`);
  return !Number.isNaN(start.getTime()) && start.getTime() <= Date.now();
}
