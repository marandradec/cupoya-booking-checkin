# //COMÚN (transversal): carga datos de PRUEBA (ficticios; la propuesta excluye datos reales).
# Requiere el servicio de tickets (Sinatra) encendido, porque las inscripciones emiten tickets.
# Las contraseñas se generan al azar y se muestran UNA sola vez en pantalla (no se guardan en archivos).
#   python -m scripts.cargar_datos_prueba
import secrets
import sys
from datetime import time, timedelta

from sqlalchemy import select

from app.base_datos import SesionLocal
from app.configuracion import obtener_configuracion
from app.esquemas import EventoEntrada
from app.modelos import CategoriaEvento, RolUsuario, Usuario
from app.seguridad import hashear_contrasena
from app.servicios.clientes_tickets import obtener_cliente_tickets
from app.servicios.eventos import crear_evento
from app.servicios.inscripciones import inscribir_estudiante
from app.tiempo import a_local, ahora_utc

DOMINIO = "example.com"
NOMBRES_ESTUDIANTES = [
    "Camila Torres", "Mateo Vera", "Valentina Rojas", "Sebastián León",
    "Daniela Mejía", "Andrés Salazar", "Paula Intriago", "Gabriel Cedeño",
]


def main() -> int:
    if obtener_configuracion().es_produccion:
        print("Este script no se ejecuta en producción.")
        return 1
    cliente = obtener_cliente_tickets()
    hoy = a_local(ahora_utc()).date()

    with SesionLocal() as db:
        if db.scalar(select(Usuario.id).where(Usuario.correo == f"organizador.demo@{DOMINIO}")):
            print("Los datos de prueba ya fueron cargados.")
            return 1

        credenciales = []

        def nuevo_usuario(correo: str, nombre: str, rol: RolUsuario) -> Usuario:
            contrasena = secrets.token_urlsafe(12) + "a1"
            usuario = Usuario(correo=correo, nombre_completo=nombre, contrasena_hash=hashear_contrasena(contrasena), rol=rol)
            db.add(usuario)
            credenciales.append((rol.value, correo, contrasena))
            return usuario

        organizador = nuevo_usuario(f"organizador.demo@{DOMINIO}", "Organizador Demo", RolUsuario.organizador)
        estudiantes = [
            nuevo_usuario(f"estudiante{i + 1}@{DOMINIO}", nombre, RolUsuario.estudiante)
            for i, nombre in enumerate(NOMBRES_ESTUDIANTES)
        ]
        db.flush()

        catalogo = [
            ("Hackatón de IoT", "Reto de 8 horas con sensores y microcontroladores para estudiantes de telemática.", CategoriaEvento.tecnologia, 3, time(9, 0), "Laboratorio FIEC", 4),
            ("Charla de ciberseguridad", "Buenas prácticas para proteger cuentas, redes y datos personales.", CategoriaEvento.tecnologia, 5, time(15, 0), "Auditorio FIEC", 40),
            ("Feria de emprendimiento", "Estudiantes presentan sus ideas de negocio frente a mentores invitados.", CategoriaEvento.emprendimiento, 9, time(10, 0), "Plaza central del campus", 60),
            ("Torneo interfacultades de fútbol", "Fase de grupos del torneo deportivo del semestre.", CategoriaEvento.deportes, 12, time(14, 0), "Canchas del campus", 22),
            ("Noche de cine y cultura", "Proyección y conversatorio con cineastas guayaquileños.", CategoriaEvento.cultura, 15, time(18, 30), "Teatro universitario", 80),
        ]
        eventos = []
        for nombre, descripcion, categoria, dias, hora, lugar, cupos in catalogo:
            eventos.append(
                crear_evento(
                    db,
                    organizador,
                    EventoEntrada(
                        nombre=nombre, descripcion=descripcion, categoria=categoria,
                        fecha=hoy + timedelta(days=dias), hora=hora, lugar=lugar, cupos_totales=cupos,
                    ),
                )
            )
        db.flush()

        # El primer evento (4 cupos) se llena y deja 4 personas en lista de espera.
        for estudiante in estudiantes:
            inscribir_estudiante(db, eventos[0].id, estudiante, cliente)
        # Algunas inscripciones normales en otro evento.
        for estudiante in estudiantes[:3]:
            inscribir_estudiante(db, eventos[1].id, estudiante, cliente)
        db.commit()

    print("\nDatos de prueba cargados. Credenciales (guárdalas ahora; no se vuelven a mostrar):\n")
    for rol, correo, contrasena in credenciales:
        print(f"  {rol:<12} {correo:<38} {contrasena}")
    print("\nEl evento 'Hackatón de IoT' quedó lleno con lista de espera: ideal para probar la cancelación.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
