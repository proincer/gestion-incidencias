import {
  finalizarValidacion,
  validarEmail,
  validarTextoObligatorio,
  verificarCuerpoObjeto,
  verificarCuerpoPatchNoVacio,
} from './common.js';

export const CAMPOS_USUARIO = Object.freeze(['nombre', 'email', 'departamento']);

export function validarCreacionUsuario(body) {
  const detalles = [];
  if (!verificarCuerpoObjeto(body, CAMPOS_USUARIO, detalles)) {
    return finalizarValidacion(detalles);
  }

  const datos = {
    nombre: validarTextoObligatorio(body.nombre, 'nombre', detalles),
    email: validarEmail(body.email, 'email', detalles),
    departamento: validarTextoObligatorio(body.departamento, 'departamento', detalles),
  };

  return finalizarValidacion(detalles, datos);
}

export function validarActualizacionUsuario(body) {
  const detalles = [];
  if (!verificarCuerpoObjeto(body, CAMPOS_USUARIO, detalles)) {
    return finalizarValidacion(detalles);
  }

  verificarCuerpoPatchNoVacio(body, detalles);

  const datos = {};
  if (Object.hasOwn(body, 'nombre')) {
    datos.nombre = validarTextoObligatorio(body.nombre, 'nombre', detalles);
  }
  if (Object.hasOwn(body, 'email')) {
    datos.email = validarEmail(body.email, 'email', detalles);
  }
  if (Object.hasOwn(body, 'departamento')) {
    datos.departamento = validarTextoObligatorio(body.departamento, 'departamento', detalles);
  }

  return finalizarValidacion(detalles, datos);
}
