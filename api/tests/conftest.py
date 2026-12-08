# //COMÚN (transversal): preparación de las pruebas.
# Usan una base de datos PostgreSQL REAL (los bloqueos de fila no existen en SQLite) y un cliente
# de tickets falso que imita el contrato de Sinatra. Para correrlas:
#   1) crea una base vacía cuyo nombre contenga "prueba" o "test" (p. ej. cupoya_test)
#   2) export URL_BASE_DATOS_PRUEBAS="postgresql+psycopg://usuario:clave@localhost:5432/cupoya_test"
#   3) pytest
import os
import random
import threading
from datetime import date, timedelta

import pytest
from sqlalchemy.engine import make_url

_url = os.environ.get("URL_BASE_DATOS_PRUEBAS", "")
_nombre_base = (make_url(_url).database or "").lower() if _url else ""
if not _url or not ("test" in _nombre_base or "prueba" in _nombre_base):
    pytest.exit(
        "Define URL_BASE_DATOS_PRUEBAS apuntando a una base cuyo nombre contenga 'test' o 'prueba' "
        "(las pruebas BORRAN todos los datos de esa base).",
        returncode=2,
    )

# Valores solo para pruebas (no son secretos reales). Se fijan ANTES de importar la aplicación.
os.environ.update(
    ENTORNO="pruebas",
    URL_BASE_DATOS=_url,
    CLAVE_SECRETA_JWT="prueba-solo-para-tests-" + "x" * 30,
    TOKEN_SERVICIO_TICKETS="prueba-solo-para-tests-" + "y" * 30,
    LIMITADOR_HABILITADO="false",
    CHECKIN_SOLO_EL_DIA_DEL_EVENTO="false",
)

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.base_datos import Base, SesionLocal, motor  # noqa: E402
from app.errores import ServicioTicketsNoDisponible  # noqa: E402
from app.main import aplicacion  # noqa: E402
from app.modelos import CategoriaEvento, Evento, RolUsuario, Usuario  # noqa: E402
from app.seguridad import crear_token_acceso, hashear_contrasena  # noqa: E402
from app.servicios.clientes_tickets import ResultadoValidacion, normalizar_codigo, obtener_cliente_tickets  # noqa: E402
from app.tiempo import a_local, ahora_utc, combinar_fecha_hora  # noqa: E402

ALFABETO = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
CONTRASENA_DE_PRUEBA = "ClaveSegura123"
_HASH_DE_PRUEBA = hashear_contrasena(CONTRASENA_DE_PRUEBA)  # se calcula una sola vez (Argon2 es lento a propósito)


class ClienteTicketsFalso:
    """Imita al servicio Sinatra: emite códigos con el mismo formato y los reconoce al validar."""

    def __init__(self) -> None:
        self.emitidos: dict[str, int] = {}
        self.fallar = False
        self._candado = threading.Lock()

    def emitir(self, evento_id: int) -> str:
        if self.fallar:
            raise ServicioTicketsNoDisponible()
        with self._candado:
            while True:
                cuerpo = "".join(random.choice(ALFABETO) for _ in range(16))
                codigo = "CY-" + "-".join(cuerpo[i : i + 4] for i in range(0, 16, 4))
                if codigo not in self.emitidos:
                    self.emitidos[codigo] = evento_id
                    return codigo

    def validar(self, codigo: str, evento_id: int) -> ResultadoValidacion:
        if self.fallar:
            raise ServicioTicketsNoDisponible()
        limpio = normalizar_codigo(codigo)
        if len(limpio) != 18 or not limpio.startswith("CY"):
            return ResultadoValidacion(False, motivo="formato_invalido")
        cuerpo = limpio[2:]
        normalizado = "CY-" + "-".join(cuerpo[i : i + 4] for i in range(0, 16, 4))
        if self.emitidos.get(normalizado) == evento_id:
            return ResultadoValidacion(True, codigo_normalizado=normalizado)
        return ResultadoValidacion(False, motivo="firma_invalida")


@pytest.fixture(scope="session", autouse=True)
def _esquema():
    Base.metadata.drop_all(motor)
    Base.metadata.create_all(motor)
    yield
    Base.metadata.drop_all(motor)


@pytest.fixture(autouse=True)
def _limpiar_datos():
    with motor.begin() as conexion:
        conexion.execute(text("TRUNCATE tickets, inscripciones, eventos, usuarios RESTART IDENTITY CASCADE"))
    yield


@pytest.fixture
def tickets_falso() -> ClienteTicketsFalso:
    return ClienteTicketsFalso()


@pytest.fixture
def api(tickets_falso):
    aplicacion.dependency_overrides[obtener_cliente_tickets] = lambda: tickets_falso
    with TestClient(aplicacion) as cliente:
        yield cliente
    aplicacion.dependency_overrides.clear()


@pytest.fixture
def db():
    with SesionLocal() as sesion:
        yield sesion


@pytest.fixture
def crear_usuario(db):
    contador = {"n": 0}

    def _crear(rol: RolUsuario = RolUsuario.estudiante, nombre: str | None = None) -> Usuario:
        contador["n"] += 1
        usuario = Usuario(
            correo=f"usuario{contador['n']}@ejemplo.com",
            nombre_completo=nombre or f"Usuario {contador['n']}",
            contrasena_hash=_HASH_DE_PRUEBA,
            rol=rol,
        )
        db.add(usuario)
        db.commit()
        return usuario

    return _crear


@pytest.fixture
def cabeceras():
    def _cabeceras(usuario: Usuario) -> dict[str, str]:
        token, _ = crear_token_acceso(usuario)
        return {"Authorization": f"Bearer {token}"}

    return _cabeceras


def datos_evento(**cambios) -> dict:
    """Cuerpo válido para POST /events (fecha dentro de 7 días)."""
    base = {
        "nombre": "Charla de ciberseguridad",
        "descripcion": "Introducción práctica a la ciberseguridad para estudiantes.",
        "categoria": "tecnologia",
        "fecha": (a_local(ahora_utc()).date() + timedelta(days=7)).isoformat(),
        "hora": "10:00",
        "lugar": "Auditorio FIEC",
        "cupos_totales": 3,
    }
    base.update(cambios)
    return base


@pytest.fixture
def crear_evento_directo(db):
    """Inserta un evento directamente en la base (permite fechas que la API rechazaría)."""

    def _crear(organizador: Usuario, cupos: int = 3, **cambios) -> Evento:
        valores = dict(
            organizador_id=organizador.id,
            nombre="Evento de prueba",
            descripcion="Descripción de prueba del evento.",
            categoria=CategoriaEvento.tecnologia,
            inicia_en=combinar_fecha_hora(a_local(ahora_utc()).date() + timedelta(days=7), __import__("datetime").time(10, 0)),
            lugar="Aula 1",
            cupos_totales=cupos,
        )
        valores.update(cambios)
        evento = Evento(**valores)
        db.add(evento)
        db.commit()
        return evento

    return _crear
