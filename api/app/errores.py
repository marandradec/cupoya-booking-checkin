# //COMÚN (transversal): formato único de errores. Todas las respuestas de error tienen la forma
#   {"error": {"codigo": "...", "mensaje": "...", ...}}
# para que el frontend pueda mostrar mensajes claros sin adivinar estructuras.
import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as ExcepcionHttp

registro = logging.getLogger("cupoya")


class ErrorNegocio(Exception):
    def __init__(
        self,
        estado_http: int,
        codigo: str,
        mensaje: str,
        detalles: dict[str, Any] | None = None,
        cabeceras: dict[str, str] | None = None,
    ):
        super().__init__(mensaje)
        self.estado_http = estado_http
        self.codigo = codigo
        self.mensaje = mensaje
        self.detalles = detalles
        self.cabeceras = cabeceras


class ServicioTicketsNoDisponible(ErrorNegocio):
    def __init__(self) -> None:
        super().__init__(
            503,
            "servicio_tickets_no_disponible",
            "No pudimos generar el ticket en este momento. No se hizo ningún cambio; intenta de nuevo en unos segundos.",
        )


def _respuesta(estado: int, cuerpo: dict[str, Any], cabeceras: dict[str, str] | None = None) -> JSONResponse:
    return JSONResponse(status_code=estado, content={"error": cuerpo}, headers=cabeceras)


_MENSAJES_PYDANTIC = {
    "missing": "Este campo es obligatorio.",
    "string_too_short": "Es demasiado corto.",
    "string_too_long": "Es demasiado largo.",
    "greater_than": "El valor es demasiado pequeño.",
    "greater_than_equal": "El valor es demasiado pequeño.",
    "less_than": "El valor es demasiado grande.",
    "less_than_equal": "El valor es demasiado grande.",
    "int_parsing": "Debe ser un número entero.",
    "int_type": "Debe ser un número entero.",
    "bool_parsing": "Debe ser verdadero o falso.",
    "date_from_datetime_parsing": "Fecha inválida (usa AAAA-MM-DD).",
    "date_parsing": "Fecha inválida (usa AAAA-MM-DD).",
    "date_type": "Fecha inválida (usa AAAA-MM-DD).",
    "time_parsing": "Hora inválida (usa HH:MM).",
    "time_type": "Hora inválida (usa HH:MM).",
    "extra_forbidden": "Campo no permitido.",
    "enum": "Valor no permitido.",
    "string_type": "Debe ser texto.",
    "value_error": "Valor inválido.",
    "json_invalid": "El cuerpo no es un JSON válido.",
}


def _traducir(error: dict[str, Any]) -> str:
    if error.get("type") == "value_error":
        texto = str(error.get("msg", ""))
        return texto.removeprefix("Value error, ") or _MENSAJES_PYDANTIC["value_error"]
    return _MENSAJES_PYDANTIC.get(error.get("type", ""), "Valor inválido.")


def registrar_manejadores(aplicacion: FastAPI) -> None:
    @aplicacion.exception_handler(ErrorNegocio)
    async def manejar_error_negocio(_: Request, error: ErrorNegocio) -> JSONResponse:
        cuerpo: dict[str, Any] = {"codigo": error.codigo, "mensaje": error.mensaje}
        if error.detalles:
            cuerpo["detalles"] = error.detalles
        return _respuesta(error.estado_http, cuerpo, error.cabeceras)

    @aplicacion.exception_handler(RequestValidationError)
    async def manejar_validacion(_: Request, error: RequestValidationError) -> JSONResponse:
        # Nunca se devuelve el valor recibido ("input"): podría ser una contraseña.
        campos = [
            {
                "campo": ".".join(str(parte) for parte in e["loc"] if parte not in ("body", "query", "path")),
                "mensaje": _traducir(e),
            }
            for e in error.errors()
        ]
        return _respuesta(422, {"codigo": "datos_invalidos", "mensaje": "Revisa los datos enviados.", "campos": campos})

    @aplicacion.exception_handler(ExcepcionHttp)
    async def manejar_http(_: Request, error: ExcepcionHttp) -> JSONResponse:
        mensajes = {404: "Recurso no encontrado.", 405: "Método no permitido para esta ruta."}
        return _respuesta(
            error.status_code,
            {"codigo": f"http_{error.status_code}", "mensaje": mensajes.get(error.status_code, "Solicitud no válida.")},
        )

    @aplicacion.exception_handler(Exception)
    async def manejar_inesperado(_: Request, error: Exception) -> JSONResponse:
        # Se registra el tipo de error en el servidor; al cliente nunca se le muestra el detalle.
        registro.exception("Error no controlado")
        return _respuesta(500, {"codigo": "error_interno", "mensaje": "Ocurrió un error inesperado. Intenta de nuevo."})
