import express from 'express';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { createComentariosRouter } from './routes/comentarios.routes.js';
import { createEquiposRouter } from './routes/equipos.routes.js';
import { createIncidenciasRouter } from './routes/incidencias.routes.js';
import { createUsuariosRouter } from './routes/usuarios.routes.js';

export function createApp(db) {
  const app = express();
  app.locals.db = db;

  // strict: false permite que primitivos JSON y null lleguen al validador (400 VALIDACION).
  // En Express 5, req.body permanece undefined si no llega cuerpo o no coincide Content-Type.
  app.use(express.json({ strict: false }));

  app.use('/api/usuarios', createUsuariosRouter(db));
  app.use('/api/equipos', createEquiposRouter(db));
  app.use('/api/incidencias', createIncidenciasRouter(db));
  app.use('/api/comentarios', createComentariosRouter(db));

  // Aquí se montarán los archivos estáticos de public/ (Fase 7).

  // 404 JSON solo para /api (y subrutas /api/*), compatible con la sintaxis de Express 5.
  app.use('/api', notFoundHandler);

  app.use(errorHandler);

  return app;
}
