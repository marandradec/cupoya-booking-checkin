# //COMÚN (transversal): modelo de datos en PostgreSQL.
# Las reglas críticas (un solo cupo activo por estudiante, un ticket por inscripción,
# cupos > 0, estados válidos) se garantizan también con restricciones de la base de datos.
import enum
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.base_datos import Base


class RolUsuario(str, enum.Enum):
    estudiante = "estudiante"
    organizador = "organizador"


class CategoriaEvento(str, enum.Enum):
    tecnologia = "tecnologia"
    academico = "academico"
    cultura = "cultura"
    deportes = "deportes"
    emprendimiento = "emprendimiento"


class EstadoEvento(str, enum.Enum):
    activo = "activo"
    cancelado = "cancelado"


class EstadoInscripcion(str, enum.Enum):
    inscrito = "inscrito"
    en_espera = "en_espera"
    cancelado = "cancelado"


class EstadoTicket(str, enum.Enum):
    activo = "activo"
    usado = "usado"
    anulado = "anulado"


def _enumeracion(clase: type[enum.Enum], nombre: str) -> Enum:
    # Se guardan como texto + restricción CHECK (más simple de migrar que los ENUM nativos).
    return Enum(clase, name=nombre, native_enum=False, length=20, create_constraint=True, validate_strings=True)


class Usuario(Base):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(primary_key=True)
    correo: Mapped[str] = mapped_column(String(254), unique=True, index=True)  # siempre en minúsculas
    nombre_completo: Mapped[str] = mapped_column(String(120))
    contrasena_hash: Mapped[str] = mapped_column(String(255))  # Argon2id, nunca la contraseña
    rol: Mapped[RolUsuario] = mapped_column(_enumeracion(RolUsuario, "rol_usuario"))
    activo: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))
    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Evento(Base):
    __tablename__ = "eventos"
    __table_args__ = (
        CheckConstraint("cupos_totales > 0", name="ck_eventos_cupos_positivos"),
        Index("ix_eventos_catalogo", "estado", "inicia_en"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    organizador_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"), index=True)
    nombre: Mapped[str] = mapped_column(String(150))
    descripcion: Mapped[str] = mapped_column(Text)
    categoria: Mapped[CategoriaEvento] = mapped_column(_enumeracion(CategoriaEvento, "categoria_evento"), index=True)
    inicia_en: Mapped[datetime] = mapped_column(DateTime(timezone=True))  # fecha + hora en un solo instante UTC
    lugar: Mapped[str] = mapped_column(String(150))
    cupos_totales: Mapped[int] = mapped_column(Integer)
    estado: Mapped[EstadoEvento] = mapped_column(
        _enumeracion(EstadoEvento, "estado_evento"), default=EstadoEvento.activo
    )
    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    actualizado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    organizador: Mapped[Usuario] = relationship()


class Inscripcion(Base):
    __tablename__ = "inscripciones"
    __table_args__ = (
        # Un estudiante no puede tener dos reservas ACTIVAS en el mismo evento
        # (puede volver a inscribirse si canceló antes).
        Index(
            "uq_inscripcion_activa_por_estudiante",
            "evento_id",
            "estudiante_id",
            unique=True,
            postgresql_where=text("estado IN ('inscrito', 'en_espera')"),
        ),
        # Acelera el conteo de cupos y la cola FIFO (el id crece con el orden de llegada).
        Index("ix_inscripciones_cola", "evento_id", "estado", "id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    evento_id: Mapped[int] = mapped_column(ForeignKey("eventos.id"))
    estudiante_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"), index=True)
    estado: Mapped[EstadoInscripcion] = mapped_column(_enumeracion(EstadoInscripcion, "estado_inscripcion"))
    afectada_por_cancelacion: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    actualizado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    evento: Mapped[Evento] = relationship()
    estudiante: Mapped[Usuario] = relationship()
    ticket: Mapped["Ticket | None"] = relationship(back_populates="inscripcion", uselist=False)


class Ticket(Base):
    __tablename__ = "tickets"

    id: Mapped[int] = mapped_column(primary_key=True)
    inscripcion_id: Mapped[int] = mapped_column(ForeignKey("inscripciones.id"), unique=True)
    evento_id: Mapped[int] = mapped_column(ForeignKey("eventos.id"), index=True)
    codigo: Mapped[str] = mapped_column(String(40), unique=True)  # CY-XXXX-XXXX-YYYY-YYYY firmado por Sinatra
    estado: Mapped[EstadoTicket] = mapped_column(
        _enumeracion(EstadoTicket, "estado_ticket"), default=EstadoTicket.activo
    )
    emitido_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    usado_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    registrado_por_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id"))  # organizador que hizo el check-in

    inscripcion: Mapped[Inscripcion] = relationship(back_populates="ticket")
