---
name: endpoints-rest
description: >-
  Define las convenciones para diseñar, implementar y probar endpoints de una API REST JSON
  en Node.js con Express (ES Modules), SQLite (`better-sqlite3`) y pruebas con `node:test` y
  `supertest`. Úsala siempre que se cree, modifique o revise una ruta CRUD, un validador, el
  manejo de errores, restricciones SQLite o su suite de pruebas para cualquier entidad.
---

# Endpoints REST (Express + SQLite + ES Modules)

Usa estas reglas para implementar y probar cualquier recurso CRUD de forma uniforme y predecible.

## Reglas obligatorias

### 1. Arquitectura y ES Modules
- El proyecto usa `"type": "module"`: emplea `import`/`export` con extensiones explícitas (`.js`).
- Separa la fábrica `createApp(db)` del arranque del servidor (`listen()`) para poder inyectar una base de datos aislada en pruebas.
- Mantén rutas, validadores y mapeo de errores en módulos separados por entidad.

### 2. Convenciones de rutas y métodos HTTP
- Prefijo `/api/` y nombres de colección en plural (`GET /api/<recursos>`, `GET /api/<recursos>/:id`, `POST /api/<recursos>`, `PATCH /api/<recursos>/:id`, `DELETE /api/<recursos>/:id`).
- Usa **`PATCH`** para actualizaciones parciales; no uses `PUT` salvo requisito explícito.
- Para subrecursos dependientes de una entidad padre, combina rutas:
  - `GET /api/<padres>/:id/<hijos>` y `POST /api/<padres>/:id/<hijos>` para listar y crear bajo el padre.
  - `GET /api/<hijos>/:id`, `PATCH /api/<hijos>/:id` y `DELETE /api/<hijos>/:id` para operar sobre un registro concreto.
- Los filtros de listado van por query params (`?campo=valor`), son combinables y se validan antes de consultar la BD.

### 3. Códigos de estado HTTP
- `200 OK`: lecturas (`GET`) y actualizaciones (`PATCH`).
- `201 Created`: creaciones (`POST`), devolviendo el registro recién creado.
- `204 No Content`: eliminaciones (`DELETE`), sin cuerpo de respuesta.
- `400 Bad Request`: datos inválidos, `:id` no válido, filtros fuera de catálogo, cuerpo `PATCH` vacío, JSON malformado, campos gestionados por el servidor enviados por el cliente o **clave foránea referenciada inexistente en el cuerpo**.
- `404 Not Found`: recurso principal de la ruta `:id` inexistente o ruta `/api/*` no encontrada.
- `409 Conflict`: violación de unicidad (`UNIQUE`) o de integridad referencial al borrar (`ON DELETE RESTRICT`).
- `500 Internal Server Error`: error inesperado del servidor (sin exponer stack traces).

### 4. Formato de error único
Cualquier respuesta `4xx` o `5xx` en `/api/*` debe devolver exactamente:

```json
{
  "error": {
    "codigo": "VALIDACION",
    "mensaje": "Descripción legible del error",
    "detalles": null
  }
}
```

Códigos estándar: `VALIDACION` (`400`), `JSON_INVALIDO` (`400`), `NO_ENCONTRADO` (`404`), `CONFLICTO` (`409`), `ERROR_INTERNO` (`500`).

### 5. Validación y normalización
- Valida todo `:id` de ruta como entero positivo; si no lo es, responde `400 VALIDACION`.
- Recorta espacios (`trim()`) en cadenas de texto y rechaza cadenas vacías en campos obligatorios.
- Normaliza identificadores únicos antes de persistir (por ejemplo, correos en minúsculas y códigos/números de serie en mayúsculas) y combínalos con `COLLATE NOCASE` en SQLite.
- Rechaza con `400 VALIDACION` cualquier campo gestionado exclusivamente por el servidor (fechas de creación/cierre, IDs autogenerados o estado inicial cuando sea fijo).
- Rechaza con `400 VALIDACION` un `PATCH` sin ningún campo actualizable.
- Verifica la existencia de cualquier clave foránea recibida en el cuerpo acumulándola junto con el resto de errores de validación en `detalles`; si alguna no existe, responde siempre `400 VALIDACION` con todos los fallos.
- En `PATCH`, aplica siempre este orden: 1) formato del `:id` (`400 VALIDACION`), 2) existencia del recurso (`404 NO_ENCONTRADO`) y 3) validación del cuerpo y claves foráneas juntos (`400 VALIDACION` con todos los fallos).
- En subrecursos, valida primero que el recurso padre de la ruta `:id` exista; si no existe, responde `404 NO_ENCONTRADO`.
- Genera todas las fechas en el servidor en formato ISO-8601 UTC (`new Date().toISOString()`).

### 6. Persistencia con `better-sqlite3`
- Activa `PRAGMA foreign_keys = ON` al abrir **cada** conexión SQLite.
- Usa siempre consultas parametrizadas (`?` o parámetros nombrados); nunca concatenes ni interpoles datos del cliente en SQL.
- Respeta y documenta el comportamiento `ON DELETE` de cada relación:
  - `SET NULL` para relaciones opcionales que no deben impedir el borrado.
  - `RESTRICT` mapeado a `409 CONFLICTO` para proteger historial o dependencias.
  - `CASCADE` para hijos que carecen de sentido sin su registro padre.
- Traduce `SQLITE_CONSTRAINT_UNIQUE` a `409 CONFLICTO` y, en borrados, traduce tanto `SQLITE_CONSTRAINT_TRIGGER` (el código que lanza `better-sqlite3` al bloquear un `ON DELETE RESTRICT`) como `SQLITE_CONSTRAINT_FOREIGNKEY` a `409 CONFLICTO` mediante el middleware global de errores.

### 7. Pruebas (`node:test` + `supertest`)
- Crea una base de datos `:memory:` nueva e independiente por suite con el esquema aplicado y ciérrala al finalizar.
- No dependas del script `seed` ni compartas estado mutable entre suites o casos.
- Cubre como mínimo: listado, lectura `200`/`404`, `:id` inválido `400`, creación `201`, errores de validación `400`, campos del servidor rechazados `400`, FK inexistente en cuerpo `400`, unicidad `409`, `PATCH` parcial y vacío, filtros válidos/inválidos y comportamiento `ON DELETE` (`SET NULL`, `RESTRICT` → `409`, `CASCADE`). El test de `RESTRICT` debe comprobar el `409` real contra SQLite, sin simular el error.

## Ejemplo breve (ruta genérica de creación y borrado)

```js
import { Router } from 'express';
import { ApiError } from '../errors/apiError.js';
import { validateId } from '../middlewares/validateId.js';
import { validarCreacionRecurso } from '../validators/recursos.validator.js';

export function createRecursosRouter(db) {
  const router = Router();

  router.post('/', (req, res, next) => {
    try {
      const datos = validarCreacionRecurso(req.body);
      if (datos.padre_id !== null) {
        const padre = db.prepare('SELECT id FROM padres WHERE id = ?').get(datos.padre_id);
        if (!padre) {
          throw new ApiError(400, 'VALIDACION', 'El registro padre indicado no existe.');
        }
      }
      const stmt = db.prepare(
        'INSERT INTO recursos (nombre, codigo, padre_id, fecha_creacion) VALUES (?, ?, ?, ?)'
      );
      const { lastInsertRowid } = stmt.run(
        datos.nombre,
        datos.codigo,
        datos.padre_id,
        new Date().toISOString()
      );
      const creado = db.prepare('SELECT * FROM recursos WHERE id = ?').get(lastInsertRowid);
      res.status(201).json(creado);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', validateId, (req, res, next) => {
    try {
      const info = db.prepare('DELETE FROM recursos WHERE id = ?').run(req.params.id);
      if (info.changes === 0) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Recurso no encontrado.');
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
```

## Lista de comprobación final

- [ ] Código escrito en ES Modules con imports `.js` y `createApp(db)` desacoplado de `listen()`.
- [ ] Rutas REST en plural, `PATCH` para actualizaciones y rutas combinadas cuando haya subrecursos.
- [ ] Validación de `:id`, tipos, obligatorios, normalización, filtros, `PATCH` vacío y rechazo de campos de servidor.
- [ ] Clave foránea inexistente en el cuerpo devuelve siempre `400 VALIDACION`; recurso `:id` inexistente en ruta devuelve `404 NO_ENCONTRADO`.
- [ ] Consultas SQLite parametrizadas y `PRAGMA foreign_keys = ON` activo en la conexión.
- [ ] Conflictos `UNIQUE` y `ON DELETE RESTRICT` devuelven `409 CONFLICTO` con el formato de error único.
- [ ] Fechas generadas por el servidor en ISO-8601 UTC.
- [ ] Todos los errores `4xx`/`5xx` cumplen `{ "error": { "codigo", "mensaje", "detalles" } }`.
- [ ] Tests en `node:test` + `supertest` con BD `:memory:` nueva por suite pasando en verde.
