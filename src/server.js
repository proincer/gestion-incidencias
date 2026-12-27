import { createApp } from './app.js';
import { DB_PATH, PORT } from './config/env.js';
import { openDatabase } from './db/connection.js';
import { initDatabase } from './db/init.js';

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error(
    `Error: PORT inválido ("${process.env.PORT}"). Debe ser un número entero entre 1 y 65535.`
  );
  process.exit(1);
}

const db = openDatabase(DB_PATH);
initDatabase(db);

const app = createApp(db);

let closing = false;

function handleStartupError(err) {
  if (closing) {
    return;
  }
  closing = true;

  if (err?.code === 'EADDRINUSE') {
    console.error(`Error: el puerto ${PORT} ya está en uso.`);
  } else if (err?.code === 'EACCES') {
    console.error(`Error: no hay permisos suficientes para usar el puerto ${PORT}.`);
  } else {
    console.error(`Error al iniciar el servidor: ${err?.message ?? err}`);
  }

  if (db.open) {
    db.close();
  }
  process.exit(1);
}

const server = app.listen(PORT, (err) => {
  if (err) {
    handleStartupError(err);
    return;
  }
  console.log(`Servidor iniciado en http://localhost:${PORT}`);
});

server.on('error', handleStartupError);

function shutdown() {
  if (closing) {
    return;
  }
  closing = true;

  server.close(() => {
    if (db.open) {
      db.close();
    }
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
