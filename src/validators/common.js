import { ApiError } from '../errors/apiError.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const TABLAS_REFERENCIABLES = new Set(['usuarios', 'equipos', 'incidencias']);

export function esObjetoPlano(valor) {
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) {
    return false;
  }
  const proto = Object.getPrototypeOf(valor);
  return proto === Object.prototype || proto === null;
}

export function esEnteroPositivo(valor) {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0;
}

export function lanzarErrorValidacion(detalles, mensaje = 'Error de validación en los datos enviados.') {
  throw new ApiError(400, 'VALIDACION', mensaje, detalles);
}

/**
 * Comprueba que el cuerpo sea un objeto plano JSON y acumula errores por campos desconocidos.
 * Devuelve true si es un objeto plano válido, o false si ya se añadió un error de "cuerpo".
 */
export function verificarCuerpoObjeto(body, camposPermitidos, detalles) {
  if (body === undefined) {
    detalles.push({
      campo: 'cuerpo',
      mensaje: 'El cuerpo de la petición es obligatorio y debe ser un objeto JSON.',
    });
    return false;
  }

  if (!esObjetoPlano(body)) {
    detalles.push({
      campo: 'cuerpo',
      mensaje: 'El cuerpo de la petición debe ser un objeto JSON.',
    });
    return false;
  }

  const permitidos = new Set(camposPermitidos);
  for (const campo of Object.keys(body)) {
    if (!permitidos.has(campo)) {
      detalles.push({
        campo,
        mensaje: `El campo "${campo}" no está permitido.`,
      });
    }
  }

  return true;
}

export function validarTextoObligatorio(valor, campo, detalles, { transformar } = {}) {
  if (typeof valor !== 'string') {
    detalles.push({
      campo,
      mensaje: `El campo "${campo}" es obligatorio y debe ser texto.`,
    });
    return undefined;
  }

  const limpio = valor.trim();
  if (limpio.length === 0) {
    detalles.push({
      campo,
      mensaje: `El campo "${campo}" no puede estar vacío.`,
    });
    return undefined;
  }

  return transformar ? transformar(limpio) : limpio;
}

export function validarCatalogo(valor, campo, valoresPermitidos, detalles) {
  const permitidos = Array.isArray(valoresPermitidos)
    ? valoresPermitidos
    : Array.from(valoresPermitidos);

  if (typeof valor !== 'string' || !permitidos.includes(valor)) {
    detalles.push({
      campo,
      mensaje: `El campo "${campo}" debe ser uno de los valores permitidos: ${permitidos.join(', ')}.`,
    });
    return undefined;
  }

  return valor;
}

export function validarEmail(valor, campo, detalles) {
  const limpio = validarTextoObligatorio(valor, campo, detalles, {
    transformar: (texto) => texto.toLowerCase(),
  });

  if (limpio !== undefined && !EMAIL_REGEX.test(limpio)) {
    detalles.push({
      campo,
      mensaje: `El campo "${campo}" no tiene un formato de correo válido.`,
    });
    return undefined;
  }

  return limpio;
}

export function validarIdCuerpo(valor, campo, detalles, { opcional = false } = {}) {
  if (opcional && (valor === undefined || valor === null)) {
    return null;
  }

  if (!esEnteroPositivo(valor)) {
    detalles.push({
      campo,
      mensaje: opcional
        ? `El campo "${campo}" debe ser un número entero positivo o null.`
        : `El campo "${campo}" debe ser un número entero positivo.`,
    });
    return undefined;
  }

  return valor;
}

/**
 * Comprueba que las claves foráneas ya validadas como enteros positivos existan en BD.
 * Acumula todos los fallos encontrados en el array `detalles`.
 */
export function verificarReferenciasExisten(db, referencias, detalles) {
  for (const { tabla, id, campo, mensaje } of referencias) {
    if (id === undefined || id === null) {
      continue;
    }
    if (!TABLAS_REFERENCIABLES.has(tabla)) {
      throw new Error(`Tabla no permitida en verificación de clave foránea: ${tabla}`);
    }
    const existe = db.prepare(`SELECT id FROM ${tabla} WHERE id = ?`).get(id);
    if (!existe) {
      detalles.push({
        campo,
        mensaje: mensaje ?? `La referencia indicada en "${campo}" no existe.`,
      });
    }
  }
}

export function finalizarValidacion(detalles, resultado) {
  if (detalles.length > 0) {
    lanzarErrorValidacion(detalles);
  }
  return resultado;
}

export function verificarCuerpoPatchNoVacio(body, detalles) {
  if (Object.keys(body).length === 0) {
    detalles.push({
      campo: 'cuerpo',
      mensaje: 'Debe enviar al menos un campo actualizable.',
    });
    return false;
  }
  return true;
}

export function rechazarCamposInmutables(body, camposInmutables, detalles) {
  for (const campo of camposInmutables) {
    if (Object.hasOwn(body, campo)) {
      detalles.push({
        campo,
        mensaje: `El campo "${campo}" no se puede modificar.`,
      });
    }
  }
}

export function construirSetUpdate(datos, columnasPermitidas) {
  const asignaciones = [];
  const valores = [];

  for (const columna of columnasPermitidas) {
    if (Object.hasOwn(datos, columna)) {
      asignaciones.push(`${columna} = ?`);
      valores.push(datos[columna]);
    }
  }

  return { asignaciones, valores };
}
