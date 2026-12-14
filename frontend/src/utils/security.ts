// Seguridad transversal: Sanitización y validación defensiva en cliente

/**
 * Elimina caracteres de control y etiquetas HTML para prevenir XSS reflejado en UI.
 */
export function sanitizeText(input: string, maxLength = 300): string {
  return input
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Normaliza códigos de ticket al formato CY-XXXX-XXXX-YYYY-YYYY
 */
export function normalizeTicketCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').trim().slice(0, 24);
}

/**
 * Valida que la fecha y hora seleccionadas sean estrictamente futuras
 */
export function isFutureDateTime(dateStr: string, timeStr: string): boolean {
  if (!dateStr || !timeStr) return false;
  const target = new Date(`${dateStr}T${timeStr}:00`);
  return !Number.isNaN(target.getTime()) && target.getTime() > Date.now();
}
