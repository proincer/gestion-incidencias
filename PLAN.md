# Plan de desarrollo: Gestión de Incidencias Informáticas

## 1. Descripción de la aplicación

Aplicación web para registrar, consultar, actualizar y resolver incidencias informáticas dentro de una organización. Permite gestionar cuatro entidades relacionadas: **usuarios**, **equipos**, **incidencias** y **comentarios**.

La solución se compone de un servidor Node.js con Express que expone una API REST en formato JSON, persiste los datos en SQLite con integridad referencial activa y sirve una interfaz web estática construida sin frameworks.

### Limitación conocida: ausencia de autenticación (sin login)

La aplicación **no incluye inicio de sesión, sesiones ni control de permisos**, por quedar fuera del alcance definido:

- Cualquier persona con acceso a la aplicación puede crear, editar y eliminar cualquier usuario, equipo, incidencia o comentario.
- En la interfaz web, tanto el **usuario que reporta** una incidencia como el **autor** de un comentario se seleccionan manualmente desde un listado, por lo que no existe verificación real de identidad ni trazabilidad fiable de autoría.
- Este diseño está pensado exclusivamente para uso académico, pruebas locales o entornos controlados sin exposición pública.

---

## 2. Funcionalidades

### CRUD de las cuatro entidades

- **Usuarios:** crear, listar, consultar detalle, actualizar parcialmente (`PATCH`) y eliminar.
- **Equipos:** crear, listar, consultar detalle, actualizar parcialmente (`PATCH`) y eliminar. Permite asignar o desasignar un usuario opcional.
- **Incidencias:** crear, listar, consultar detalle, actualizar parcialmente (`PATCH`) y eliminar. Permite:
  - Asociar un equipo afectado opcional.
  - Indicar el usuario que reporta (obligatorio).
  - Asignar o desasignar un usuario responsable (`asignado_a_id`, opcional).
  - Gestionar automáticamente la `fecha_resolucion` desde el servidor según el estado.
- **Comentarios:** listar y crear comentarios dentro de una incidencia, consultar detalle, editar texto (`PATCH`) y eliminar.

### Filtros de incidencias

- En `GET /api/incidencias` se permiten filtros **únicamente** por:
  - `estado` (`abierta`, `en_proceso`, `resuelta`)
  - `prioridad` (`baja`, `media`, `alta`)
- Los dos filtros son opcionales y **combinables entre sí** (por ejemplo: `?estado=abierta&prioridad=alta`).
- Si alguno recibe un valor no permitido, la API responde `400 Bad Request` con el formato de error único.
- Si se envía un parámetro de filtro desconocido, vacío (o solo con espacios) o repetido, la API responde `400 Bad Request` (`VALIDACION`) con el formato de error único.

### Reglas de negocio transversales

- Toda incidencia **nace siempre en estado `abierta`**.
- Al editar una incidencia se permiten **transiciones libres** entre `abierta`, `en_proceso` y `resuelta`.
- El servidor gestiona `fecha_resolucion`:
  - Nace en `NULL`.
  - Se rellena con la fecha/hora actual (ISO-8601 UTC) cuando el estado pasa a `resuelta`.
  - Se mantiene sin cambios si la incidencia ya estaba `resuelta` y sigue `resuelta`.
  - Vuelve a `NULL` cuando se reabre (pasa de `resuelta` a `abierta` o `en_proceso`).
- El cliente **no puede enviar** `fecha_creacion`, `fecha_resolucion` ni `fecha` (de comentarios); si se incluyen en la petición, se rechazan con `400`.
- En `PATCH /api/incidencias/:id`, `usuario_id` (quien reporta) es inmutable: enviarlo se rechaza con `400 VALIDACION`.
- Un usuario puede reportar una incidencia sobre un equipo asignado a otro usuario o sin asignar.
- No se implementa `fecha_actualizacion`.

---

## 3. Tecnologías y justificación

| Capa | Tecnología | Justificación |
| --- | --- | --- |
| Entorno | Node.js (ES Modules, `"type": "module"`) | Estándar moderno de JavaScript, sintaxis `import`/`export` coherente entre backend, scripts y pruebas. |
| Backend / API | Express | Minimalista, maduro y adecuado para construir una API REST JSON y servir archivos estáticos desde el mismo puerto sin dependencias innecesarias. |
| Base de datos | SQLite con `better-sqlite3` | Sin servidor externo, ideal para desarrollo local, entregas reproducibles y pruebas aisladas en memoria (`:memory:`). Su API síncrona simplifica transacciones y control de errores con Express. |
| Frontend | **HTML, CSS y JavaScript (sin frameworks)** | Decisión explícita del proyecto: **no se utiliza ningún framework en el frontend** (ni React, Vue, Angular, Svelte ni librerías de componentes JS). Reduce complejidad de compilación (sin bundler), mantiene la entrega ligera y facilita el aprendizaje directo del DOM, `fetch` y accesibilidad. |
| Pruebas | `node:test` y `supertest` | `node:test` es nativo de Node.js (sin runner externo) y `supertest` permite probar la instancia de Express sin abrir puertos fijos ni depender de red. |

---

## 4. Arquitectura y estructura de carpetas

La aplicación sigue una arquitectura en capas sencilla dentro de un único proyecto Node.js:

- **Presentación (frontend estático):** HTML, CSS y módulos ES de JavaScript servidos por Express desde `public/` en el mismo origen y puerto que la API (evita problemas de CORS).
- **HTTP / API (Express):** `createApp(db)` en `src/app.js` configura middlewares (`express.json({ strict: false })`, estáticos, rutas `/api`, manejo de 404 y errores). Está desacoplada de `src/server.js`, que abre la BD según `DB_PATH` y llama a `app.listen(PORT)`.
- **Validación y reglas de negocio:** valida entradas, normaliza campos (`email`, `numero_serie`), impide campos gestionados por el servidor y aplica reglas como `estado` inicial y `fecha_resolucion`.
- **Persistencia (SQLite):** capa de acceso a datos con consultas parametrizadas usando `better-sqlite3` y `PRAGMA foreign_keys = ON` activado al abrir cada conexión.

```text
gestion-incidencias/
├── .agents/
│   └── skills/
│       ├── endpoints-rest/
│       │   └── SKILL.md           # Skill de convenciones para endpoints REST
│       └── interfaces-crud/
│           └── SKILL.md           # Skill de convenciones para interfaces CRUD sin framework
├── data/                          # Archivo SQLite en desarrollo (ignorado en git)
│   └── .gitkeep
├── docs/
│   └── evidencias/                # Capturas y resultados reales de pruebas
├── public/                        # Frontend estático servido por Express (sin frameworks)
│   ├── index.html
│   ├── css/
│   │   └── styles.css
│   └── js/
│       ├── api.js                 # Cliente fetch centralizado y manejo del formato de error único
│       ├── dom.js                 # Utilidades seguras de DOM (evitar XSS) y mensajes de estado
│       ├── app.js                 # Navegación entre secciones e inicialización
│       ├── usuarios.js            # Vista y CRUD de usuarios
│       ├── equipos.js             # Vista y CRUD de equipos
│       ├── incidencias.js         # Vista, filtros y CRUD de incidencias
│       └── comentarios.js         # Gestión de comentarios dentro del detalle de incidencia
├── src/
│   ├── app.js                     # Fábrica createApp(db) sin listen()
│   ├── server.js                  # Punto de entrada: carga DB_PATH, PORT, inicializa BD y listen()
│   ├── config/
│   │   └── env.js                 # Configuración de PORT y DB_PATH
│   ├── db/
│   │   ├── connection.js          # Apertura de SQLite con PRAGMA foreign_keys = ON
│   │   ├── schema.sql             # Definición de tablas, restricciones e índices
│   │   ├── init.js                # Aplicación del esquema sobre una conexión dada
│   │   └── seed.js                # Script OBLIGATORIO de datos iniciales (separado de tests)
│   ├── errors/
│   │   └── apiError.js            # Clase de error y mapeo a formato JSON único
│   ├── middlewares/
│   │   ├── errorHandler.js        # Middleware global de errores y 404 de /api/*
│   │   └── validateId.js          # Validación de parámetros :id (entero positivo)
│   ├── routes/
│   │   ├── usuarios.routes.js
│   │   ├── equipos.routes.js
│   │   ├── incidencias.routes.js  # Incluye /api/incidencias/:id/comentarios
│   │   └── comentarios.routes.js  # Rutas planas /api/comentarios/:id
│   └── validators/
│       ├── usuarios.validator.js
│       ├── equipos.validator.js
│       ├── incidencias.validator.js
│       └── comentarios.validator.js
├── tests/
│   ├── helpers/
│   │   └── testDb.js              # Crea BD :memory: con esquema aplicado por suite
│   ├── usuarios.test.js
│   ├── equipos.test.js
│   ├── incidencias.test.js
│   └── comentarios.test.js
├── .gitignore
├── package.json                   # "type": "module", scripts: start, dev, seed, test
├── PLAN.md
└── README.md                      # Documentación de uso y puesta en marcha
```

### Variables de entorno y scripts previstos

- `PORT`: puerto del servidor HTTP (por defecto `3000`).
- `DB_PATH`: ruta al archivo SQLite (por defecto `./data/incidencias.db`). Acepta `:memory:` para pruebas o ejecuciones efímeras.
- Scripts en `package.json`:
  - `npm start`: arranca `src/server.js`.
  - `npm run dev`: arranca `src/server.js` en modo observación (`node --watch`).
  - `npm run seed`: ejecuta `src/db/seed.js` (idempotente, sobre `DB_PATH`, completamente separado de `tests/`).
  - `npm test`: ejecuta `node --test`.

---

## 5. Modelo de datos

### Convenciones generales

- Nombres de tablas y columnas en español y `snake_case`.
- Claves primarias enteras autoincrementales (`INTEGER PRIMARY KEY AUTOINCREMENT`).
- Claves foráneas obligatorias en cada conexión: `PRAGMA foreign_keys = ON;`.
- Fechas almacenadas como `TEXT` en formato **ISO-8601 UTC** (`YYYY-MM-DDTHH:mm:ss.sssZ`), generadas siempre por el servidor mediante `new Date().toISOString()`.
- No existe columna `fecha_actualizacion`.
- Normalización previa al guardar:
  - `usuarios.email`: `trim()` y minúsculas; además `UNIQUE COLLATE NOCASE` en BD.
  - `equipos.numero_serie`: `trim()` y mayúsculas; además `UNIQUE COLLATE NOCASE` en BD.
  - Resto de campos de texto obligatorios: `trim()` y longitud mínima de 1 carácter.

### Diagrama de relaciones

```mermaid
erDiagram
    USUARIOS ||--o{ EQUIPOS : "tiene asignados (SET NULL)"
    USUARIOS ||--o{ INCIDENCIAS : "reporta (RESTRICT)"
    USUARIOS ||--o{ INCIDENCIAS : "tiene asignadas (SET NULL)"
    USUARIOS ||--o{ COMENTARIOS : "escribe (RESTRICT)"
    EQUIPOS ||--o{ INCIDENCIAS : "afecta a (RESTRICT)"
    INCIDENCIAS ||--o{ COMENTARIOS : "contiene (CASCADE)"

    USUARIOS {
        integer id PK
        text nombre
        text email UK
        text departamento
    }
    EQUIPOS {
        integer id PK
        text nombre
        text tipo
        text numero_serie UK
        integer usuario_id FK "NULL"
    }
    INCIDENCIAS {
        integer id PK
        text titulo
        text descripcion
        text prioridad
        text estado
        text fecha_creacion
        text fecha_resolucion "NULL"
        integer usuario_id FK
        integer asignado_a_id FK "NULL"
        integer equipo_id FK "NULL"
    }
    COMENTARIOS {
        integer id PK
        text texto
        text fecha
        integer incidencia_id FK
        integer usuario_id FK
    }
```

### Detalle de tablas

#### `usuarios`

| Campo | Tipo SQLite | Restricciones | Notas |
| --- | --- | --- | --- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Identificador único. |
| `nombre` | `TEXT` | `NOT NULL`, no vacío tras `trim` | Nombre completo. |
| `email` | `TEXT` | `NOT NULL UNIQUE COLLATE NOCASE` | Formato de correo válido; se guarda en minúsculas. |
| `departamento` | `TEXT` | `NOT NULL`, no vacío tras `trim` | Texto libre. |

#### `equipos`

| Campo | Tipo SQLite | Restricciones | Notas |
| --- | --- | --- | --- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Identificador único. |
| `nombre` | `TEXT` | `NOT NULL`, no vacío tras `trim` | Ej.: `Portátil Desarrollo 01`. |
| `tipo` | `TEXT` | `NOT NULL`, no vacío tras `trim` | Texto libre (ej.: `Portátil`, `Monitor`, `Impresora`). |
| `numero_serie` | `TEXT` | `NOT NULL UNIQUE COLLATE NOCASE` | Se guarda en mayúsculas. |
| `usuario_id` | `INTEGER` | `NULL`, `FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL` | Usuario asignado al equipo (opcional). |

#### `incidencias`

| Campo | Tipo SQLite | Restricciones | Notas |
| --- | --- | --- | --- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Identificador único. |
| `titulo` | `TEXT` | `NOT NULL`, no vacío tras `trim` | Resumen breve del problema. |
| `descripcion` | `TEXT` | `NOT NULL`, no vacío tras `trim` | Detalle de la incidencia. |
| `prioridad` | `TEXT` | `NOT NULL CHECK (prioridad IN ('baja', 'media', 'alta'))` | Obligatorio al crear. |
| `estado` | `TEXT` | `NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'en_proceso', 'resuelta'))` | Siempre nace `abierta`; transiciones libres al editar. |
| `fecha_creacion` | `TEXT` | `NOT NULL` | ISO-8601 UTC generada por el servidor. |
| `fecha_resolucion` | `TEXT` | `NULL` | Gestionada solo por el servidor (ver reglas). |
| `usuario_id` | `INTEGER` | `NOT NULL`, `FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE RESTRICT` | Usuario que reporta la incidencia. |
| `asignado_a_id` | `INTEGER` | `NULL`, `FOREIGN KEY (asignado_a_id) REFERENCES usuarios(id) ON DELETE SET NULL` | Usuario responsable asignado (opcional). |
| `equipo_id` | `INTEGER` | `NULL`, `FOREIGN KEY (equipo_id) REFERENCES equipos(id) ON DELETE RESTRICT` | Equipo afectado (opcional). |

#### `comentarios`

| Campo | Tipo SQLite | Restricciones | Notas |
| --- | --- | --- | --- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Identificador único. |
| `texto` | `TEXT` | `NOT NULL`, no vacío tras `trim` | Contenido del comentario. |
| `fecha` | `TEXT` | `NOT NULL` | ISO-8601 UTC generada por el servidor. |
| `incidencia_id` | `INTEGER` | `NOT NULL`, `FOREIGN KEY (incidencia_id) REFERENCES incidencias(id) ON DELETE CASCADE` | Incidencia a la que pertenece. |
| `usuario_id` | `INTEGER` | `NOT NULL`, `FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE RESTRICT` | Usuario autor del comentario. |

### Índices recomendados

- `idx_equipos_usuario_id` sobre `equipos(usuario_id)`.
- `idx_incidencias_estado_prioridad` sobre `incidencias(estado, prioridad)`.
- `idx_incidencias_usuario_id` sobre `incidencias(usuario_id)`.
- `idx_incidencias_asignado_a_id` sobre `incidencias(asignado_a_id)`.
- `idx_incidencias_equipo_id` sobre `incidencias(equipo_id)`.
- `idx_comentarios_incidencia_id` sobre `comentarios(incidencia_id)`.
- `idx_comentarios_usuario_id` sobre `comentarios(usuario_id)`.

### Qué ocurre al borrar registros relacionados

| Acción | Relación afectada | Política SQLite | Resultado |
| --- | --- | --- | --- |
| Borrar un **usuario** | `equipos.usuario_id` | `ON DELETE SET NULL` | Si el borrado procede, los equipos quedan sin usuario asignado (`NULL`). |
| Borrar un **usuario** | `incidencias.asignado_a_id` | `ON DELETE SET NULL` | Si el borrado procede, las incidencias que tenía asignadas quedan sin asignar (`NULL`). |
| Borrar un **usuario** | `incidencias.usuario_id` | `ON DELETE RESTRICT` | Si ha reportado incidencias, se bloquea con `409 Conflict` y **ningún** cambio parcial se aplica (SQLite revierte la sentencia de forma atómica). |
| Borrar un **usuario** | `comentarios.usuario_id` | `ON DELETE RESTRICT` | Si tiene comentarios, se bloquea con `409 Conflict` y **ningún** cambio parcial se aplica. |
| Borrar un **equipo** | `incidencias.equipo_id` | `ON DELETE RESTRICT` | Si existen incidencias asociadas al equipo, se bloquea con `409 Conflict`. |
| Borrar una **incidencia** | `comentarios.incidencia_id` | `ON DELETE CASCADE` | Se elimina la incidencia y todos sus comentarios automáticamente. |
| Borrar un **comentario** | Ninguna | — | Se elimina directamente. |

### Datos iniciales obligatorios (`src/db/seed.js`)

El script `seed.js` es **obligatorio**, independiente de los tests e idempotente (ejecutarlo varias veces no duplica datos ni falla). Debe poblar un conjunto representativo:

- Usuarios de distintos departamentos (al menos uno sin incidencias ni comentarios para probar `DELETE` correcto y `SET NULL` en equipos/asignaciones).
- Equipos de varios tipos, algunos asignados y otros sin asignar.
- Incidencias en los tres estados (`abierta`, `en_proceso`, `resuelta`) y las tres prioridades (`baja`, `media`, `alta`), combinando casos con equipo y sin equipo, con `asignado_a_id` y sin asignar, y con `fecha_resolucion` poblada en las resueltas.
- Comentarios asociados a varias incidencias.

---

## 6. Lista de endpoints

Todas las rutas de la API devuelven JSON y usan el prefijo `/api`. Las actualizaciones se realizan siempre con `PATCH`.

### Formato de error único

Cualquier error `4xx` o `5xx` en `/api/*` (incluyendo JSON malformado y rutas inexistentes) devuelve exactamente esta estructura:

```json
{
  "error": {
    "codigo": "CODIGO_ERROR",
    "mensaje": "Descripción legible del error",
    "detalles": null
  }
}
```

Códigos de error estandarizados:

| HTTP | `codigo` | Cuándo se devuelve |
| --- | --- | --- |
| `400` | `VALIDACION` | Campos obligatorios ausentes, tipos incorrectos, valores fuera de catálogo, `:id` inválido, IDs del cuerpo que no sean números enteros positivos (no se admite texto como `"1"`), filtros inválidos (incluidos parámetros desconocidos, vacíos o repetidos), `PATCH` vacío, cuerpo ausente, cuerpo que no es un objeto JSON plano (incluidos arrays, primitivos JSON y `null`), campos desconocidos (incluido `id`), clave foránea referenciada inexistente en el cuerpo o intento de enviar campos gestionados por el servidor o inmutables (`fecha_creacion`, `fecha_resolucion`, `fecha`, `estado` en `POST /api/incidencias`, `incidencia_id` en `POST /api/incidencias/:id/comentarios`, `usuario_id` en `PATCH /api/incidencias/:id`, o `incidencia_id`/`usuario_id`/`fecha` en `PATCH /api/comentarios/:id`). En estos errores, `detalles` es siempre una lista de objetos `{ "campo", "mensaje" }` con **todos** los fallos detectados, no solo el primero. |
| `400` | `JSON_INVALIDO` | Únicamente cuando el cuerpo de la petición contiene JSON realmente malformado (error de sintaxis JSON). |
| `404` | `NO_ENCONTRADO` | Recurso inexistente o ruta `/api/*` no encontrada. |
| `409` | `CONFLICTO` | Violación de `UNIQUE` (`email`, `numero_serie`) o de `ON DELETE RESTRICT` al borrar usuario/equipo con dependencias. |
| `500` | `ERROR_INTERNO` | Error no controlado del servidor (sin exponer stack traces al cliente). |

> **Notas:**
> - Cualquier clave foránea enviada en el cuerpo que no exista devuelve siempre `400` (`VALIDACION`); un recurso principal `:id` inexistente en la ruta devuelve `404` (`NO_ENCONTRADO`).
> - En `PATCH`, el orden de comprobación en todas las entidades es: 1) formato del `:id` (`400 VALIDACION`), 2) existencia del recurso (`404 NO_ENCONTRADO`) y 3) validación del cuerpo y de las claves foráneas juntos (`400 VALIDACION` con **todos** los fallos en `detalles`).
> - En `POST /api/incidencias/:id/comentarios`, el orden de comprobación es: 1) formato del `:id` (`400 VALIDACION`), 2) existencia de la incidencia (`404 NO_ENCONTRADO`) y 3) validación del cuerpo y de la clave foránea `usuario_id` juntos (`400 VALIDACION` con **todos** los fallos en `detalles`). `incidencia_id` se toma siempre de la ruta: enviarlo en el cuerpo devuelve `400 VALIDACION` explicando que se toma de la ruta.
> - Se puede comentar una incidencia en cualquier estado (`abierta`, `en_proceso`, `resuelta`), sin alterar su `estado` ni su `fecha_resolucion`.
> - `express.json({ strict: false })` permite que los primitivos JSON (`"texto"`, `123`, `true`, `false`) y `null` lleguen al validador y respondan `400 VALIDACION`, reservando `JSON_INVALIDO` solo para JSON sintácticamente inválido. Los validadores deben soportar un `body` igual a `null`.

### Usuarios

| Método | Ruta | Descripción | Códigos de estado |
| --- | --- | --- | --- |
| `GET` | `/api/usuarios` | Lista todos los usuarios. | `200`, `500` |
| `GET` | `/api/usuarios/:id` | Obtiene un usuario por su `id`. | `200`, `400`, `404`, `500` |
| `POST` | `/api/usuarios` | Crea un usuario (`nombre`, `email`, `departamento`). | `201`, `400`, `409`, `500` |
| `PATCH` | `/api/usuarios/:id` | Actualiza parcialmente un usuario. | `200`, `400`, `404`, `409`, `500` |
| `DELETE` | `/api/usuarios/:id` | Elimina un usuario (desasigna equipos/`asignado_a_id`; bloquea si reportó incidencias o escribió comentarios). | `204`, `400`, `404`, `409`, `500` |

### Equipos

| Método | Ruta | Descripción | Códigos de estado |
| --- | --- | --- | --- |
| `GET` | `/api/equipos` | Lista todos los equipos. | `200`, `500` |
| `GET` | `/api/equipos/:id` | Obtiene un equipo por su `id`. | `200`, `400`, `404`, `500` |
| `POST` | `/api/equipos` | Crea un equipo (`nombre`, `tipo`, `numero_serie`, `usuario_id` opcional). | `201`, `400`, `409`, `500` |
| `PATCH` | `/api/equipos/:id` | Actualiza parcialmente un equipo (permite asignar o desasignar `usuario_id: null`). | `200`, `400`, `404`, `409`, `500` |
| `DELETE` | `/api/equipos/:id` | Elimina un equipo (bloquea si tiene incidencias asociadas). | `204`, `400`, `404`, `409`, `500` |

### Incidencias

| Método | Ruta | Descripción | Códigos de estado |
| --- | --- | --- | --- |
| `GET` | `/api/incidencias` | Lista incidencias. Admite `?estado=...` y `?prioridad=...`, combinables. Un parámetro desconocido, vacío o repetido devuelve `400 VALIDACION`. | `200`, `400`, `500` |
| `GET` | `/api/incidencias/:id` | Obtiene una incidencia por su `id`. | `200`, `400`, `404`, `500` |
| `POST` | `/api/incidencias` | Crea una incidencia (`titulo`, `descripcion`, `prioridad`, `usuario_id`, `equipo_id` opcional, `asignado_a_id` opcional). Nace siempre `abierta` con `fecha_creacion` del servidor y `fecha_resolucion: null`. | `201`, `400`, `500` |
| `PATCH` | `/api/incidencias/:id` | Actualiza parcialmente una incidencia (`usuario_id` es inmutable: enviarlo devuelve `400 VALIDACION`). Transiciones libres de `estado`; actualiza o limpia `fecha_resolucion` automáticamente en el servidor. | `200`, `400`, `404`, `500` |
| `DELETE` | `/api/incidencias/:id` | Elimina una incidencia y, en cascada, sus comentarios. | `204`, `400`, `404`, `500` |

### Comentarios (rutas combinadas)

| Método | Ruta | Descripción | Códigos de estado |
| --- | --- | --- | --- |
| `GET` | `/api/incidencias/:id/comentarios` | Lista los comentarios de una incidencia (ordenados por `fecha` ascendente y, si coincide, por `id` ascendente). | `200`, `400`, `404`, `500` |
| `POST` | `/api/incidencias/:id/comentarios` | Crea un comentario en la incidencia (`texto`, `usuario_id`) en cualquier estado (también `resuelta`, sin modificar su `estado` ni `fecha_resolucion`). `incidencia_id` se toma siempre de la ruta (enviarlo en el cuerpo devuelve `400 VALIDACION` explicando que se toma de la ruta). La `fecha` la genera el servidor. | `201`, `400`, `404`, `500` |
| `GET` | `/api/comentarios/:id` | Obtiene un comentario por su `id`. | `200`, `400`, `404`, `500` |
| `PATCH` | `/api/comentarios/:id` | Edita el `texto` de un comentario existente (`incidencia_id`, `usuario_id` y `fecha` son inmutables y el mensaje de error lo explica). | `200`, `400`, `404`, `500` |
| `DELETE` | `/api/comentarios/:id` | Elimina un comentario. | `204`, `400`, `404`, `500` |

---

## 7. Decisiones de diseño

| Decisión | Motivo |
| --- | --- |
| **SQLite + `better-sqlite3` con `PRAGMA foreign_keys = ON`** | Evita desplegar un motor de BD externo, simplifica la ejecución local y las pruebas en memoria, y garantiza integridad referencial real (en SQLite las claves foráneas vienen desactivadas por defecto en cada conexión). |
| **Políticas `ON DELETE` diferenciadas** | `SET NULL` en `equipos.usuario_id` e `incidencias.asignado_a_id` permite dar de baja a un usuario sin perder equipos ni incidencias. `RESTRICT` (`409`) en `incidencias.usuario_id`, `comentarios.usuario_id` e `incidencias.equipo_id` protege el historial frente a borrados accidentales. `CASCADE` en `comentarios.incidencia_id` evita comentarios huérfanos sin sentido. |
| **`equipo_id` opcional en `incidencias`** | Permite registrar incidencias generales (red, Wi-Fi, correo, licencias, accesos) que no pertenecen a un equipo físico concreto. |
| **`asignado_a_id` opcional en `incidencias`** | Permite identificar quién atiende la incidencia (especialmente útil en `en_proceso` y `resuelta`) sin exigir asignación desde el momento de crearla. |
| **`fecha_resolucion` gestionada por el servidor y sin `fecha_actualizacion`** | Garantiza consistencia y evita manipulaciones del cliente en la fecha de cierre (se rellena al resolver y se limpia al reabrir). Se omite `fecha_actualizacion` para mantener el modelo acotado a lo necesario. |
| **Toda incidencia nace `abierta` con transiciones libres** | Asegura un ciclo inicial coherente al crear, mientras que las transiciones libres al editar cubren reaperturas y correcciones rápidas sin añadir una máquina de estados rígida. |
| **Unicidad `COLLATE NOCASE` y normalización (`email` en minúsculas, `numero_serie` en mayúsculas)** | En SQLite `UNIQUE` distingue mayúsculas por defecto; normalizar y usar `COLLATE NOCASE` evita duplicados equivalentes como `ana@x.com` y `Ana@x.com`. |
| **Fechas ISO-8601 UTC generadas por el servidor** | Formato estándar e inequívoco compatible con JavaScript, ordenación lexicográfica correcta en SQLite y sin depender del reloj del cliente. |
| **Actualizaciones con `PATCH` en las cuatro entidades** | Refleja mejor las ediciones parciales (por ejemplo, cambiar solo el `estado` de una incidencia o el `texto` de un comentario) sin obligar al cliente a reenviar todo el recurso. |
| **Rutas combinadas para `comentarios`** | Listar y crear bajo `/api/incidencias/:id/comentarios` expresa la pertenencia obligatoria a una incidencia; leer, editar y borrar por `/api/comentarios/:id` simplifica las rutas cuando ya se conoce el identificador del comentario. |
| **`incidencia_id` en `POST /api/incidencias/:id/comentarios` tomado siempre de la ruta** | Evita ambigüedades o incoherencias entre la URL y el cuerpo; enviarlo en el cuerpo devuelve `400 VALIDACION` con un mensaje que explica que se toma de la ruta. |
| **Orden de comprobación en `POST /api/incidencias/:id/comentarios`** | Mantiene coherencia con `PATCH`: 1) formato del `:id` (`400 VALIDACION`), 2) existencia de la incidencia (`404 NO_ENCONTRADO`) y 3) cuerpo y clave foránea `usuario_id` juntos (`400 VALIDACION`). |
| **Comentarios permitidos en cualquier estado de la incidencia** | Permite añadir notas o aclaraciones también en incidencias `resuelta` sin modificar su `estado` ni su `fecha_resolucion`. |
| **Ordenación de comentarios por `fecha ASC, id ASC`** | Garantiza un orden cronológico determinista aunque dos comentarios coincidan exactamente en la misma marca de tiempo ISO-8601 UTC. |
| **Filtros acotados a `estado` y `prioridad`, combinables** | Cubre exactamente el alcance funcional pedido sin añadir complejidad innecesaria ni parámetros ambiguos. |
| **Parámetros de filtro desconocidos, vacíos o repetidos → `400 VALIDACION`** | Evita ignorar silenciosamente errores de escritura o consultas ambiguas (como `?estado=abierta&estado=resuelta` o `?orden=asc`) en `GET /api/incidencias`. |
| **`usuario_id` inmutable en `PATCH /api/incidencias/:id`** | Quien reportó originalmente una incidencia no debe poder alterarse tras la creación; enviarlo en `PATCH` devuelve `400 VALIDACION`. |
| **Formato de error único `{ "error": { "codigo", "mensaje", "detalles" } }`** | Simplifica el cliente HTTP en el frontend y hace predecibles las aserciones en las pruebas automatizadas. |
| **Campos desconocidos en el cuerpo (incluido `id`) → `400 VALIDACION`** | Evita ignorar silenciosamente errores de escritura o intentos de fijar claves primarias y mantiene estricto el contrato de la API. |
| **`detalles` como lista de `{ "campo", "mensaje" }` con todos los fallos** | Permite mostrar todos los errores de validación de una sola vez en el cliente y facilita aserciones completas en las pruebas. |
| **IDs del cuerpo solo como números enteros positivos** | Impide conversiones implícitas ambiguas: valores en texto como `"1"`, `0`, negativos, decimales o booleanos se rechazan con `400 VALIDACION`. |
| **Primitivos JSON y `null` como cuerpo → `400 VALIDACION` (`strict: false`)** | Con `express.json({ strict: false })` los primitivos y `null` llegan al validador (que debe soportar `body === null`) y devuelven `400 VALIDACION`, dejando `JSON_INVALIDO` exclusivamente para JSON malformado. |
| **ES Modules (`"type": "module"`)** | Estándar moderno del ecosistema Node.js y alineado con los módulos nativos del navegador en el frontend. |
| **Frontend sin framework servido por Express desde el mismo puerto** | Evita herramientas de build y problemas de CORS, reduce el tamaño del proyecto y mantiene una arquitectura fácil de mantener y auditar. |
| **`createApp(db)` separado de `listen()` y `DB_PATH` configurable** | Permite inyectar una base de datos `:memory:` nueva por cada suite de pruebas con `supertest`, garantizando aislamiento total y rapidez sin tocar la BD de desarrollo. |
| **Script `seed` obligatorio y separado de los tests** | Permite arrancar la aplicación con datos realistas para demos y pruebas manuales, evitando que las pruebas automatizadas dependan de datos globales compartidos. |
| **Ausencia de login documentada como limitación** | Respeta el alcance acordado manteniendo visible el impacto real (sin autenticación, permisos ni auditoría de autoría fiable). |
| **Creación de dos Skills antes de programar** | Fija desde el principio patrones consistentes para backend (endpoints REST) y frontend (interfaces CRUD sin framework), reduciendo retrabajo y divergencias entre entidades. |

---

## 8. Fases de desarrollo

Cada fase es pequeña, entregable y verificable antes de pasar a la siguiente.

### Fase 1 — Creación de Skills (antes de programar)
- **Objetivo:** documentar los estándares del proyecto antes de escribir código de la aplicación.
- **Entregables:**
  - `.agents/skills/endpoints-rest/SKILL.md`: convenciones de rutas REST, ES Modules, validación, códigos HTTP, formato de error único, consultas parametrizadas con `better-sqlite3`, manejo de `ON DELETE` y tests con `node:test` + `supertest`.
  - `.agents/skills/interfaces-crud/SKILL.md`: convenciones de HTML/CSS/JS sin framework, cliente `fetch` centralizado, prevención de XSS (`textContent`), estados vacío/carga, confirmación antes de eliminar, mensajes de éxito y error, validación de formularios, accesibilidad básica y reutilización de componentes.
- **Verificación:** revisión manual de que ambos archivos existen y cubren todas las decisiones de este `PLAN.md`.

### Fase 2 — Estructura base, esquema SQLite y script `seed`
- **Objetivo:** preparar el proyecto Node.js en ESM, la capa de BD y los datos iniciales obligatorios.
- **Entregables:** `package.json` (`"type": "module"`, dependencias `express`, `better-sqlite3`, `supertest`), `.gitignore`, `README.md` (esqueleto inicial), `docs/evidencias/`, `src/config/env.js`, `src/db/connection.js` (`foreign_keys = ON`), `src/db/schema.sql`, `src/db/init.js` y `src/db/seed.js` (idempotente y separado de tests).
- **Verificación:** ejecutar `npm run seed` dos veces consecutivas sin errores ni duplicados y comprobar las tablas, restricciones y recuentos en el archivo SQLite generado.

### Fase 3 — Base de la API Express y manejo de errores
- **Objetivo:** montar `createApp(db)` desacoplado de `listen()` y el contrato único de errores.
- **Entregables:** `src/app.js`, `src/server.js`, `src/errors/apiError.js`, `src/middlewares/errorHandler.js` y `src/middlewares/validateId.js`.
- **Verificación:** arrancar el servidor, comprobar que una ruta `/api/*` inexistente devuelve `404` y un JSON malformado devuelve `400`, ambos con el formato `{ "error": { "codigo", "mensaje", "detalles" } }`.

### Fase 4 — Endpoints y pruebas de `usuarios` y `equipos`
- **Objetivo:** completar el CRUD de las dos entidades base con sus reglas de integridad.
- **Entregables:** validadores y rutas de `usuarios` y `equipos`, `tests/helpers/testDb.js`, `tests/usuarios.test.js`, `tests/equipos.test.js` (con `:memory:`, BD nueva por suite) y registro de la salida real de `npm test` en `docs/evidencias/` (incluidos los fallos detectados y su corrección, si los hay).
- **Verificación:** `npm test` en verde cubriendo CRUD completo, `UNIQUE COLLATE NOCASE`, `PATCH` parcial, `:id` inválido y `SET NULL` en `equipos.usuario_id` al borrar un usuario sin incidencias ni comentarios.

### Fase 5 — Endpoints y pruebas de `incidencias`
- **Objetivo:** completar el CRUD de incidencias, filtros combinables, `asignado_a_id` y gestión de `fecha_resolucion`.
- **Entregables:** validador y rutas de `incidencias`, `tests/incidencias.test.js` y registro de la salida real de `npm test` en `docs/evidencias/` (incluidos los fallos detectados y su corrección, si los hay).
- **Verificación:** `npm test` en verde comprobando creación siempre `abierta`, rechazo de campos de servidor, transiciones libres, llenado/limpieza/conservación de `fecha_resolucion`, filtros combinados por `estado` y `prioridad`, `RESTRICT` (`409`) al borrar equipo con incidencias o usuario que reportó, y `SET NULL` en `asignado_a_id`.

### Fase 6 — Endpoints y pruebas de `comentarios`
- **Objetivo:** completar el CRUD de comentarios con rutas combinadas y borrado en cascada.
- **Entregables:** validador y rutas de `comentarios` (y subrutas en `incidencias.routes.js`), `tests/comentarios.test.js` y registro de la salida real de `npm test` en `docs/evidencias/` (incluidos los fallos detectados y su corrección, si los hay).
- **Verificación:** `npm test` en verde comprobando las cinco rutas de comentarios, inmutabilidad de `incidencia_id`/`usuario_id`/`fecha`, `CASCADE` al borrar incidencia y `RESTRICT` (`409`) al borrar usuario autor.

### Fase 7 — Base del frontend estático (sin framework)
- **Objetivo:** construir la estructura visual y utilidades comunes servidas desde Express.
- **Entregables:** `public/index.html`, `public/css/styles.css`, `public/js/api.js`, `public/js/dom.js` y `public/js/app.js`.
- **Verificación:** acceder al servidor en `http://localhost:3000`, comprobar que Express sirve HTML/CSS/JS sin errores de consola ni CORS y que la navegación entre secciones funciona.

### Fase 8 — Interfaces CRUD en el frontend
- **Objetivo:** implementar las vistas funcionales de las cuatro entidades conectadas a la API.
- **Entregables:** `public/js/usuarios.js`, `public/js/equipos.js`, `public/js/incidencias.js` (con filtros combinables, selector de `asignado_a_id`, cambio de estado y visualización de `fecha_resolucion`) y `public/js/comentarios.js`.
- **Verificación:** probar manualmente creación, edición, filtrado y borrado en las cuatro entidades, incluyendo la visualización clara de errores `400` y `409` devueltos por la API.

### Fase 9 — Verificación integral y cierre
- **Objetivo:** confirmar cumplimiento completo de requisitos y dejar el repositorio limpio.
- **Entregables:** ejecución completa de `npm test` y `npm run seed`, salida real de `npm test` en `docs/evidencias/` (incluidos los fallos detectados y su corrección, si los hay), capturas finales en `docs/evidencias/`, `README.md` completado y recorrido manual de todos los criterios de aceptación.
- **Verificación:** todos los criterios de la sección 9 marcados como cumplidos y sin archivos temporales residuales en el repositorio.

---

## 9. Criterios de aceptación comprobables

### Base de datos y `seed`
- [ ] `PRAGMA foreign_keys` devuelve `1` en la conexión de producción/desarrollo y en la conexión de cada suite de pruebas.
- [ ] Existen las tablas `usuarios`, `equipos`, `incidencias` y `comentarios` con las columnas, `CHECK`, `UNIQUE COLLATE NOCASE` y claves foráneas definidas (sin `fecha_actualizacion`).
- [ ] `DB_PATH` permite apuntar a otra ruta SQLite o a `:memory:` sin modificar el código.
- [ ] `npm run seed` existe, es obligatorio en el flujo de desarrollo, no lo importan los tests y ejecutarlo dos veces seguidas no duplica registros ni lanza errores.

### API REST y reglas de negocio
- [ ] `usuarios`, `equipos`, `incidencias` y `comentarios` disponen de CRUD completo usando `PATCH` para actualizaciones.
- [ ] `POST /api/usuarios` rechaza correos duplicados aunque varíen en mayúsculas/minúsculas con `409`.
- [ ] `POST /api/equipos` rechaza `numero_serie` duplicado aunque varíe en mayúsculas/minúsculas con `409` y acepta `usuario_id` omitido o `null`.
- [ ] `POST /api/incidencias` crea siempre la incidencia con `estado: "abierta"`, `fecha_creacion` en ISO-8601 UTC y `fecha_resolucion: null`, aceptando `equipo_id` y `asignado_a_id` opcionales.
- [ ] Enviar `fecha_creacion`, `fecha_resolucion`, `fecha` (en comentarios) o `estado` (en `POST /api/incidencias`) devuelve `400` con el formato de error único.
- [ ] `PATCH /api/incidencias/:id` rellena `fecha_resolucion` al pasar a `resuelta`, la mantiene si ya estaba `resuelta` y sigue `resuelta`, y la vuelve a `null` al pasar de `resuelta` a `abierta` o `en_proceso`.
- [ ] `PATCH /api/incidencias/:id` rechaza `usuario_id` (inmutable) con `400 VALIDACION`.
- [ ] `GET /api/incidencias` filtra correctamente por `estado`, por `prioridad` y por ambos a la vez, y devuelve `400 VALIDACION` ante valores inválidos o parámetros desconocidos, vacíos o repetidos.
- [ ] Los comentarios usan rutas anidadas para `GET`/`POST` por incidencia y rutas planas `/api/comentarios/:id` para `GET`/`PATCH`/`DELETE`.
- [ ] `GET /api/incidencias/:id/comentarios` devuelve solo los comentarios de esa incidencia ordenados por `fecha` ascendente y desempate por `id` ascendente (`[]` si no tiene), o `404` de recurso si la incidencia no existe.
- [ ] `POST /api/incidencias/:id/comentarios` valida primero `:id` (`400`), luego existencia de la incidencia (`404`) y por último cuerpo y `usuario_id` juntos (`400`), toma `incidencia_id` de la ruta (enviarlo en el cuerpo da `400 VALIDACION` explicándolo) y permite comentar incidencias en cualquier estado (incluida `resuelta`, sin alterar su `estado` ni su `fecha_resolucion`).
- [ ] `PATCH /api/comentarios/:id` mantiene `fecha` intacta al editar `texto` y rechaza `incidencia_id`, `usuario_id` y `fecha` como inmutables (`400 VALIDACION`) con un mensaje explicativo.
- [ ] Borrar un **usuario** desasigna sus equipos y sus incidencias en `asignado_a_id`, pero devuelve `409` (sin cambios parciales) si reportó alguna incidencia o escribió algún comentario.
- [ ] Borrar un **equipo** con incidencias asociadas devuelve `409`; borrar uno sin incidencias devuelve `204`.
- [ ] Borrar una **incidencia** devuelve `204` y elimina también sus comentarios (comprobado mediante `GET /api/comentarios/:id` → `404`).
- [ ] Todo error `4xx`/`5xx` en `/api/*` (incluyendo JSON malformado, `:id` inválido y ruta desconocida) cumple exactamente el formato `{ "error": { "codigo", "mensaje", "detalles" } }`.

### Pruebas automatizadas
- [ ] `src/app.js` exporta `createApp(db)` sin llamar a `listen()`.
- [ ] Cada archivo de test en `tests/` utiliza `node:test` + `supertest` contra una base de datos `:memory:` nueva e independiente.
- [ ] `npm test` finaliza con código `0` y todos los tests en verde, sin crear ni modificar archivos en `data/`.

### Frontend sin framework y despliegue local
- [ ] No existe ningún framework frontend ni paso de compilación/bundler en `package.json`.
- [ ] Express sirve `public/` desde el mismo puerto que la API y la interfaz carga sin errores en consola.
- [ ] Desde la interfaz se pueden crear, listar, editar (`PATCH`) y borrar usuarios, equipos, incidencias y comentarios.
- [ ] Desde la interfaz se pueden combinar los filtros `estado` y `prioridad` de incidencias, asignar/desasignar `asignado_a_id` y visualizar `fecha_resolucion`.
- [ ] Los mensajes de error de la API (por ejemplo `409` al intentar borrar un equipo con incidencias o un usuario con historial) se muestran de forma comprensible al usuario en la interfaz.
- [ ] Las dos Skills (`endpoints-rest` e `interfaces-crud`) existen antes de iniciar la implementación de la aplicación.
