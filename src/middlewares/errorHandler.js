import { ApiError, formatError } from '../errors/apiError.js';

function isMalformedJsonError(err) {
  if (err?.type === 'entity.parse.failed') {
    return true;
  }
  const status = err?.status ?? err?.statusCode;
  return err instanceof SyntaxError && status === 400 && 'body' in err;
}

function getClientErrorStatus(err) {
  const status = Number(err?.status ?? err?.statusCode);
  return Number.isInteger(status) && status >= 400 && status < 500 ? status : null;
}

export function notFoundHandler(req, res) {
  res
    .status(404)
    .json(
      formatError(
        'NO_ENCONTRADO',
        `Ruta no encontrada: ${req.method} ${req.originalUrl}`
      )
    );
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof ApiError) {
    res
      .status(err.status)
      .json(formatError(err.codigo, err.mensaje, err.detalles));
    return;
  }

  if (isMalformedJsonError(err)) {
    res
      .status(400)
      .json(
        formatError(
          'JSON_INVALIDO',
          'El cuerpo de la petición contiene JSON malformado.'
        )
      );
    return;
  }

  if (err?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    res
      .status(409)
      .json(
        formatError(
          'CONFLICTO',
          'Ya existe un registro con ese valor único.'
        )
      );
    return;
  }

  if (
    err?.code === 'SQLITE_CONSTRAINT_TRIGGER' ||
    err?.code === 'SQLITE_CONSTRAINT_FOREIGNKEY'
  ) {
    if (req.method === 'DELETE') {
      res
        .status(409)
        .json(
          formatError(
            'CONFLICTO',
            'No se puede eliminar el registro porque tiene otros registros asociados.'
          )
        );
      return;
    }

    if (req.method === 'POST' || req.method === 'PATCH') {
      const mensaje = 'La referencia indicada no existe.';
      res
        .status(400)
        .json(
          formatError('VALIDACION', mensaje, [
            { campo: 'cuerpo', mensaje },
          ])
        );
      return;
    }
  }

  if (getClientErrorStatus(err) !== null) {
    const mensaje =
      typeof err?.type === 'string' && err.type.length > 0
        ? 'No se pudo procesar el cuerpo de la petición.'
        : 'La petición no es válida.';

    res
      .status(400)
      .json(formatError('VALIDACION', mensaje, [{ campo: 'cuerpo', mensaje }]));
    return;
  }

  console.error(err);
  res
    .status(500)
    .json(
      formatError(
        'ERROR_INTERNO',
        'Ha ocurrido un error interno en el servidor.'
      )
    );
}
