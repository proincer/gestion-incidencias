import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import request from 'supertest';
import {
  assertErrorFormat,
  assertResourceNotFound,
  assertValidationError,
  createTestContext,
  insertEquipo,
  insertIncidencia,
  insertUsuario,
} from './helpers/testDb.js';

describe('API /api/equipos', () => {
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

  describe('GET /api/equipos', () => {
    it('devuelve una lista vacía cuando no hay equipos', async () => {
      const res = await request(ctx.app).get('/api/equipos');

      assert.equal(res.status, 200);
      assert.deepEqual(res.body, []);
    });

    it('lista todos los equipos existentes (asignados y sin asignar)', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'Ana López',
        email: 'ana@empresa.es',
        departamento: 'IT',
      });
      const equipo1 = insertEquipo(ctx.db, {
        nombre: 'Portátil 01',
        tipo: 'Portátil',
        numero_serie: 'SN-001',
        usuario_id: usuario.id,
      });
      const equipo2 = insertEquipo(ctx.db, {
        nombre: 'Impresora Planta 1',
        tipo: 'Impresora',
        numero_serie: 'SN-002',
        usuario_id: null,
      });

      const res = await request(ctx.app).get('/api/equipos');

      assert.equal(res.status, 200);
      assert.deepEqual(res.body, [equipo1, equipo2]);
    });
  });

  describe('GET /api/equipos/:id', () => {
    it('devuelve un equipo existente por su id', async () => {
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Monitor 27',
        tipo: 'Monitor',
        numero_serie: 'SN-MON-27',
        usuario_id: null,
      });

      const res = await request(ctx.app).get(`/api/equipos/${equipo.id}`);

      assert.equal(res.status, 200);
      assert.deepEqual(res.body, equipo);
    });

    it('devuelve 404 NO_ENCONTRADO de recurso cuando el id no existe', async () => {
      const res = await request(ctx.app).get('/api/equipos/9999');

      assert.equal(res.status, 404);
      assertResourceNotFound(res.body, /equipo/i);
    });

    for (const idInvalido of ['abc', '0', '-1', '1.5', '1abc']) {
      it(`devuelve 400 VALIDACION cuando :id es "${idInvalido}"`, async () => {
        const res = await request(ctx.app).get(`/api/equipos/${idInvalido}`);

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['id']);
      });
    }
  });

  describe('POST /api/equipos', () => {
    it('crea un equipo sin usuario_id devolviendo usuario_id: null y normalizando numero_serie', async () => {
      const res = await request(ctx.app).post('/api/equipos').send({
        nombre: '  Portátil Desarrollo 01  ',
        tipo: '  Portátil  ',
        numero_serie: '  sn-dev-001  ',
      });

      assert.equal(res.status, 201);
      assert.equal(Number.isInteger(res.body.id) && res.body.id > 0, true);
      assert.equal(Object.hasOwn(res.body, 'usuario_id'), true);
      assert.equal(res.body.usuario_id, null);
      assert.deepEqual(res.body, {
        id: res.body.id,
        nombre: 'Portátil Desarrollo 01',
        tipo: 'Portátil',
        numero_serie: 'SN-DEV-001',
        usuario_id: null,
      });

      const enBd = ctx.db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(res.body.id);
      assert.deepEqual(enBd, res.body);
    });

    it('crea un equipo con usuario_id: null explícito', async () => {
      const res = await request(ctx.app).post('/api/equipos').send({
        nombre: 'Switch Principal',
        tipo: 'Red',
        numero_serie: 'sn-sw-01',
        usuario_id: null,
      });

      assert.equal(res.status, 201);
      assert.equal(res.body.numero_serie, 'SN-SW-01');
      assert.equal(res.body.usuario_id, null);

      const enBd = ctx.db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(res.body.id);
      assert.deepEqual(enBd, res.body);
    });

    it('crea un equipo asignado a un usuario existente', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'Carlos Ruiz',
        email: 'carlos@empresa.es',
        departamento: 'Desarrollo',
      });

      const res = await request(ctx.app).post('/api/equipos').send({
        nombre: 'Portátil Carlos',
        tipo: 'Portátil',
        numero_serie: 'sn-car-01',
        usuario_id: usuario.id,
      });

      assert.equal(res.status, 201);
      assert.equal(res.body.usuario_id, usuario.id);
      assert.equal(res.body.numero_serie, 'SN-CAR-01');

      const enBd = ctx.db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(res.body.id);
      assert.deepEqual(enBd, res.body);
    });

    it('devuelve 400 VALIDACION con todos los fallos cuando faltan obligatorios o son vacíos', async () => {
      const res = await request(ctx.app).post('/api/equipos').send({
        nombre: '   ',
        tipo: '',
      });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['nombre', 'tipo', 'numero_serie']);
      assert.equal(res.body.error.detalles.length, 3);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM equipos').get();
      assert.equal(total.count, 0);
    });

    for (const usuarioIdInvalido of ['1', 0, -3, 1.5, true]) {
      it(`devuelve 400 VALIDACION cuando usuario_id es ${JSON.stringify(usuarioIdInvalido)}`, async () => {
        const res = await request(ctx.app).post('/api/equipos').send({
          nombre: 'Portátil Test',
          tipo: 'Portátil',
          numero_serie: 'SN-TEST-ID',
          usuario_id: usuarioIdInvalido,
        });

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['usuario_id']);

        const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM equipos').get();
        assert.equal(total.count, 0);
      });
    }

    it('devuelve 400 VALIDACION cuando usuario_id no existe en la BD', async () => {
      const res = await request(ctx.app).post('/api/equipos').send({
        nombre: 'Portátil Fantasma',
        tipo: 'Portátil',
        numero_serie: 'SN-FK-999',
        usuario_id: 9999,
      });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['usuario_id']);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM equipos').get();
      assert.equal(total.count, 0);
    });

    it('devuelve todos los fallos en POST cuando coinciden nombre vacío y usuario_id inexistente', async () => {
      const res = await request(ctx.app).post('/api/equipos').send({
        nombre: '',
        tipo: 'Portátil',
        numero_serie: 'SN-COMB-01',
        usuario_id: 9999,
      });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['nombre', 'usuario_id']);
      assert.equal(res.body.error.detalles.length, 2);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM equipos').get();
      assert.equal(total.count, 0);
    });

    it('rechaza campos desconocidos incluido id y devuelve todos los errores', async () => {
      const res = await request(ctx.app).post('/api/equipos').send({
        id: 50,
        nombre: 'Equipo X',
        tipo: 'Monitor',
        numero_serie: 'SN-X-01',
        usuario_id: '1',
        ubicacion: 'Planta 3',
      });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['id', 'usuario_id', 'ubicacion']);
      assert.equal(res.body.error.detalles.length, 3);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM equipos').get();
      assert.equal(total.count, 0);
    });

    it('devuelve 400 VALIDACION cuando falta el cuerpo o no es un objeto JSON', async () => {
      const resAusente = await request(ctx.app).post('/api/equipos');
      assert.equal(resAusente.status, 400);
      assertValidationError(resAusente.body);

      const resVacio = await request(ctx.app)
        .post('/api/equipos')
        .set('Content-Type', 'application/json');
      assert.equal(resVacio.status, 400);
      assertValidationError(resVacio.body);

      for (const payload of ['[]', '"texto"', '123', 'true', 'null']) {
        const res = await request(ctx.app)
          .post('/api/equipos')
          .set('Content-Type', 'application/json')
          .send(payload);

        assert.equal(res.status, 400);
        assertValidationError(res.body);
      }

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM equipos').get();
      assert.equal(total.count, 0);
    });

    it('devuelve 400 JSON_INVALIDO solo cuando el JSON está malformado', async () => {
      const res = await request(ctx.app)
        .post('/api/equipos')
        .set('Content-Type', 'application/json')
        .send('{"nombre": "Portátil"');

      assert.equal(res.status, 400);
      assertErrorFormat(res.body, 'JSON_INVALIDO');

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM equipos').get();
      assert.equal(total.count, 0);
    });

    it('devuelve 409 CONFLICTO al duplicar numero_serie con distintas mayúsculas y espacios', async () => {
      insertEquipo(ctx.db, {
        nombre: 'Original',
        tipo: 'Portátil',
        numero_serie: 'SN-ABC-123',
        usuario_id: null,
      });

      const res = await request(ctx.app).post('/api/equipos').send({
        nombre: 'Duplicado',
        tipo: 'Monitor',
        numero_serie: '  sn-abc-123  ',
      });

      assert.equal(res.status, 409);
      assertErrorFormat(res.body, 'CONFLICTO');

      const equipos = ctx.db.prepare('SELECT * FROM equipos').all();
      assert.equal(equipos.length, 1);
      assert.equal(equipos[0].nombre, 'Original');
    });
  });

  describe('PATCH /api/equipos/:id', () => {
    it('actualiza parcialmente campos de texto manteniendo el resto intacto', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'Laura',
        email: 'laura@empresa.es',
        departamento: 'IT',
      });
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Portátil Laura',
        tipo: 'Portátil',
        numero_serie: 'SN-LAU-01',
        usuario_id: usuario.id,
      });

      const res = await request(ctx.app)
        .patch(`/api/equipos/${equipo.id}`)
        .send({ nombre: '  Portátil Laura Pro  ' });

      assert.equal(res.status, 200);
      const esperado = { ...equipo, nombre: 'Portátil Laura Pro' };
      assert.deepEqual(res.body, esperado);

      const enBd = ctx.db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(equipo.id);
      assert.deepEqual(enBd, esperado);
    });

    it('normaliza numero_serie y permite guardar el mismo en minúsculas sin dar 409', async () => {
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Impresora',
        tipo: 'Impresora',
        numero_serie: 'SN-IMP-01',
        usuario_id: null,
      });

      const res = await request(ctx.app)
        .patch(`/api/equipos/${equipo.id}`)
        .send({ numero_serie: '  sn-imp-01  ' });

      assert.equal(res.status, 200);
      assert.equal(res.body.numero_serie, 'SN-IMP-01');

      const enBd = ctx.db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(equipo.id);
      assert.equal(enBd.numero_serie, 'SN-IMP-01');
    });

    it('asigna un usuario_id existente y luego permite desasignarlo con usuario_id: null', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'Pedro',
        email: 'pedro@empresa.es',
        departamento: 'Soporte',
      });
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Portátil Libre',
        tipo: 'Portátil',
        numero_serie: 'SN-LIB-01',
        usuario_id: null,
      });

      const resAsignar = await request(ctx.app)
        .patch(`/api/equipos/${equipo.id}`)
        .send({ usuario_id: usuario.id });
      assert.equal(resAsignar.status, 200);
      assert.equal(resAsignar.body.usuario_id, usuario.id);
      assert.equal(
        ctx.db.prepare('SELECT usuario_id FROM equipos WHERE id = ?').get(equipo.id)
          .usuario_id,
        usuario.id
      );

      const resDesasignar = await request(ctx.app)
        .patch(`/api/equipos/${equipo.id}`)
        .send({ usuario_id: null });
      assert.equal(resDesasignar.status, 200);
      assert.equal(Object.hasOwn(resDesasignar.body, 'usuario_id'), true);
      assert.equal(resDesasignar.body.usuario_id, null);
      assert.equal(
        ctx.db.prepare('SELECT usuario_id FROM equipos WHERE id = ?').get(equipo.id)
          .usuario_id,
        null
      );
    });

    it('devuelve 409 CONFLICTO si numero_serie ya pertenece a otro equipo (distintas mayúsculas)', async () => {
      insertEquipo(ctx.db, {
        nombre: 'Equipo Uno',
        tipo: 'Portátil',
        numero_serie: 'SN-UNO-01',
        usuario_id: null,
      });
      const equipo2 = insertEquipo(ctx.db, {
        nombre: 'Equipo Dos',
        tipo: 'Portátil',
        numero_serie: 'SN-DOS-02',
        usuario_id: null,
      });

      const res = await request(ctx.app)
        .patch(`/api/equipos/${equipo2.id}`)
        .send({ numero_serie: 'sn-uno-01' });

      assert.equal(res.status, 409);
      assertErrorFormat(res.body, 'CONFLICTO');

      const enBd = ctx.db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(equipo2.id);
      assert.deepEqual(enBd, equipo2);
    });

    it('devuelve 400 VALIDACION cuando un campo obligatorio se envía a null o solo espacios', async () => {
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Monitor Sala',
        tipo: 'Monitor',
        numero_serie: 'SN-SALA-01',
        usuario_id: null,
      });

      const resNull = await request(ctx.app)
        .patch(`/api/equipos/${equipo.id}`)
        .send({
          nombre: null,
          tipo: null,
          numero_serie: null,
        });
      assert.equal(resNull.status, 400);
      assertValidationError(resNull.body, ['nombre', 'tipo', 'numero_serie']);
      assert.equal(resNull.body.error.detalles.length, 3);

      const resEspacios = await request(ctx.app)
        .patch(`/api/equipos/${equipo.id}`)
        .send({
          nombre: '   ',
          tipo: '  \t ',
          numero_serie: '   ',
        });
      assert.equal(resEspacios.status, 400);
      assertValidationError(resEspacios.body, ['nombre', 'tipo', 'numero_serie']);
      assert.equal(resEspacios.body.error.detalles.length, 3);

      const enBd = ctx.db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(equipo.id);
      assert.deepEqual(enBd, equipo);
    });

    for (const usuarioIdInvalido of ['1', 0, -2, 2.5, false]) {
      it(`devuelve 400 VALIDACION en PATCH cuando usuario_id es ${JSON.stringify(usuarioIdInvalido)}`, async () => {
        const equipo = insertEquipo(ctx.db, {
          nombre: 'Equipo Fijo',
          tipo: 'Sobremesa',
          numero_serie: 'SN-FIJ-01',
          usuario_id: null,
        });

        const res = await request(ctx.app)
          .patch(`/api/equipos/${equipo.id}`)
          .send({ usuario_id: usuarioIdInvalido });

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['usuario_id']);

        const enBd = ctx.db
          .prepare('SELECT * FROM equipos WHERE id = ?')
          .get(equipo.id);
        assert.deepEqual(enBd, equipo);
      });
    }

    it('devuelve 400 VALIDACION en PATCH cuando usuario_id no existe en la BD', async () => {
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Equipo Fijo',
        tipo: 'Sobremesa',
        numero_serie: 'SN-FIJ-02',
        usuario_id: null,
      });

      const res = await request(ctx.app)
        .patch(`/api/equipos/${equipo.id}`)
        .send({ usuario_id: 9999 });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['usuario_id']);

      const enBd = ctx.db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(equipo.id);
      assert.deepEqual(enBd, equipo);
    });

    it('devuelve todos los fallos en PATCH cuando coinciden nombre vacío y usuario_id inexistente', async () => {
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Equipo Combinado',
        tipo: 'Sobremesa',
        numero_serie: 'SN-COMB-02',
        usuario_id: null,
      });

      const res = await request(ctx.app)
        .patch(`/api/equipos/${equipo.id}`)
        .send({
          nombre: '   ',
          usuario_id: 9999,
        });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['nombre', 'usuario_id']);
      assert.equal(res.body.error.detalles.length, 2);

      const enBd = ctx.db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(equipo.id);
      assert.deepEqual(enBd, equipo);
    });

    it('devuelve 400 VALIDACION ante PATCH vacío, cuerpo ausente o no objeto', async () => {
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Equipo Base',
        tipo: 'Portátil',
        numero_serie: 'SN-BAS-01',
        usuario_id: null,
      });

      const resVacio = await request(ctx.app)
        .patch(`/api/equipos/${equipo.id}`)
        .send({});
      assert.equal(resVacio.status, 400);
      assertValidationError(resVacio.body);

      const resAusente = await request(ctx.app).patch(`/api/equipos/${equipo.id}`);
      assert.equal(resAusente.status, 400);
      assertValidationError(resAusente.body);

      for (const payload of ['[]', '"texto"', '123', 'true', 'null']) {
        const res = await request(ctx.app)
          .patch(`/api/equipos/${equipo.id}`)
          .set('Content-Type', 'application/json')
          .send(payload);

        assert.equal(res.status, 400);
        assertValidationError(res.body);
      }

      const enBd = ctx.db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(equipo.id);
      assert.deepEqual(enBd, equipo);
    });

    it('rechaza campos desconocidos incluido id y acumula todos los fallos', async () => {
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Equipo Base',
        tipo: 'Portátil',
        numero_serie: 'SN-BAS-02',
        usuario_id: null,
      });

      const res = await request(ctx.app)
        .patch(`/api/equipos/${equipo.id}`)
        .send({
          id: 77,
          usuario_id: '1',
          color: 'negro',
        });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['id', 'usuario_id', 'color']);
      assert.equal(res.body.error.detalles.length, 3);

      const enBd = ctx.db
        .prepare('SELECT * FROM equipos WHERE id = ?')
        .get(equipo.id);
      assert.deepEqual(enBd, equipo);
    });

    it('devuelve 400 VALIDACION para :id inválido y 404 NO_ENCONTRADO de recurso si no existe', async () => {
      const resInvalido = await request(ctx.app)
        .patch('/api/equipos/abc')
        .send({ nombre: 'Nuevo' });
      assert.equal(resInvalido.status, 400);
      assertValidationError(resInvalido.body, ['id']);

      const resNoExiste = await request(ctx.app)
        .patch('/api/equipos/9999')
        .send({ nombre: 'Nuevo' });
      assert.equal(resNoExiste.status, 404);
      assertResourceNotFound(resNoExiste.body, /equipo/i);
    });
  });

  describe('DELETE /api/equipos/:id', () => {
    it('elimina un equipo sin incidencias devolviendo 204 sin cuerpo', async () => {
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Equipo Antiguo',
        tipo: 'Impresora',
        numero_serie: 'SN-OLD-01',
        usuario_id: null,
      });

      const res = await request(ctx.app).delete(`/api/equipos/${equipo.id}`);

      assert.equal(res.status, 204);
      assert.equal(res.text, '');
      assert.equal(
        ctx.db.prepare('SELECT * FROM equipos WHERE id = ?').get(equipo.id),
        undefined
      );
    });

    it('devuelve 409 CONFLICTO sin cambios parciales si el equipo tiene una incidencia asociada (RESTRICT)', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'Ana López',
        email: 'ana@empresa.es',
        departamento: 'IT',
      });
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Servidor Correo',
        tipo: 'Servidor',
        numero_serie: 'SN-SRV-01',
        usuario_id: usuario.id,
      });
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Caída SMTP',
        descripcion: 'No responde el puerto 587',
        usuario_id: usuario.id,
        equipo_id: equipo.id,
      });

      const res = await request(ctx.app).delete(`/api/equipos/${equipo.id}`);

      assert.equal(res.status, 409);
      assertErrorFormat(res.body, 'CONFLICTO');

      assert.deepEqual(
        ctx.db.prepare('SELECT * FROM equipos WHERE id = ?').get(equipo.id),
        equipo
      );
      assert.deepEqual(
        ctx.db.prepare('SELECT * FROM incidencias WHERE id = ?').get(incidencia.id),
        incidencia
      );
    });

    it('devuelve 400 VALIDACION para :id inválido y 404 NO_ENCONTRADO de recurso si no existe', async () => {
      const resInvalido = await request(ctx.app).delete('/api/equipos/-5');
      assert.equal(resInvalido.status, 400);
      assertValidationError(resInvalido.body, ['id']);

      const resNoExiste = await request(ctx.app).delete('/api/equipos/9999');
      assert.equal(resNoExiste.status, 404);
      assertResourceNotFound(resNoExiste.body, /equipo/i);
    });
  });
});
