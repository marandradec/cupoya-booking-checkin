# CupoYa · Avance 1 (Backend) y Avance 2 (Frontend)

Plataforma de reserva de cupos, lista de espera y control de asistencia para eventos de ESPOL.

| Componente | Tecnología | Carpeta | Puerto |
|---|---|---|---|
| API Core | Python 3.12 · FastAPI · SQLAlchemy · PostgreSQL | `api/` | 8000 |
| Servicio de tickets (HMAC) | Ruby · Sinatra | `tickets-service/` | 4567 |
| Frontend web | React 18 · TypeScript · Vite · Tailwind CSS | `frontend/` | 5173 |

Cada archivo lleva su marca `# //APORTE: ANDRADE`, `# //APORTE: BURGOS`, `# //APORTE: MORA` o `# //COMÚN (transversal)`.

## Quién hizo qué

| Integrante | Requerimientos (backend) | Archivos principales |
|---|---|---|
| **Andrade** | `POST /events` · `PUT /events/{id}` · `PATCH /events/{id}/cancel` · `GET /events` (y `GET /events/{id}`) | `api/app/routers/eventos.py`, `api/app/servicios/eventos.py`, `api/tests/test_eventos.py` |
| **Burgos** | `POST /events/{id}/registrations` · `DELETE /registrations/{id}` · `GET /me/registrations` | `api/app/routers/inscripciones.py`, `api/app/servicios/inscripciones.py`, `api/tests/test_inscripciones.py` |
| **Mora** | Sinatra: `POST /tickets`, `POST /tickets/validate` · FastAPI: guardado/anulación de tickets, `POST /events/{id}/check-in`, `GET /events/{id}/report` | `tickets-service/*`, `api/app/routers/asistencia.py`, `api/app/servicios/tickets.py`, `api/app/servicios/clientes_tickets.py`, `api/tests/test_asistencia.py` |
| Transversal | Login/JWT, modelos, configuración, errores, limitador | `api/app/{seguridad,modelos,configuracion,errores,limitador,tiempo,main}.py`, `api/app/routers/auth.py` |

## Avance 2 · Frontend

El frontend está en `frontend/` y para este avance trabaja con datos de ejemplo (modo `mock`), sin conectarse todavía a la API. La conexión con el backend se hará en el avance final.

| Integrante | Requerimientos (frontend) | Archivos principales |
|---|---|---|
| **Andrade** | Crear evento · Editar o cancelar evento · Consultar eventos y disponibilidad (catálogo, filtros y detalle) | `frontend/src/pages/andrade/EventFormPage.tsx`, `EventsCatalogPage.tsx`, `EventDetailPage.tsx` |
| **Burgos** | Inscribirse o unirse a lista de espera · Cancelar reserva con confirmación · Ver mis inscripciones | `frontend/src/pages/burgos/MyRegistrationsPage.tsx` y la lógica de inscripción en `frontend/src/App.tsx` |
| **Mora** | Ticket con QR y descarga · Check-in del organizador · Reporte de asistencia con tabla y gráfico de barras | `frontend/src/pages/mora/TicketViewPage.tsx`, `CheckInPage.tsx`, `AttendanceReportPage.tsx` |
| Transversal | Barra de navegación, ventana de inicio de sesión, tipos, datos de ejemplo y utilidades de validación | `frontend/src/components/`, `frontend/src/types/`, `frontend/src/data/`, `frontend/src/utils/` |

### Cómo ejecutar el frontend

Requiere Node.js 18 o superior.

```bash
cd frontend
cp .env.example .env     # Windows (PowerShell) usa  copy .env.example .env
npm install
npm run dev              # abre http://localhost:5173
```

Para comprobar que compila sin errores de tipos:

```bash
npm run build
```

### Cómo recorrer la demo

- Arriba a la derecha está el interruptor **Modo demostración** (Estudiante / Organizador) que cambia el menú.
- **Estudiante** ve Eventos, Mis inscripciones y el ticket con QR. Puede inscribirse, unirse a la lista de espera y cancelar su reserva.
- **Organizador** ve Crear evento, Check-in y Reportes. Desde el catálogo puede editar o cancelar eventos.
- En Check-in, los botones de demostración muestran los tres resultados (válido, ya usado e inválido).

## Herramientas externas que debes instalar / vincular

1. **Python 3.12+**, **Ruby 3.2+** con **Bundler**, **PostgreSQL 16** (instalador local o Docker) y **Git**.
2. **GitHub**: crea el repositorio, activa *Secret scanning* y *Push protection* (Settings → Code security) para que GitHub bloquee cualquier clave que se intente subir.
3. **Postman** (o el navegador en `http://127.0.0.1:8000/docs`, Swagger) para las capturas.
4. Opcional: **DBeaver** o **pgAdmin** para capturar las tablas, y **gitleaks** para revisar el repositorio antes de cada push.

## Puesta en marcha

### 1. Base de datos (una sola vez)
Desde `psql` como administrador (elige tú la contraseña; no la escribas en ningún archivo del repositorio):
```sql
CREATE ROLE cupoya_app LOGIN PASSWORD '<contraseña-que-elijas>';
CREATE DATABASE cupoya OWNER cupoya_app;
CREATE DATABASE cupoya_test OWNER cupoya_app;   -- solo para las pruebas
```

### 2. Secretos (nunca se suben a GitHub)
```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"          # → CLAVE_SECRETA_JWT
ruby -rsecurerandom -e 'puts SecureRandom.hex(32)'                    # → TOKEN_SERVICIO_TICKETS (el MISMO en api/ y tickets-service/)
ruby -rsecurerandom -e 'puts SecureRandom.hex(32)'                    # → SECRETO_HMAC_TICKETS
```
```bash
cp api/.env.example api/.env                       # y completa los valores
cp tickets-service/.env.example tickets-service/.env
```
`.env` está en `.gitignore`. Comprueba con `git status` que **no** aparezca antes de hacer commit.

### 3. Servicio de tickets (Ruby)
```bash
cd tickets-service
bundle install
bundle exec rackup -o 127.0.0.1 -p 4567
```

### 4. API Core (Python)
```bash
cd api
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
python -m scripts.crear_tablas
python -m scripts.crear_organizador --correo organizador@ejemplo.com --nombre "Tu Nombre"   # pide la contraseña por teclado
python -m scripts.cargar_datos_prueba                   # opcional: datos ficticios; imprime las contraseñas una sola vez
uvicorn app.main:aplicacion --host 127.0.0.1 --port 8000
```
Documentación interactiva: `http://127.0.0.1:8000/docs` (botón **Authorize** con correo y contraseña).

### 5. Pruebas automatizadas
```bash
cd tickets-service && bundle exec rspec                                   # 22 pruebas (RSpec)
cd ../api
export URL_BASE_DATOS_PRUEBAS="postgresql+psycopg://cupoya_app:<clave>@localhost:5432/cupoya_test"
pytest                                                                    # 44 pruebas (+3 de integración opcionales)
```
Las pruebas **borran** los datos de la base indicada, por eso se niegan a correr si su nombre no contiene `test` o `prueba`.
Para la prueba de integración con Sinatra real, define además `PRUEBA_INTEGRACION_URL_TICKETS` y `PRUEBA_INTEGRACION_TOKEN_TICKETS`.

> Nota de despliegue: el check-in solo se permite el **día del evento**. En `api/.env.example` está en `false` para que puedas probar y tomar capturas hoy; en la demo final ponlo en `true`.

## Seguridad aplicada

- **Cero secretos en el código**: todo sale de variables de entorno; la app **no arranca** si falta un secreto, es corto (< 32 caracteres) o sigue siendo el valor de ejemplo. `.gitignore` excluye `.env`.
- **Contraseñas** con Argon2id; mismo mensaje y tiempo de respuesta para correo inexistente o contraseña errónea.
- **JWT** con algoritmo fijo (HS256), expiración, y rol/estado leídos de la base en cada petición (no del token).
- **Autorización por rol y por dueño**: solo estudiantes se inscriben; solo el organizador dueño edita, cancela, valida y ve reportes; las reservas ajenas devuelven 404 (sin IDOR).
- **Sin escalada de privilegios**: el registro público solo crea estudiantes (los organizadores se crean por script) y los esquemas rechazan campos extra (`extra="forbid"`).
- **Validación estricta** de todas las entradas (largos, rangos, enumeraciones, fechas futuras, ids acotados) y consultas parametrizadas (SQLAlchemy); la búsqueda escapa `%` y `_`.
- **Ticket firmado**: HMAC-SHA256 ligado al evento, comparación en tiempo constante, alfabeto sin caracteres ambiguos; Sinatra exige token de servicio y escucha solo en `127.0.0.1`.
- **Check-in atómico**: un `UPDATE ... WHERE estado='activo'` garantiza que un código solo se use una vez, incluso con validaciones simultáneas.
- **Límite de peticiones** (login, registro, inscripción, check-in), tamaño máximo de cuerpo, CORS restringido al frontend, cabeceras de seguridad, errores sin detalles internos y 422 que nunca devuelve el valor enviado (p. ej. contraseñas).
- **Swagger** se desactiva con `ENTORNO=produccion`.

## Decisiones de diseño (útiles para el informe)

- **Sin sobreinscripción**: `SELECT ... FOR UPDATE` sobre la fila del evento serializa inscripciones, cancelaciones y cambios de cupo; hay pruebas con 30 hilos reales contra PostgreSQL. Además, un índice único parcial impide dos reservas activas del mismo estudiante.
- **Lista de espera FIFO**: la posición sale del orden de llegada; al liberarse un cupo (cancelación **o** aumento de cupos) se promueve automáticamente y se emite el ticket del promovido, mientras el ticket de la reserva cancelada se anula.
- **Consistencia con Sinatra**: el ticket se solicita dentro de la transacción; si Sinatra falla, se revierte todo y se responde 503 (nadie queda inscrito sin ticket). Costo: el bloqueo del evento dura lo que dure la llamada HTTP (timeout 3 s).
- **Errores con formato único** `{"error": {"codigo", "mensaje", ...}}` en español, y respuestas pensadas para la interfaz: `disponibilidad` (disponible/lleno/cancelado), `posicion_en_espera`, `puede_cancelar`, `mi_inscripcion` en el detalle, mensajes listos para mostrar y paginación en los listados.
- Las rutas conservan los nombres en inglés de la propuesta; los campos JSON están en español.
- Limitaciones conocidas: el limitador es en memoria (con varios procesos se movería a Redis, mejora opcional) y las tablas se crean con `create_all` (para cambios de esquema futuros convendría Alembic).

## Guía de capturas (cada integrante, con Postman o Swagger)

- **Andrade**: crear evento (201), crear con cupos 0 (422), listado con filtros y cupos restantes, editar (200), cancelar (200 con `inscripciones_afectadas`).
- **Burgos**: inscribirse con cupo (201 + ticket), inscribirse a evento lleno (201 en espera, posición), cancelar y ver la promoción, `GET /me/registrations`.
- **Mora**: `POST /tickets` y `POST /tickets/validate` en Sinatra, check-in válido (200), mismo código otra vez (409 ya usado), código falso (400), reporte, y `bundle exec rspec` / `pytest` en la consola.
