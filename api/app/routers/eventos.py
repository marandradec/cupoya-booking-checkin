# //APORTE: ANDRADE
# POST /events · PUT /events/{id} · PATCH /events/{id}/cancel · GET /events (+ GET /events/{id})
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query
from sqlalchemy.orm import Session

from app.base_datos import obtener_sesion
from app.esquemas import EventoEntrada, EventoRespuesta, PaginaEventos, ResultadoCancelacionEvento
from app.modelos import CategoriaEvento, Usuario
from app.seguridad import obtener_usuario_opcional, solo_organizador
from app.servicios import eventos as servicio
from app.servicios.clientes_tickets import ClienteTickets, obtener_cliente_tickets

router = APIRouter(tags=["Eventos"])

IdEvento = Annotated[int, Path(ge=1, le=2_147_483_647, description="Identificador del evento")]


@router.post("/events", response_model=EventoRespuesta, status_code=201, summary="Crear un evento (organizador)")
def crear_evento(
    datos: EventoEntrada,
    organizador: Annotated[Usuario, Depends(solo_organizador)],
    db: Annotated[Session, Depends(obtener_sesion)],
):
    evento = servicio.crear_evento(db, organizador, datos)
    db.commit()
    return servicio.obtener_detalle(db, evento.id, organizador)


@router.put("/events/{evento_id}", response_model=EventoRespuesta, summary="Editar un evento propio (organizador)")
def editar_evento(
    evento_id: IdEvento,
    datos: EventoEntrada,
    organizador: Annotated[Usuario, Depends(solo_organizador)],
    db: Annotated[Session, Depends(obtener_sesion)],
    cliente: Annotated[ClienteTickets, Depends(obtener_cliente_tickets)],
):
    servicio.actualizar_evento(db, evento_id, organizador, datos, cliente)
    db.commit()
    return servicio.obtener_detalle(db, evento_id, organizador)


@router.patch(
    "/events/{evento_id}/cancel",
    response_model=ResultadoCancelacionEvento,
    summary="Cancelar un evento propio (organizador)",
)
def cancelar_evento(
    evento_id: IdEvento,
    organizador: Annotated[Usuario, Depends(solo_organizador)],
    db: Annotated[Session, Depends(obtener_sesion)],
):
    _, afectadas = servicio.cancelar_evento(db, evento_id, organizador)
    db.commit()
    return ResultadoCancelacionEvento(
        mensaje="Evento cancelado. Las personas inscritas quedaron marcadas como afectadas.",
        inscripciones_afectadas=afectadas,
        evento=servicio.obtener_detalle(db, evento_id, organizador),
    )


@router.get("/events", response_model=PaginaEventos, summary="Catálogo público de eventos con cupos disponibles")
def listar_eventos(
    usuario: Annotated[Usuario | None, Depends(obtener_usuario_opcional)],
    db: Annotated[Session, Depends(obtener_sesion)],
    q: Annotated[str | None, Query(max_length=100, description="Busca en nombre, descripción y lugar")] = None,
    categoria: CategoriaEvento | None = None,
    fecha_desde: date | None = None,
    fecha_hasta: date | None = None,
    solo_con_cupos: bool = False,
    mios: Annotated[bool, Query(description="Solo organizadores: lista todos sus eventos (también cancelados y pasados)")] = False,
    pagina: Annotated[int, Query(ge=1, le=10_000)] = 1,
    tamano: Annotated[int, Query(ge=1, le=50)] = 12,
):
    return servicio.listar_eventos(
        db,
        usuario,
        texto=q.strip() if q else None,
        categoria=categoria,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta,
        solo_con_cupos=solo_con_cupos,
        solo_mios=mios,
        pagina=pagina,
        tamano=tamano,
    )


@router.get("/events/{evento_id}", response_model=EventoRespuesta, summary="Detalle público de un evento")
def detalle_evento(
    evento_id: IdEvento,
    usuario: Annotated[Usuario | None, Depends(obtener_usuario_opcional)],
    db: Annotated[Session, Depends(obtener_sesion)],
):
    return servicio.obtener_detalle(db, evento_id, usuario)
