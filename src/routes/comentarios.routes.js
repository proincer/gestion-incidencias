import { Router } from 'express';
import { ApiError } from '../errors/apiError.js';
import { validateId } from '../middlewares/validateId.js';
import {
  CAMPOS_COMENTARIO_PATCH,
  validarActualizacionComentario,
} from '../validators/comentarios.validator.js';
import {
  construirSetUpdate,
  finalizarValidacion,
} from '../validators/common.js';

export function createComentariosRouter(db) {
  const router = Router();

  router.get('/:id', validateId, (req, res, next) => {
    try {
      const comentario = db
        .prepare('SELECT * FROM comentarios WHERE id = ?')
        .get(req.params.id);
      if (!comentario) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Comentario no encontrado.');
      }
      res.status(200).json(comentario);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', validateId, (req, res, next) => {
    try {
      const existente = db
        .prepare('SELECT id FROM comentarios WHERE id = ?')
        .get(req.params.id);
      if (!existente) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Comentario no encontrado.');
      }

      const { datos, detalles } = validarActualizacionComentario(req.body);
      finalizarValidacion(detalles, datos);

      const { asignaciones, valores } = construirSetUpdate(datos, CAMPOS_COMENTARIO_PATCH);
      db.prepare(`UPDATE comentarios SET ${asignaciones.join(', ')} WHERE id = ?`).run(
        ...valores,
        req.params.id
      );

      const actualizado = db
        .prepare('SELECT * FROM comentarios WHERE id = ?')
        .get(req.params.id);
      res.status(200).json(actualizado);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', validateId, (req, res, next) => {
    try {
      const info = db
        .prepare('DELETE FROM comentarios WHERE id = ?')
        .run(req.params.id);
      if (info.changes === 0) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Comentario no encontrado.');
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
