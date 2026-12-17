# //APORTE: ANDRADE (pruebas de eventos)
from datetime import timedelta

from app.modelos import RolUsuario
from app.tiempo import a_local, ahora_utc
from tests.conftest import datos_evento


def _manana():
    return (a_local(ahora_utc()).date() + timedelta(days=1)).isoformat()


def test_organizador_crea_evento(api, crear_usuario, cabeceras):
    org = crear_usuario(RolUsuario.organizador, "Org Uno")
    r = api.post("/events", json=datos_evento(), headers=cabeceras(org))
    assert r.status_code == 201
    cuerpo = r.json()
    assert cuerpo["cupos_totales"] == 3 and cuerpo["cupos_disponibles"] == 3
    assert cuerpo["disponibilidad"] == "disponible" and cuerpo["organizador_nombre"] == "Org Uno"
    assert cuerpo["hora"] == "10:00:00"


def test_validaciones_al_crear(api, crear_usuario, cabeceras):
    h = cabeceras(crear_usuario(RolUsuario.organizador))
    for cupos in (0, -5, 5001):
        assert api.post("/events", json=datos_evento(cupos_totales=cupos), headers=h).status_code == 422
    ayer = (a_local(ahora_utc()).date() - timedelta(days=1)).isoformat()
    r = api.post("/events", json=datos_evento(fecha=ayer), headers=h)
    assert r.status_code == 422 and r.json()["error"]["codigo"] == "fecha_pasada"
    assert api.post("/events", json=datos_evento(nombre="ab"), headers=h).status_code == 422
    assert api.post("/events", json=datos_evento(categoria="otra"), headers=h).status_code == 422
    assert api.post("/events", json=datos_evento(organizador_id=99), headers=h).status_code == 422  # campo extra
    assert api.post("/events", json={}, headers=h).status_code == 422


def test_estudiante_no_puede_crear_ni_editar(api, crear_usuario, cabeceras):
    est = crear_usuario(RolUsuario.estudiante)
    assert api.post("/events", json=datos_evento(), headers=cabeceras(est)).status_code == 403


def test_catalogo_filtros_y_paginacion(api, crear_usuario, cabeceras):
    org = crear_usuario(RolUsuario.organizador)
    est = crear_usuario(RolUsuario.estudiante)
    h = cabeceras(org)
    api.post("/events", json=datos_evento(nombre="Hackatón IoT", categoria="tecnologia", fecha=_manana()), headers=h)
    api.post("/events", json=datos_evento(nombre="Feria cultural", categoria="cultura"), headers=h)
    api.post("/events", json=datos_evento(nombre="Torneo de fútbol", categoria="deportes"), headers=h)

    lista = api.get("/events", headers=cabeceras(est)).json()
    assert lista["total"] == 3 and lista["items"][0]["nombre"] == "Hackatón IoT"  # ordenado por fecha

    assert api.get("/events?categoria=cultura", headers=cabeceras(est)).json()["total"] == 1
    assert api.get("/events?q=iot", headers=cabeceras(est)).json()["total"] == 1
    assert api.get("/events?q=%25", headers=cabeceras(est)).json()["total"] == 0  # '%' no es comodín
    assert api.get(f"/events?fecha_hasta={_manana()}", headers=cabeceras(est)).json()["total"] == 1

    pagina = api.get("/events?tamano=2&pagina=2", headers=cabeceras(est)).json()
    assert pagina["total"] == 3 and len(pagina["items"]) == 1 and pagina["paginas"] == 2
    assert api.get("/events?tamano=500", headers=cabeceras(est)).status_code == 422
    assert api.get("/events?fecha_desde=2030-01-02&fecha_hasta=2030-01-01", headers=cabeceras(est)).status_code == 422


def test_catalogo_muestra_cupos_restantes_y_filtra_llenos(api, crear_usuario, cabeceras):
    org = crear_usuario(RolUsuario.organizador)
    e1, e2 = crear_usuario(), crear_usuario()
    evento = api.post("/events", json=datos_evento(cupos_totales=1), headers=cabeceras(org)).json()
    api.post("/events", json=datos_evento(nombre="Otro evento"), headers=cabeceras(org))
    api.post(f"/events/{evento['id']}/registrations", headers=cabeceras(e1))
    api.post(f"/events/{evento['id']}/registrations", headers=cabeceras(e2))  # queda en espera

    lleno = next(i for i in api.get("/events", headers=cabeceras(e1)).json()["items"] if i["id"] == evento["id"])
    assert lleno["cupos_disponibles"] == 0 and lleno["disponibilidad"] == "lleno" and lleno["en_espera"] == 1
    con_cupos = api.get("/events?solo_con_cupos=true", headers=cabeceras(e1)).json()
    assert [i["nombre"] for i in con_cupos["items"]] == ["Otro evento"]

    detalle = api.get(f"/events/{evento['id']}", headers=cabeceras(e2)).json()
    assert detalle["mi_inscripcion"]["estado"] == "en_espera" and detalle["mi_inscripcion"]["posicion_en_espera"] == 1


def test_organizador_lista_solo_sus_eventos(api, crear_usuario, cabeceras):
    a, b = crear_usuario(RolUsuario.organizador), crear_usuario(RolUsuario.organizador)
    api.post("/events", json=datos_evento(), headers=cabeceras(a))
    api.post("/events", json=datos_evento(), headers=cabeceras(b))
    assert api.get("/events?mios=true", headers=cabeceras(a)).json()["total"] == 1
    assert api.get("/events?mios=true", headers=cabeceras(crear_usuario())).status_code == 403


def test_editar_evento_propio_y_ajeno(api, crear_usuario, cabeceras):
    dueno, otro = crear_usuario(RolUsuario.organizador), crear_usuario(RolUsuario.organizador)
    evento = api.post("/events", json=datos_evento(), headers=cabeceras(dueno)).json()
    ok = api.put(f"/events/{evento['id']}", json=datos_evento(nombre="Nuevo nombre", cupos_totales=10), headers=cabeceras(dueno))
    assert ok.status_code == 200 and ok.json()["nombre"] == "Nuevo nombre" and ok.json()["cupos_totales"] == 10
    ajeno = api.put(f"/events/{evento['id']}", json=datos_evento(), headers=cabeceras(otro))
    assert ajeno.status_code == 403
    assert api.put("/events/999999", json=datos_evento(), headers=cabeceras(dueno)).status_code == 404
    assert api.put("/events/99999999999", json=datos_evento(), headers=cabeceras(dueno)).status_code == 422


def test_no_se_pueden_reducir_cupos_por_debajo_de_los_inscritos(api, crear_usuario, cabeceras):
    org = crear_usuario(RolUsuario.organizador)
    evento = api.post("/events", json=datos_evento(cupos_totales=3), headers=cabeceras(org)).json()
    for _ in range(2):
        api.post(f"/events/{evento['id']}/registrations", headers=cabeceras(crear_usuario()))
    r = api.put(f"/events/{evento['id']}", json=datos_evento(cupos_totales=1), headers=cabeceras(org))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "cupos_menores_a_inscritos"


def test_aumentar_cupos_promueve_a_la_lista_de_espera(api, crear_usuario, cabeceras):
    org = crear_usuario(RolUsuario.organizador)
    e1, e2, e3 = crear_usuario(), crear_usuario(), crear_usuario()
    evento = api.post("/events", json=datos_evento(cupos_totales=1), headers=cabeceras(org)).json()
    for e in (e1, e2, e3):
        api.post(f"/events/{evento['id']}/registrations", headers=cabeceras(e))
    api.put(f"/events/{evento['id']}", json=datos_evento(cupos_totales=2), headers=cabeceras(org))
    estados = [api.get(f"/events/{evento['id']}", headers=cabeceras(e)).json()["mi_inscripcion"] for e in (e1, e2, e3)]
    assert [x["estado"] for x in estados] == ["inscrito", "inscrito", "en_espera"]
    assert estados[2]["posicion_en_espera"] == 1


def test_cancelar_evento_marca_afectados_y_anula_tickets(api, crear_usuario, cabeceras):
    org = crear_usuario(RolUsuario.organizador)
    e1, e2 = crear_usuario(), crear_usuario()
    evento = api.post("/events", json=datos_evento(cupos_totales=1), headers=cabeceras(org)).json()
    api.post(f"/events/{evento['id']}/registrations", headers=cabeceras(e1))
    api.post(f"/events/{evento['id']}/registrations", headers=cabeceras(e2))

    r = api.patch(f"/events/{evento['id']}/cancel", headers=cabeceras(org))
    assert r.status_code == 200
    assert r.json()["inscripciones_afectadas"] == 2 and r.json()["evento"]["disponibilidad"] == "cancelado"

    mias = api.get("/me/registrations", headers=cabeceras(e1)).json()["items"][0]
    assert mias["afectada_por_cancelacion"] is True and mias["puede_cancelar"] is False
    assert api.patch(f"/events/{evento['id']}/cancel", headers=cabeceras(org)).status_code == 409
    assert api.post(f"/events/{evento['id']}/registrations", headers=cabeceras(crear_usuario())).status_code == 409
    assert api.put(f"/events/{evento['id']}", json=datos_evento(), headers=cabeceras(org)).status_code == 409
    assert api.get("/events", headers=cabeceras(e1)).json()["total"] == 0  # ya no sale en el catálogo


def test_solo_el_dueno_cancela(api, crear_usuario, cabeceras):
    dueno, otro = crear_usuario(RolUsuario.organizador), crear_usuario(RolUsuario.organizador)
    evento = api.post("/events", json=datos_evento(), headers=cabeceras(dueno)).json()
    assert api.patch(f"/events/{evento['id']}/cancel", headers=cabeceras(otro)).status_code == 403


def test_catalogo_es_publico_pero_mis_eventos_requieren_sesion(api, crear_usuario, cabeceras):
    org = crear_usuario(RolUsuario.organizador)
    api.post("/events", json=datos_evento(), headers=cabeceras(org))
    # Sin sesión se puede explorar el catálogo y ver el detalle (pantalla de inicio de la aplicación).
    lista = api.get("/events")
    assert lista.status_code == 200 and lista.json()["total"] == 1
    assert lista.json()["items"][0]["mi_inscripcion"] is None
    assert api.get("/events/1").status_code == 200
    # Pero "mis eventos" exige sesión, y un token inválido sigue siendo 401 (no se ignora).
    assert api.get("/events?mios=true").status_code == 401
    assert api.get("/events", headers={"Authorization": "Bearer token-falso"}).status_code == 401
    # Y las escrituras siguen protegidas.
    assert api.post("/events", json=datos_evento()).status_code == 401
