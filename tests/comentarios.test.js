import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import request from 'supertest';
import {
  assertErrorFormat,
  assertResourceNotFound,
  assertValidationError,
  createTestContext,
  insertComentario,
  insertIncidencia,
  insertUsuario,
} from './helpers/testDb.js';

const ISO_UTC_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const FECHA_ANTIGUA = '2020-01-10T08:00:00.000Z';

function assertFechaIsoReciente(valor, antesMs, despuesMs) {
  assert.equal(typeof valor, 'string', 'La fecha debe ser una cadena ISO-8601 UTC.');
  assert.match(valor, ISO_UTC_REGEX);
  const instanteMs = Date.parse(valor);
  assert.equal(Number.isNaN(instanteMs), false, 'La fecha debe ser parseable.');
  assert.ok(
    instanteMs >= antesMs && instanteMs <= despuesMs,
    `La fecha "${valor}" debería estar entre ${new Date(antesMs).toISOString()} y ${new Date(despuesMs).toISOString()}.`
  );
}

function crearBase(db) {
  const reportador = insertUsuario(db, {
    nombre: 'Ana López',
    email: 'ana@empresa.es',
    departamento: 'Ventas',
  });
  const autor = insertUsuario(db, {
    nombre: 'Luis Pérez',
    email: 'luis@empresa.es',
    departamento: 'Soporte',
  });
  const incidencia = insertIncidencia(db, {
    titulo: 'No conecta la VPN',
    descripcion: 'Error de autenticación desde remoto.',
    prioridad: 'alta',
    estado: 'abierta',
    usuario_id: reportador.id,
    asignado_a_id: autor.id,
  });
  const otraIncidencia = insertIncidencia(db, {
    titulo: 'Monitor sin señal',
    descripcion: 'No detecta la entrada HDMI.',
    prioridad: 'media',
    estado: 'en_proceso',
    usuario_id: reportador.id,
  });
  return { reportador, autor, incidencia, otraIncidencia };
}

describe('API de comentarios', () => {
  let ctx;

  before(() => {
    ctx = createTestContext();
  });

  beforeEach(() => {
    ctx.reset();
  });

  after(() => {
    ctx.close();
  });

  describe('GET /api/incidencias/:id/comentarios', () => {
    it('devuelve [] cuando la incidencia existe y no tiene comentarios', async () => {
      const { incidencia } = crearBase(ctx.db);

      const res = await request(ctx.app).get(
        `/api/incidencias/${incidencia.id}/comentarios`
      );

      assert.equal(res.status, 200);
      assert.deepEqual(res.body, []);
    });

    it('devuelve solo los comentarios de esa incidencia ordenados por fecha y desempate por id aunque se insertaran desordenados', async () => {
      const { reportador, autor, incidencia, otraIncidencia } = crearBase(ctx.db);

      const cTarde = insertComentario(ctx.db, {
        texto: 'Último comentario cronológico',
        fecha: '2026-03-01T12:00:00.000Z',
        incidencia_id: incidencia.id,
        usuario_id: autor.id,
      });
      const cEmpatePrimero = insertComentario(ctx.db, {
        texto: 'Empate de fecha (id menor)',
        fecha: '2026-03-01T10:00:00.000Z',
        incidencia_id: incidencia.id,
        usuario_id: reportador.id,
      });
      const cTemprano = insertComentario(ctx.db, {
        texto: 'Primer comentario cronológico',
        fecha: '2026-03-01T08:00:00.000Z',
        incidencia_id: incidencia.id,
        usuario_id: autor.id,
      });
      const cEmpateSegundo = insertComentario(ctx.db, {
        texto: 'Empate de fecha (id mayor)',
        fecha: '2026-03-01T10:00:00.000Z',
        incidencia_id: incidencia.id,
        usuario_id: autor.id,
      });
      insertComentario(ctx.db, {
        texto: 'Comentario de otra incidencia',
        fecha: '2026-03-01T09:00:00.000Z',
        incidencia_id: otraIncidencia.id,
        usuario_id: reportador.id,
      });

      assert.ok(cEmpatePrimero.id < cEmpateSegundo.id);

      const res = await request(ctx.app).get(
        `/api/incidencias/${incidencia.id}/comentarios`
      );

      assert.equal(res.status, 200);
      assert.deepEqual(res.body, [cTemprano, cEmpatePrimero, cEmpateSegundo, cTarde]);
    });

    it('devuelve 404 NO_ENCONTRADO de recurso cuando la incidencia no existe', async () => {
      const res = await request(ctx.app).get('/api/incidencias/9999/comentarios');

      assert.equal(res.status, 404);
      assertResourceNotFound(res.body, /incidencia/i);
    });

    for (const idInvalido of ['abc', '0', '-1', '1.5', '1abc']) {
      it(`devuelve 400 VALIDACION cuando :id de incidencia es "${idInvalido}"`, async () => {
        const res = await request(ctx.app).get(
          `/api/incidencias/${idInvalido}/comentarios`
        );

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['id']);
      });
    }
  });

  describe('POST /api/incidencias/:id/comentarios', () => {
    it('crea un comentario válido con trim, incidencia_id de la ruta y fecha ISO-8601 UTC del servidor', async () => {
      const { autor, incidencia } = crearBase(ctx.db);
      const antesMs = Date.now();

      const res = await request(ctx.app)
        .post(`/api/incidencias/${incidencia.id}/comentarios`)
        .send({
          texto: '  Revisando los logs del servidor VPN.  ',
          usuario_id: autor.id,
        });

      const despuesMs = Date.now();

      assert.equal(res.status, 201);
      assert.equal(Number.isInteger(res.body.id) && res.body.id > 0, true);
      assertFechaIsoReciente(res.body.fecha, antesMs, despuesMs);
      assert.deepEqual(res.body, {
        id: res.body.id,
        texto: 'Revisando los logs del servidor VPN.',
        fecha: res.body.fecha,
        incidencia_id: incidencia.id,
        usuario_id: autor.id,
      });

      const enBd = ctx.db
        .prepare('SELECT * FROM comentarios WHERE id = ?')
        .get(res.body.id);
      assert.deepEqual(enBd, res.body);
    });

    it('permite comentar incidencias en estado abierta y en_proceso', async () => {
      const { autor, incidencia, otraIncidencia } = crearBase(ctx.db);

      const resAbierta = await request(ctx.app)
        .post(`/api/incidencias/${incidencia.id}/comentarios`)
        .send({
          texto: 'Comentario en incidencia abierta.',
          usuario_id: autor.id,
        });
      assert.equal(resAbierta.status, 201);
      assert.equal(resAbierta.body.incidencia_id, incidencia.id);

      const resEnProceso = await request(ctx.app)
        .post(`/api/incidencias/${otraIncidencia.id}/comentarios`)
        .send({
          texto: 'Comentario en incidencia en proceso.',
          usuario_id: autor.id,
        });
      assert.equal(resEnProceso.status, 201);
      assert.equal(resEnProceso.body.incidencia_id, otraIncidencia.id);
    });

    it('permite comentar una incidencia resuelta sin cambiar su estado ni su fecha_resolucion en BD', async () => {
      const { reportador, autor } = crearBase(ctx.db);
      const incResuelta = insertIncidencia(ctx.db, {
        titulo: 'Incidencia cerrada',
        descripcion: 'Se resolvió anteriormente.',
        prioridad: 'baja',
        estado: 'resuelta',
        fecha_resolucion: FECHA_ANTIGUA,
        usuario_id: reportador.id,
        asignado_a_id: autor.id,
      });

      const res = await request(ctx.app)
        .post(`/api/incidencias/${incResuelta.id}/comentarios`)
        .send({
          texto: 'El usuario confirma que sigue funcionando bien.',
          usuario_id: reportador.id,
        });

      assert.equal(res.status, 201);
      assert.equal(res.body.incidencia_id, incResuelta.id);

      const enBdComentario = ctx.db
        .prepare('SELECT * FROM comentarios WHERE id = ?')
        .get(res.body.id);
      assert.deepEqual(enBdComentario, res.body);

      const enBdIncidencia = ctx.db
        .prepare('SELECT estado, fecha_resolucion FROM incidencias WHERE id = ?')
        .get(incResuelta.id);
      assert.deepEqual(enBdIncidencia, {
        estado: 'resuelta',
        fecha_resolucion: FECHA_ANTIGUA,
      });
    });

    it('guarda literalmente cadenas con pinta de SQL injection sin afectar la tabla', async () => {
      const { autor, incidencia } = crearBase(ctx.db);
      const textoInyeccion = "Comentario'); DROP TABLE comentarios;--";

      const res = await request(ctx.app)
        .post(`/api/incidencias/${incidencia.id}/comentarios`)
        .send({
          texto: textoInyeccion,
          usuario_id: autor.id,
        });

      assert.equal(res.status, 201);
      assert.equal(res.body.texto, textoInyeccion);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM comentarios').get();
      assert.equal(total.count, 1);
    });

    it('respeta el orden en POST: :id inválido -> 400, :id inexistente -> 404 (antes de validar cuerpo y FK)', async () => {
      const resIdInvalido = await request(ctx.app)
        .post('/api/incidencias/abc/comentarios')
        .send({
          texto: '   ',
          usuario_id: 9999,
        });
      assert.equal(resIdInvalido.status, 400);
      assertValidationError(resIdInvalido.body, ['id']);

      const resIncNoExiste = await request(ctx.app)
        .post('/api/incidencias/9999/comentarios')
        .send({
          texto: '   ',
          usuario_id: 9999,
        });
      assert.equal(resIncNoExiste.status, 404);
      assertResourceNotFound(resIncNoExiste.body, /incidencia/i);

      const resIncNoExisteVacio = await request(ctx.app)
        .post('/api/incidencias/9999/comentarios')
        .send({});
      assert.equal(resIncNoExisteVacio.status, 404);
      assertResourceNotFound(resIncNoExisteVacio.body, /incidencia/i);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM comentarios').get();
      assert.equal(total.count, 0);
    });

    it('rechaza incidencia_id en el cuerpo de POST explicando que se toma de la ruta (no como campo desconocido)', async () => {
      const { autor, incidencia, otraIncidencia } = crearBase(ctx.db);

      for (const incidenciaIdCuerpo of [incidencia.id, otraIncidencia.id]) {
        const res = await request(ctx.app)
          .post(`/api/incidencias/${incidencia.id}/comentarios`)
          .send({
            texto: 'No debería enviar incidencia_id en el cuerpo.',
            usuario_id: autor.id,
            incidencia_id: incidenciaIdCuerpo,
          });

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['incidencia_id']);

        const detalle = res.body.error.detalles.find(
          (item) => item.campo === 'incidencia_id'
        );
        assert.match(
          detalle.mensaje,
          /ruta/i,
          `El mensaje de error para incidencia_id debe explicar que se toma de la ruta. Recibido: "${detalle.mensaje}"`
        );
        assert.doesNotMatch(
          detalle.mensaje,
          /desconocido|no est[áa] permitido/i,
          `No debe tratarse incidencia_id como un campo desconocido. Recibido: "${detalle.mensaje}"`
        );
      }

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM comentarios').get();
      assert.equal(total.count, 0);
    });

    it('devuelve 400 VALIDACION con todos los fallos cuando faltan obligatorios o texto es inválido', async () => {
      const { autor, incidencia } = crearBase(ctx.db);

      const resFaltantes = await request(ctx.app)
        .post(`/api/incidencias/${incidencia.id}/comentarios`)
        .send({});
      assert.equal(resFaltantes.status, 400);
      assertValidationError(resFaltantes.body, ['texto', 'usuario_id']);
      assert.equal(resFaltantes.body.error.detalles.length, 2);

      for (const textoInvalido of ['', '   ', '\t', 123, ['texto'], null]) {
        const res = await request(ctx.app)
          .post(`/api/incidencias/${incidencia.id}/comentarios`)
          .send({
            texto: textoInvalido,
            usuario_id: autor.id,
          });
        assert.equal(res.status, 400);
        assertValidationError(res.body, ['texto']);
      }

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM comentarios').get();
      assert.equal(total.count, 0);
    });

    for (const idInvalido of ['1', 0, -1, 1.5, true, null]) {
      it(`devuelve 400 VALIDACION cuando usuario_id es ${JSON.stringify(idInvalido)}`, async () => {
        const { incidencia } = crearBase(ctx.db);

        const res = await request(ctx.app)
          .post(`/api/incidencias/${incidencia.id}/comentarios`)
          .send({
            texto: 'Texto válido',
            usuario_id: idInvalido,
          });

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['usuario_id']);

        const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM comentarios').get();
        assert.equal(total.count, 0);
      });
    }

    it('devuelve 400 VALIDACION cuando usuario_id no existe en BD', async () => {
      const { incidencia } = crearBase(ctx.db);

      const res = await request(ctx.app)
        .post(`/api/incidencias/${incidencia.id}/comentarios`)
        .send({
          texto: 'Autor inexistente',
          usuario_id: 9999,
        });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['usuario_id']);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM comentarios').get();
      assert.equal(total.count, 0);
    });

    it('acumula en detalles los errores del cuerpo junto con la clave foránea usuario_id inexistente', async () => {
      const { incidencia } = crearBase(ctx.db);

      const res = await request(ctx.app)
        .post(`/api/incidencias/${incidencia.id}/comentarios`)
        .send({
          texto: '   ',
          usuario_id: 9999,
          fecha: FECHA_ANTIGUA,
          incidencia_id: incidencia.id,
        });

      assert.equal(res.status, 400);
      assertValidationError(res.body, [
        'texto',
        'usuario_id',
        'fecha',
        'incidencia_id',
      ]);
      assert.equal(res.body.error.detalles.length, 4);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM comentarios').get();
      assert.equal(total.count, 0);
    });

    it('rechaza fecha y campos desconocidos incluido id en POST', async () => {
      const { autor, incidencia } = crearBase(ctx.db);

      const res = await request(ctx.app)
        .post(`/api/incidencias/${incidencia.id}/comentarios`)
        .send({
          id: 50,
          texto: 'Intento manipular fecha e id.',
          usuario_id: autor.id,
          fecha: FECHA_ANTIGUA,
          extra: 'no-permitido',
        });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['id', 'fecha', 'extra']);
      assert.equal(res.body.error.detalles.length, 3);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM comentarios').get();
      assert.equal(total.count, 0);
    });

    it('devuelve 400 VALIDACION ante cuerpo ausente o no objeto y 400 JSON_INVALIDO si está malformado', async () => {
      const { incidencia } = crearBase(ctx.db);

      const resAusente = await request(ctx.app).post(
        `/api/incidencias/${incidencia.id}/comentarios`
      );
      assert.equal(resAusente.status, 400);
      assertValidationError(resAusente.body);

      const resVacio = await request(ctx.app)
        .post(`/api/incidencias/${incidencia.id}/comentarios`)
        .set('Content-Type', 'application/json');
      assert.equal(resVacio.status, 400);
      assertValidationError(resVacio.body);

      for (const payload of ['[]', '"texto"', '123', 'true', 'null']) {
        const res = await request(ctx.app)
          .post(`/api/incidencias/${incidencia.id}/comentarios`)
          .set('Content-Type', 'application/json')
          .send(payload);
        assert.equal(res.status, 400);
        assertValidationError(res.body);
      }

      const resJsonMalo = await request(ctx.app)
        .post(`/api/incidencias/${incidencia.id}/comentarios`)
        .set('Content-Type', 'application/json')
        .send('{"texto": "Sin cerrar"');
      assert.equal(resJsonMalo.status, 400);
      assertErrorFormat(resJsonMalo.body, 'JSON_INVALIDO');

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM comentarios').get();
      assert.equal(total.count, 0);
    });
  });

  describe('GET /api/comentarios/:id', () => {
    it('devuelve un comentario existente por su id con todos sus campos', async () => {
      const { autor, incidencia } = crearBase(ctx.db);
      const comentario = insertComentario(ctx.db, {
        texto: 'Se reinicia el router.',
        fecha: FECHA_ANTIGUA,
        incidencia_id: incidencia.id,
        usuario_id: autor.id,
      });

      const res = await request(ctx.app).get(`/api/comentarios/${comentario.id}`);

      assert.equal(res.status, 200);
      assert.deepEqual(res.body, comentario);
    });

    it('devuelve 404 NO_ENCONTRADO de recurso cuando el comentario no existe', async () => {
      const res = await request(ctx.app).get('/api/comentarios/9999');

      assert.equal(res.status, 404);
      assertResourceNotFound(res.body, /comentario/i);
    });

    for (const idInvalido of ['abc', '0', '-1', '1.5', '1abc']) {
      it(`devuelve 400 VALIDACION cuando :id es "${idInvalido}"`, async () => {
        const res = await request(ctx.app).get(`/api/comentarios/${idInvalido}`);

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['id']);
      });
    }
  });

  describe('PATCH /api/comentarios/:id', () => {
    it('edita el texto aplicando trim y no cambia la fecha, incidencia_id ni usuario_id', async () => {
      const { autor, incidencia } = crearBase(ctx.db);
      const comentario = insertComentario(ctx.db, {
        texto: 'Texto original',
        fecha: FECHA_ANTIGUA,
        incidencia_id: incidencia.id,
        usuario_id: autor.id,
      });

      const res = await request(ctx.app)
        .patch(`/api/comentarios/${comentario.id}`)
        .send({
          texto: '  Texto editado  ',
        });

      const esperado = {
        ...comentario,
        texto: 'Texto editado',
        fecha: FECHA_ANTIGUA,
      };
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, esperado);

      const enBd = ctx.db
        .prepare('SELECT * FROM comentarios WHERE id = ?')
        .get(comentario.id);
      assert.deepEqual(enBd, esperado);
    });

    it('guarda literalmente cadenas con pinta de SQL injection al editar texto', async () => {
      const { autor, incidencia } = crearBase(ctx.db);
      const comentario = insertComentario(ctx.db, {
        texto: 'Texto normal',
        fecha: FECHA_ANTIGUA,
        incidencia_id: incidencia.id,
        usuario_id: autor.id,
      });
      const textoInyeccion = "Editado'); DROP TABLE comentarios;--";

      const res = await request(ctx.app)
        .patch(`/api/comentarios/${comentario.id}`)
        .send({ texto: textoInyeccion });

      assert.equal(res.status, 200);
      assert.equal(res.body.texto, textoInyeccion);
      assert.equal(res.body.fecha, FECHA_ANTIGUA);
    });

    it('rechaza incidencia_id, usuario_id y fecha como inmutables con mensaje explicativo (incluso con el mismo valor)', async () => {
      const { reportador, autor, incidencia, otraIncidencia } = crearBase(ctx.db);
      const comentario = insertComentario(ctx.db, {
        texto: 'Comentario protegido',
        fecha: FECHA_ANTIGUA,
        incidencia_id: incidencia.id,
        usuario_id: autor.id,
      });

      const resMismosValores = await request(ctx.app)
        .patch(`/api/comentarios/${comentario.id}`)
        .send({
          incidencia_id: incidencia.id,
          usuario_id: autor.id,
          fecha: FECHA_ANTIGUA,
        });

      assert.equal(resMismosValores.status, 400);
      assertValidationError(resMismosValores.body, [
        'incidencia_id',
        'usuario_id',
        'fecha',
      ]);
      assert.equal(resMismosValores.body.error.detalles.length, 3);
      for (const campo of ['incidencia_id', 'usuario_id', 'fecha']) {
        const detalle = resMismosValores.body.error.detalles.find(
          (item) => item.campo === campo
        );
        assert.match(
          detalle.mensaje,
          /inmutable|no se puede modificar/i,
          `El mensaje de "${campo}" debe explicar que es inmutable. Recibido: "${detalle.mensaje}"`
        );
      }

      const resDistintosValores = await request(ctx.app)
        .patch(`/api/comentarios/${comentario.id}`)
        .send({
          incidencia_id: otraIncidencia.id,
          usuario_id: reportador.id,
          fecha: '2026-06-01T10:00:00.000Z',
        });

      assert.equal(resDistintosValores.status, 400);
      assertValidationError(resDistintosValores.body, [
        'incidencia_id',
        'usuario_id',
        'fecha',
      ]);
      assert.equal(resDistintosValores.body.error.detalles.length, 3);

      const enBd = ctx.db
        .prepare('SELECT * FROM comentarios WHERE id = ?')
        .get(comentario.id);
      assert.deepEqual(enBd, comentario);
    });

    it('rechaza campos desconocidos incluido id y acumula texto inválido con inmutables', async () => {
      const { autor, incidencia } = crearBase(ctx.db);
      const comentario = insertComentario(ctx.db, {
        texto: 'Sin cambios',
        fecha: FECHA_ANTIGUA,
        incidencia_id: incidencia.id,
        usuario_id: autor.id,
      });

      const res = await request(ctx.app)
        .patch(`/api/comentarios/${comentario.id}`)
        .send({
          id: 99,
          texto: '   ',
          incidencia_id: incidencia.id,
          usuario_id: autor.id,
          fecha: FECHA_ANTIGUA,
          extra: 'no-permitido',
        });

      assert.equal(res.status, 400);
      assertValidationError(res.body, [
        'id',
        'texto',
        'incidencia_id',
        'usuario_id',
        'fecha',
        'extra',
      ]);
      assert.equal(res.body.error.detalles.length, 6);

      const enBd = ctx.db
        .prepare('SELECT * FROM comentarios WHERE id = ?')
        .get(comentario.id);
      assert.deepEqual(enBd, comentario);
    });

    for (const textoInvalido of ['', '   ', '\t', 123, ['x'], null]) {
      it(`devuelve 400 VALIDACION cuando texto es ${JSON.stringify(textoInvalido)} en PATCH`, async () => {
        const { autor, incidencia } = crearBase(ctx.db);
        const comentario = insertComentario(ctx.db, {
          texto: 'Original',
          fecha: FECHA_ANTIGUA,
          incidencia_id: incidencia.id,
          usuario_id: autor.id,
        });

        const res = await request(ctx.app)
          .patch(`/api/comentarios/${comentario.id}`)
          .send({ texto: textoInvalido });

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['texto']);

        const enBd = ctx.db
          .prepare('SELECT * FROM comentarios WHERE id = ?')
          .get(comentario.id);
        assert.deepEqual(enBd, comentario);
      });
    }

    it('devuelve 400 VALIDACION ante PATCH vacío, cuerpo ausente o no objeto y 400 JSON_INVALIDO si está malformado', async () => {
      const { autor, incidencia } = crearBase(ctx.db);
      const comentario = insertComentario(ctx.db, {
        texto: 'Base PATCH',
        fecha: FECHA_ANTIGUA,
        incidencia_id: incidencia.id,
        usuario_id: autor.id,
      });

      const resVacio = await request(ctx.app)
        .patch(`/api/comentarios/${comentario.id}`)
        .send({});
      assert.equal(resVacio.status, 400);
      assertValidationError(resVacio.body);

      const resAusente = await request(ctx.app).patch(
        `/api/comentarios/${comentario.id}`
      );
      assert.equal(resAusente.status, 400);
      assertValidationError(resAusente.body);

      for (const payload of ['[]', '"texto"', '123', 'true', 'null']) {
        const res = await request(ctx.app)
          .patch(`/api/comentarios/${comentario.id}`)
          .set('Content-Type', 'application/json')
          .send(payload);
        assert.equal(res.status, 400);
        assertValidationError(res.body);
      }

      const resJsonMalo = await request(ctx.app)
        .patch(`/api/comentarios/${comentario.id}`)
        .set('Content-Type', 'application/json')
        .send('{"texto": "Mal"');
      assert.equal(resJsonMalo.status, 400);
      assertErrorFormat(resJsonMalo.body, 'JSON_INVALIDO');

      const enBd = ctx.db
        .prepare('SELECT * FROM comentarios WHERE id = ?')
        .get(comentario.id);
      assert.deepEqual(enBd, comentario);
    });

    it('respeta el orden en PATCH: :id inválido -> 400, :id inexistente -> 404 (antes de validar cuerpo)', async () => {
      const resInvalido = await request(ctx.app)
        .patch('/api/comentarios/abc')
        .send({});
      assert.equal(resInvalido.status, 400);
      assertValidationError(resInvalido.body, ['id']);

      const resNoExiste = await request(ctx.app)
        .patch('/api/comentarios/9999')
        .send({});
      assert.equal(resNoExiste.status, 404);
      assertResourceNotFound(resNoExiste.body, /comentario/i);
    });
  });

  describe('DELETE /api/comentarios/:id e integridad referencial vía API', () => {
    it('elimina un comentario devolviendo 204 sin cuerpo y no afecta a otros registros', async () => {
      const { reportador, autor, incidencia } = crearBase(ctx.db);
      const c1 = insertComentario(ctx.db, {
        texto: 'Comentario a borrar',
        incidencia_id: incidencia.id,
        usuario_id: autor.id,
      });
      const c2 = insertComentario(ctx.db, {
        texto: 'Comentario que se conserva',
        incidencia_id: incidencia.id,
        usuario_id: reportador.id,
      });

      const res = await request(ctx.app).delete(`/api/comentarios/${c1.id}`);

      assert.equal(res.status, 204);
      assert.equal(res.text, '');
      assert.equal(
        ctx.db.prepare('SELECT * FROM comentarios WHERE id = ?').get(c1.id),
        undefined
      );
      assert.deepEqual(
        ctx.db.prepare('SELECT * FROM comentarios WHERE id = ?').get(c2.id),
        c2
      );
      assert.ok(
        ctx.db.prepare('SELECT id FROM incidencias WHERE id = ?').get(incidencia.id)
      );
      assert.ok(ctx.db.prepare('SELECT id FROM usuarios WHERE id = ?').get(autor.id));
    });

    it('devuelve 400 VALIDACION para :id inválido y 404 NO_ENCONTRADO de recurso si no existe', async () => {
      const resInvalido = await request(ctx.app).delete('/api/comentarios/-5');
      assert.equal(resInvalido.status, 400);
      assertValidationError(resInvalido.body, ['id']);

      const resNoExiste = await request(ctx.app).delete('/api/comentarios/9999');
      assert.equal(resNoExiste.status, 404);
      assertResourceNotFound(resNoExiste.body, /comentario/i);
    });

    it('tras borrar por la API la incidencia, GET de su comentario da 404 y los comentarios de otras incidencias siguen intactos', async () => {
      const { reportador, autor, incidencia, otraIncidencia } = crearBase(ctx.db);
      const cBorrado = insertComentario(ctx.db, {
        texto: 'Pertenece a la incidencia que se borrará',
        incidencia_id: incidencia.id,
        usuario_id: autor.id,
      });
      const cConservado = insertComentario(ctx.db, {
        texto: 'Pertenece a otra incidencia',
        incidencia_id: otraIncidencia.id,
        usuario_id: reportador.id,
      });

      const resDeleteInc = await request(ctx.app).delete(
        `/api/incidencias/${incidencia.id}`
      );
      assert.equal(resDeleteInc.status, 204);

      const resGetBorrado = await request(ctx.app).get(
        `/api/comentarios/${cBorrado.id}`
      );
      assert.equal(resGetBorrado.status, 404);
      assertResourceNotFound(resGetBorrado.body, /comentario/i);

      const resGetConservado = await request(ctx.app).get(
        `/api/comentarios/${cConservado.id}`
      );
      assert.equal(resGetConservado.status, 200);
      assert.deepEqual(resGetConservado.body, cConservado);
    });

    it('borrar por la API un usuario con comentarios da 409, y 204 después de borrar esos comentarios', async () => {
      const { autor, incidencia, otraIncidencia } = crearBase(ctx.db);
      const c1 = insertComentario(ctx.db, {
        texto: 'Primer comentario del usuario',
        incidencia_id: incidencia.id,
        usuario_id: autor.id,
      });
      const c2 = insertComentario(ctx.db, {
        texto: 'Segundo comentario del usuario',
        incidencia_id: otraIncidencia.id,
        usuario_id: autor.id,
      });

      const resConflictoInicial = await request(ctx.app).delete(
        `/api/usuarios/${autor.id}`
      );
      assert.equal(resConflictoInicial.status, 409);
      assertErrorFormat(resConflictoInicial.body, 'CONFLICTO');
      assert.ok(ctx.db.prepare('SELECT id FROM usuarios WHERE id = ?').get(autor.id));
      assert.equal(
        ctx.db.prepare('SELECT COUNT(*) AS count FROM comentarios WHERE usuario_id = ?').get(autor.id).count,
        2
      );

      const resBorraC1 = await request(ctx.app).delete(`/api/comentarios/${c1.id}`);
      assert.equal(resBorraC1.status, 204);

      const resConflictoParcial = await request(ctx.app).delete(
        `/api/usuarios/${autor.id}`
      );
      assert.equal(resConflictoParcial.status, 409);
      assertErrorFormat(resConflictoParcial.body, 'CONFLICTO');
      assert.ok(ctx.db.prepare('SELECT id FROM usuarios WHERE id = ?').get(autor.id));

      const resBorraC2 = await request(ctx.app).delete(`/api/comentarios/${c2.id}`);
      assert.equal(resBorraC2.status, 204);

      const resBorraUsuario = await request(ctx.app).delete(
        `/api/usuarios/${autor.id}`
      );
      assert.equal(resBorraUsuario.status, 204);
      assert.equal(resBorraUsuario.text, '');
      assert.equal(
        ctx.db.prepare('SELECT id FROM usuarios WHERE id = ?').get(autor.id),
        undefined
      );
    });
  });
});
