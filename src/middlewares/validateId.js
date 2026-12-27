import { ApiError } from '../errors/apiError.js';

const POSITIVE_INTEGER_REGEX = /^[1-9]\d*$/;

export function validateId(req, res, next) {
  const rawId = req.params.id;

  if (typeof rawId !== 'string' || !POSITIVE_INTEGER_REGEX.test(rawId)) {
    next(
      new ApiError(
        400,
        'VALIDACION',
        'El identificador debe ser un número entero positivo.'
      )
    );
    return;
  }

  const parsedId = Number(rawId);
  if (!Number.isSafeInteger(parsedId)) {
    next(
      new ApiError(
        400,
        'VALIDACION',
        'El identificador debe ser un número entero positivo válido.'
      )
    );
    return;
  }

  req.params.id = parsedId;
  next();
}
