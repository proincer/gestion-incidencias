import {
  rechazarCamposInmutables,
  validarIdCuerpo,
  validarTextoObligatorio,
  verificarCuerpoObjeto,
  verificarCuerpoPatchNoVacio,
} from './common.js';

export const CAMPOS_COMENTARIO_CREACION = Object.freeze(['texto', 'usuario_id']);
export const CAMPOS_COMENTARIO_PATCH = Object.freeze(['texto']);
export const CAMPOS_COMENTARIO_INMUTABLES = Object.freeze([
  'incidencia_id',
  'usuario_id',
  'fecha',
]);

const CAMPOS_COMENTARIO_CREACION_CON_RUTA = Object.freeze([
  ...CAMPOS_COMENTARIO_CREACION,
  'incidencia_id',
]);

const CAMPOS_COMENTARIO_PATCH_CON_INMUTABLES = Object.freeze([
  ...CAMPOS_COMENTARIO_PATCH,
  ...CAMPOS_COMENTARIO_INMUTABLES,
]);

export function validarCreacionComentario(body) {
  const detalles = [];
  if (!verificarCuerpoObjeto(body, CAMPOS_COMENTARIO_CREACION_CON_RUTA, detalles)) {
    return { datos: null, detalles };
  }

  if (Object.hasOwn(body, 'incidencia_id')) {
    detalles.push({
      campo: 'incidencia_id',
      mensaje: 'El campo "incidencia_id" se toma de la ruta y no debe enviarse en el cuerpo.',
    });
  }

  const datos = {
    texto: validarTextoObligatorio(body.texto, 'texto', detalles),
    usuario_id: validarIdCuerpo(body.usuario_id, 'usuario_id', detalles),
  };

  return { datos, detalles };
}

export function validarActualizacionComentario(body) {
  const detalles = [];
  if (!verificarCuerpoObjeto(body, CAMPOS_COMENTARIO_PATCH_CON_INMUTABLES, detalles)) {
    return { datos: null, detalles };
  }

  verificarCuerpoPatchNoVacio(body, detalles);

  const datos = {};
  rechazarCamposInmutables(body, CAMPOS_COMENTARIO_INMUTABLES, detalles);
  if (Object.hasOwn(body, 'texto')) {
    datos.texto = validarTextoObligatorio(body.texto, 'texto', detalles);
  }

  return { datos, detalles };
}
