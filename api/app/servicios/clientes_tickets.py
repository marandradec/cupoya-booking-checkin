# //APORTE: MORA
# Cliente HTTP del servicio de tickets (Ruby/Sinatra). Si el servicio falla, se lanza
# ServicioTicketsNoDisponible y la operación completa se revierte (ver inscripciones.py).
import logging
import re
from dataclasses import dataclass
from functools import lru_cache
from typing import Protocol

import httpx

from app.configuracion import obtener_configuracion
from app.errores import ServicioTicketsNoDisponible

registro = logging.getLogger("cupoya.tickets")
PATRON_CODIGO = re.compile(r"^CY(-[0-9A-HJKMNP-TV-Z]{4}){4}$")


def normalizar_codigo(codigo: str) -> str:
    """Misma normalización que el servicio Ruby (minúsculas, espacios, guiones, O→0, I/L→1)."""
    limpio = re.sub(r"[^0-9A-Z]", "", codigo.upper())
    return limpio.translate(str.maketrans("OIL", "011"))


@dataclass(frozen=True)
class ResultadoValidacion:
    valido: bool
    codigo_normalizado: str | None = None
    motivo: str | None = None


class ClienteTickets(Protocol):
    def emitir(self, evento_id: int) -> str: ...

    def validar(self, codigo: str, evento_id: int) -> ResultadoValidacion: ...


class ClienteTicketsHttp:
    def __init__(self, url_base: str, token: str, segundos_timeout: float):
        self._cliente = httpx.Client(
            base_url=url_base,
            timeout=segundos_timeout,
            headers={"Authorization": f"Bearer {token}"},
            follow_redirects=False,
        )

    def _publicar(self, ruta: str, cuerpo: dict) -> dict:
        try:
            respuesta = self._cliente.post(ruta, json=cuerpo)
        except httpx.HTTPError as error:
            registro.error("Servicio de tickets inaccesible (%s)", type(error).__name__)
            raise ServicioTicketsNoDisponible()
        if respuesta.status_code not in (200, 201):
            # 401 significa que TOKEN_SERVICIO_TICKETS no coincide entre api/.env y tickets-service/.env
            registro.error("Servicio de tickets respondió %s en %s", respuesta.status_code, ruta)
            raise ServicioTicketsNoDisponible()
        try:
            datos = respuesta.json()
        except ValueError:
            raise ServicioTicketsNoDisponible()
        if not isinstance(datos, dict):
            raise ServicioTicketsNoDisponible()
        return datos

    def emitir(self, evento_id: int) -> str:
        codigo = self._publicar("/tickets", {"evento_id": evento_id}).get("codigo")
        # No se confía a ciegas en la respuesta: se comprueba el formato antes de guardarla.
        if not isinstance(codigo, str) or not PATRON_CODIGO.match(codigo):
            raise ServicioTicketsNoDisponible()
        return codigo

    def validar(self, codigo: str, evento_id: int) -> ResultadoValidacion:
        datos = self._publicar("/tickets/validate", {"codigo": codigo, "evento_id": evento_id})
        if datos.get("valido") is True:
            normalizado = datos.get("codigo_normalizado")
            if isinstance(normalizado, str) and PATRON_CODIGO.match(normalizado):
                return ResultadoValidacion(valido=True, codigo_normalizado=normalizado)
            raise ServicioTicketsNoDisponible()
        return ResultadoValidacion(valido=False, motivo=str(datos.get("motivo", "invalido")))


@lru_cache
def obtener_cliente_tickets() -> ClienteTickets:
    configuracion = obtener_configuracion()
    return ClienteTicketsHttp(
        configuracion.url_servicio_tickets,
        configuracion.token_servicio_tickets.get_secret_value(),
        configuracion.segundos_timeout_tickets,
    )
