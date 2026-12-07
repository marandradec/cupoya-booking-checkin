# //COMÚN (transversal): acceso a eventos con bloqueo de fila.
# SELECT ... FOR UPDATE sobre la fila del evento serializa, por evento, todas las operaciones que
# cambian los cupos (inscribir, cancelar, editar cupos). Así dos peticiones simultáneas nunca
# pueden ocupar el último cupo a la vez. Regla de orden: SIEMPRE se bloquea primero el evento.
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errores import ErrorNegocio
from app.modelos import Evento, Usuario


def bloquear_evento(db: Session, evento_id: int) -> Evento:
    evento = db.execute(
        select(Evento).where(Evento.id == evento_id).with_for_update().execution_options(populate_existing=True)
    ).scalar_one_or_none()
    if evento is None:
        raise ErrorNegocio(404, "evento_no_encontrado", "El evento no existe.")
    return evento


def obtener_evento_propio(db: Session, evento_id: int, organizador: Usuario, bloquear: bool = False) -> Evento:
    """Devuelve el evento solo si pertenece al organizador autenticado."""
    if bloquear:
        evento = bloquear_evento(db, evento_id)
    else:
        evento = db.get(Evento, evento_id)
        if evento is None:
            raise ErrorNegocio(404, "evento_no_encontrado", "El evento no existe.")
    if evento.organizador_id != organizador.id:
        raise ErrorNegocio(403, "no_es_tu_evento", "Solo el organizador que creó el evento puede hacer esto.")
    return evento
