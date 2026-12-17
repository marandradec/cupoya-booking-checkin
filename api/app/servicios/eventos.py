# //APORTE: ANDRADE
# Gestión de eventos: crear, editar, cancelar y consultar el catálogo con cupos disponibles.
import math
from datetime import date

from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.errores import ErrorNegocio
from app.esquemas import EventoEntrada, EventoRespuesta, MiInscripcionEnEvento
from app.modelos import (
    CategoriaEvento,
    Evento,
    EstadoEvento,
    EstadoInscripcion,
    Inscripcion,
    RolUsuario,
    Usuario,
)
from app.servicios.bloqueos import obtener_evento_propio
from app.servicios.clientes_tickets import ClienteTickets
from app.servicios.inscripciones import (
    ESTADOS_ACTIVOS,
    calcular_posicion_en_espera,
    contar_inscritos,
    promover_desde_lista_espera,
)
from app.servicios.tickets import anular_tickets_de_evento
from app.tiempo import a_local, ahora_utc, inicio_del_dia_local, inicio_del_dia_siguiente_local


def _exigir_fecha_futura(datos: EventoEntrada) -> None:
    if datos.inicia_en <= ahora_utc():
        raise ErrorNegocio(
            422,
            "fecha_pasada",
            "La fecha y hora del evento deben ser futuras.",
            detalles={"campo": "fecha"},
        )


def construir_respuesta(
    evento: Evento,
    organizador_nombre: str,
    ocupados: int,
    en_espera: int,
    mi_inscripcion: MiInscripcionEnEvento | None = None,
) -> EventoRespuesta:
    local = a_local(evento.inicia_en)
    disponibles = max(evento.cupos_totales - ocupados, 0)
    if evento.estado == EstadoEvento.cancelado:
        disponibilidad = "cancelado"
    else:
        disponibilidad = "disponible" if disponibles > 0 else "lleno"
    return EventoRespuesta(
        id=evento.id,
        organizador_id=evento.organizador_id,
        organizador_nombre=organizador_nombre,
        nombre=evento.nombre,
        descripcion=evento.descripcion,
        categoria=evento.categoria,
        fecha=local.date(),
        hora=local.time().replace(tzinfo=None),
        lugar=evento.lugar,
        cupos_totales=evento.cupos_totales,
        cupos_ocupados=ocupados,
        cupos_disponibles=disponibles,
        en_espera=en_espera,
        estado=evento.estado,
        disponibilidad=disponibilidad,
        mi_inscripcion=mi_inscripcion,
    )


# ------------------------------------------------------------------ escritura
def crear_evento(db: Session, organizador: Usuario, datos: EventoEntrada) -> Evento:
    _exigir_fecha_futura(datos)
    evento = Evento(
        organizador_id=organizador.id,  # siempre el usuario autenticado, nunca un dato del cliente
        nombre=datos.nombre,
        descripcion=datos.descripcion,
        categoria=datos.categoria,
        inicia_en=datos.inicia_en,
        lugar=datos.lugar,
        cupos_totales=datos.cupos_totales,
        estado=EstadoEvento.activo,
    )
    db.add(evento)
    db.flush()
    return evento


def actualizar_evento(
    db: Session, evento_id: int, organizador: Usuario, datos: EventoEntrada, cliente: ClienteTickets
) -> Evento:
    evento = obtener_evento_propio(db, evento_id, organizador, bloquear=True)
    if evento.estado == EstadoEvento.cancelado:
        raise ErrorNegocio(409, "evento_cancelado", "Un evento cancelado no se puede editar.")
    if evento.inicia_en <= ahora_utc():
        raise ErrorNegocio(409, "evento_ya_inicio", "El evento ya comenzó: no se puede editar.")
    _exigir_fecha_futura(datos)

    ocupados = contar_inscritos(db, evento.id)
    if datos.cupos_totales < ocupados:
        raise ErrorNegocio(
            409,
            "cupos_menores_a_inscritos",
            f"No puedes reducir los cupos a {datos.cupos_totales}: ya hay {ocupados} inscritos.",
            detalles={"inscritos": ocupados},
        )

    evento.nombre = datos.nombre
    evento.descripcion = datos.descripcion
    evento.categoria = datos.categoria
    evento.inicia_en = datos.inicia_en
    evento.lugar = datos.lugar
    evento.cupos_totales = datos.cupos_totales
    db.flush()

    # Si aumentaron los cupos, quienes esperaban pasan a inscritos (la lista de espera nunca
    # debe tener gente mientras hay cupos libres).
    promover_desde_lista_espera(db, evento, cliente)
    return evento


def cancelar_evento(db: Session, evento_id: int, organizador: Usuario) -> tuple[Evento, int]:
    evento = obtener_evento_propio(db, evento_id, organizador, bloquear=True)
    if evento.estado == EstadoEvento.cancelado:
        raise ErrorNegocio(409, "evento_ya_cancelado", "Este evento ya estaba cancelado.")

    evento.estado = EstadoEvento.cancelado
    # Los inscritos y en espera quedan marcados como afectados (siguen visibles para ellos).
    afectadas = db.execute(
        update(Inscripcion)
        .where(Inscripcion.evento_id == evento.id, Inscripcion.estado.in_(ESTADOS_ACTIVOS))
        .values(afectada_por_cancelacion=True)
    ).rowcount
    anular_tickets_de_evento(db, evento.id)
    db.flush()
    return evento, afectadas


# ------------------------------------------------------------------ lectura
def _ocupacion(db: Session, evento_id: int) -> tuple[int, int]:
    filas = dict(
        db.execute(
            select(Inscripcion.estado, func.count())
            .where(Inscripcion.evento_id == evento_id, Inscripcion.estado.in_(ESTADOS_ACTIVOS))
            .group_by(Inscripcion.estado)
        ).all()
    )
    return filas.get(EstadoInscripcion.inscrito, 0), filas.get(EstadoInscripcion.en_espera, 0)


def obtener_detalle(db: Session, evento_id: int, usuario: Usuario | None) -> EventoRespuesta:
    fila = db.execute(
        select(Evento, Usuario.nombre_completo)
        .join(Usuario, Usuario.id == Evento.organizador_id)
        .where(Evento.id == evento_id)
    ).first()
    if fila is None:
        raise ErrorNegocio(404, "evento_no_encontrado", "El evento no existe.")
    evento, nombre_organizador = fila
    ocupados, en_espera = _ocupacion(db, evento.id)

    mi_inscripcion = None
    if usuario is not None and usuario.rol == RolUsuario.estudiante:
        propia = db.scalar(
            select(Inscripcion).where(
                Inscripcion.evento_id == evento.id,
                Inscripcion.estudiante_id == usuario.id,
                Inscripcion.estado.in_(ESTADOS_ACTIVOS),
            )
        )
        if propia is not None:
            mi_inscripcion = MiInscripcionEnEvento(
                id=propia.id, estado=propia.estado, posicion_en_espera=calcular_posicion_en_espera(db, propia)
            )
    return construir_respuesta(evento, nombre_organizador, ocupados, en_espera, mi_inscripcion)


def _patron_busqueda(texto: str) -> str:
    # Se escapan % y _ para que el usuario no pueda usar comodines de LIKE.
    escapado = texto.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escapado}%"


def listar_eventos(
    db: Session,
    usuario: Usuario | None,
    *,
    texto: str | None,
    categoria: CategoriaEvento | None,
    fecha_desde: date | None,
    fecha_hasta: date | None,
    solo_con_cupos: bool,
    solo_mios: bool,
    pagina: int,
    tamano: int,
) -> dict:
    if fecha_desde and fecha_hasta and fecha_desde > fecha_hasta:
        raise ErrorNegocio(422, "rango_de_fechas_invalido", "La fecha 'desde' no puede ser posterior a 'hasta'.")
    if solo_mios and usuario is None:
        raise ErrorNegocio(401, "no_autenticado", "Inicia sesión para continuar.", cabeceras={"WWW-Authenticate": "Bearer"})
    if solo_mios and usuario.rol != RolUsuario.organizador:
        raise ErrorNegocio(403, "rol_no_permitido", "Solo los organizadores pueden listar sus propios eventos.")

    condiciones = []
    if solo_mios:
        condiciones.append(Evento.organizador_id == usuario.id)  # incluye cancelados y pasados
    else:
        condiciones += [Evento.estado == EstadoEvento.activo, Evento.inicia_en > ahora_utc()]
    if categoria:
        condiciones.append(Evento.categoria == categoria)
    if fecha_desde:
        condiciones.append(Evento.inicia_en >= inicio_del_dia_local(fecha_desde))
    if fecha_hasta:
        condiciones.append(Evento.inicia_en < inicio_del_dia_siguiente_local(fecha_hasta))
    if texto:
        patron = _patron_busqueda(texto)
        condiciones.append(
            or_(
                Evento.nombre.ilike(patron, escape="\\"),
                Evento.descripcion.ilike(patron, escape="\\"),
                Evento.lugar.ilike(patron, escape="\\"),
            )
        )

    ocupados = func.count(Inscripcion.id).filter(Inscripcion.estado == EstadoInscripcion.inscrito)
    en_espera = func.count(Inscripcion.id).filter(Inscripcion.estado == EstadoInscripcion.en_espera)
    base = (
        select(Evento, Usuario.nombre_completo.label("organizador_nombre"), ocupados.label("ocupados"), en_espera.label("en_espera"))
        .join(Usuario, Usuario.id == Evento.organizador_id)
        .outerjoin(Inscripcion, Inscripcion.evento_id == Evento.id)
        .where(*condiciones)
        .group_by(Evento.id, Usuario.id)
    )
    if solo_con_cupos:
        base = base.having(ocupados < Evento.cupos_totales)

    total = db.scalar(select(func.count()).select_from(base.order_by(None).subquery())) or 0
    filas = db.execute(
        base.order_by(Evento.inicia_en, Evento.id).limit(tamano).offset((pagina - 1) * tamano)
    ).all()

    return {
        "items": [construir_respuesta(f.Evento, f.organizador_nombre, f.ocupados, f.en_espera) for f in filas],
        "total": total,
        "pagina": pagina,
        "tamano": tamano,
        "paginas": math.ceil(total / tamano) if total else 0,
    }
