import { Router } from 'express';
import { ApiError } from '../errors/apiError.js';
import { validateId } from '../middlewares/validateId.js';
import {
  construirSetUpdate,
  finalizarValidacion,
  verificarReferenciasExisten,
} from '../validators/common.js';
import {
  CAMPOS_EQUIPO,
  validarActualizacionEquipo,
  validarCreacionEquipo,
} from '../validators/equipos.validator.js';

export function createEquiposRouter(db) {
  const router = Router();

  router.get('/', (req, res, next) => {
    try {
      const equipos = db.prepare('SELECT * FROM equipos ORDER BY id ASC').all();
      res.status(200).json(equipos);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', validateId, (req, res, next) => {
    try {
      const equipo = db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(req.params.id);
      if (!equipo) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Equipo no encontrado.');
      }
      res.status(200).json(equipo);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', (req, res, next) => {
    try {
      const { datos, detalles } = validarCreacionEquipo(req.body);
      if (datos !== null) {
        verificarReferenciasExisten(
          db,
          [
            {
              tabla: 'usuarios',
              id: datos.usuario_id,
              campo: 'usuario_id',
              mensaje: 'El usuario indicado no existe.',
            },
          ],
          detalles
        );
      }
      finalizarValidacion(detalles, datos);

      const { lastInsertRowid } = db
        .prepare(
          'INSERT INTO equipos (nombre, tipo, numero_serie, usuario_id) VALUES (?, ?, ?, ?)'
        )
        .run(datos.nombre, datos.tipo, datos.numero_serie, datos.usuario_id);
      const creado = db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(lastInsertRowid);
      res.status(201).json(creado);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', validateId, (req, res, next) => {
    try {
      const existente = db
        .prepare('SELECT id FROM equipos WHERE id = ?')
        .get(req.params.id);
      if (!existente) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Equipo no encontrado.');
      }

      const { datos, detalles } = validarActualizacionEquipo(req.body);
      if (datos !== null && Object.hasOwn(datos, 'usuario_id')) {
        verificarReferenciasExisten(
          db,
          [
            {
              tabla: 'usuarios',
              id: datos.usuario_id,
              campo: 'usuario_id',
              mensaje: 'El usuario indicado no existe.',
            },
          ],
          detalles
        );
      }
      finalizarValidacion(detalles, datos);

      const { asignaciones, valores } = construirSetUpdate(datos, CAMPOS_EQUIPO);
      db.prepare(`UPDATE equipos SET ${asignaciones.join(', ')} WHERE id = ?`).run(
        ...valores,
        req.params.id
      );

      const actualizado = db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(req.params.id);
      res.status(200).json(actualizado);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', validateId, (req, res, next) => {
    try {
      const info = db
        .prepare('DELETE FROM equipos WHERE id = ?')
        .run(req.params.id);
      if (info.changes === 0) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Equipo no encontrado.');
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
