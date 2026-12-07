# //COMÚN (transversal): limitador de peticiones por IP (ventana deslizante, en memoria).
# Protege login, inscripciones y check-in contra fuerza bruta. Al ser en memoria, vale por proceso;
# para varios procesos/servidores se reemplazaría por Redis (mejora opcional de la propuesta).
import math
import threading
import time
from collections import defaultdict, deque

from fastapi import Request

from app.configuracion import obtener_configuracion
from app.errores import ErrorNegocio


class LimitadorVentana:
    def __init__(self) -> None:
        self._marcas: dict[str, deque[float]] = defaultdict(deque)
        self._candado = threading.Lock()

    def intentar(self, clave: str, maximo: int, ventana_segundos: int) -> int:
        """Devuelve 0 si la petición se permite, o los segundos de espera si se excedió el límite."""
        ahora = time.monotonic()
        with self._candado:
            marcas = self._marcas[clave]
            while marcas and ahora - marcas[0] >= ventana_segundos:
                marcas.popleft()
            if len(marcas) >= maximo:
                return max(1, math.ceil(ventana_segundos - (ahora - marcas[0])))
            marcas.append(ahora)
            return 0

    def reiniciar(self) -> None:
        with self._candado:
            self._marcas.clear()


limitador_global = LimitadorVentana()


def limitar(nombre: str, maximo: int, ventana_segundos: int = 60):
    """Dependencia de FastAPI: `Depends(limitar("login", 10))`."""

    def dependencia(peticion: Request) -> None:
        if not obtener_configuracion().limitador_habilitado:
            return
        ip = peticion.client.host if peticion.client else "desconocida"
        espera = limitador_global.intentar(f"{nombre}:{ip}", maximo, ventana_segundos)
        if espera:
            raise ErrorNegocio(
                429,
                "demasiadas_solicitudes",
                f"Demasiados intentos. Espera {espera} segundos e inténtalo de nuevo.",
                cabeceras={"Retry-After": str(espera)},
            )

    return dependencia
