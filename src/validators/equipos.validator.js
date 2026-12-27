import {
  finalizarValidacion,
  validarIdCuerpo,
  validarTextoObligatorio,
  verificarCuerpoObjeto,
  verificarCuerpoPatchNoVacio,
} from './common.js';

export const CAMPOS_EQUIPO = Object.freeze([
  'nombre',
  'tipo',
  'numero_serie',
  'usuario_id',
]);

export function validarCreacionEquipo(body) {
  const detalles = [];
  if (!verificarCuerpoObjeto(body, CAMPOS_EQUIPO, detalles)) {
    return finalizarValidacion(detalles);
  }

  const datos = {
    nombre: validarTextoObligatorio(body.nombre, 'nombre', detalles),
    tipo: validarTextoObligatorio(body.tipo, 'tipo', detalles),
    numero_serie: validarTextoObligatorio(body.numero_serie, 'numero_serie', detalles, {
      transformar: (texto) => texto.toUpperCase(),
    }),
    usuario_id: validarIdCuerpo(body.usuario_id, 'usuario_id', detalles, {
      opcional: true,
    }),
  };

  return finalizarValidacion(detalles, datos);
}

export function validarActualizacionEquipo(body) {
  const detalles = [];
  if (!verificarCuerpoObjeto(body, CAMPOS_EQUIPO, detalles)) {
    return finalizarValidacion(detalles);
  }

  verificarCuerpoPatchNoVacio(body, detalles);

  const datos = {};
  if (Object.hasOwn(body, 'nombre')) {
    datos.nombre = validarTextoObligatorio(body.nombre, 'nombre', detalles);
  }
  if (Object.hasOwn(body, 'tipo')) {
    datos.tipo = validarTextoObligatorio(body.tipo, 'tipo', detalles);
  }
  if (Object.hasOwn(body, 'numero_serie')) {
    datos.numero_serie = validarTextoObligatorio(body.numero_serie, 'numero_serie', detalles, {
      transformar: (texto) => texto.toUpperCase(),
    });
  }
  if (Object.hasOwn(body, 'usuario_id')) {
    datos.usuario_id = validarIdCuerpo(body.usuario_id, 'usuario_id', detalles, {
      opcional: true,
    });
  }

  return finalizarValidacion(detalles, datos);
}
