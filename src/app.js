import express from 'express';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

export function createApp(db) {
  const app = express();
  app.locals.db = db;

  // En Express 5, req.body permanece undefined si no llega cuerpo o no coincide Content-Type.
  app.use(express.json());

  // Aquí se montarán las rutas /api/* de entidades (Fases 4-6)
  // y los archivos estáticos de public/ (Fase 7).

  // 404 JSON solo para /api (y subrutas /api/*), compatible con la sintaxis de Express 5.
  app.use('/api', notFoundHandler);

  app.use(errorHandler);

  return app;
}
