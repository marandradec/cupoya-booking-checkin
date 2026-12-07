# Esquemas de entrada/salida de la API (validación con Pydantic).
# Todas las entradas usan extra="forbid": un campo desconocido (por ejemplo "rol") se rechaza,
# lo que impide ataques de asignación masiva.
import re
from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.modelos import CategoriaEvento, EstadoEvento, EstadoInscripcion, RolUsuario
from app.tiempo import combinar_fecha_hora


class EntradaEstricta(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


# ---------------------------------------------------------------- //COMÚN: autenticación
class RegistroEntrada(EntradaEstricta):
    nombre_completo: str = Field(min_length=2, max_length=120)
    correo: EmailStr
    contrasena: str = Field(min_length=10, max_length=128)

    @field_validator("contrasena")
    @classmethod
    def contrasena_con_letras_y_numeros(cls, valor: str) -> str:
        if not re.search(r"[A-Za-z]", valor) or not re.search(r"\d", valor):
            raise ValueError("La contraseña debe tener al menos 10 caracteres, con letras y números.")
        return valor


class UsuarioRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nombre_completo: str
    correo: str
    rol: RolUsuario


class TokenRespuesta(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expira_en_segundos: int
    usuario: UsuarioRespuesta


# ---------------------------------------------------------------- //APORTE: ANDRADE (eventos)
class EventoEntrada(EntradaEstricta):
    nombre: str = Field(min_length=3, max_length=150)
    descripcion: str = Field(min_length=10, max_length=2000)
    categoria: CategoriaEvento
    fecha: date
    hora: time
    lugar: str = Field(min_length=3, max_length=150)
    cupos_totales: int = Field(ge=1, le=5000, description="Número de cupos (mayor que 0).")

    @field_validator("hora")
    @classmethod
    def hora_sin_zona(cls, valor: time) -> time:
        if valor.tzinfo is not None:
            raise ValueError("Envía la hora local sin zona horaria (HH:MM).")
        return valor

    @property
    def inicia_en(self) -> datetime:
        return combinar_fecha_hora(self.fecha, self.hora)


class MiInscripcionEnEvento(BaseModel):
    id: int
    estado: EstadoInscripcion
    posicion_en_espera: int | None = None


class EventoRespuesta(BaseModel):
    id: int
    organizador_id: int
    organizador_nombre: str
    nombre: str
    descripcion: str
    categoria: CategoriaEvento
    fecha: date
    hora: time
    lugar: str
    cupos_totales: int
    cupos_ocupados: int
    cupos_disponibles: int
    en_espera: int
    estado: EstadoEvento
    disponibilidad: Literal["disponible", "lleno", "cancelado"]
    mi_inscripcion: MiInscripcionEnEvento | None = None


class PaginaEventos(BaseModel):
    items: list[EventoRespuesta]
    total: int
    pagina: int
    tamano: int
    paginas: int


class ResultadoCancelacionEvento(BaseModel):
    mensaje: str
    inscripciones_afectadas: int
    evento: EventoRespuesta


# ---------------------------------------------------------------- //APORTE: BURGOS (inscripciones)
class ResultadoInscripcion(BaseModel):
    mensaje: str
    inscripcion_id: int
    evento_id: int
    estado: EstadoInscripcion
    posicion_en_espera: int | None = None
    ticket_codigo: str | None = None


class ResultadoCancelacion(BaseModel):
    mensaje: str
    inscripcion_id: int
    estado: EstadoInscripcion
    cupo_reasignado: bool


class EventoResumen(BaseModel):
    id: int
    nombre: str
    fecha: date
    hora: time
    lugar: str
    estado: EstadoEvento


class InscripcionRespuesta(BaseModel):
    id: int
    estado: EstadoInscripcion
    posicion_en_espera: int | None
    ticket_codigo: str | None
    afectada_por_cancelacion: bool
    puede_cancelar: bool
    creado_en: datetime
    evento: EventoResumen


class PaginaInscripciones(BaseModel):
    items: list[InscripcionRespuesta]
    total: int
    pagina: int
    tamano: int
    paginas: int


# ---------------------------------------------------------------- //APORTE: MORA (check-in y reporte)
class CheckInEntrada(EntradaEstricta):
    codigo: str = Field(min_length=5, max_length=64, description="Código del ticket (CY-XXXX-XXXX-YYYY-YYYY).")


class CheckInRespuesta(BaseModel):
    resultado: Literal["valido"] = "valido"
    mensaje: str
    asistente_nombre: str
    registrado_en: datetime


class AsistenteRespuesta(BaseModel):
    nombre_completo: str
    registrado_en: datetime


class ReporteAsistencia(BaseModel):
    evento: EventoResumen
    cupos_totales: int
    inscritos: int
    asistieron: int
    ausentes: int
    en_espera: int
    cancelados: int
    porcentaje_ocupacion_real: float
    porcentaje_asistencia: float
    evento_ya_inicio: bool
    ultimos_asistentes: list[AsistenteRespuesta]
