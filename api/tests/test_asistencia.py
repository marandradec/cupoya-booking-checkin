# //APORTE: MORA (pruebas de check-in y reporte)
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from app.base_datos import SesionLocal
from app.configuracion import obtener_configuracion
from app.errores import ErrorNegocio
from app.modelos import RolUsuario, Usuario
from app.servicios.clientes_tickets import normalizar_codigo
from app.servicios.tickets import registrar_check_in
from app.modelos import Evento
from tests.conftest import datos_evento


def _preparar(api, crear_usuario, cabeceras, cupos=3):
    org = crear_usuario(RolUsuario.organizador)
    evento = api.post("/events", json=datos_evento(cupos_totales=cupos), headers=cabeceras(org)).json()
    return org, evento["id"]


def _inscribir(api, cabeceras, evento_id, nombre="Ana Pérez", crear_usuario=None):
    est = crear_usuario(nombre=nombre)
    r = api.post(f"/events/{evento_id}/registrations", headers=cabeceras(est)).json()
    return est, r["inscripcion_id"], r["ticket_codigo"]


def test_checkin_valido_y_luego_ya_usado(api, crear_usuario, cabeceras):
    org, evento_id = _preparar(api, crear_usuario, cabeceras)
    _, _, codigo = _inscribir(api, cabeceras, evento_id, "Ana Pérez", crear_usuario)

    ok = api.post(f"/events/{evento_id}/check-in", json={"codigo": codigo}, headers=cabeceras(org))
    assert ok.status_code == 200
    assert ok.json()["resultado"] == "valido" and ok.json()["asistente_nombre"] == "Ana Pérez"

    repetido = api.post(f"/events/{evento_id}/check-in", json={"codigo": codigo}, headers=cabeceras(org))
    assert repetido.status_code == 409
    assert repetido.json()["error"]["codigo"] == "ticket_ya_usado" and repetido.json()["error"]["detalles"]["usado_en"]


def test_checkin_tolera_como_se_digita_el_codigo(api, crear_usuario, cabeceras):
    org, evento_id = _preparar(api, crear_usuario, cabeceras)
    _, _, codigo = _inscribir(api, cabeceras, evento_id, crear_usuario=crear_usuario)
    digitado = "  " + codigo.lower().replace("-", " ") + " "
    assert api.post(f"/events/{evento_id}/check-in", json={"codigo": digitado}, headers=cabeceras(org)).status_code == 200


def test_checkin_rechaza_codigos_falsos_o_de_otro_evento(api, crear_usuario, cabeceras):
    org, evento_id = _preparar(api, crear_usuario, cabeceras)
    otro_evento = api.post("/events", json=datos_evento(), headers=cabeceras(org)).json()["id"]
    _, _, codigo_otro = _inscribir(api, cabeceras, otro_evento, crear_usuario=crear_usuario)
    for malo in ("CY-AAAA-BBBB-CCCC-DDDD", "hola mundo", "'; DROP TABLE tickets;--", codigo_otro):
        r = api.post(f"/events/{evento_id}/check-in", json={"codigo": malo}, headers=cabeceras(org))
        assert r.status_code == 400 and r.json()["error"]["codigo"] == "ticket_invalido", malo
    assert api.post(f"/events/{evento_id}/check-in", json={"codigo": "ab"}, headers=cabeceras(org)).status_code == 422


def test_checkin_rechaza_ticket_anulado(api, crear_usuario, cabeceras):
    org, evento_id = _preparar(api, crear_usuario, cabeceras)
    est, inscripcion_id, codigo = _inscribir(api, cabeceras, evento_id, crear_usuario=crear_usuario)
    api.delete(f"/registrations/{inscripcion_id}", headers=cabeceras(est))
    r = api.post(f"/events/{evento_id}/check-in", json={"codigo": codigo}, headers=cabeceras(org))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "ticket_anulado"


def test_el_ticket_del_promovido_si_valida(api, crear_usuario, cabeceras):
    org, evento_id = _preparar(api, crear_usuario, cabeceras, cupos=1)
    primero, inscripcion_id, _ = _inscribir(api, cabeceras, evento_id, crear_usuario=crear_usuario)
    segundo = crear_usuario(nombre="Segundo Lugar")
    api.post(f"/events/{evento_id}/registrations", headers=cabeceras(segundo))
    api.delete(f"/registrations/{inscripcion_id}", headers=cabeceras(primero))
    codigo = api.get("/me/registrations", headers=cabeceras(segundo)).json()["items"][0]["ticket_codigo"]
    r = api.post(f"/events/{evento_id}/check-in", json={"codigo": codigo}, headers=cabeceras(org))
    assert r.status_code == 200 and r.json()["asistente_nombre"] == "Segundo Lugar"


def test_checkin_solo_para_el_organizador_dueno(api, crear_usuario, cabeceras):
    org, evento_id = _preparar(api, crear_usuario, cabeceras)
    est, _, codigo = _inscribir(api, cabeceras, evento_id, crear_usuario=crear_usuario)
    ajeno = crear_usuario(RolUsuario.organizador)
    assert api.post(f"/events/{evento_id}/check-in", json={"codigo": codigo}, headers=cabeceras(est)).status_code == 403
    assert api.post(f"/events/{evento_id}/check-in", json={"codigo": codigo}, headers=cabeceras(ajeno)).status_code == 403
    assert api.post("/events/999999/check-in", json={"codigo": codigo}, headers=cabeceras(org)).status_code == 404


def test_checkin_en_evento_cancelado(api, crear_usuario, cabeceras):
    org, evento_id = _preparar(api, crear_usuario, cabeceras)
    _, _, codigo = _inscribir(api, cabeceras, evento_id, crear_usuario=crear_usuario)
    api.patch(f"/events/{evento_id}/cancel", headers=cabeceras(org))
    r = api.post(f"/events/{evento_id}/check-in", json={"codigo": codigo}, headers=cabeceras(org))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "evento_cancelado"


def test_checkin_solo_el_dia_del_evento(api, crear_usuario, cabeceras, monkeypatch):
    org, evento_id = _preparar(api, crear_usuario, cabeceras)  # el evento es dentro de 7 días
    _, _, codigo = _inscribir(api, cabeceras, evento_id, crear_usuario=crear_usuario)
    monkeypatch.setattr(obtener_configuracion(), "checkin_solo_el_dia_del_evento", True)
    r = api.post(f"/events/{evento_id}/check-in", json={"codigo": codigo}, headers=cabeceras(org))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "fuera_de_fecha"


def test_servicio_de_tickets_caido_responde_503_sin_marcar_asistencia(api, crear_usuario, cabeceras, tickets_falso):
    org, evento_id = _preparar(api, crear_usuario, cabeceras)
    _, _, codigo = _inscribir(api, cabeceras, evento_id, crear_usuario=crear_usuario)
    tickets_falso.fallar = True
    assert api.post(f"/events/{evento_id}/check-in", json={"codigo": codigo}, headers=cabeceras(org)).status_code == 503
    tickets_falso.fallar = False
    assert api.post(f"/events/{evento_id}/check-in", json={"codigo": codigo}, headers=cabeceras(org)).status_code == 200


def test_checkin_simultaneo_del_mismo_codigo_solo_pasa_una_vez(api, crear_usuario, cabeceras, tickets_falso):
    org, evento_id = _preparar(api, crear_usuario, cabeceras)
    _, _, codigo = _inscribir(api, cabeceras, evento_id, crear_usuario=crear_usuario)
    barrera = threading.Barrier(8)

    def intentar(_):
        with SesionLocal() as sesion:
            organizador = sesion.get(Usuario, org.id)
            evento = sesion.get(Evento, evento_id)
            barrera.wait()
            try:
                registrar_check_in(sesion, evento, organizador, codigo, tickets_falso)
                sesion.commit()
                return "valido"
            except ErrorNegocio as error:
                sesion.rollback()
                return error.codigo

    with ThreadPoolExecutor(max_workers=8) as pool:
        resultados = list(pool.map(intentar, range(8)))
    assert resultados.count("valido") == 1 and resultados.count("ticket_ya_usado") == 7


def test_reporte_de_asistencia(api, crear_usuario, cabeceras):
    org, evento_id = _preparar(api, crear_usuario, cabeceras, cupos=4)
    codigos = [_inscribir(api, cabeceras, evento_id, f"Estudiante {i}", crear_usuario)[2] for i in range(4)]
    api.post(f"/events/{evento_id}/registrations", headers=cabeceras(crear_usuario()))  # en espera
    cancelada, inscripcion_id, _ = _inscribir(api, cabeceras, evento_id, crear_usuario=crear_usuario)  # 5.º: espera
    api.delete(f"/registrations/{inscripcion_id}", headers=cabeceras(cancelada))
    for codigo in codigos[:3]:
        api.post(f"/events/{evento_id}/check-in", json={"codigo": codigo}, headers=cabeceras(org))

    r = api.get(f"/events/{evento_id}/report", headers=cabeceras(org))
    assert r.status_code == 200
    reporte = r.json()
    assert reporte["inscritos"] == 4 and reporte["asistieron"] == 3 and reporte["ausentes"] == 1
    assert reporte["en_espera"] == 1 and reporte["cancelados"] == 1
    assert reporte["porcentaje_ocupacion_real"] == 75.0 and reporte["porcentaje_asistencia"] == 75.0
    assert len(reporte["ultimos_asistentes"]) == 3 and reporte["evento"]["id"] == evento_id


def test_reporte_vacio_y_permisos(api, crear_usuario, cabeceras):
    org, evento_id = _preparar(api, crear_usuario, cabeceras)
    vacio = api.get(f"/events/{evento_id}/report", headers=cabeceras(org)).json()
    assert vacio["inscritos"] == 0 and vacio["porcentaje_ocupacion_real"] == 0.0  # sin dividir entre cero
    assert api.get(f"/events/{evento_id}/report", headers=cabeceras(crear_usuario())).status_code == 403
    assert api.get(f"/events/{evento_id}/report", headers=cabeceras(crear_usuario(RolUsuario.organizador))).status_code == 403


def test_normalizar_codigo_coincide_con_el_servicio_ruby():
    assert normalizar_codigo(" cy-0o1i-lAbC ") == "CY00111ABC"
