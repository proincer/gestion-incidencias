import { ApiError } from '../errors/apiError.js';

const POSITIVE_INTEGER_REGEX = /^[1-9]\d*$/;

export function validateId(req, res, next) {
  const rawId = req.params.id;

  if (typeof rawId !== 'string' || !POSITIVE_INTEGER_REGEX.test(rawId)) {
    const mensaje = 'El identificador debe ser un número entero positivo.';
    next(
      new ApiError(400, 'VALIDACION', mensaje, [
        { campo: 'id', mensaje },
      ])
    );
    return;
  }

  const parsedId = Number(rawId);
  if (!Number.isSafeInteger(parsedId)) {
    const mensaje = 'El identificador debe ser un número entero positivo válido.';
    next(
      new ApiError(400, 'VALIDACION', mensaje, [
        { campo: 'id', mensaje },
      ])
    );
    return;
  }

  req.params.id = parsedId;
  next();
}
