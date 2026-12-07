# //APORTE: BURGOS
# POST /events/{id}/registrations · DELETE /registrations/{id} · GET /me/registrations
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query
from sqlalchemy.orm import Session

from app.base_datos import obtener_sesion
from app.esquemas import PaginaInscripciones, ResultadoCancelacion, ResultadoInscripcion
from app.limitador import limitar
from app.modelos import EstadoInscripcion, Usuario
from app.seguridad import solo_estudiante
from app.servicios import inscripciones as servicio
from app.servicios.clientes_tickets import ClienteTickets, obtener_cliente_tickets

router = APIRouter(tags=["Inscripciones"])

IdPositivo = Annotated[int, Path(ge=1, le=2_147_483_647)]


@router.post(
    "/events/{evento_id}/registrations",
    response_model=ResultadoInscripcion,
    status_code=201,
    dependencies=[Depends(limitar("inscribir", 30, 60))],
    summary="Inscribirse a un evento (o entrar a la lista de espera si está lleno)",
)
def inscribirse(
    evento_id: IdPositivo,
    estudiante: Annotated[Usuario, Depends(solo_estudiante)],
    db: Annotated[Session, Depends(obtener_sesion)],
    cliente: Annotated[ClienteTickets, Depends(obtener_cliente_tickets)],
):
    resultado = servicio.inscribir_estudiante(db, evento_id, estudiante, cliente)
    db.commit()
    inscripcion = resultado.inscripcion
    if resultado.posicion_en_espera is None:
        mensaje = "¡Listo! Tu cupo está confirmado y ya tienes tu ticket."
    else:
        mensaje = (
            f"El evento está lleno. Quedaste en la lista de espera, posición {resultado.posicion_en_espera}. "
            "Si se libera un cupo, pasarás a inscrito automáticamente."
        )
    return ResultadoInscripcion(
        mensaje=mensaje,
        inscripcion_id=inscripcion.id,
        evento_id=inscripcion.evento_id,
        estado=inscripcion.estado,
        posicion_en_espera=resultado.posicion_en_espera,
        ticket_codigo=resultado.ticket_codigo,
    )


@router.delete(
    "/registrations/{inscripcion_id}",
    response_model=ResultadoCancelacion,
    summary="Cancelar mi reserva (promueve al siguiente de la lista de espera)",
)
def cancelar_reserva(
    inscripcion_id: IdPositivo,
    estudiante: Annotated[Usuario, Depends(solo_estudiante)],
    db: Annotated[Session, Depends(obtener_sesion)],
    cliente: Annotated[ClienteTickets, Depends(obtener_cliente_tickets)],
):
    inscripcion, promovidos = servicio.cancelar_inscripcion(db, inscripcion_id, estudiante, cliente)
    db.commit()
    mensaje = "Tu reserva fue cancelada."
    if promovidos:
        mensaje += " Tu cupo pasó a la siguiente persona de la lista de espera."
    else:
        mensaje += " El cupo quedó disponible para otros estudiantes."
    # Por privacidad no se revela quién fue promovido.
    return ResultadoCancelacion(
        mensaje=mensaje, inscripcion_id=inscripcion.id, estado=inscripcion.estado, cupo_reasignado=promovidos > 0
    )


@router.get("/me/registrations", response_model=PaginaInscripciones, summary="Mis inscripciones")
def mis_inscripciones(
    estudiante: Annotated[Usuario, Depends(solo_estudiante)],
    db: Annotated[Session, Depends(obtener_sesion)],
    estado: EstadoInscripcion | None = None,
    pagina: Annotated[int, Query(ge=1, le=10_000)] = 1,
    tamano: Annotated[int, Query(ge=1, le=50)] = 20,
):
    return servicio.listar_mis_inscripciones(db, estudiante, estado, pagina, tamano)
