# //COMÚN (transversal): crea un usuario ORGANIZADOR (el registro público solo crea estudiantes).
# La contraseña se pide por teclado (no queda en el historial de la terminal ni en archivos).
#   python -m scripts.crear_organizador --correo organizador@ejemplo.com --nombre "Nombre Apellido"
import argparse
import getpass
import sys

from pydantic import ValidationError
from sqlalchemy import select

from app.base_datos import SesionLocal
from app.esquemas import RegistroEntrada
from app.modelos import RolUsuario, Usuario
from app.seguridad import hashear_contrasena


def main() -> int:
    analizador = argparse.ArgumentParser(description="Crear un organizador")
    analizador.add_argument("--correo", required=True)
    analizador.add_argument("--nombre", required=True)
    argumentos = analizador.parse_args()

    contrasena = getpass.getpass("Contraseña (mín. 10 caracteres, con letras y números): ")
    if contrasena != getpass.getpass("Repite la contraseña: "):
        print("Las contraseñas no coinciden.")
        return 1
    try:
        datos = RegistroEntrada(nombre_completo=argumentos.nombre, correo=argumentos.correo, contrasena=contrasena)
    except ValidationError as error:
        for problema in error.errors():
            print(f"- {'.'.join(map(str, problema['loc']))}: {str(problema['msg']).removeprefix('Value error, ')}")
        return 1

    with SesionLocal() as sesion:
        if sesion.scalar(select(Usuario.id).where(Usuario.correo == datos.correo.lower())):
            print("Ya existe un usuario con ese correo.")
            return 1
        sesion.add(
            Usuario(
                correo=datos.correo.lower(),
                nombre_completo=datos.nombre_completo,
                contrasena_hash=hashear_contrasena(datos.contrasena),
                rol=RolUsuario.organizador,
            )
        )
        sesion.commit()
    print(f"Organizador creado: {datos.correo.lower()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
