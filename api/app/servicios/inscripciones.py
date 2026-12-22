# //APORTE: BURGOS
# Inscripción con control de concurrencia, cancelación, lista de espera FIFO con promoción
# automática y consulta de "mis inscripciones".
#
# Garantía de no sobreinscripción: toda operación que cambia cupos bloquea primero la fila del
# evento (SELECT ... FOR UPDATE, ver bloqueos.py). Las peticiones simultáneas sobre un mismo evento
# se ejecutan una tras otra, por lo que nunca se supera cupos_totales.
#
# Decisión de diseño: el ticket se solicita a Sinatra DENTRO de la transacción. Si Sinatra falla,
# se revierte todo (nadie queda "inscrito" sin ticket). El costo es mantener el bloqueo del evento
# durante la llamada HTTP, por eso el cliente tiene un timeout corto (3 s).
import math
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased

from app.errores import ErrorNegocio
from app.modelos import (
    Evento,
    EstadoEvento,
    EstadoInscripcion,
    EstadoTicket,
    Inscripcion,
    Ticket,
    Usuario,
)
from app.servicios.bloqueos import bloquear_evento
from app.servicios.clientes_tickets import ClienteTickets
from app.servicios.tickets import anular_tickets_de_inscripcion, emitir_ticket
from app.tiempo import a_local, ahora_utc

ESTADOS_ACTIVOS = (EstadoInscripcion.inscrito, EstadoInscripcion.en_espera)


@dataclass
class ResultadoInscribir:
    inscripcion: Inscripcion
    posicion_en_espera: int | None
    ticket_codigo: str | None


def contar_inscritos(db: Session, evento_id: int) -> int:
    return db.scalar(
        select(func.count()).where(Inscripcion.evento_id == evento_id, Inscripcion.estado == EstadoInscripcion.inscrito)
    ) or 0


def contar_en_espera(db: Session, evento_id: int) -> int:
    return db.scalar(
        select(func.count()).where(Inscripcion.evento_id == evento_id, Inscripcion.estado == EstadoInscripcion.en_espera)
    ) or 0


def calcular_posicion_en_espera(db: Session, inscripcion: Inscripcion) -> int | None:
    """Posición en la cola (1 = el siguiente en ser promovido). El id crece con el orden de llegada."""
    if inscripcion.estado != EstadoInscripcion.en_espera:
        return None
    return db.scalar(
        select(func.count()).where(
            Inscripcion.evento_id == inscripcion.evento_id,
            Inscripcion.estado == EstadoInscripcion.en_espera,
            Inscripcion.id <= inscripcion.id,
        )
    )


def inscribir_estudiante(
    db: Session, evento_id: int, estudiante: Usuario, cliente: ClienteTickets
) -> ResultadoInscribir:
    evento = bloquear_evento(db, evento_id)
    if evento.estado == EstadoEvento.cancelado:
        raise ErrorNegocio(409, "evento_cancelado", "Este evento fue cancelado y ya no admite inscripciones.")
    if evento.inicia_en <= ahora_utc():
        raise ErrorNegocio(409, "evento_ya_inicio", "Este evento ya comenzó y no admite inscripciones.")

    existente = db.scalar(
        select(Inscripcion.id).where(
            Inscripcion.evento_id == evento.id,
            Inscripcion.estudiante_id == estudiante.id,
            Inscripcion.estado.in_(ESTADOS_ACTIVOS),
        )
    )
    if existente:
        raise ErrorNegocio(
            409, "ya_inscrito", "Ya tienes una reserva activa en este evento.", detalles={"inscripcion_id": existente}
        )

    hay_cupo = contar_inscritos(db, evento.id) < evento.cupos_totales
    inscripcion = Inscripcion(
        evento_id=evento.id,
        estudiante_id=estudiante.id,
        estado=EstadoInscripcion.inscrito if hay_cupo else EstadoInscripcion.en_espera,
    )
    db.add(inscripcion)
    try:
        db.flush()
    except IntegrityError:  # red de seguridad: índice único de reserva activa
        raise ErrorNegocio(409, "ya_inscrito", "Ya tienes una reserva activa en este evento.")

    if hay_cupo:
        ticket = emitir_ticket(db, inscripcion, cliente)
        return ResultadoInscribir(inscripcion, None, ticket.codigo)
    return ResultadoInscribir(inscripcion, calcular_posicion_en_espera(db, inscripcion), None)


def promover_desde_lista_espera(db: Session, evento: Evento, cliente: ClienteTickets) -> int:
    """Pasa a 'inscrito' a los primeros de la cola mientras haya cupos libres.
    Requiere que el llamador ya tenga bloqueado el evento. Devuelve cuántos promovió."""
    if evento.estado != EstadoEvento.activo or evento.inicia_en <= ahora_utc():
        return 0
    libres = evento.cupos_totales - contar_inscritos(db, evento.id)
    if libres <= 0:
        return 0
    siguientes = db.scalars(
        select(Inscripcion)
        .where(Inscripcion.evento_id == evento.id, Inscripcion.estado == EstadoInscripcion.en_espera)
        .order_by(Inscripcion.id)
        .limit(libres)
        .with_for_update()
    ).all()
    for inscripcion in siguientes:
        inscripcion.estado = EstadoInscripcion.inscrito
        db.flush()
        emitir_ticket(db, inscripcion, cliente)
    return len(siguientes)


def cancelar_inscripcion(
    db: Session, inscripcion_id: int, estudiante: Usuario, cliente: ClienteTickets
) -> tuple[Inscripcion, int]:
    inscripcion = db.get(Inscripcion, inscripcion_id)
    # Si la reserva no existe o es de otra persona, la respuesta es la misma (404): evita
    # que alguien descubra ids ajenos probando números (IDOR).
    if inscripcion is None or inscripcion.estudiante_id != estudiante.id:
        raise ErrorNegocio(404, "inscripcion_no_encontrada", "No encontramos esa inscripción.")

    evento = bloquear_evento(db, inscripcion.evento_id)  # primero el evento, luego la inscripción
    inscripcion = db.execute(
        select(Inscripcion).where(Inscripcion.id == inscripcion_id).with_for_update().execution_options(populate_existing=True)
    ).scalar_one()

    if inscripcion.estado == EstadoInscripcion.cancelado:
        raise ErrorNegocio(409, "ya_cancelada", "Esta reserva ya estaba cancelada.")
    if evento.estado == EstadoEvento.cancelado:
        raise ErrorNegocio(409, "evento_cancelado", "El evento fue cancelado; tu reserva ya no está vigente.")
    if evento.inicia_en <= ahora_utc():
        raise ErrorNegocio(409, "evento_ya_inicio", "El evento ya comenzó: no se puede cancelar la reserva.")
    ticket = db.scalar(select(Ticket).where(Ticket.inscripcion_id == inscripcion.id))
    if ticket is not None and ticket.estado == EstadoTicket.usado:
        raise ErrorNegocio(409, "asistencia_ya_registrada", "Tu asistencia ya fue registrada: no se puede cancelar.")

    estaba_inscrito = inscripcion.estado == EstadoInscripcion.inscrito
    inscripcion.estado = EstadoInscripcion.cancelado
    anular_tickets_de_inscripcion(db, inscripcion.id)
    db.flush()

    promovidos = promover_desde_lista_espera(db, evento, cliente) if estaba_inscrito else 0
    return inscripcion, promovidos


def listar_mis_inscripciones(
    db: Session, estudiante: Usuario, estado: EstadoInscripcion | None, pagina: int, tamano: int
) -> dict:
    otra = aliased(Inscripcion)
    posicion = (
        select(func.count())
        .where(
            otra.evento_id == Inscripcion.evento_id,
            otra.estado == EstadoInscripcion.en_espera,
            otra.id <= Inscripcion.id,
        )
        .correlate(Inscripcion)
        .scalar_subquery()
    )
    condiciones = [Inscripcion.estudiante_id == estudiante.id]
    if estado is not None:
        condiciones.append(Inscripcion.estado == estado)

    total = db.scalar(select(func.count()).select_from(Inscripcion).where(*condiciones)) or 0
    filas = db.execute(
        select(Inscripcion, Evento, Ticket.codigo, Ticket.estado, posicion)
        .join(Evento, Evento.id == Inscripcion.evento_id)
        .outerjoin(Ticket, Ticket.inscripcion_id == Inscripcion.id)
        .where(*condiciones)
        .order_by(Inscripcion.id.desc())
        .limit(tamano)
        .offset((pagina - 1) * tamano)
    ).all()

    ahora = ahora_utc()
    items = []
    for inscripcion, evento, codigo, estado_ticket, pos in filas:
        activa = inscripcion.estado in ESTADOS_ACTIVOS
        local = a_local(evento.inicia_en)
        items.append(
            {
                "id": inscripcion.id,
                "estado": inscripcion.estado,
                "posicion_en_espera": pos if inscripcion.estado == EstadoInscripcion.en_espera else None,
                # El código solo se muestra mientras la reserva está vigente y el ticket no fue anulado
                # (p. ej. al cancelarse el evento los tickets quedan anulados).
                "ticket_codigo": codigo
                if inscripcion.estado == EstadoInscripcion.inscrito and estado_ticket != EstadoTicket.anulado
                else None,
                "afectada_por_cancelacion": inscripcion.afectada_por_cancelacion,
                "puede_cancelar": activa
                and evento.estado == EstadoEvento.activo
                and evento.inicia_en > ahora
                and estado_ticket != EstadoTicket.usado,
                "creado_en": inscripcion.creado_en,
                "evento": {
                    "id": evento.id,
                    "nombre": evento.nombre,
                    "fecha": local.date(),
                    "hora": local.time().replace(tzinfo=None),
                    "lugar": evento.lugar,
                    "estado": evento.estado,
                },
            }
        )
    return {
        "items": items,
        "total": total,
        "pagina": pagina,
        "tamano": tamano,
        "paginas": math.ceil(total / tamano) if total else 0,
    }
