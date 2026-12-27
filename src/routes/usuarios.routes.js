import { Router } from 'express';
import { ApiError } from '../errors/apiError.js';
import { validateId } from '../middlewares/validateId.js';
import { construirSetUpdate } from '../validators/common.js';
import {
  CAMPOS_USUARIO,
  validarActualizacionUsuario,
  validarCreacionUsuario,
} from '../validators/usuarios.validator.js';

export function createUsuariosRouter(db) {
  const router = Router();

  router.get('/', (req, res, next) => {
    try {
      const usuarios = db.prepare('SELECT * FROM usuarios ORDER BY id ASC').all();
      res.status(200).json(usuarios);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', validateId, (req, res, next) => {
    try {
      const usuario = db
        .prepare('SELECT * FROM usuarios WHERE id = ?')
        .get(req.params.id);
      if (!usuario) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Usuario no encontrado.');
      }
      res.status(200).json(usuario);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', (req, res, next) => {
    try {
      const datos = validarCreacionUsuario(req.body);
      const { lastInsertRowid } = db
        .prepare('INSERT INTO usuarios (nombre, email, departamento) VALUES (?, ?, ?)')
        .run(datos.nombre, datos.email, datos.departamento);
      const creado = db
        .prepare('SELECT * FROM usuarios WHERE id = ?')
        .get(lastInsertRowid);
      res.status(201).json(creado);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', validateId, (req, res, next) => {
    try {
      const datos = validarActualizacionUsuario(req.body);
      const existente = db
        .prepare('SELECT id FROM usuarios WHERE id = ?')
        .get(req.params.id);
      if (!existente) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Usuario no encontrado.');
      }

      const { asignaciones, valores } = construirSetUpdate(datos, CAMPOS_USUARIO);
      db.prepare(`UPDATE usuarios SET ${asignaciones.join(', ')} WHERE id = ?`).run(
        ...valores,
        req.params.id
      );

      const actualizado = db
        .prepare('SELECT * FROM usuarios WHERE id = ?')
        .get(req.params.id);
      res.status(200).json(actualizado);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', validateId, (req, res, next) => {
    try {
      const info = db
        .prepare('DELETE FROM usuarios WHERE id = ?')
        .run(req.params.id);
      if (info.changes === 0) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Usuario no encontrado.');
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
