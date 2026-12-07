# //COMÚN (transversal): registro e inicio de sesión (JWT). Login no cuenta como requerimiento,
# pero es necesario para los dos tipos de usuario (estudiante y organizador).
# Seguridad: el registro público SOLO crea estudiantes. Los organizadores se crean con
# scripts/crear_organizador.py, para que nadie pueda auto-asignarse ese rol.
from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.base_datos import obtener_sesion
from app.errores import ErrorNegocio
from app.esquemas import RegistroEntrada, TokenRespuesta, UsuarioRespuesta
from app.limitador import limitar
from app.modelos import RolUsuario, Usuario
from app.seguridad import (
    crear_token_acceso,
    hashear_contrasena,
    obtener_usuario_actual,
    verificar_contrasena,
)

router = APIRouter(prefix="/auth", tags=["Autenticación"])


@router.post(
    "/register",
    response_model=UsuarioRespuesta,
    status_code=201,
    dependencies=[Depends(limitar("registro", 10, 3600))],
    summary="Registrar un estudiante",
)
def registrar(datos: RegistroEntrada, db: Annotated[Session, Depends(obtener_sesion)]):
    correo = datos.correo.lower()
    if db.scalar(select(Usuario.id).where(Usuario.correo == correo)):
        raise ErrorNegocio(409, "correo_en_uso", "Ya existe una cuenta con ese correo.")
    usuario = Usuario(
        correo=correo,
        nombre_completo=datos.nombre_completo,
        contrasena_hash=hashear_contrasena(datos.contrasena),
        rol=RolUsuario.estudiante,
    )
    db.add(usuario)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ErrorNegocio(409, "correo_en_uso", "Ya existe una cuenta con ese correo.")
    return usuario


@router.post(
    "/login",
    response_model=TokenRespuesta,
    dependencies=[Depends(limitar("login", 10, 60))],
    summary="Iniciar sesión (devuelve el JWT)",
)
def iniciar_sesion(
    formulario: Annotated[OAuth2PasswordRequestForm, Depends()], db: Annotated[Session, Depends(obtener_sesion)]
):
    correo = formulario.username.strip().lower()
    usuario = db.scalar(select(Usuario).where(Usuario.correo == correo))
    contrasena_correcta = verificar_contrasena(formulario.password, usuario.contrasena_hash if usuario else None)
    # Mensaje único: no se revela si el correo existe.
    if usuario is None or not contrasena_correcta or not usuario.activo:
        raise ErrorNegocio(401, "credenciales_invalidas", "Correo o contraseña incorrectos.")
    token, expira_en = crear_token_acceso(usuario)
    return TokenRespuesta(access_token=token, expira_en_segundos=expira_en, usuario=usuario)


@router.get("/me", response_model=UsuarioRespuesta, summary="Usuario autenticado")
def yo(usuario: Annotated[Usuario, Depends(obtener_usuario_actual)]):
    return usuario
