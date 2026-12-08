# //APORTE: MORA
# Prueba de integración FastAPI <-> Sinatra REAL. Se omite si no defines estas variables:
#   PRUEBA_INTEGRACION_URL_TICKETS=http://127.0.0.1:4567
#   PRUEBA_INTEGRACION_TOKEN_TICKETS=<el TOKEN_SERVICIO_TICKETS de tickets-service/.env>
import os

import pytest

from app.errores import ServicioTicketsNoDisponible
from app.servicios.clientes_tickets import ClienteTicketsHttp

URL = os.environ.get("PRUEBA_INTEGRACION_URL_TICKETS")
TOKEN = os.environ.get("PRUEBA_INTEGRACION_TOKEN_TICKETS")
pytestmark = pytest.mark.skipif(not (URL and TOKEN), reason="Sinatra real no configurado para pruebas")


def test_emitir_y_validar_contra_sinatra_real():
    cliente = ClienteTicketsHttp(URL, TOKEN, 3.0)
    codigo = cliente.emitir(42)
    assert cliente.validar(codigo.lower().replace("-", ""), 42).codigo_normalizado == codigo
    assert cliente.validar(codigo, 43).valido is False


def test_token_incorrecto_se_traduce_en_servicio_no_disponible():
    with pytest.raises(ServicioTicketsNoDisponible):
        ClienteTicketsHttp(URL, "token-incorrecto" * 3, 3.0).emitir(1)


def test_servicio_apagado_se_traduce_en_servicio_no_disponible():
    with pytest.raises(ServicioTicketsNoDisponible):
        ClienteTicketsHttp("http://127.0.0.1:9", TOKEN, 1.0).emitir(1)
