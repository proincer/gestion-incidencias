import assert from 'node:assert/strict';
import { createApp } from '../../src/app.js';
import { openDatabase } from '../../src/db/connection.js';
import { initDatabase } from '../../src/db/init.js';

export function createTestContext() {
  const db = openDatabase(':memory:');
  initDatabase(db);

  const foreignKeys = db.pragma('foreign_keys', { simple: true });
  assert.equal(
    foreignKeys,
    1,
    'PRAGMA foreign_keys debe estar activado (1) en la BD de pruebas.'
  );

  const app = createApp(db);

  const clearTables = db.transaction(() => {
    db.prepare('DELETE FROM comentarios').run();
    db.prepare('DELETE FROM incidencias').run();
    db.prepare('DELETE FROM equipos').run();
    db.prepare('DELETE FROM usuarios').run();
    const hasSequence = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'")
      .get();
    if (hasSequence) {
      db.prepare('DELETE FROM sqlite_sequence').run();
    }
  });

  return {
    db,
    app,
    reset() {
      clearTables();
    },
    close() {
      db.close();
    },
  };
}

export function insertUsuario(
  db,
  { nombre = 'Usuario Prueba', email = 'usuario@ejemplo.com', departamento = 'IT' } = {}
) {
  const { lastInsertRowid } = db
    .prepare('INSERT INTO usuarios (nombre, email, departamento) VALUES (?, ?, ?)')
    .run(nombre, email, departamento);
  return db.prepare('SELECT * FROM usuarios WHERE id = ?').get(lastInsertRowid);
}

export function insertEquipo(
  db,
  {
    nombre = 'Equipo Prueba',
    tipo = 'Portátil',
    numero_serie = 'SN-TEST-001',
    usuario_id = null,
  } = {}
) {
  const { lastInsertRowid } = db
    .prepare(
      'INSERT INTO equipos (nombre, tipo, numero_serie, usuario_id) VALUES (?, ?, ?, ?)'
    )
    .run(nombre, tipo, numero_serie, usuario_id);
  return db.prepare('SELECT * FROM equipos WHERE id = ?').get(lastInsertRowid);
}

export function insertIncidencia(
  db,
  {
    titulo = 'Incidencia prueba',
    descripcion = 'Descripción de prueba',
    prioridad = 'media',
    estado = 'abierta',
    fecha_creacion = '2026-01-15T10:00:00.000Z',
    fecha_resolucion = null,
    usuario_id,
    asignado_a_id = null,
    equipo_id = null,
  }
) {
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO incidencias (
        titulo, descripcion, prioridad, estado,
        fecha_creacion, fecha_resolucion,
        usuario_id, asignado_a_id, equipo_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      titulo,
      descripcion,
      prioridad,
      estado,
      fecha_creacion,
      fecha_resolucion,
      usuario_id,
      asignado_a_id,
      equipo_id
    );
  return db.prepare('SELECT * FROM incidencias WHERE id = ?').get(lastInsertRowid);
}

export function insertComentario(
  db,
  {
    texto = 'Comentario de prueba',
    fecha = '2026-01-15T11:00:00.000Z',
    incidencia_id,
    usuario_id,
  }
) {
  const { lastInsertRowid } = db
    .prepare(
      'INSERT INTO comentarios (texto, fecha, incidencia_id, usuario_id) VALUES (?, ?, ?, ?)'
    )
    .run(texto, fecha, incidencia_id, usuario_id);
  return db.prepare('SELECT * FROM comentarios WHERE id = ?').get(lastInsertRowid);
}

export function assertErrorFormat(body, codigoEsperado) {
  assert.ok(
    body !== null && typeof body === 'object' && !Array.isArray(body),
    'La respuesta de error debe ser un objeto JSON.'
  );
  assert.deepEqual(Object.keys(body), ['error']);

  const { error } = body;
  assert.ok(
    error !== null && typeof error === 'object' && !Array.isArray(error),
    'La propiedad error debe ser un objeto.'
  );
  assert.deepEqual(Object.keys(error).sort(), ['codigo', 'detalles', 'mensaje']);
  assert.equal(error.codigo, codigoEsperado);
  assert.equal(typeof error.mensaje, 'string');
  assert.ok(error.mensaje.trim().length > 0, 'error.mensaje no puede estar vacío.');
}

export function assertValidationError(body, camposEsperados = []) {
  assertErrorFormat(body, 'VALIDACION');
  const { detalles } = body.error;
  assert.ok(
    Array.isArray(detalles) && detalles.length > 0,
    'error.detalles debe ser una lista no vacía en errores VALIDACION.'
  );

  for (const item of detalles) {
    assert.ok(
      item !== null && typeof item === 'object' && !Array.isArray(item),
      'Cada elemento de error.detalles debe ser un objeto.'
    );
    assert.deepEqual(Object.keys(item).sort(), ['campo', 'mensaje']);
    assert.equal(typeof item.campo, 'string');
    assert.equal(typeof item.mensaje, 'string');
    assert.ok(item.mensaje.trim().length > 0, 'Cada mensaje de detalle debe tener texto.');
  }

  const camposDevueltos = detalles.map((item) => item.campo);
  for (const campo of camposEsperados) {
    assert.ok(
      camposDevueltos.includes(campo),
      `Se esperaba el campo "${campo}" en error.detalles. Recibido: ${JSON.stringify(camposDevueltos)}`
    );
  }
}

export function assertResourceNotFound(body, recursoRegex) {
  assertErrorFormat(body, 'NO_ENCONTRADO');
  assert.doesNotMatch(
    body.error.mensaje,
    /^Ruta no encontrada:/i,
    'Se recibió un 404 de ruta inexistente en lugar de recurso no encontrado.'
  );
  assert.match(
    body.error.mensaje,
    recursoRegex,
    `El mensaje de 404 debe referirse al recurso inexistente. Recibido: "${body.error.mensaje}"`
  );
}
