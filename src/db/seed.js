import { DB_PATH } from '../config/env.js';
import { openDatabase } from './connection.js';
import { initDatabase } from './init.js';

function contarRegistros(db) {
  return {
    usuarios: db.prepare('SELECT COUNT(*) AS total FROM usuarios').get().total,
    equipos: db.prepare('SELECT COUNT(*) AS total FROM equipos').get().total,
    incidencias: db.prepare('SELECT COUNT(*) AS total FROM incidencias').get().total,
    comentarios: db.prepare('SELECT COUNT(*) AS total FROM comentarios').get().total
  };
}

function mostrarConteo(conteo) {
  console.log('Registros por tabla:');
  console.log(`- usuarios: ${conteo.usuarios}`);
  console.log(`- equipos: ${conteo.equipos}`);
  console.log(`- incidencias: ${conteo.incidencias}`);
  console.log(`- comentarios: ${conteo.comentarios}`);
}

const seedDatabase = (db) => {
  const ejecutarSeed = db.transaction(() => {
    const { total } = db.prepare('SELECT COUNT(*) AS total FROM usuarios').get();
    if (total > 0) {
      return false;
    }

    const insertUsuario = db.prepare(
      'INSERT INTO usuarios (nombre, email, departamento) VALUES (?, ?, ?)'
    );

    const anaId = insertUsuario.run(
      'Ana García',
      'ana.garcia@example.com',
      'Desarrollo'
    ).lastInsertRowid;
    const carlosId = insertUsuario.run(
      'Carlos Mendoza',
      'carlos.mendoza@example.com',
      'Soporte TI'
    ).lastInsertRowid;
    const lauraId = insertUsuario.run(
      'Laura Serrano',
      'laura.serrano@example.com',
      'Recursos Humanos'
    ).lastInsertRowid;
    const miguelId = insertUsuario.run(
      'Miguel Navarro',
      'miguel.navarro@example.com',
      'Finanzas'
    ).lastInsertRowid;
    // Sin incidencias reportadas ni comentarios para poder probar DELETE y SET NULL
    const elenaId = insertUsuario.run(
      'Elena Torres',
      'elena.torres@example.com',
      'Marketing'
    ).lastInsertRowid;

    const insertEquipo = db.prepare(
      'INSERT INTO equipos (nombre, tipo, numero_serie, usuario_id) VALUES (?, ?, ?, ?)'
    );

    const portatilDevId = insertEquipo.run(
      'Portátil Desarrollo 01',
      'Portátil',
      'DEV-LT-2026-001',
      anaId
    ).lastInsertRowid;
    insertEquipo.run(
      'Monitor 27" Marketing',
      'Monitor',
      'MKT-MN-2026-002',
      elenaId
    );
    const impresoraPlanta2Id = insertEquipo.run(
      'Impresora Multifunción Planta 2',
      'Impresora',
      'OFI-PR-2026-003',
      null
    ).lastInsertRowid;
    const portatilRrhhId = insertEquipo.run(
      'Portátil RRHH 04',
      'Portátil',
      'RRH-LT-2026-004',
      lauraId
    ).lastInsertRowid;
    const estacionFinanzasId = insertEquipo.run(
      'Estación Finanzas 02',
      'Sobremesa',
      'FIN-PC-2026-005',
      miguelId
    ).lastInsertRowid;
    insertEquipo.run(
      'Proyector Sala Reuniones B',
      'Proyector',
      'SAL-PJ-2026-006',
      null
    );

    const insertIncidencia = db.prepare(`
      INSERT INTO incidencias (
        titulo,
        descripcion,
        prioridad,
        estado,
        fecha_creacion,
        fecha_resolucion,
        usuario_id,
        asignado_a_id,
        equipo_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const incPantallaId = insertIncidencia.run(
      'Pantalla parpadea en portátil',
      'La pantalla interna parpadea de forma intermitente al trabajar con batería.',
      'alta',
      'abierta',
      '2026-12-15T09:10:00.000Z',
      null,
      anaId,
      null,
      portatilDevId
    ).lastInsertRowid;

    const incImpresoraId = insertIncidencia.run(
      'Atascos frecuentes en impresora planta 2',
      'La bandeja 2 se atasca al imprimir documentos a doble cara.',
      'media',
      'en_proceso',
      '2026-12-16T10:30:00.000Z',
      null,
      lauraId,
      carlosId,
      impresoraPlanta2Id
    ).lastInsertRowid;

    const incWifiId = insertIncidencia.run(
      'Cortes intermitentes de Wi-Fi en ala sur',
      'Se pierde la conexión inalámbrica cada 20-30 minutos en la zona de finanzas.',
      'alta',
      'en_proceso',
      '2026-12-17T08:45:00.000Z',
      null,
      miguelId,
      carlosId,
      null
    ).lastInsertRowid;

    insertIncidencia.run(
      'Revisión de plantillas de cartelería digital',
      'Ajustar la rotación de diapositivas en las pantallas informativas de recepción.',
      'baja',
      'abierta',
      '2026-12-18T12:00:00.000Z',
      null,
      lauraId,
      elenaId,
      null
    );

    const incLicenciaId = insertIncidencia.run(
      'Error de licencia en suite ofimática',
      'El equipo muestra aviso de licencia caducada al abrir hojas de cálculo.',
      'media',
      'resuelta',
      '2026-12-19T09:00:00.000Z',
      '2026-12-20T16:45:00.000Z',
      miguelId,
      carlosId,
      estacionFinanzasId
    ).lastInsertRowid;

    insertIncidencia.run(
      'Actualización menor de controladores de red',
      'Se solicita instalar la última versión estable del controlador Wi-Fi.',
      'baja',
      'resuelta',
      '2026-12-21T10:15:00.000Z',
      '2026-12-22T11:20:00.000Z',
      carlosId,
      carlosId,
      portatilRrhhId
    );

    const insertComentario = db.prepare(
      'INSERT INTO comentarios (texto, fecha, incidencia_id, usuario_id) VALUES (?, ?, ?, ?)'
    );

    insertComentario.run(
      'Ocurre con mayor frecuencia cuando la batería baja del 40 %.',
      '2026-12-15T10:05:00.000Z',
      incPantallaId,
      anaId
    );
    insertComentario.run(
      'Se ha limpiado el rodillo de arrastre y se realizan pruebas de impresión.',
      '2026-12-16T12:15:00.000Z',
      incImpresoraId,
      carlosId
    );
    insertComentario.run(
      'De momento han salido veinte páginas a doble cara sin atasco.',
      '2026-12-16T14:30:00.000Z',
      incImpresoraId,
      lauraId
    );
    insertComentario.run(
      'Revisando los registros del punto de acceso AP-SUR-02.',
      '2026-12-17T09:20:00.000Z',
      incWifiId,
      carlosId
    );
    insertComentario.run(
      'Se ha vuelto a cortar durante la reunión de cierre mensual.',
      '2026-12-17T11:50:00.000Z',
      incWifiId,
      miguelId
    );
    insertComentario.run(
      'Licencia renovada y activada correctamente. Se marca como resuelta.',
      '2026-12-20T16:45:00.000Z',
      incLicenciaId,
      carlosId
    );

    return true;
  });

  return ejecutarSeed();
};

const db = openDatabase(DB_PATH);
try {
  initDatabase(db);
  const insertado = seedDatabase(db);
  if (insertado) {
    console.log('Seed completado: datos iniciales insertados.');
  } else {
    console.log('Seed omitido: ya existen usuarios en la base de datos.');
  }
  mostrarConteo(contarRegistros(db));
} finally {
  db.close();
}
