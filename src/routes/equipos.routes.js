import { Router } from 'express';
import { ApiError } from '../errors/apiError.js';
import { validateId } from '../middlewares/validateId.js';
import { construirSetUpdate } from '../validators/common.js';
import {
  CAMPOS_EQUIPO,
  validarActualizacionEquipo,
  validarCreacionEquipo,
} from '../validators/equipos.validator.js';

function verificarUsuarioExiste(db, usuarioId) {
  if (usuarioId === null) {
    return;
  }
  const usuario = db.prepare('SELECT id FROM usuarios WHERE id = ?').get(usuarioId);
  if (!usuario) {
    throw new ApiError(400, 'VALIDACION', 'Error de validación en los datos enviados.', [
      {
        campo: 'usuario_id',
        mensaje: 'El usuario indicado no existe.',
      },
    ]);
  }
}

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
      const datos = validarCreacionEquipo(req.body);
      verificarUsuarioExiste(db, datos.usuario_id);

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
      const datos = validarActualizacionEquipo(req.body);
      const existente = db
        .prepare('SELECT id FROM equipos WHERE id = ?')
        .get(req.params.id);
      if (!existente) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Equipo no encontrado.');
      }

      if (Object.hasOwn(datos, 'usuario_id')) {
        verificarUsuarioExiste(db, datos.usuario_id);
      }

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
