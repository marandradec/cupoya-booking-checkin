# //APORTE: BURGOS (pruebas de inscripciones, lista de espera y concurrencia)
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import func, select

from app.base_datos import SesionLocal
from app.modelos import EstadoInscripcion, EstadoTicket, Inscripcion, RolUsuario, Ticket, Usuario
from app.servicios.inscripciones import inscribir_estudiante
from tests.conftest import datos_evento


def _evento(api, org_headers, cupos=2):
    return api.post("/events", json=datos_evento(cupos_totales=cupos), headers=org_headers).json()["id"]


def test_inscripcion_con_cupo_emite_ticket(api, crear_usuario, cabeceras):
    org = cabeceras(crear_usuario(RolUsuario.organizador))
    evento_id = _evento(api, org)
    r = api.post(f"/events/{evento_id}/registrations", headers=cabeceras(crear_usuario()))
    assert r.status_code == 201
    cuerpo = r.json()
    assert cuerpo["estado"] == "inscrito" and cuerpo["posicion_en_espera"] is None
    assert cuerpo["ticket_codigo"].startswith("CY-")


def test_evento_lleno_deja_en_lista_de_espera_con_posicion(api, crear_usuario, cabeceras):
    org = cabeceras(crear_usuario(RolUsuario.organizador))
    evento_id = _evento(api, org, cupos=1)
    api.post(f"/events/{evento_id}/registrations", headers=cabeceras(crear_usuario()))
    r2 = api.post(f"/events/{evento_id}/registrations", headers=cabeceras(crear_usuario())).json()
    r3 = api.post(f"/events/{evento_id}/registrations", headers=cabeceras(crear_usuario())).json()
    assert (r2["estado"], r2["posicion_en_espera"], r2["ticket_codigo"]) == ("en_espera", 1, None)
    assert (r3["estado"], r3["posicion_en_espera"]) == ("en_espera", 2)
    assert "lista de espera" in r3["mensaje"]


def test_no_se_puede_inscribir_dos_veces_ni_un_organizador(api, crear_usuario, cabeceras):
    org = crear_usuario(RolUsuario.organizador)
    evento_id = _evento(api, cabeceras(org))
    est = cabeceras(crear_usuario())
    assert api.post(f"/events/{evento_id}/registrations", headers=est).status_code == 201
    repetido = api.post(f"/events/{evento_id}/registrations", headers=est)
    assert repetido.status_code == 409 and repetido.json()["error"]["codigo"] == "ya_inscrito"
    assert api.post(f"/events/{evento_id}/registrations", headers=cabeceras(org)).status_code == 403
    assert api.post("/events/999999/registrations", headers=est).status_code == 404


def test_no_se_inscribe_a_eventos_que_ya_empezaron(api, crear_usuario, cabeceras, crear_evento_directo):
    from datetime import timedelta
    from app.tiempo import ahora_utc

    org = crear_usuario(RolUsuario.organizador)
    pasado = crear_evento_directo(org, inicia_en=ahora_utc() - timedelta(hours=1))
    r = api.post(f"/events/{pasado.id}/registrations", headers=cabeceras(crear_usuario()))
    assert r.status_code == 409 and r.json()["error"]["codigo"] == "evento_ya_inicio"


def test_cancelar_promueve_al_primero_de_la_cola_y_reasigna_ticket(api, crear_usuario, cabeceras, db):
    org = cabeceras(crear_usuario(RolUsuario.organizador))
    evento_id = _evento(api, org, cupos=1)
    a, b, c = crear_usuario(), crear_usuario(), crear_usuario()
    ra = api.post(f"/events/{evento_id}/registrations", headers=cabeceras(a)).json()
    api.post(f"/events/{evento_id}/registrations", headers=cabeceras(b))
    api.post(f"/events/{evento_id}/registrations", headers=cabeceras(c))

    r = api.delete(f"/registrations/{ra['inscripcion_id']}", headers=cabeceras(a))
    assert r.status_code == 200
    assert r.json()["estado"] == "cancelado" and r.json()["cupo_reasignado"] is True
    assert "nombre" not in r.text.lower() or "Usuario" not in r.text  # no revela quién fue promovido

    mis_b = api.get("/me/registrations", headers=cabeceras(b)).json()["items"][0]
    mis_c = api.get("/me/registrations", headers=cabeceras(c)).json()["items"][0]
    assert mis_b["estado"] == "inscrito" and mis_b["ticket_codigo"].startswith("CY-")  # B era el primero
    assert mis_c["estado"] == "en_espera" and mis_c["posicion_en_espera"] == 1  # C avanzó de 2 a 1

    tickets = db.scalars(select(Ticket).order_by(Ticket.id)).all()
    assert [t.estado for t in tickets] == [EstadoTicket.anulado, EstadoTicket.activo]  # el de A se invalidó


def test_cancelar_sin_cola_libera_el_cupo(api, crear_usuario, cabeceras):
    org = cabeceras(crear_usuario(RolUsuario.organizador))
    evento_id = _evento(api, org, cupos=1)
    est = crear_usuario()
    r = api.post(f"/events/{evento_id}/registrations", headers=cabeceras(est)).json()
    resultado = api.delete(f"/registrations/{r['inscripcion_id']}", headers=cabeceras(est)).json()
    assert resultado["cupo_reasignado"] is False
    assert api.get(f"/events/{evento_id}", headers=cabeceras(est)).json()["cupos_disponibles"] == 1
    # puede volver a inscribirse después de cancelar
    assert api.post(f"/events/{evento_id}/registrations", headers=cabeceras(est)).status_code == 201


def test_cancelar_estando_en_espera_no_toca_los_cupos(api, crear_usuario, cabeceras):
    org = cabeceras(crear_usuario(RolUsuario.organizador))
    evento_id = _evento(api, org, cupos=1)
    a, b, c = crear_usuario(), crear_usuario(), crear_usuario()
    api.post(f"/events/{evento_id}/registrations", headers=cabeceras(a))
    rb = api.post(f"/events/{evento_id}/registrations", headers=cabeceras(b)).json()
    api.post(f"/events/{evento_id}/registrations", headers=cabeceras(c))
    assert api.delete(f"/registrations/{rb['inscripcion_id']}", headers=cabeceras(b)).json()["cupo_reasignado"] is False
    assert api.get("/me/registrations", headers=cabeceras(c)).json()["items"][0]["posicion_en_espera"] == 1


def test_cancelar_reserva_ajena_o_repetida(api, crear_usuario, cabeceras):
    org = cabeceras(crear_usuario(RolUsuario.organizador))
    evento_id = _evento(api, org)
    duena, intruso = crear_usuario(), crear_usuario()
    r = api.post(f"/events/{evento_id}/registrations", headers=cabeceras(duena)).json()
    assert api.delete(f"/registrations/{r['inscripcion_id']}", headers=cabeceras(intruso)).status_code == 404
    assert api.delete("/registrations/987654", headers=cabeceras(intruso)).status_code == 404
    assert api.delete(f"/registrations/{r['inscripcion_id']}", headers=cabeceras(duena)).status_code == 200
    repetida = api.delete(f"/registrations/{r['inscripcion_id']}", headers=cabeceras(duena))
    assert repetida.status_code == 409 and repetida.json()["error"]["codigo"] == "ya_cancelada"


def test_mis_inscripciones_estados_filtro_y_aislamiento(api, crear_usuario, cabeceras):
    org = cabeceras(crear_usuario(RolUsuario.organizador))
    ev1, ev2 = _evento(api, org, cupos=1), _evento(api, org, cupos=1)
    yo, otro = crear_usuario(), crear_usuario()
    api.post(f"/events/{ev1}/registrations", headers=cabeceras(otro))
    api.post(f"/events/{ev1}/registrations", headers=cabeceras(yo))  # en espera
    api.post(f"/events/{ev2}/registrations", headers=cabeceras(yo))  # inscrito

    todas = api.get("/me/registrations", headers=cabeceras(yo)).json()
    assert todas["total"] == 2
    por_estado = {i["estado"]: i for i in todas["items"]}
    assert por_estado["en_espera"]["posicion_en_espera"] == 1 and por_estado["en_espera"]["ticket_codigo"] is None
    assert por_estado["inscrito"]["ticket_codigo"].startswith("CY-") and por_estado["inscrito"]["puede_cancelar"]
    assert por_estado["inscrito"]["evento"]["nombre"]
    assert api.get("/me/registrations?estado=en_espera", headers=cabeceras(yo)).json()["total"] == 1
    assert api.get("/me/registrations?estado=raro", headers=cabeceras(yo)).status_code == 422
    assert api.get("/me/registrations", headers=cabeceras(crear_usuario(RolUsuario.organizador))).status_code == 403


def test_si_falla_el_servicio_de_tickets_no_queda_nada_a_medias(api, crear_usuario, cabeceras, tickets_falso, db):
    org = cabeceras(crear_usuario(RolUsuario.organizador))
    evento_id = _evento(api, org)
    est = crear_usuario()
    tickets_falso.fallar = True
    r = api.post(f"/events/{evento_id}/registrations", headers=cabeceras(est))
    assert r.status_code == 503 and r.json()["error"]["codigo"] == "servicio_tickets_no_disponible"
    assert db.scalar(select(func.count()).select_from(Inscripcion)) == 0  # se revirtió todo
    tickets_falso.fallar = False
    assert api.post(f"/events/{evento_id}/registrations", headers=cabeceras(est)).status_code == 201


def test_concurrencia_nunca_se_supera_el_aforo(crear_usuario, crear_evento_directo, tickets_falso):
    """30 estudiantes se inscriben a la vez a un evento de 5 cupos (hilos reales contra PostgreSQL)."""
    organizador = crear_usuario(RolUsuario.organizador)
    evento = crear_evento_directo(organizador, cupos=5)
    estudiantes_ids = [crear_usuario().id for _ in range(30)]

    def inscribir(estudiante_id: int) -> str:
        with SesionLocal() as sesion:
            estudiante = sesion.get(Usuario, estudiante_id)
            resultado = inscribir_estudiante(sesion, evento.id, estudiante, tickets_falso)
            sesion.commit()
            return resultado.inscripcion.estado.value

    with ThreadPoolExecutor(max_workers=30) as pool:
        estados = list(pool.map(inscribir, estudiantes_ids))

    assert estados.count("inscrito") == 5 and estados.count("en_espera") == 25
    with SesionLocal() as sesion:
        en_espera = sesion.scalars(
            select(Inscripcion).where(Inscripcion.estado == EstadoInscripcion.en_espera).order_by(Inscripcion.id)
        ).all()
        assert len(en_espera) == 25
        assert sesion.scalar(select(func.count()).select_from(Ticket)) == 5  # un ticket por inscrito, ninguno de más


def test_concurrencia_cancelaciones_promueven_sin_duplicar(api, crear_usuario, cabeceras, crear_evento_directo, tickets_falso, db):
    """Cancelaciones simultáneas: el aforo se mantiene exacto y cada promovido recibe un solo ticket."""
    from app.servicios.inscripciones import cancelar_inscripcion

    organizador = crear_usuario(RolUsuario.organizador)
    evento = crear_evento_directo(organizador, cupos=4)
    ids = [crear_usuario().id for _ in range(12)]
    for estudiante_id in ids:
        with SesionLocal() as sesion:
            inscribir_estudiante(sesion, evento.id, sesion.get(Usuario, estudiante_id), tickets_falso)
            sesion.commit()
    # Los 4 primeros (inscritos) cancelan al mismo tiempo.
    with SesionLocal() as sesion:
        a_cancelar = sesion.scalars(
            select(Inscripcion).where(Inscripcion.estado == EstadoInscripcion.inscrito)
        ).all()
        pares = [(i.id, i.estudiante_id) for i in a_cancelar]

    def cancelar(par):
        with SesionLocal() as sesion:
            cancelar_inscripcion(sesion, par[0], sesion.get(Usuario, par[1]), tickets_falso)
            sesion.commit()

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(cancelar, pares))

    with SesionLocal() as sesion:
        inscritos = sesion.scalar(select(func.count()).where(Inscripcion.estado == EstadoInscripcion.inscrito))
        en_espera = sesion.scalar(select(func.count()).where(Inscripcion.estado == EstadoInscripcion.en_espera))
        activos = sesion.scalar(select(func.count()).select_from(Ticket).where(Ticket.estado == EstadoTicket.activo))
    assert (inscritos, en_espera, activos) == (4, 4, 4)
