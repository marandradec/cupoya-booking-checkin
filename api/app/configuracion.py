# //COMÚN (transversal): configuración leída solo desde variables de entorno / .env.
# Ningún secreto vive en el código: si falta alguno, la aplicación no arranca.
from functools import lru_cache
from typing import Literal

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

LONGITUD_MINIMA_SECRETO = 32


class Configuracion(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    entorno: Literal["desarrollo", "pruebas", "produccion"] = "desarrollo"

    url_base_datos: SecretStr
    clave_secreta_jwt: SecretStr
    algoritmo_jwt: Literal["HS256"] = "HS256"
    minutos_expiracion_token: int = 60

    url_servicio_tickets: str = "http://127.0.0.1:4567"
    token_servicio_tickets: SecretStr
    segundos_timeout_tickets: float = 3.0

    origenes_cors: str = "http://localhost:5173"
    zona_horaria: str = "America/Guayaquil"
    checkin_solo_el_dia_del_evento: bool = True
    limitador_habilitado: bool = True
    documentacion_habilitada: bool = True

    @field_validator("clave_secreta_jwt", "token_servicio_tickets")
    @classmethod
    def exigir_secreto_fuerte(cls, valor: SecretStr) -> SecretStr:
        texto = valor.get_secret_value()
        if len(texto) < LONGITUD_MINIMA_SECRETO:
            raise ValueError(f"debe tener al menos {LONGITUD_MINIMA_SECRETO} caracteres")
        if "cambia_esto" in texto.lower():
            raise ValueError("sigue siendo el valor de ejemplo: genera uno aleatorio propio")
        return valor

    @field_validator("url_base_datos")
    @classmethod
    def rechazar_contrasena_de_ejemplo(cls, valor: SecretStr) -> SecretStr:
        if "cambia_esto" in valor.get_secret_value().lower():
            raise ValueError("sigue teniendo la contraseña de ejemplo")
        return valor

    @property
    def lista_origenes_cors(self) -> list[str]:
        return [origen.strip() for origen in self.origenes_cors.split(",") if origen.strip()]

    @property
    def es_produccion(self) -> bool:
        return self.entorno == "produccion"


@lru_cache
def obtener_configuracion() -> Configuracion:
    return Configuracion()  # type: ignore[call-arg]
