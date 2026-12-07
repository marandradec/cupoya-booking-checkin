# //COMÚN (transversal): crea las tablas en PostgreSQL.  Uso (desde la carpeta api/):
#   python -m scripts.crear_tablas
from app import modelos  # noqa: F401  (registra los modelos en Base.metadata)
from app.base_datos import Base, motor

if __name__ == "__main__":
    Base.metadata.create_all(motor)
    print("Tablas creadas/verificadas:", ", ".join(Base.metadata.tables))
