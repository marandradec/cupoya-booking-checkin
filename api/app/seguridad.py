# //COMÚN (transversal): contraseñas (Argon2id), JWT y control de acceso por rol.
from datetime import datetime, timedelta, timezone
from typing import Annotated

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.base_datos import obtener_sesion
from app.configuracion import obtener_configuracion
from app.errores import ErrorNegocio
from app.modelos import RolUsuario, Usuario

_hasheador = PasswordHasher()  # Argon2id con parámetros por defecto seguros
# Hash de una contraseña inexistente: se verifica cuando el correo no existe para que
# el tiempo de respuesta no revele qué correos están registrados.
_HASH_FALSO = _hasheador.hash("contrasena-que-nadie-usa")

esquema_oauth2 = OAuth2PasswordBearer(tokenUrl="/auth/login", auto_error=False)


def hashear_contrasena(contrasena: str) -> str:
    return _hasheador.hash(contrasena)


def verificar_contrasena(contrasena: str, hash_guardado: str | None) -> bool:
    try:
        return _hasheador.verify(hash_guardado or _HASH_FALSO, contrasena) and hash_guardado is not None
    except (VerificationError, InvalidHashError):
        return False


def crear_token_acceso(usuario: Usuario) -> tuple[str, int]:
    configuracion = obtener_configuracion()
    ahora = datetime.now(timezone.utc)
    expira = ahora + timedelta(minutes=configuracion.minutos_expiracion_token)
    token = jwt.encode(
        {"sub": str(usuario.id), "rol": usuario.rol.value, "iat": ahora, "exp": expira},
        configuracion.clave_secreta_jwt.get_secret_value(),
        algorithm=configuracion.algoritmo_jwt,
    )
    return token, configuracion.minutos_expiracion_token * 60


def obtener_usuario_actual(
    token: Annotated[str | None, Depends(esquema_oauth2)],
    db: Annotated[Session, Depends(obtener_sesion)],
) -> Usuario:
    no_autenticado = ErrorNegocio(
        401,
        "no_autenticado",
        "Inicia sesión para continuar.",
        cabeceras={"WWW-Authenticate": "Bearer"},
    )
    if not token:
        raise no_autenticado
    configuracion = obtener_configuracion()
    try:
        datos = jwt.decode(
            token,
            configuracion.clave_secreta_jwt.get_secret_value(),
            algorithms=[configuracion.algoritmo_jwt],  # algoritmo fijo: evita ataques "alg: none"
            options={"require": ["exp", "iat", "sub"]},
        )
        usuario_id = int(datos["sub"])
    except jwt.ExpiredSignatureError:
        raise ErrorNegocio(
            401, "sesion_expirada", "Tu sesión expiró. Inicia sesión de nuevo.", cabeceras={"WWW-Authenticate": "Bearer"}
        )
    except (jwt.PyJWTError, ValueError, TypeError):
        raise no_autenticado
    usuario = db.get(Usuario, usuario_id)
    # El rol y el estado se leen SIEMPRE de la base de datos, no del token.
    if usuario is None or not usuario.activo:
        raise no_autenticado
    return usuario


def obtener_usuario_opcional(
    token: Annotated[str | None, Depends(esquema_oauth2)],
    db: Annotated[Session, Depends(obtener_sesion)],
) -> Usuario | None:
    """Para endpoints públicos (catálogo): sin token devuelve None; con token inválido responde 401."""
    if not token:
        return None
    return obtener_usuario_actual(token, db)


def requiere_rol(*roles_permitidos: RolUsuario):
    def dependencia(usuario: Annotated[Usuario, Depends(obtener_usuario_actual)]) -> Usuario:
        if usuario.rol not in roles_permitidos:
            raise ErrorNegocio(403, "rol_no_permitido", "Tu tipo de usuario no tiene permiso para esta acción.")
        return usuario

    return dependencia


solo_estudiante = requiere_rol(RolUsuario.estudiante)
solo_organizador = requiere_rol(RolUsuario.organizador)
