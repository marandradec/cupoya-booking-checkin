# //COMÚN (transversal): conexión a PostgreSQL y sesión por petición.
from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.configuracion import obtener_configuracion

motor = create_engine(
    obtener_configuracion().url_base_datos.get_secret_value(),
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=10,
)
SesionLocal = sessionmaker(bind=motor, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def obtener_sesion() -> Iterator[Session]:
    """Una sesión por petición. Si algo falla antes del commit explícito, se revierte todo."""
    with SesionLocal() as sesion:
        try:
            yield sesion
        except Exception:
            sesion.rollback()
            raise
