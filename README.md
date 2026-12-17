# CupoYa · Avance final (Backend + Frontend conectados)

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

## Frontend (conectado a la API)

El frontend (`frontend/`) consume la API Core real. **Ya no existe el modo mock ni el modo demostración**: al abrir la aplicación no hay ninguna sesión iniciada y se ve el catálogo público; el rol (estudiante u organizador) lo decide el servidor al iniciar sesión. El token JWT vive solo en memoria (recargar la página cierra la sesión).

| Integrante | Requerimientos (frontend) | Archivos principales |
|---|---|---|
| **Andrade** | Crear/editar/cancelar evento · Catálogo con filtros, paginación y vista de calendario · Detalle | `pages/andrade/*` |
| **Burgos** | Inscribirse / lista de espera · Cancelar reserva (promoción automática) · Mis inscripciones | `pages/burgos/MyRegistrationsPage.tsx` y la lógica en `App.tsx` |
| **Mora** | Ticket con QR y descarga PNG · Check-in del organizador · Reporte de asistencia | `pages/mora/*` |
| Transversal | Cliente HTTP, tipos, navegación, inicio de sesión / registro | `src/api/`, `src/components/`, `src/types/`, `src/utils/` |

### Cómo ejecutar todo (3 terminales)
```bash
# 1) Tickets (Ruby)          cd tickets-service && bundle exec rackup -o 127.0.0.1 -p 4567
# 2) API Core (Python)       cd api && uvicorn app.main:aplicacion --host 127.0.0.1 --port 8000
# 3) Frontend (Node 18+)     cd frontend && cp .env.example .env && npm install && npm run dev   # http://localhost:5173
```
El puerto 5173 es fijo (`strictPort`) porque la API solo permite CORS desde `ORIGENES_CORS` (`http://localhost:5173`).

### Cómo recorrer la aplicación
- **Sin sesión**: catálogo (lista o calendario), filtros, detalle. Al pulsar *Inscribirme* o *Mis inscripciones* aparece la ventana de inicio de sesión y la acción continúa al ingresar.
- **Estudiante**: *Crear cuenta* (registro público) → inscribirse / unirse a lista de espera → *Mis inscripciones* (se actualiza solo cada 20 s y avisa si fuiste promovido) → *Ver ticket* (QR + PNG) → cancelar reserva.
- **Organizador** (se crea con `scripts.crear_organizador`): *Mis eventos* (editar/cancelar), *Crear evento*, *Check-in* (código escrito, pegado desde el QR o con lector USB) y *Reportes*.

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
pytest                                                                    # 45 pruebas (+3 de integración opcionales)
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
- `GET /events` y `GET /events/{id}` son **públicos** (token opcional); un token inválido sigue dando 401 y `?mios=true` exige ser organizador.
- Las rutas conservan los nombres en inglés de la propuesta; los campos JSON están en español.
- Limitaciones conocidas: el limitador es en memoria (con varios procesos se movería a Redis, mejora opcional) y las tablas se crean con `create_all` (para cambios de esquema futuros convendría Alembic).

## Guía de capturas (cada integrante, con Postman o Swagger)

- **Andrade**: crear evento (201), crear con cupos 0 (422), listado con filtros y cupos restantes, editar (200), cancelar (200 con `inscripciones_afectadas`).
- **Burgos**: inscribirse con cupo (201 + ticket), inscribirse a evento lleno (201 en espera, posición), cancelar y ver la promoción, `GET /me/registrations`.
- **Mora**: `POST /tickets` y `POST /tickets/validate` en Sinatra, check-in válido (200), mismo código otra vez (409 ya usado), código falso (400), reporte, y `bundle exec rspec` / `pytest` en la consola.
