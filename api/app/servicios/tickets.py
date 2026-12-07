# //APORTE: MORA
# Lógica de tickets en la API Core: guarda el ticket en PostgreSQL (el código lo genera y firma
# Sinatra), lo anula cuando corresponde, registra el check-in y arma el reporte de asistencia.
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.configuracion import obtener_configuracion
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
from app.servicios.clientes_tickets import ClienteTickets
from app.tiempo import a_local, ahora_utc


def emitir_ticket(db: Session, inscripcion: Inscripcion, cliente: ClienteTickets) -> Ticket:
    """Se llama cada vez que una inscripción pasa a 'inscrito' (directa o por promoción)."""
    codigo = cliente.emitir(inscripcion.evento_id)
    ticket = Ticket(
        inscripcion_id=inscripcion.id,
        evento_id=inscripcion.evento_id,
        codigo=codigo,
        estado=EstadoTicket.activo,
    )
    db.add(ticket)
    db.flush()
    return ticket


def anular_tickets_de_inscripcion(db: Session, inscripcion_id: int) -> int:
    resultado = db.execute(
        update(Ticket)
        .where(Ticket.inscripcion_id == inscripcion_id, Ticket.estado == EstadoTicket.activo)
        .values(estado=EstadoTicket.anulado)
    )
    return resultado.rowcount


def anular_tickets_de_evento(db: Session, evento_id: int) -> int:
    resultado = db.execute(
        update(Ticket)
        .where(Ticket.evento_id == evento_id, Ticket.estado == EstadoTicket.activo)
        .values(estado=EstadoTicket.anulado)
    )
    return resultado.rowcount


def registrar_check_in(
    db: Session, evento: Evento, organizador: Usuario, codigo: str, cliente: ClienteTickets
) -> tuple[str, object]:
    """Valida el código y registra la asistencia. Devuelve (nombre del asistente, instante)."""
    configuracion = obtener_configuracion()
    if evento.estado == EstadoEvento.cancelado:
        raise ErrorNegocio(409, "evento_cancelado", "El evento fue cancelado: no se puede registrar asistencia.")
    if configuracion.checkin_solo_el_dia_del_evento and a_local(ahora_utc()).date() != a_local(evento.inicia_en).date():
        raise ErrorNegocio(
            409, "fuera_de_fecha", "El check-in solo se habilita el día del evento.",
            detalles={"fecha_evento": a_local(evento.inicia_en).date().isoformat()},
        )

    # 1) Firma HMAC (servicio Sinatra, sin estado).
    resultado = cliente.validar(codigo, evento.id)
    if not resultado.valido or resultado.codigo_normalizado is None:
        raise ErrorNegocio(400, "ticket_invalido", "Código inválido: no corresponde a un ticket de este evento.")

    # 2) Estado en PostgreSQL. El UPDATE condicionado es atómico: si dos organizadores validan el
    #    mismo código a la vez, solo uno logra pasar de 'activo' a 'usado'.
    fila = db.execute(
        update(Ticket)
        .where(
            Ticket.codigo == resultado.codigo_normalizado,
            Ticket.evento_id == evento.id,
            Ticket.estado == EstadoTicket.activo,
        )
        .values(estado=EstadoTicket.usado, usado_en=func.now(), registrado_por_id=organizador.id)
        .returning(Ticket.inscripcion_id, Ticket.usado_en)
    ).first()

    if fila is None:
        ticket = db.scalar(
            select(Ticket).where(Ticket.codigo == resultado.codigo_normalizado, Ticket.evento_id == evento.id)
        )
        if ticket is None:
            raise ErrorNegocio(400, "ticket_invalido", "Código inválido: no corresponde a un ticket de este evento.")
        if ticket.estado == EstadoTicket.usado:
            raise ErrorNegocio(
                409, "ticket_ya_usado", "Este código ya fue usado.",
                detalles={"usado_en": ticket.usado_en.isoformat() if ticket.usado_en else None},
            )
        raise ErrorNegocio(409, "ticket_anulado", "Este ticket fue anulado (la reserva se canceló).")

    nombre = db.scalar(
        select(Usuario.nombre_completo)
        .join(Inscripcion, Inscripcion.estudiante_id == Usuario.id)
        .where(Inscripcion.id == fila.inscripcion_id)
    )
    return nombre or "Asistente", fila.usado_en


def _porcentaje(parte: int, total: int) -> float:
    return round(parte * 100 / total, 1) if total else 0.0


def generar_reporte(db: Session, evento: Evento) -> dict:
    por_estado = dict(
        db.execute(
            select(Inscripcion.estado, func.count())
            .where(Inscripcion.evento_id == evento.id)
            .group_by(Inscripcion.estado)
        ).all()
    )
    inscritos = por_estado.get(EstadoInscripcion.inscrito, 0)
    asistieron = (
        db.scalar(
            select(func.count())
            .select_from(Ticket)
            .join(Inscripcion, Inscripcion.id == Ticket.inscripcion_id)
            .where(
                Ticket.evento_id == evento.id,
                Ticket.estado == EstadoTicket.usado,
                Inscripcion.estado == EstadoInscripcion.inscrito,
            )
        )
        or 0
    )
    ultimos = db.execute(
        select(Usuario.nombre_completo, Ticket.usado_en)
        .join(Inscripcion, Inscripcion.estudiante_id == Usuario.id)
        .join(Ticket, Ticket.inscripcion_id == Inscripcion.id)
        .where(Ticket.evento_id == evento.id, Ticket.estado == EstadoTicket.usado)
        .order_by(Ticket.usado_en.desc(), Ticket.id.desc())
        .limit(10)
    ).all()
    return {
        "evento": evento,
        "cupos_totales": evento.cupos_totales,
        "inscritos": inscritos,
        "asistieron": asistieron,
        "ausentes": max(inscritos - asistieron, 0),
        "en_espera": por_estado.get(EstadoInscripcion.en_espera, 0),
        "cancelados": por_estado.get(EstadoInscripcion.cancelado, 0),
        # Ocupación real = quienes realmente asistieron sobre el aforo del evento.
        "porcentaje_ocupacion_real": _porcentaje(asistieron, evento.cupos_totales),
        "porcentaje_asistencia": _porcentaje(asistieron, inscritos),
        "evento_ya_inicio": evento.inicia_en <= ahora_utc(),
        "ultimos_asistentes": [{"nombre_completo": n, "registrado_en": t} for n, t in ultimos],
    }
