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

describe('API /api/usuarios', () => {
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

  describe('GET /api/usuarios', () => {
    it('devuelve una lista vacía cuando no hay usuarios', async () => {
      const res = await request(ctx.app).get('/api/usuarios');

      assert.equal(res.status, 200);
      assert.deepEqual(res.body, []);
    });

    it('lista todos los usuarios existentes con sus campos exactos', async () => {
      const ana = insertUsuario(ctx.db, {
        nombre: 'Ana López',
        email: 'ana@empresa.es',
        departamento: 'Sistemas',
      });
      const luis = insertUsuario(ctx.db, {
        nombre: 'Luis Pérez',
        email: 'luis@empresa.es',
        departamento: 'Soporte',
      });

      const res = await request(ctx.app).get('/api/usuarios');

      assert.equal(res.status, 200);
      assert.equal(Array.isArray(res.body), true);
      assert.equal(res.body.length, 2);
      assert.deepEqual(res.body, [ana, luis]);
    });
  });

  describe('GET /api/usuarios/:id', () => {
    it('devuelve un usuario existente por su id', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'Marta Ruiz',
        email: 'marta@empresa.es',
        departamento: 'Desarrollo',
      });

      const res = await request(ctx.app).get(`/api/usuarios/${usuario.id}`);

      assert.equal(res.status, 200);
      assert.deepEqual(res.body, usuario);
    });

    it('devuelve 404 NO_ENCONTRADO de recurso cuando el id no existe', async () => {
      const res = await request(ctx.app).get('/api/usuarios/9999');

      assert.equal(res.status, 404);
      assertResourceNotFound(res.body, /usuario/i);
    });

    for (const idInvalido of ['abc', '0', '-1', '1.5', '1abc']) {
      it(`devuelve 400 VALIDACION cuando :id es "${idInvalido}"`, async () => {
        const res = await request(ctx.app).get(`/api/usuarios/${idInvalido}`);

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['id']);
      });
    }
  });

  describe('POST /api/usuarios', () => {
    it('crea un usuario válido, aplica trim y normaliza email a minúsculas', async () => {
      const res = await request(ctx.app).post('/api/usuarios').send({
        nombre: '  Ana Gómez  ',
        email: '  Ana.Gomez@Empresa.ES  ',
        departamento: '  Sistemas  ',
      });

      assert.equal(res.status, 201);
      assert.equal(Number.isInteger(res.body.id) && res.body.id > 0, true);
      assert.deepEqual(res.body, {
        id: res.body.id,
        nombre: 'Ana Gómez',
        email: 'ana.gomez@empresa.es',
        departamento: 'Sistemas',
      });

      const enBd = ctx.db
        .prepare('SELECT * FROM usuarios WHERE id = ?')
        .get(res.body.id);
      assert.deepEqual(enBd, res.body);
    });

    it('guarda literalmente cadenas con pinta de SQL injection sin afectar la tabla', async () => {
      const nombreInyeccion = "Robert'); DROP TABLE usuarios;--";

      const res = await request(ctx.app).post('/api/usuarios').send({
        nombre: nombreInyeccion,
        email: 'robert@empresa.es',
        departamento: 'Seguridad',
      });

      assert.equal(res.status, 201);
      assert.equal(res.body.nombre, nombreInyeccion);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM usuarios').get();
      assert.equal(total.count, 1);

      const enBd = ctx.db
        .prepare('SELECT * FROM usuarios WHERE id = ?')
        .get(res.body.id);
      assert.equal(enBd.nombre, nombreInyeccion);
    });

    it('devuelve 400 VALIDACION con todos los fallos cuando faltan obligatorios o son inválidos', async () => {
      const res = await request(ctx.app).post('/api/usuarios').send({
        nombre: '   ',
        email: 'correo-invalido',
      });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['nombre', 'email', 'departamento']);
      assert.equal(res.body.error.detalles.length, 3);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM usuarios').get();
      assert.equal(total.count, 0);
    });

    for (const emailInvalido of ['a@b..es', 'a@b.es.', 'a@.b.es']) {
      it(`devuelve 400 VALIDACION en POST cuando email tiene dominio inválido (${emailInvalido})`, async () => {
        const res = await request(ctx.app).post('/api/usuarios').send({
          nombre: 'Usuario Email',
          email: emailInvalido,
          departamento: 'IT',
        });

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['email']);

        const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM usuarios').get();
        assert.equal(total.count, 0);
      });
    }

    it('rechaza tipos incorrectos en los campos de texto devolviendo todos los errores', async () => {
      const res = await request(ctx.app).post('/api/usuarios').send({
        nombre: 123,
        email: true,
        departamento: ['IT'],
      });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['nombre', 'email', 'departamento']);
      assert.equal(res.body.error.detalles.length, 3);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM usuarios').get();
      assert.equal(total.count, 0);
    });

    it('rechaza campos desconocidos incluido id y acumula el resto de fallos', async () => {
      const res = await request(ctx.app).post('/api/usuarios').send({
        id: 10,
        nombre: '',
        email: 'ok@empresa.es',
        departamento: 'IT',
        rol: 'admin',
      });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['id', 'nombre', 'rol']);
      assert.equal(res.body.error.detalles.length, 3);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM usuarios').get();
      assert.equal(total.count, 0);
    });

    it('devuelve 400 VALIDACION cuando falta el cuerpo de la petición', async () => {
      const resSinHeader = await request(ctx.app).post('/api/usuarios');
      assert.equal(resSinHeader.status, 400);
      assertValidationError(resSinHeader.body);

      const resVacio = await request(ctx.app)
        .post('/api/usuarios')
        .set('Content-Type', 'application/json');
      assert.equal(resVacio.status, 400);
      assertValidationError(resVacio.body);

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM usuarios').get();
      assert.equal(total.count, 0);
    });

    for (const payload of ['[]', '"texto"', '123', 'true', 'null']) {
      it(`devuelve 400 VALIDACION cuando el cuerpo JSON no es un objeto (${payload})`, async () => {
        const res = await request(ctx.app)
          .post('/api/usuarios')
          .set('Content-Type', 'application/json')
          .send(payload);

        assert.equal(res.status, 400);
        assertValidationError(res.body);

        const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM usuarios').get();
        assert.equal(total.count, 0);
      });
    }

    it('devuelve 400 JSON_INVALIDO solo cuando el JSON está malformado', async () => {
      const res = await request(ctx.app)
        .post('/api/usuarios')
        .set('Content-Type', 'application/json')
        .send('{"nombre": "Ana"');

      assert.equal(res.status, 400);
      assertErrorFormat(res.body, 'JSON_INVALIDO');

      const total = ctx.db.prepare('SELECT COUNT(*) AS count FROM usuarios').get();
      assert.equal(total.count, 0);
    });

    it('devuelve 409 CONFLICTO al duplicar email con distintas mayúsculas y espacios', async () => {
      insertUsuario(ctx.db, {
        nombre: 'Ana López',
        email: 'ana@empresa.es',
        departamento: 'IT',
      });

      const res = await request(ctx.app).post('/api/usuarios').send({
        nombre: 'Otra Ana',
        email: '  ANA@Empresa.ES  ',
        departamento: 'RRHH',
      });

      assert.equal(res.status, 409);
      assertErrorFormat(res.body, 'CONFLICTO');

      const usuarios = ctx.db.prepare('SELECT * FROM usuarios').all();
      assert.equal(usuarios.length, 1);
      assert.equal(usuarios[0].nombre, 'Ana López');
    });
  });

  describe('PATCH /api/usuarios/:id', () => {
    it('actualiza parcialmente un campo manteniendo intactos los demás', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'Carlos Sanz',
        email: 'carlos@empresa.es',
        departamento: 'Soporte',
      });

      const res = await request(ctx.app)
        .patch(`/api/usuarios/${usuario.id}`)
        .send({ departamento: '  Infraestructura  ' });

      assert.equal(res.status, 200);
      const esperado = {
        ...usuario,
        departamento: 'Infraestructura',
      };
      assert.deepEqual(res.body, esperado);

      const enBd = ctx.db
        .prepare('SELECT * FROM usuarios WHERE id = ?')
        .get(usuario.id);
      assert.deepEqual(enBd, esperado);
    });

    it('normaliza el email y permite guardar el mismo email con distintas mayúsculas', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'Elena Mora',
        email: 'elena@empresa.es',
        departamento: 'IT',
      });

      const res = await request(ctx.app)
        .patch(`/api/usuarios/${usuario.id}`)
        .send({ email: '  ELENA@EMPRESA.ES  ' });

      assert.equal(res.status, 200);
      assert.equal(res.body.email, 'elena@empresa.es');

      const enBd = ctx.db
        .prepare('SELECT * FROM usuarios WHERE id = ?')
        .get(usuario.id);
      assert.equal(enBd.email, 'elena@empresa.es');
    });

    it('devuelve 409 CONFLICTO si el nuevo email pertenece a otro usuario (distintas mayúsculas)', async () => {
      const usuario1 = insertUsuario(ctx.db, {
        nombre: 'Uno',
        email: 'uno@empresa.es',
        departamento: 'IT',
      });
      const usuario2 = insertUsuario(ctx.db, {
        nombre: 'Dos',
        email: 'dos@empresa.es',
        departamento: 'IT',
      });

      const res = await request(ctx.app)
        .patch(`/api/usuarios/${usuario2.id}`)
        .send({ email: 'UNO@EMPRESA.ES' });

      assert.equal(res.status, 409);
      assertErrorFormat(res.body, 'CONFLICTO');

      const enBd = ctx.db
        .prepare('SELECT * FROM usuarios WHERE id = ?')
        .get(usuario2.id);
      assert.deepEqual(enBd, usuario2);
      assert.equal(
        ctx.db.prepare('SELECT * FROM usuarios WHERE id = ?').get(usuario1.id).email,
        'uno@empresa.es'
      );
    });

    it('devuelve 400 VALIDACION cuando un campo obligatorio se envía a null', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'Lucía Vega',
        email: 'lucia@empresa.es',
        departamento: 'Sistemas',
      });

      const res = await request(ctx.app)
        .patch(`/api/usuarios/${usuario.id}`)
        .send({
          nombre: null,
          email: null,
          departamento: null,
        });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['nombre', 'email', 'departamento']);
      assert.equal(res.body.error.detalles.length, 3);

      const enBd = ctx.db
        .prepare('SELECT * FROM usuarios WHERE id = ?')
        .get(usuario.id);
      assert.deepEqual(enBd, usuario);
    });

    for (const emailInvalido of ['a@b..es', 'a@b.es.', 'a@.b.es']) {
      it(`devuelve 400 VALIDACION en PATCH cuando email tiene dominio inválido (${emailInvalido})`, async () => {
        const usuario = insertUsuario(ctx.db, {
          nombre: 'Lucía Vega',
          email: 'lucia@empresa.es',
          departamento: 'Sistemas',
        });

        const res = await request(ctx.app)
          .patch(`/api/usuarios/${usuario.id}`)
          .send({ email: emailInvalido });

        assert.equal(res.status, 400);
        assertValidationError(res.body, ['email']);

        const enBd = ctx.db
          .prepare('SELECT * FROM usuarios WHERE id = ?')
          .get(usuario.id);
        assert.deepEqual(enBd, usuario);
      });
    }

    it('devuelve 400 VALIDACION cuando un campo obligatorio solo contiene espacios', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'Lucía Vega',
        email: 'lucia@empresa.es',
        departamento: 'Sistemas',
      });

      const res = await request(ctx.app)
        .patch(`/api/usuarios/${usuario.id}`)
        .send({
          nombre: '   ',
          departamento: '  \t  ',
        });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['nombre', 'departamento']);
      assert.equal(res.body.error.detalles.length, 2);

      const enBd = ctx.db
        .prepare('SELECT * FROM usuarios WHERE id = ?')
        .get(usuario.id);
      assert.deepEqual(enBd, usuario);
    });

    it('devuelve 400 VALIDACION ante PATCH vacío sin modificar la BD', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'David Gil',
        email: 'david@empresa.es',
        departamento: 'Redes',
      });

      const res = await request(ctx.app)
        .patch(`/api/usuarios/${usuario.id}`)
        .send({});

      assert.equal(res.status, 400);
      assertValidationError(res.body);

      const enBd = ctx.db
        .prepare('SELECT * FROM usuarios WHERE id = ?')
        .get(usuario.id);
      assert.deepEqual(enBd, usuario);
    });

    it('devuelve 400 VALIDACION ante cuerpo ausente o no objeto en PATCH', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'David Gil',
        email: 'david@empresa.es',
        departamento: 'Redes',
      });

      const resAusente = await request(ctx.app).patch(`/api/usuarios/${usuario.id}`);
      assert.equal(resAusente.status, 400);
      assertValidationError(resAusente.body);

      for (const payload of ['[]', '"texto"', '123', 'true', 'null']) {
        const res = await request(ctx.app)
          .patch(`/api/usuarios/${usuario.id}`)
          .set('Content-Type', 'application/json')
          .send(payload);

        assert.equal(res.status, 400);
        assertValidationError(res.body);
      }

      const enBd = ctx.db
        .prepare('SELECT * FROM usuarios WHERE id = ?')
        .get(usuario.id);
      assert.deepEqual(enBd, usuario);
    });

    it('rechaza campos desconocidos incluido id y devuelve todos los fallos', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'David Gil',
        email: 'david@empresa.es',
        departamento: 'Redes',
      });

      const res = await request(ctx.app)
        .patch(`/api/usuarios/${usuario.id}`)
        .send({
          id: 99,
          email: 'mal-formato',
          extra: 'no-permitido',
        });

      assert.equal(res.status, 400);
      assertValidationError(res.body, ['id', 'email', 'extra']);
      assert.equal(res.body.error.detalles.length, 3);

      const enBd = ctx.db
        .prepare('SELECT * FROM usuarios WHERE id = ?')
        .get(usuario.id);
      assert.deepEqual(enBd, usuario);
    });

    it('devuelve 400 VALIDACION para :id inválido y 404 NO_ENCONTRADO de recurso si no existe', async () => {
      const resInvalido = await request(ctx.app)
        .patch('/api/usuarios/no-valido')
        .send({ nombre: 'Nuevo' });
      assert.equal(resInvalido.status, 400);
      assertValidationError(resInvalido.body, ['id']);

      const resNoExiste = await request(ctx.app)
        .patch('/api/usuarios/9999')
        .send({ nombre: 'Nuevo' });
      assert.equal(resNoExiste.status, 404);
      assertResourceNotFound(resNoExiste.body, /usuario/i);
    });
  });

  describe('DELETE /api/usuarios/:id', () => {
    it('elimina un usuario sin dependencias devolviendo 204 sin cuerpo', async () => {
      const usuario = insertUsuario(ctx.db, {
        nombre: 'Temporal',
        email: 'temporal@empresa.es',
        departamento: 'IT',
      });

      const res = await request(ctx.app).delete(`/api/usuarios/${usuario.id}`);

      assert.equal(res.status, 204);
      assert.equal(res.text, '');
      assert.equal(
        ctx.db.prepare('SELECT * FROM usuarios WHERE id = ?').get(usuario.id),
        undefined
      );
    });

    it('al borrar un usuario sin incidencias reportadas ni comentarios aplica SET NULL en equipos y asignado_a_id', async () => {
      const reportador = insertUsuario(ctx.db, {
        nombre: 'Reportador',
        email: 'reportador@empresa.es',
        departamento: 'Negocio',
      });
      const tecnico = insertUsuario(ctx.db, {
        nombre: 'Técnico',
        email: 'tecnico@empresa.es',
        departamento: 'Soporte',
      });
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Portátil Técnico',
        tipo: 'Portátil',
        numero_serie: 'SN-TEC-001',
        usuario_id: tecnico.id,
      });
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Fallo Wi-Fi',
        descripcion: 'Sin conexión en planta 2',
        usuario_id: reportador.id,
        asignado_a_id: tecnico.id,
        equipo_id: equipo.id,
      });

      const res = await request(ctx.app).delete(`/api/usuarios/${tecnico.id}`);

      assert.equal(res.status, 204);
      assert.equal(res.text, '');
      assert.equal(
        ctx.db.prepare('SELECT * FROM usuarios WHERE id = ?').get(tecnico.id),
        undefined
      );
      assert.equal(
        ctx.db.prepare('SELECT usuario_id FROM equipos WHERE id = ?').get(equipo.id)
          .usuario_id,
        null
      );
      assert.equal(
        ctx.db
          .prepare('SELECT asignado_a_id FROM incidencias WHERE id = ?')
          .get(incidencia.id).asignado_a_id,
        null
      );
      assert.ok(
        ctx.db.prepare('SELECT id FROM usuarios WHERE id = ?').get(reportador.id)
      );
    });

    it('devuelve 409 CONFLICTO sin cambios parciales si el usuario reportó una incidencia (RESTRICT)', async () => {
      const otro = insertUsuario(ctx.db, {
        nombre: 'Otro',
        email: 'otro@empresa.es',
        departamento: 'IT',
      });
      const usuario = insertUsuario(ctx.db, {
        nombre: 'Con Incidencia',
        email: 'incidencia@empresa.es',
        departamento: 'Ventas',
      });
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Portátil Ventas',
        tipo: 'Portátil',
        numero_serie: 'SN-VEN-001',
        usuario_id: usuario.id,
      });
      const incidenciaAsignada = insertIncidencia(ctx.db, {
        titulo: 'Asignada',
        descripcion: 'Incidencia asignada al usuario',
        usuario_id: otro.id,
        asignado_a_id: usuario.id,
      });
      const incidenciaReportada = insertIncidencia(ctx.db, {
        titulo: 'Reportada',
        descripcion: 'Incidencia reportada por el usuario',
        usuario_id: usuario.id,
      });

      const res = await request(ctx.app).delete(`/api/usuarios/${usuario.id}`);

      assert.equal(res.status, 409);
      assertErrorFormat(res.body, 'CONFLICTO');

      assert.deepEqual(
        ctx.db.prepare('SELECT * FROM usuarios WHERE id = ?').get(usuario.id),
        usuario
      );
      assert.equal(
        ctx.db.prepare('SELECT usuario_id FROM equipos WHERE id = ?').get(equipo.id)
          .usuario_id,
        usuario.id
      );
      assert.equal(
        ctx.db
          .prepare('SELECT asignado_a_id FROM incidencias WHERE id = ?')
          .get(incidenciaAsignada.id).asignado_a_id,
        usuario.id
      );
      assert.equal(
        ctx.db
          .prepare('SELECT usuario_id FROM incidencias WHERE id = ?')
          .get(incidenciaReportada.id).usuario_id,
        usuario.id
      );
    });

    it('devuelve 409 CONFLICTO sin cambios parciales si el usuario escribió un comentario (RESTRICT)', async () => {
      const otro = insertUsuario(ctx.db, {
        nombre: 'Otro',
        email: 'otro2@empresa.es',
        departamento: 'IT',
      });
      const usuario = insertUsuario(ctx.db, {
        nombre: 'Con Comentario',
        email: 'comentario@empresa.es',
        departamento: 'Soporte',
      });
      const equipo = insertEquipo(ctx.db, {
        nombre: 'Monitor Soporte',
        tipo: 'Monitor',
        numero_serie: 'SN-MON-001',
        usuario_id: usuario.id,
      });
      const incidencia = insertIncidencia(ctx.db, {
        titulo: 'Error correo',
        descripcion: 'No llegan correos externos',
        usuario_id: otro.id,
        asignado_a_id: usuario.id,
      });
      const comentario = insertComentario(ctx.db, {
        texto: 'Revisando servidor SMTP',
        incidencia_id: incidencia.id,
        usuario_id: usuario.id,
      });

      const res = await request(ctx.app).delete(`/api/usuarios/${usuario.id}`);

      assert.equal(res.status, 409);
      assertErrorFormat(res.body, 'CONFLICTO');

      assert.deepEqual(
        ctx.db.prepare('SELECT * FROM usuarios WHERE id = ?').get(usuario.id),
        usuario
      );
      assert.equal(
        ctx.db.prepare('SELECT usuario_id FROM equipos WHERE id = ?').get(equipo.id)
          .usuario_id,
        usuario.id
      );
      assert.equal(
        ctx.db
          .prepare('SELECT asignado_a_id FROM incidencias WHERE id = ?')
          .get(incidencia.id).asignado_a_id,
        usuario.id
      );
      assert.deepEqual(
        ctx.db.prepare('SELECT * FROM comentarios WHERE id = ?').get(comentario.id),
        comentario
      );
    });

    it('devuelve 400 VALIDACION para :id inválido y 404 NO_ENCONTRADO de recurso si no existe', async () => {
      const resInvalido = await request(ctx.app).delete('/api/usuarios/0');
      assert.equal(resInvalido.status, 400);
      assertValidationError(resInvalido.body, ['id']);

      const resNoExiste = await request(ctx.app).delete('/api/usuarios/9999');
      assert.equal(resNoExiste.status, 404);
      assertResourceNotFound(resNoExiste.body, /usuario/i);
    });
  });
});
