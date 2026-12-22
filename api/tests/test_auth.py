# //COMÚN (transversal): pruebas de autenticación y seguridad básica.
from tests.conftest import CONTRASENA_DE_PRUEBA


def _registro(**cambios):
    datos = {"nombre_completo": "Ana Pérez", "correo": "Ana@Ejemplo.com", "contrasena": CONTRASENA_DE_PRUEBA}
    datos.update(cambios)
    return datos


def test_registro_crea_estudiante_y_normaliza_correo(api):
    r = api.post("/auth/register", json=_registro())
    assert r.status_code == 201
    assert r.json()["rol"] == "estudiante"
    assert r.json()["correo"] == "ana@ejemplo.com"
    assert "contrasena" not in r.text and "hash" not in r.text


def test_no_se_puede_registrar_como_organizador(api):
    r = api.post("/auth/register", json=_registro(rol="organizador"))
    assert r.status_code == 422
    assert r.json()["error"]["campos"][0]["campo"] == "rol"


def test_registro_valida_contrasena_y_correo_repetido(api):
    assert api.post("/auth/register", json=_registro(contrasena="corta1")).status_code == 422
    assert api.post("/auth/register", json=_registro(contrasena="sololetrasxxxx")).status_code == 422
    assert api.post("/auth/register", json=_registro()).status_code == 201
    repetido = api.post("/auth/register", json=_registro(correo="ana@ejemplo.com"))
    assert repetido.status_code == 409
    assert repetido.json()["error"]["codigo"] == "correo_en_uso"


def test_error_de_validacion_no_devuelve_la_contrasena(api):
    r = api.post("/auth/register", json=_registro(contrasena="corta"))
    assert "corta" not in r.text


def test_login_correcto_e_incorrecto(api):
    api.post("/auth/register", json=_registro())
    ok = api.post("/auth/login", data={"username": "ANA@ejemplo.com", "password": CONTRASENA_DE_PRUEBA})
    assert ok.status_code == 200
    cuerpo = ok.json()
    assert cuerpo["token_type"] == "bearer" and cuerpo["usuario"]["rol"] == "estudiante"

    mal = api.post("/auth/login", data={"username": "ana@ejemplo.com", "password": "otra-clave-123"})
    inexistente = api.post("/auth/login", data={"username": "nadie@ejemplo.com", "password": "otra-clave-123"})
    assert mal.status_code == inexistente.status_code == 401
    assert mal.json() == inexistente.json()  # mismo mensaje: no revela qué correos existen


def test_rutas_protegidas_exigen_token_valido(api):
    assert api.get("/auth/me").status_code == 401
    assert api.get("/me/registrations").status_code == 401
    assert api.get("/events", headers={"Authorization": "Bearer basura"}).status_code == 401  # el catálogo es público, pero un token falso se rechaza
    token = api.post("/auth/register", json=_registro()) and api.post(
        "/auth/login", data={"username": "ana@ejemplo.com", "password": CONTRASENA_DE_PRUEBA}
    ).json()["access_token"]
    assert api.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 200


def test_token_firmado_con_otra_clave_o_sin_algoritmo_es_rechazado(api):
    import jwt

    falso = jwt.encode({"sub": "1", "iat": 1, "exp": 9999999999}, "otra-clave" * 5, algorithm="HS256")
    assert api.get("/auth/me", headers={"Authorization": f"Bearer {falso}"}).status_code == 401
    sin_firma = jwt.encode({"sub": "1", "iat": 1, "exp": 9999999999}, None, algorithm="none")
    assert api.get("/auth/me", headers={"Authorization": f"Bearer {sin_firma}"}).status_code == 401


def test_respuestas_llevan_cabeceras_de_seguridad_y_errores_con_formato_uniforme(api):
    r = api.get("/ruta-inexistente")
    assert r.status_code == 404 and r.json()["error"]["codigo"] == "http_404"
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["cache-control"] == "no-store"
