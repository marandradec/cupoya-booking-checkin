# //APORTE: MORA
# POST /events/{id}/check-in (valida el ticket con Sinatra + PostgreSQL) · GET /events/{id}/report
from typing import Annotated

from fastapi import APIRouter, Depends, Path
from sqlalchemy.orm import Session

from app.base_datos import obtener_sesion
from app.esquemas import CheckInEntrada, CheckInRespuesta, EventoResumen, ReporteAsistencia
from app.limitador import limitar
from app.modelos import Evento, Usuario
from app.seguridad import solo_organizador
from app.servicios import tickets as servicio
from app.servicios.bloqueos import obtener_evento_propio
from app.servicios.clientes_tickets import ClienteTickets, obtener_cliente_tickets
from app.tiempo import a_local

router = APIRouter(tags=["Asistencia"])

IdEvento = Annotated[int, Path(ge=1, le=2_147_483_647)]


def _resumen(evento: Evento) -> EventoResumen:
    local = a_local(evento.inicia_en)
    return EventoResumen(
        id=evento.id,
        nombre=evento.nombre,
        fecha=local.date(),
        hora=local.time().replace(tzinfo=None),
        lugar=evento.lugar,
        estado=evento.estado,
    )


@router.post(
    "/events/{evento_id}/check-in",
    response_model=CheckInRespuesta,
    dependencies=[Depends(limitar("checkin", 120, 60))],
    summary="Registrar asistencia validando el código del ticket (organizador)",
    responses={
        400: {"description": "ticket_invalido"},
        409: {"description": "ticket_ya_usado · ticket_anulado · fuera_de_fecha · evento_cancelado"},
    },
)
def registrar_asistencia(
    evento_id: IdEvento,
    datos: CheckInEntrada,
    organizador: Annotated[Usuario, Depends(solo_organizador)],
    db: Annotated[Session, Depends(obtener_sesion)],
    cliente: Annotated[ClienteTickets, Depends(obtener_cliente_tickets)],
):
    evento = obtener_evento_propio(db, evento_id, organizador)
    nombre, instante = servicio.registrar_check_in(db, evento, organizador, datos.codigo, cliente)
    db.commit()
    return CheckInRespuesta(
        mensaje=f"Válido · Asistencia registrada: {nombre}", asistente_nombre=nombre, registrado_en=instante
    )


@router.get(
    "/events/{evento_id}/report",
    response_model=ReporteAsistencia,
    summary="Reporte de inscritos frente a asistentes (organizador)",
)
def reporte_asistencia(
    evento_id: IdEvento,
    organizador: Annotated[Usuario, Depends(solo_organizador)],
    db: Annotated[Session, Depends(obtener_sesion)],
):
    evento = obtener_evento_propio(db, evento_id, organizador)
    datos = servicio.generar_reporte(db, evento)
    datos["evento"] = _resumen(evento)
    return datos
