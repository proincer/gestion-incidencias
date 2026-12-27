import { Router } from 'express';
import { ApiError } from '../errors/apiError.js';
import { validateId } from '../middlewares/validateId.js';
import {
  construirSetUpdate,
  finalizarValidacion,
  verificarReferenciasExisten,
} from '../validators/common.js';
import { validarCreacionComentario } from '../validators/comentarios.validator.js';
import {
  CAMPOS_INCIDENCIA_UPDATE,
  validarActualizacionIncidencia,
  validarCreacionIncidencia,
  validarFiltrosIncidencia,
} from '../validators/incidencias.validator.js';

export function createIncidenciasRouter(db) {
  const router = Router();

  router.get('/', (req, res, next) => {
    try {
      const { filtros, detalles } = validarFiltrosIncidencia(req.query);
      finalizarValidacion(detalles, filtros);

      const condiciones = [];
      const parametros = [];
      if (Object.hasOwn(filtros, 'estado')) {
        condiciones.push('estado = ?');
        parametros.push(filtros.estado);
      }
      if (Object.hasOwn(filtros, 'prioridad')) {
        condiciones.push('prioridad = ?');
        parametros.push(filtros.prioridad);
      }

      const where = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
      const incidencias = db
        .prepare(`SELECT * FROM incidencias ${where} ORDER BY id ASC`)
        .all(...parametros);

      res.status(200).json(incidencias);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', validateId, (req, res, next) => {
    try {
      const incidencia = db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(req.params.id);
      if (!incidencia) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Incidencia no encontrada.');
      }
      res.status(200).json(incidencia);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', (req, res, next) => {
    try {
      const { datos, detalles } = validarCreacionIncidencia(req.body);
      if (datos !== null) {
        verificarReferenciasExisten(
          db,
          [
            {
              tabla: 'usuarios',
              id: datos.usuario_id,
              campo: 'usuario_id',
              mensaje: 'El usuario que reporta no existe.',
            },
            {
              tabla: 'usuarios',
              id: datos.asignado_a_id,
              campo: 'asignado_a_id',
              mensaje: 'El usuario asignado no existe.',
            },
            {
              tabla: 'equipos',
              id: datos.equipo_id,
              campo: 'equipo_id',
              mensaje: 'El equipo indicado no existe.',
            },
          ],
          detalles
        );
      }
      finalizarValidacion(detalles, datos);

      const fechaCreacion = new Date().toISOString();
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO incidencias (
            titulo, descripcion, prioridad, estado,
            fecha_creacion, fecha_resolucion,
            usuario_id, asignado_a_id, equipo_id
          ) VALUES (?, ?, ?, 'abierta', ?, NULL, ?, ?, ?)`
        )
        .run(
          datos.titulo,
          datos.descripcion,
          datos.prioridad,
          fechaCreacion,
          datos.usuario_id,
          datos.asignado_a_id,
          datos.equipo_id
        );

      const creada = db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(lastInsertRowid);
      res.status(201).json(creada);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', validateId, (req, res, next) => {
    try {
      const existente = db
        .prepare('SELECT id, estado, fecha_resolucion FROM incidencias WHERE id = ?')
        .get(req.params.id);
      if (!existente) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Incidencia no encontrada.');
      }

      const { datos, detalles } = validarActualizacionIncidencia(req.body);
      if (datos !== null) {
        const referencias = [];
        if (Object.hasOwn(datos, 'asignado_a_id')) {
          referencias.push({
            tabla: 'usuarios',
            id: datos.asignado_a_id,
            campo: 'asignado_a_id',
            mensaje: 'El usuario asignado no existe.',
          });
        }
        if (Object.hasOwn(datos, 'equipo_id')) {
          referencias.push({
            tabla: 'equipos',
            id: datos.equipo_id,
            campo: 'equipo_id',
            mensaje: 'El equipo indicado no existe.',
          });
        }
        if (referencias.length > 0) {
          verificarReferenciasExisten(db, referencias, detalles);
        }
      }
      finalizarValidacion(detalles, datos);

      if (Object.hasOwn(datos, 'estado')) {
        if (existente.estado !== 'resuelta' && datos.estado === 'resuelta') {
          datos.fecha_resolucion = new Date().toISOString();
        } else if (existente.estado === 'resuelta' && datos.estado !== 'resuelta') {
          datos.fecha_resolucion = null;
        }
      }

      const { asignaciones, valores } = construirSetUpdate(datos, CAMPOS_INCIDENCIA_UPDATE);
      db.prepare(`UPDATE incidencias SET ${asignaciones.join(', ')} WHERE id = ?`).run(
        ...valores,
        req.params.id
      );

      const actualizada = db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(req.params.id);
      res.status(200).json(actualizada);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', validateId, (req, res, next) => {
    try {
      const info = db
        .prepare('DELETE FROM incidencias WHERE id = ?')
        .run(req.params.id);
      if (info.changes === 0) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Incidencia no encontrada.');
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/comentarios', validateId, (req, res, next) => {
    try {
      const incidencia = db
        .prepare('SELECT id FROM incidencias WHERE id = ?')
        .get(req.params.id);
      if (!incidencia) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Incidencia no encontrada.');
      }

      const comentarios = db
        .prepare(
          'SELECT * FROM comentarios WHERE incidencia_id = ? ORDER BY fecha ASC, id ASC'
        )
        .all(req.params.id);

      res.status(200).json(comentarios);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/comentarios', validateId, (req, res, next) => {
    try {
      const incidencia = db
        .prepare('SELECT id FROM incidencias WHERE id = ?')
        .get(req.params.id);
      if (!incidencia) {
        throw new ApiError(404, 'NO_ENCONTRADO', 'Incidencia no encontrada.');
      }

      const { datos, detalles } = validarCreacionComentario(req.body);
      if (datos !== null) {
        verificarReferenciasExisten(
          db,
          [
            {
              tabla: 'usuarios',
              id: datos.usuario_id,
              campo: 'usuario_id',
              mensaje: 'El usuario autor no existe.',
            },
          ],
          detalles
        );
      }
      finalizarValidacion(detalles, datos);

      const fecha = new Date().toISOString();
      const { lastInsertRowid } = db
        .prepare(
          'INSERT INTO comentarios (texto, fecha, incidencia_id, usuario_id) VALUES (?, ?, ?, ?)'
        )
        .run(datos.texto, fecha, req.params.id, datos.usuario_id);

      const creado = db
        .prepare('SELECT * FROM comentarios WHERE id = ?')
        .get(lastInsertRowid);
      res.status(201).json(creado);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
