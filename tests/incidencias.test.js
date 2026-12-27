import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import request from 'supertest';
import {
  assertErrorFormat,
  assertResourceNotFound,
  assertValidationError,
  createTestContext,
  insertComentario,
  insertEquipo,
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
  const tecnico = insertUsuario(db, {
    nombre: 'Luis Pérez',
    email: 'luis@empresa.es',
    departamento: 'Soporte',
  });
  const equipo = insertEquipo(db, {
    nombre: 'Portátil Ventas 01',
    tipo: 'Portátil',
    numero_serie: 'SN-VEN-001',
    usuario_id: reportador.id,
  });
  return { reportador, tecnico, equipo };
}

describe('API /api/incidencias', () => {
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

  describe('GET /api/incidencias', () => {
    it('devuelve una lista vacía cuando no hay incidencias', async () => {
      const res = await request(ctx.app).get('/api/incidencias');

      assert.equal(res.status, 200);
      assert.deepEqual(res.body, []);
    });

    it('lista todas las incidencias ordenadas por id con sus campos exactos', async () => {
      const { reportador, tecnico, equipo } = crearBase(ctx.db);
      const inc1 = insertIncidencia(ctx.db, {
        titulo: 'No enciende',
        descripcion: 'El portátil no reacciona al pulsar el botón.',
        prioridad: 'alta',
        estado: 'abierta',
        usuario_id: reportador.id,
        asignado_a_id: null,
        equipo_id: equipo.id,
      });
      const inc2 = insertIncidencia(ctx.db, {
        titulo: 'Fallo Wi-Fi',
        descripcion: 'Desconexiones en sala de reuniones.',
        prioridad: 'media',
        estado: 'resuelta',
        fecha_resolucion: FECHA_ANTIGUA,
        usuario_id: reportador.id,
        asignado_a_id: tecnico.id,
        equipo_id: null,
      });

      const res = await request(ctx.app).get('/api/incidencias');

      assert.equal(res.status, 200);
      assert.deepEqual(res.body, [inc1, inc2]);
    });

    it('filtra por estado, por prioridad, combinados y devuelve [] sin resultados', async () => {
      const { reportador, tecnico } = crearBase(ctx.db);
      const incAbiertaAlta = insertIncidencia(ctx.db, {
        titulo: 'Abierta alta',
        descripcion: 'Sin acceso al ERP.',
        prioridad: 'alta',
        estado: 'abierta',
        usuario_id: reportador.id,
      });
      const incAbiertaBaja = insertIncidencia(ctx.db, {
        titulo: 'Abierta baja',
        descripcion: 'Tecla ligeramente suelta.',
        prioridad: 'baja',
        estado: 'abierta',
        usuario_id: reportador.id,
      });
      const incProcesoAlta = insertIncidencia(ctx.db, {
        titulo: 'En proceso alta',
        descripcion: 'Lentitud crítica en VPN.',
        prioridad: 'alta',
        estado: 'en_proceso',
        usuario_id: reportador.id,
        asignado_a_id: tecnico.id,
      });
      const incResueltaMedia = insertIncidencia(ctx.db, {
        titulo: 'Resuelta media',
        descripcion: 'Impresora atascada.',
        prioridad: 'media',
        estado: 'resuelta',
        fecha_resolucion: FECHA_ANTIGUA,
        usuario_id: reportador.id,
        asignado_a_id: tecnico.id,
      });

      const resEstadoAbierta = await request(ctx.app).get(
        '/api/incidencias?estado=abierta'
      );
      assert.equal(resEstadoAbierta.status, 200);
      assert.deepEqual(resEstadoAbierta.body, [incAbiertaAlta, incAbiertaBaja]);

      const resEstadoProceso = await request(ctx.app).get(
        '/api/incidencias?estado=en_proceso'
      );
      assert.equal(resEstadoProceso.status, 200);
      assert.deepEqual(resEstadoProceso.body, [incProcesoAlta]);

      const resEstadoResuelta = await request(ctx.app).get(
        '/api/incidencias?estado=resuelta'
      );
      assert.equal(resEstadoResuelta.status, 200);
      assert.deepEqual(resEstadoResuelta.body, [incResueltaMedia]);

      const resPrioridadAlta = await request(ctx.app).get(
        '/api/incidencias?prioridad=alta'
      );
      assert.equal(resPrioridadAlta.status, 200);
      assert.deepEqual(resPrioridadAlta.body, [incAbiertaAlta, incProcesoAlta]);

      const resPrioridadMedia = await request(ctx.app).get(
        '/api/incidencias?prioridad=media'
      );
      assert.equal(resPrioridadMedia.status, 200);
      assert.deepEqual(resPrioridadMedia.body, [incResueltaMedia]);

      const resPrioridadBaja = await request(ctx.app).get(
        '/api/incidencias?prioridad=baja'
      );
      assert.equal(resPrioridadBaja.status, 200);
      assert.deepEqual(resPrioridadBaja.body, [incAbiertaBaja]);

      const resCombinado = await request(ctx.app).get(
        '/api/incidencias?estado=en_proceso&prioridad=alta'
      );
      assert.equal(resCombinado.status, 200);
      assert.deepEqual(resCombinado.body, [incProcesoAlta]);

      const resSinResultados = await request(ctx.app).get(
        '/api/incidencias?estado=resuelta&prioridad=alta'
      );
      assert.equal(resSinResultados.status, 200);
      assert.deepEqual(resSinResultados.body, []);
    });

    for (const [query, campoEsperado] of [
      ['estado=cerrada', 'estado'],
      ['estado=ABIERTA', 'estado'],
      ['prioridad=urgente', 'prioridad'],
      ['prioridad=ALTA', 'prioridad'],
    ]) {
      it(`devuelve 400 VALIDACION ante filtro fuera de catálogo (?${query})`, async () => {
        const res = await request(ctx.app).get(`/api/incidencias?${query}`);

        assert.equal(res.status, 400);
        assertValidationError(res.body, [campoEsperado]);
      });
    }

    it('devuelve 400 VALIDACION acumulando ambos filtros cuando estado y prioridad son inválidos', async () => {
      const res = await request(ctx.app).get(
        '/api/incidencias?estado=cerrada&prioridad=urgente'
      );

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['estado', 'prioridad']);
      assert.equal(res.body.error.detalles.length, 2);
    });

    for (const [query, campoEsperado] of [
      ['orden=asc', 'orden'],
      ['usuario_id=1', 'usuario_id'],
      ['estado=', 'estado'],
      ['prioridad=', 'prioridad'],
      ['estado=%20%20', 'estado'],
      ['prioridad=%09', 'prioridad'],
      ['estado=abierta&estado=resuelta', 'estado'],
      ['estado=abierta&estado=abierta', 'estado'],
      ['prioridad=baja&prioridad=alta', 'prioridad'],
    ]) {
      it(`devuelve 400 VALIDACION ante filtro desconocido, vacío o repetido (?${query})`, async () => {
        const res = await request(ctx.app).get(`/api/incidencias?${query}`);

        assert.equal(res.status, 400);
        assertValidationError(res.body, [campoEsperado]);
      });
    }

    it('acumula en detalles todos los fallos de filtros desconocidos, vacíos e inválidos', async () => {
      const res = await request(ctx.app).get(
        '/api/incidencias?estado=cerrada&prioridad=&orden=asc'
      );

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['estado', 'prioridad', 'orden']);
      assert.equal(res.body.error.detalles.length, 3);
    });
  });

  describe('GET /api/incidencias/:id', () => {
    it('devuelve una incidencia existente por su id', async () => {
      const { reportador, tecnico, equipo } = crearBase(ctx.db);
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Pantalla parpadea',
        descripcion: 'Parpadeo intermitente con HDMI.',
        prioridad: 'media',
        estado: 'en_proceso',
        usuario_id: reportador.id,
        asignado_a_id: tecnico.id,
        equipo_id: equipo.id,
      });

      const res = await request(ctx.app).get(`/api/incidencias/${incidencia.id}`);

      assert.equal(res.status, 200);
      assert.deepEqual(res.body, incidencia);
    });

    it('devuelve 404 NO_ENCONTRADO de recurso cuando el id no existe', async () => {
      const res = await request(ctx.app).get('/api/incidencias/9999');

      assert.equal(res.status, 404);
      assertResourceNotFound(res.body, /incidencia/i);
    });

    for (const idInvalido of ['abc', '0', '-1', '1.5', '1abc']) {
      it(`devuelve 400 VALIDACION cuando :id es "${idInvalido}"`, async () => {
        const res = await request(ctx.app).get(`/api/incidencias/${idInvalido}`);

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['id']);
      });
    }
  });

  describe('POST /api/incidencias', () => {
    it('crea una incidencia mínima (sin equipo_id ni asignado_a_id), abierta y con fecha_creacion del servidor', async () => {
      const { reportador } = crearBase(ctx.db);
      const antesMs = Date.now();

      const res = await request(ctx.app).post('/api/incidencias').send({
        titulo: '  Sin conexión VPN  ',
        descripcion: '  Falla al autenticar desde casa.  ',
        prioridad: 'alta',
        usuario_id: reportador.id,
      });

      const despuesMs = Date.now();

      assert.equal(res.status, 201);
      assert.equal(Number.isInteger(res.body.id) && res.body.id > 0, true);
      assert.equal(Object.hasOwn(res.body, 'fecha_resolucion'), true);
      assert.equal(Object.hasOwn(res.body, 'asignado_a_id'), true);
      assert.equal(Object.hasOwn(res.body, 'equipo_id'), true);
      assertFechaIsoReciente(res.body.fecha_creacion, antesMs, despuesMs);
      assert.deepEqual(res.body, {
        id: res.body.id,
        titulo: 'Sin conexión VPN',
        descripcion: 'Falla al autenticar desde casa.',
        prioridad: 'alta',
        estado: 'abierta',
        fecha_creacion: res.body.fecha_creacion,
        fecha_resolucion: null,
        usuario_id: reportador.id,
        asignado_a_id: null,
        equipo_id: null,
      });

      const enBd = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(res.body.id);
      assert.deepEqual(enBd, res.body);
    });

    it('crea una incidencia con asignado_a_id y equipo_id explícitamente a null', async () => {
      const { reportador } = crearBase(ctx.db);

      const res = await request(ctx.app).post('/api/incidencias').send({
        titulo: 'Correo lento',
        descripcion: 'Tarda en sincronizar buzón.',
        prioridad: 'baja',
        usuario_id: reportador.id,
        asignado_a_id: null,
        equipo_id: null,
      });

      assert.equal(res.status, 201);
      assert.equal(res.body.estado, 'abierta');
      assert.equal(res.body.fecha_resolucion, null);
      assert.equal(res.body.asignado_a_id, null);
      assert.equal(res.body.equipo_id, null);

      const enBd = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(res.body.id);
      assert.deepEqual(enBd, res.body);
    });

    it('permite crear una incidencia con las tres referencias (incluso sobre un equipo asignado a otro usuario)', async () => {
      const { reportador, tecnico, equipo } = crearBase(ctx.db);

      const res = await request(ctx.app).post('/api/incidencias').send({
        titulo: 'Teclado del equipo de Ana',
        descripcion: 'Luis reporta fallo en el portátil asignado a Ana.',
        prioridad: 'media',
        usuario_id: tecnico.id,
        asignado_a_id: reportador.id,
        equipo_id: equipo.id,
      });

      assert.equal(res.status, 201);
      assert.equal(res.body.usuario_id, tecnico.id);
      assert.equal(res.body.asignado_a_id, reportador.id);
      assert.equal(res.body.equipo_id, equipo.id);

      const enBd = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(res.body.id);
      assert.deepEqual(enBd, res.body);
    });

    it('guarda literalmente cadenas con pinta de SQL injection sin afectar la tabla', async () => {
      const { reportador } = crearBase(ctx.db);
      const textoInyeccion = "Fallo'); DROP TABLE incidencias;--";

      const res = await request(ctx.app).post('/api/incidencias').send({
        titulo: textoInyeccion,
        descripcion: textoInyeccion,
        prioridad: 'media',
        usuario_id: reportador.id,
      });

      assert.equal(res.status, 201);
      assert.equal(res.body.titulo, textoInyeccion);
      assert.equal(res.body.descripcion, textoInyeccion);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM incidencias').get();
      assert.equal(total.count, 1);
    });

    it('devuelve 400 VALIDACION con todos los fallos cuando faltan obligatorios o están vacíos', async () => {
      const res = await request(ctx.app).post('/api/incidencias').send({
        titulo: '   ',
        descripcion: '',
      });

      assert.equal(res.status, 400);
      assertValidationError(res.body, [
        'titulo',
        'descripcion',
        'prioridad',
        'usuario_id',
      ]);
      assert.equal(res.body.error.detalles.length, 4);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM incidencias').get();
      assert.equal(total.count, 0);
    });

    for (const prioridadInvalida of ['urgente', 'ALTA', '', null, 123]) {
      it(`devuelve 400 VALIDACION cuando prioridad es ${JSON.stringify(prioridadInvalida)}`, async () => {
        const { reportador } = crearBase(ctx.db);

        const res = await request(ctx.app).post('/api/incidencias').send({
          titulo: 'Incidencia test',
          descripcion: 'Detalle test',
          prioridad: prioridadInvalida,
          usuario_id: reportador.id,
        });

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['prioridad']);

        const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM incidencias').get();
        assert.equal(total.count, 0);
      });
    }

    it('rechaza tipos incorrectos en titulo y descripcion devolviendo todos los fallos', async () => {
      const { reportador } = crearBase(ctx.db);

      const res = await request(ctx.app).post('/api/incidencias').send({
        titulo: 123,
        descripcion: ['texto'],
        prioridad: 'media',
        usuario_id: reportador.id,
      });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['titulo', 'descripcion']);
      assert.equal(res.body.error.detalles.length, 2);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM incidencias').get();
      assert.equal(total.count, 0);
    });

    for (const idInvalido of ['1', 0, -1, 1.5, true]) {
      it(`devuelve 400 VALIDACION cuando las claves foráneas son ${JSON.stringify(idInvalido)}`, async () => {
        const res = await request(ctx.app).post('/api/incidencias').send({
          titulo: 'Incidencia IDs',
          descripcion: 'Validando tipos de ID',
          prioridad: 'media',
          usuario_id: idInvalido,
          asignado_a_id: idInvalido,
          equipo_id: idInvalido,
        });

        assert.equal(res.status, 400);
        assertValidationError(res.body, [
          'usuario_id',
          'asignado_a_id',
          'equipo_id',
        ]);
        assert.equal(res.body.error.detalles.length, 3);

        const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM incidencias').get();
        assert.equal(total.count, 0);
      });
    }

    it('devuelve 400 VALIDACION cuando usuario_id es null', async () => {
      const res = await request(ctx.app).post('/api/incidencias').send({
        titulo: 'Sin reportador',
        descripcion: 'usuario_id no puede ser null.',
        prioridad: 'baja',
        usuario_id: null,
      });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['usuario_id']);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM incidencias').get();
      assert.equal(total.count, 0);
    });

    it('devuelve las tres claves foráneas inexistentes a la vez en error.detalles', async () => {
      const res = await request(ctx.app).post('/api/incidencias').send({
        titulo: 'Referencias inexistentes',
        descripcion: 'Ninguna de las tres FK existe.',
        prioridad: 'alta',
        usuario_id: 9997,
        asignado_a_id: 9998,
        equipo_id: 9999,
      });

      assert.equal(res.status, 400);
      assertValidationError(res.body, [
        'usuario_id',
        'asignado_a_id',
        'equipo_id',
      ]);
      assert.equal(res.body.error.detalles.length, 3);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM incidencias').get();
      assert.equal(total.count, 0);
    });

    it('acumula errores de campos junto con clave foránea inexistente en POST', async () => {
      const res = await request(ctx.app).post('/api/incidencias').send({
        titulo: '   ',
        descripcion: 'Detalle válido',
        prioridad: 'urgente',
        usuario_id: 9999,
      });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['titulo', 'prioridad', 'usuario_id']);
      assert.equal(res.body.error.detalles.length, 3);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM incidencias').get();
      assert.equal(total.count, 0);
    });

    it('rechaza fecha_creacion, fecha_resolucion, estado y campos desconocidos incluido id en POST', async () => {
      const { reportador } = crearBase(ctx.db);

      const res = await request(ctx.app).post('/api/incidencias').send({
        id: 10,
        titulo: 'Intento manipular servidor',
        descripcion: 'Incluye campos gestionados por el servidor.',
        prioridad: 'media',
        usuario_id: reportador.id,
        estado: 'abierta',
        fecha_creacion: FECHA_ANTIGUA,
        fecha_resolucion: FECHA_ANTIGUA,
        extra: 'no-permitido',
      });

      assert.equal(res.status, 400);
      assertValidationError(res.body, [
        'id',
        'estado',
        'fecha_creacion',
        'fecha_resolucion',
        'extra',
      ]);
      assert.equal(res.body.error.detalles.length, 5);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM incidencias').get();
      assert.equal(total.count, 0);
    });

    it('devuelve 400 VALIDACION ante cuerpo ausente o no objeto en POST', async () => {
      const resAusente = await request(ctx.app).post('/api/incidencias');
      assert.equal(resAusente.status, 400);
      assertValidationError(resAusente.body);

      const resVacio = await request(ctx.app)
        .post('/api/incidencias')
        .set('Content-Type', 'application/json');
      assert.equal(resVacio.status, 400);
      assertValidationError(resVacio.body);

      for (const payload of ['[]', '"texto"', '123', 'true', 'null']) {
        const res = await request(ctx.app)
          .post('/api/incidencias')
          .set('Content-Type', 'application/json')
          .send(payload);

        assert.equal(res.status, 400);
        assertValidationError(res.body);
      }

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM incidencias').get();
      assert.equal(total.count, 0);
    });

    it('devuelve 400 JSON_INVALIDO solo cuando el JSON está malformado', async () => {
      const res = await request(ctx.app)
        .post('/api/incidencias')
        .set('Content-Type', 'application/json')
        .send('{"titulo": "Fallo"');

      assert.equal(res.status, 400);
      assertErrorFormat(res.body, 'JSON_INVALIDO');

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM incidencias').get();
      assert.equal(total.count, 0);
    });
  });

  describe('PATCH /api/incidencias/:id', () => {
    it('actualiza parcialmente titulo, descripcion o prioridad manteniendo el resto intacto', async () => {
      const { reportador, tecnico, equipo } = crearBase(ctx.db);
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Fallo inicial',
        descripcion: 'Descripción inicial.',
        prioridad: 'baja',
        estado: 'abierta',
        usuario_id: reportador.id,
        asignado_a_id: tecnico.id,
        equipo_id: equipo.id,
      });

      const res = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({
          titulo: '  Fallo actualizado  ',
          prioridad: 'alta',
        });

      assert.equal(res.status, 200);
      const esperado = {
        ...incidencia,
        titulo: 'Fallo actualizado',
        prioridad: 'alta',
      };
      assert.deepEqual(res.body, esperado);

      const enBd = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(incidencia.id);
      assert.deepEqual(enBd, esperado);
    });

    it('asigna y desasigna asignado_a_id y equipo_id con null', async () => {
      const { reportador, tecnico, equipo } = crearBase(ctx.db);
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Incidencia sin asignar',
        descripcion: 'Probando asignación y desasignación.',
        prioridad: 'media',
        estado: 'abierta',
        usuario_id: reportador.id,
        asignado_a_id: null,
        equipo_id: null,
      });

      const resAsignar = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({
          asignado_a_id: tecnico.id,
          equipo_id: equipo.id,
        });
      assert.equal(resAsignar.status, 200);
      assert.equal(resAsignar.body.asignado_a_id, tecnico.id);
      assert.equal(resAsignar.body.equipo_id, equipo.id);

      const enBdAsignada = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(incidencia.id);
      assert.equal(enBdAsignada.asignado_a_id, tecnico.id);
      assert.equal(enBdAsignada.equipo_id, equipo.id);

      const resDesasignar = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({
          asignado_a_id: null,
          equipo_id: null,
        });
      assert.equal(resDesasignar.status, 200);
      assert.equal(Object.hasOwn(resDesasignar.body, 'asignado_a_id'), true);
      assert.equal(Object.hasOwn(resDesasignar.body, 'equipo_id'), true);
      assert.equal(resDesasignar.body.asignado_a_id, null);
      assert.equal(resDesasignar.body.equipo_id, null);

      const enBdDesasignada = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(incidencia.id);
      assert.equal(enBdDesasignada.asignado_a_id, null);
      assert.equal(enBdDesasignada.equipo_id, null);
    });

    it('al pasar estado a resuelta junto con titulo y asignado_a_id aplica los tres cambios y rellena fecha_resolucion', async () => {
      const { reportador, tecnico } = crearBase(ctx.db);
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Título previo',
        descripcion: 'Problema pendiente.',
        prioridad: 'media',
        estado: 'abierta',
        fecha_resolucion: null,
        usuario_id: reportador.id,
        asignado_a_id: null,
      });

      const antesMs = Date.now();
      const res = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({
          estado: 'resuelta',
          titulo: '  Título cerrado  ',
          asignado_a_id: tecnico.id,
        });
      const despuesMs = Date.now();

      assert.equal(res.status, 200);
      assertFechaIsoReciente(res.body.fecha_resolucion, antesMs, despuesMs);
      const esperado = {
        ...incidencia,
        estado: 'resuelta',
        titulo: 'Título cerrado',
        asignado_a_id: tecnico.id,
        fecha_resolucion: res.body.fecha_resolucion,
      };
      assert.deepEqual(res.body, esperado);

      const enBd = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(incidencia.id);
      assert.deepEqual(enBd, esperado);
    });

    it('permite transiciones libres entre abierta, en_proceso y resuelta', async () => {
      const { reportador } = crearBase(ctx.db);
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Transiciones',
        descripcion: 'Probando todos los cambios de estado.',
        prioridad: 'media',
        estado: 'abierta',
        usuario_id: reportador.id,
      });

      const secuencia = [
        'en_proceso',
        'resuelta',
        'en_proceso',
        'abierta',
        'resuelta',
        'abierta',
      ];
      for (const estado of secuencia) {
        const res = await request(ctx.app)
          .patch(`/api/incidencias/${incidencia.id}`)
          .send({ estado });
        assert.equal(res.status, 200);
        assert.equal(res.body.estado, estado);
        if (estado === 'resuelta') {
          assert.match(res.body.fecha_resolucion, ISO_UTC_REGEX);
        } else {
          assert.equal(res.body.fecha_resolucion, null);
        }
      }
    });

    describe('gestión de fecha_resolucion (con fecha antigua fija en BD)', () => {
      it('se rellena al resolver desde abierta', async () => {
        const { reportador } = crearBase(ctx.db);
        const incidencia = insertIncidencia(ctx.db, {
          titulo: 'Pendiente',
          descripcion: 'Se va a resolver.',
          prioridad: 'alta',
          estado: 'abierta',
          fecha_resolucion: null,
          usuario_id: reportador.id,
        });

        const antesMs = Date.now();
        const res = await request(ctx.app)
          .patch(`/api/incidencias/${incidencia.id}`)
          .send({ estado: 'resuelta' });
        const despuesMs = Date.now();

        assert.equal(res.status, 200);
        assert.equal(res.body.estado, 'resuelta');
        assertFechaIsoReciente(res.body.fecha_resolucion, antesMs, despuesMs);

        const enBd = ctx.db
          .prepare('SELECT estado, fecha_resolucion FROM incidencias WHERE id = ?')
          .get(incidencia.id);
        assert.equal(enBd.estado, 'resuelta');
        assert.equal(enBd.fecha_resolucion, res.body.fecha_resolucion);
      });

      it('no cambia si ya está resuelta y se edita otro campo', async () => {
        const { reportador } = crearBase(ctx.db);
        const incidencia = insertIncidencia(ctx.db, {
          titulo: 'Ya resuelta',
          descripcion: 'Cerrada hace tiempo.',
          prioridad: 'media',
          estado: 'resuelta',
          fecha_resolucion: FECHA_ANTIGUA,
          usuario_id: reportador.id,
        });

        const res = await request(ctx.app)
          .patch(`/api/incidencias/${incidencia.id}`)
          .send({ titulo: 'Ya resuelta (editada)', prioridad: 'baja' });

        assert.equal(res.status, 200);
        assert.equal(res.body.estado, 'resuelta');
        assert.equal(res.body.fecha_resolucion, FECHA_ANTIGUA);

        const enBd = ctx.db
          .prepare('SELECT fecha_resolucion FROM incidencias WHERE id = ?')
          .get(incidencia.id);
        assert.equal(enBd.fecha_resolucion, FECHA_ANTIGUA);
      });

      it('no cambia si ya está resuelta y se reenvía estado "resuelta"', async () => {
        const { reportador } = crearBase(ctx.db);
        const incidencia = insertIncidencia(ctx.db, {
          titulo: 'Ya resuelta',
          descripcion: 'Reenvío idempotente.',
          prioridad: 'alta',
          estado: 'resuelta',
          fecha_resolucion: FECHA_ANTIGUA,
          usuario_id: reportador.id,
        });

        const res = await request(ctx.app)
          .patch(`/api/incidencias/${incidencia.id}`)
          .send({ estado: 'resuelta' });

        assert.equal(res.status, 200);
        assert.equal(res.body.estado, 'resuelta');
        assert.equal(res.body.fecha_resolucion, FECHA_ANTIGUA);

        const enBd = ctx.db
          .prepare('SELECT fecha_resolucion FROM incidencias WHERE id = ?')
          .get(incidencia.id);
        assert.equal(enBd.fecha_resolucion, FECHA_ANTIGUA);
      });

      for (const estadoReapertura of ['abierta', 'en_proceso']) {
        it(`se borra al reabrir (resuelta -> ${estadoReapertura})`, async () => {
          const { reportador } = crearBase(ctx.db);
          const incidencia = insertIncidencia(ctx.db, {
            titulo: 'Resuelta antigua',
            descripcion: 'Se reabre por reincidencia.',
            prioridad: 'media',
            estado: 'resuelta',
            fecha_resolucion: FECHA_ANTIGUA,
            usuario_id: reportador.id,
          });

          const res = await request(ctx.app)
            .patch(`/api/incidencias/${incidencia.id}`)
            .send({ estado: estadoReapertura });

          assert.equal(res.status, 200);
          assert.equal(res.body.estado, estadoReapertura);
          assert.equal(res.body.fecha_resolucion, null);

          const enBd = ctx.db
            .prepare('SELECT estado, fecha_resolucion FROM incidencias WHERE id = ?')
            .get(incidencia.id);
          assert.equal(enBd.estado, estadoReapertura);
          assert.equal(enBd.fecha_resolucion, null);
        });
      }

      it('al reabrir y volver a resolver sustituye la fecha antigua por una nueva fecha actual', async () => {
        const { reportador } = crearBase(ctx.db);
        const incidencia = insertIncidencia(ctx.db, {
          titulo: 'Reincidente',
          descripcion: 'Se cerró en 2020 y vuelve a fallar.',
          prioridad: 'alta',
          estado: 'resuelta',
          fecha_resolucion: FECHA_ANTIGUA,
          usuario_id: reportador.id,
        });

        const resReabrir = await request(ctx.app)
          .patch(`/api/incidencias/${incidencia.id}`)
          .send({ estado: 'abierta' });
        assert.equal(resReabrir.status, 200);
        assert.equal(resReabrir.body.fecha_resolucion, null);

        const antesMs = Date.now();
        const resResolver = await request(ctx.app)
          .patch(`/api/incidencias/${incidencia.id}`)
          .send({ estado: 'resuelta' });
        const despuesMs = Date.now();

        assert.equal(resResolver.status, 200);
        assert.equal(resResolver.body.estado, 'resuelta');
        assert.notEqual(resResolver.body.fecha_resolucion, FECHA_ANTIGUA);
        assertFechaIsoReciente(resResolver.body.fecha_resolucion, antesMs, despuesMs);

        const enBd = ctx.db
          .prepare('SELECT estado, fecha_resolucion FROM incidencias WHERE id = ?')
          .get(incidencia.id);
        assert.equal(enBd.estado, 'resuelta');
        assert.equal(enBd.fecha_resolucion, resResolver.body.fecha_resolucion);
      });
    });

    it('PATCH con estado "resuelta" y otro campo inválido da 400 y no cambia estado ni fecha_resolucion en BD', async () => {
      const { reportador } = crearBase(ctx.db);
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Incidencia intacta',
        descripcion: 'No debe resolverse si otro campo falla.',
        prioridad: 'media',
        estado: 'abierta',
        fecha_resolucion: null,
        usuario_id: reportador.id,
      });

      const resCampoInvalido = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({
          estado: 'resuelta',
          titulo: '   ',
        });
      assert.equal(resCampoInvalido.status, 400);
      assertValidationError(resCampoInvalido.body, ['titulo']);

      const enBdTrasCampo = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(incidencia.id);
      assert.deepEqual(enBdTrasCampo, incidencia);

      const resFkInexistente = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({
          estado: 'resuelta',
          equipo_id: 9999,
        });
      assert.equal(resFkInexistente.status, 400);
      assertValidationError(resFkInexistente.body, ['equipo_id']);

      const enBdTrasFk = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(incidencia.id);
      assert.deepEqual(enBdTrasFk, incidencia);
    });

    it('devuelve 400 VALIDACION cuando se intenta enviar usuario_id (inmutable), incluso con el mismo valor', async () => {
      const { reportador, tecnico } = crearBase(ctx.db);
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Incidencia con reportador fijo',
        descripcion: 'usuario_id no se puede modificar.',
        prioridad: 'media',
        estado: 'abierta',
        usuario_id: reportador.id,
      });

      const resMismo = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({ usuario_id: reportador.id });
      assert.equal(resMismo.status, 400);
      assertValidationError(resMismo.body, ['usuario_id']);

      const resDistinto = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({ usuario_id: tecnico.id });
      assert.equal(resDistinto.status, 400);
      assertValidationError(resDistinto.body, ['usuario_id']);

      const enBd = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(incidencia.id);
      assert.deepEqual(enBd, incidencia);
    });

    it('rechaza fecha_creacion, fecha_resolucion y campos desconocidos incluido id en PATCH', async () => {
      const { reportador } = crearBase(ctx.db);
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Control de campos',
        descripcion: 'No acepta fechas ni id.',
        prioridad: 'baja',
        estado: 'abierta',
        usuario_id: reportador.id,
      });

      const res = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({
          id: 50,
          fecha_creacion: FECHA_ANTIGUA,
          fecha_resolucion: FECHA_ANTIGUA,
          extra: 'no-permitido',
        });

      assert.equal(res.status, 400);
      assertValidationError(res.body, [
        'id',
        'fecha_creacion',
        'fecha_resolucion',
        'extra',
      ]);
      assert.equal(res.body.error.detalles.length, 4);

      const enBd = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(incidencia.id);
      assert.deepEqual(enBd, incidencia);
    });

    it('acumula en detalles titulo vacío, usuario_id inmutable y claves foráneas inexistentes en PATCH', async () => {
      const { reportador } = crearBase(ctx.db);
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Combinada',
        descripcion: 'Error múltiple en PATCH.',
        prioridad: 'media',
        estado: 'abierta',
        usuario_id: reportador.id,
      });

      const res = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({
          titulo: '   ',
          usuario_id: 9997,
          asignado_a_id: 9998,
          equipo_id: 9999,
        });

      assert.equal(res.status, 400);
      assertValidationError(res.body, [
        'titulo',
        'usuario_id',
        'asignado_a_id',
        'equipo_id',
      ]);
      assert.equal(res.body.error.detalles.length, 4);

      const enBd = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(incidencia.id);
      assert.deepEqual(enBd, incidencia);
    });

    for (const idInvalido of ['1', 0, -2, 2.5, false]) {
      it(`devuelve 400 VALIDACION en PATCH cuando asignado_a_id y equipo_id son ${JSON.stringify(idInvalido)}`, async () => {
        const { reportador } = crearBase(ctx.db);
        const incidencia = insertIncidencia(ctx.db, {
          titulo: 'Tipos ID PATCH',
          descripcion: 'Comprobando validación de IDs.',
          prioridad: 'media',
          estado: 'abierta',
          usuario_id: reportador.id,
        });

        const res = await request(ctx.app)
          .patch(`/api/incidencias/${incidencia.id}`)
          .send({
            asignado_a_id: idInvalido,
            equipo_id: idInvalido,
          });

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['asignado_a_id', 'equipo_id']);
        assert.equal(res.body.error.detalles.length, 2);

        const enBd = ctx.db
          .prepare('SELECT * FROM incidencias WHERE id = ?')
          .get(incidencia.id);
        assert.deepEqual(enBd, incidencia);
      });
    }

    it('devuelve 400 VALIDACION cuando campos obligatorios se envían a null, espacios o valor inválido', async () => {
      const { reportador } = crearBase(ctx.db);
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Campos obligatorios',
        descripcion: 'No admiten null ni vacíos.',
        prioridad: 'media',
        estado: 'abierta',
        usuario_id: reportador.id,
      });

      const resNull = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({
          titulo: null,
          descripcion: null,
          prioridad: null,
          estado: null,
        });
      assert.equal(resNull.status, 400);
      assertValidationError(resNull.body, [
        'titulo',
        'descripcion',
        'prioridad',
        'estado',
      ]);
      assert.equal(resNull.body.error.detalles.length, 4);

      const resInvalidos = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({
          titulo: '   ',
          descripcion: '\t ',
          prioridad: 'critica',
          estado: 'cerrada',
        });
      assert.equal(resInvalidos.status, 400);
      assertValidationError(resInvalidos.body, [
        'titulo',
        'descripcion',
        'prioridad',
        'estado',
      ]);
      assert.equal(resInvalidos.body.error.detalles.length, 4);

      const enBd = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(incidencia.id);
      assert.deepEqual(enBd, incidencia);
    });

    it('devuelve 400 VALIDACION ante PATCH vacío, cuerpo ausente o no objeto y 400 JSON_INVALIDO si está malformado', async () => {
      const { reportador } = crearBase(ctx.db);
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Base PATCH',
        descripcion: 'Sin cambios.',
        prioridad: 'baja',
        estado: 'abierta',
        usuario_id: reportador.id,
      });

      const resVacio = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .send({});
      assert.equal(resVacio.status, 400);
      assertValidationError(resVacio.body);

      const resAusente = await request(ctx.app).patch(
        `/api/incidencias/${incidencia.id}`
      );
      assert.equal(resAusente.status, 400);
      assertValidationError(resAusente.body);

      for (const payload of ['[]', '"texto"', '123', 'true', 'null']) {
        const res = await request(ctx.app)
          .patch(`/api/incidencias/${incidencia.id}`)
          .set('Content-Type', 'application/json')
          .send(payload);
        assert.equal(res.status, 400);
        assertValidationError(res.body);
      }

      const resJsonMalo = await request(ctx.app)
        .patch(`/api/incidencias/${incidencia.id}`)
        .set('Content-Type', 'application/json')
        .send('{"titulo": "Mal"');
      assert.equal(resJsonMalo.status, 400);
      assertErrorFormat(resJsonMalo.body, 'JSON_INVALIDO');

      const enBd = ctx.db
        .prepare('SELECT * FROM incidencias WHERE id = ?')
        .get(incidencia.id);
      assert.deepEqual(enBd, incidencia);
    });

    it('respeta el orden en PATCH: :id inválido -> 400, :id inexistente -> 404 (antes de validar cuerpo)', async () => {
      const resInvalido = await request(ctx.app)
        .patch('/api/incidencias/abc')
        .send({});
      assert.equal(resInvalido.status, 400);
      assertValidationError(resInvalido.body, ['id']);

      const resNoExiste = await request(ctx.app)
        .patch('/api/incidencias/9999')
        .send({});
      assert.equal(resNoExiste.status, 404);
      assertResourceNotFound(resNoExiste.body, /incidencia/i);
    });
  });

  describe('DELETE /api/incidencias/:id', () => {
    it('elimina una incidencia sin comentarios devolviendo 204 sin cuerpo', async () => {
      const { reportador } = crearBase(ctx.db);
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Temporal',
        descripcion: 'Se eliminará.',
        prioridad: 'baja',
        estado: 'abierta',
        usuario_id: reportador.id,
      });

      const res = await request(ctx.app).delete(`/api/incidencias/${incidencia.id}`);

      assert.equal(res.status, 204);
      assert.equal(res.text, '');
      assert.equal(
        ctx.db.prepare('SELECT * FROM incidencias WHERE id = ?').get(incidencia.id),
        undefined
      );
    });

    it('borrar una incidencia elimina sus comentarios (CASCADE) y no afecta a los de otras incidencias', async () => {
      const { reportador, tecnico, equipo } = crearBase(ctx.db);
      const incABorrar = insertIncidencia(ctx.db, {
        titulo: 'Incidencia a borrar',
        descripcion: 'Tiene dos comentarios.',
        prioridad: 'alta',
        estado: 'abierta',
        usuario_id: reportador.id,
        equipo_id: equipo.id,
      });
      const incOtra = insertIncidencia(ctx.db, {
        titulo: 'Otra incidencia',
        descripcion: 'Debe conservar sus comentarios.',
        prioridad: 'media',
        estado: 'en_proceso',
        usuario_id: reportador.id,
        asignado_a_id: tecnico.id,
      });

      insertComentario(ctx.db, {
        texto: 'Primer comentario de la borrada',
        incidencia_id: incABorrar.id,
        usuario_id: reportador.id,
      });
      insertComentario(ctx.db, {
        texto: 'Segundo comentario de la borrada',
        incidencia_id: incABorrar.id,
        usuario_id: tecnico.id,
      });
      const comentarioAjeno = insertComentario(ctx.db, {
        texto: 'Comentario de la otra incidencia',
        incidencia_id: incOtra.id,
        usuario_id: tecnico.id,
      });

      const res = await request(ctx.app).delete(`/api/incidencias/${incABorrar.id}`);

      assert.equal(res.status, 204);
      assert.equal(res.text, '');
      assert.equal(
        ctx.db.prepare('SELECT * FROM incidencias WHERE id = ?').get(incABorrar.id),
        undefined
      );
      assert.deepEqual(
        ctx.db
          .prepare('SELECT * FROM comentarios WHERE incidencia_id = ?')
          .all(incABorrar.id),
        []
      );
      assert.deepEqual(
        ctx.db
          .prepare('SELECT * FROM comentarios WHERE incidencia_id = ?')
          .all(incOtra.id),
        [comentarioAjeno]
      );
      assert.deepEqual(
        ctx.db.prepare('SELECT * FROM incidencias WHERE id = ?').get(incOtra.id),
        incOtra
      );
      assert.ok(
        ctx.db.prepare('SELECT id FROM usuarios WHERE id = ?').get(reportador.id)
      );
      assert.ok(
        ctx.db.prepare('SELECT id FROM usuarios WHERE id = ?').get(tecnico.id)
      );
      assert.ok(ctx.db.prepare('SELECT id FROM equipos WHERE id = ?').get(equipo.id));
    });

    it('devuelve 400 VALIDACION para :id inválido y 404 NO_ENCONTRADO de recurso si no existe', async () => {
      const resInvalido = await request(ctx.app).delete('/api/incidencias/-5');
      assert.equal(resInvalido.status, 400);
      assertValidationError(resInvalido.body, ['id']);

      const resNoExiste = await request(ctx.app).delete('/api/incidencias/9999');
      assert.equal(resNoExiste.status, 404);
      assertResourceNotFound(resNoExiste.body, /incidencia/i);
    });
  });
});
