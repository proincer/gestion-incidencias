import {
  validarCatalogo,
  validarIdCuerpo,
  validarTextoObligatorio,
  verificarCuerpoObjeto,
  verificarCuerpoPatchNoVacio,
} from './common.js';

export const PRIORIDADES_INCIDENCIA = Object.freeze(['baja', 'media', 'alta']);
export const ESTADOS_INCIDENCIA = Object.freeze(['abierta', 'en_proceso', 'resuelta']);

export const CAMPOS_INCIDENCIA_CREACION = Object.freeze([
  'titulo',
  'descripcion',
  'prioridad',
  'usuario_id',
  'asignado_a_id',
  'equipo_id',
]);

export const CAMPOS_INCIDENCIA_PATCH = Object.freeze([
  'titulo',
  'descripcion',
  'prioridad',
  'estado',
  'asignado_a_id',
  'equipo_id',
]);

export const CAMPOS_INCIDENCIA_UPDATE = Object.freeze([
  ...CAMPOS_INCIDENCIA_PATCH,
  'fecha_resolucion',
]);

const CAMPOS_INCIDENCIA_PATCH_CON_INMUTABLES = Object.freeze([
  ...CAMPOS_INCIDENCIA_PATCH,
  'usuario_id',
]);

const FILTROS_CATALOGO = new Map([
  ['estado', ESTADOS_INCIDENCIA],
  ['prioridad', PRIORIDADES_INCIDENCIA],
]);

export function validarFiltrosIncidencia(query) {
  const detalles = [];
  const filtros = {};

  for (const [campo, valor] of Object.entries(query ?? {})) {
    if (!FILTROS_CATALOGO.has(campo)) {
      detalles.push({
        campo,
        mensaje: `El filtro "${campo}" no está permitido.`,
      });
      continue;
    }

    if (Array.isArray(valor)) {
      detalles.push({
        campo,
        mensaje: `El filtro "${campo}" no puede repetirse.`,
      });
      continue;
    }

    if (typeof valor !== 'string' || valor.trim().length === 0) {
      detalles.push({
        campo,
        mensaje: `El filtro "${campo}" no puede estar vacío.`,
      });
      continue;
    }

    const valido = validarCatalogo(valor, campo, FILTROS_CATALOGO.get(campo), detalles);
    if (valido !== undefined) {
      filtros[campo] = valido;
    }
  }

  return { filtros, detalles };
}

export function validarCreacionIncidencia(body) {
  const detalles = [];
  if (!verificarCuerpoObjeto(body, CAMPOS_INCIDENCIA_CREACION, detalles)) {
    return { datos: null, detalles };
  }

  const datos = {
    titulo: validarTextoObligatorio(body.titulo, 'titulo', detalles),
    descripcion: validarTextoObligatorio(body.descripcion, 'descripcion', detalles),
    prioridad: validarCatalogo(body.prioridad, 'prioridad', PRIORIDADES_INCIDENCIA, detalles),
    usuario_id: validarIdCuerpo(body.usuario_id, 'usuario_id', detalles),
    asignado_a_id: validarIdCuerpo(body.asignado_a_id, 'asignado_a_id', detalles, {
      opcional: true,
    }),
    equipo_id: validarIdCuerpo(body.equipo_id, 'equipo_id', detalles, {
      opcional: true,
    }),
  };

  return { datos, detalles };
}

export function validarActualizacionIncidencia(body) {
  const detalles = [];
  if (!verificarCuerpoObjeto(body, CAMPOS_INCIDENCIA_PATCH_CON_INMUTABLES, detalles)) {
    return { datos: null, detalles };
  }

  verificarCuerpoPatchNoVacio(body, detalles);

  const datos = {};
  if (Object.hasOwn(body, 'usuario_id')) {
    detalles.push({
      campo: 'usuario_id',
      mensaje: 'El campo "usuario_id" no se puede modificar.',
    });
  }
  if (Object.hasOwn(body, 'titulo')) {
    datos.titulo = validarTextoObligatorio(body.titulo, 'titulo', detalles);
  }
  if (Object.hasOwn(body, 'descripcion')) {
    datos.descripcion = validarTextoObligatorio(body.descripcion, 'descripcion', detalles);
  }
  if (Object.hasOwn(body, 'prioridad')) {
    datos.prioridad = validarCatalogo(
      body.prioridad,
      'prioridad',
      PRIORIDADES_INCIDENCIA,
      detalles
    );
  }
  if (Object.hasOwn(body, 'estado')) {
    datos.estado = validarCatalogo(body.estado, 'estado', ESTADOS_INCIDENCIA, detalles);
  }
  if (Object.hasOwn(body, 'asignado_a_id')) {
    datos.asignado_a_id = validarIdCuerpo(body.asignado_a_id, 'asignado_a_id', detalles, {
      opcional: true,
    });
  }
  if (Object.hasOwn(body, 'equipo_id')) {
    datos.equipo_id = validarIdCuerpo(body.equipo_id, 'equipo_id', detalles, {
      opcional: true,
    });
  }

  return { datos, detalles };
}
