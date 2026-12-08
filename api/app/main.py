# //COMÚN (transversal): ensamblado de la aplicación FastAPI.
# Ejecutar:  uvicorn app.main:aplicacion --host 127.0.0.1 --port 8000
import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.configuracion import obtener_configuracion
from app.errores import registrar_manejadores
from app.routers import asistencia, auth, eventos, inscripciones

TAMANO_MAXIMO_CUERPO = 64 * 1024  # 64 KB: sobra para cualquier petición JSON de esta API


def crear_aplicacion() -> FastAPI:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    configuracion = obtener_configuracion()
    documentacion = configuracion.documentacion_habilitada and not configuracion.es_produccion

    aplicacion = FastAPI(
        title="CupoYa API",
        description="Reserva de cupos, lista de espera y control de asistencia para eventos de ESPOL.",
        version="1.0.0-avance1",
        docs_url="/docs" if documentacion else None,
        redoc_url=None,
        openapi_url="/openapi.json" if documentacion else None,
    )
    aplicacion.add_middleware(
        CORSMiddleware,
        allow_origins=configuracion.lista_origenes_cors,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
        allow_credentials=False,  # el JWT viaja en la cabecera Authorization, no en cookies
    )

    @aplicacion.middleware("http")
    async def proteger(peticion: Request, siguiente):
        longitud = peticion.headers.get("content-length")
        if longitud and longitud.isdigit() and int(longitud) > TAMANO_MAXIMO_CUERPO:
            return JSONResponse(
                status_code=413,
                content={"error": {"codigo": "cuerpo_demasiado_grande", "mensaje": "La solicitud es demasiado grande."}},
            )
        respuesta = await siguiente(peticion)
        respuesta.headers["X-Content-Type-Options"] = "nosniff"
        respuesta.headers["Referrer-Policy"] = "no-referrer"
        if not peticion.url.path.startswith("/docs"):
            respuesta.headers["Cache-Control"] = "no-store"
            respuesta.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
            respuesta.headers["X-Frame-Options"] = "DENY"
        return respuesta

    registrar_manejadores(aplicacion)
    for modulo in (auth, eventos, inscripciones, asistencia):
        aplicacion.include_router(modulo.router)

    @aplicacion.get("/salud", tags=["Sistema"], summary="Comprobación de estado")
    def salud():
        return {"estado": "ok"}

    return aplicacion


aplicacion = crear_aplicacion()
