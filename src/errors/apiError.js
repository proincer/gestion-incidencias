export class ApiError extends Error {
  constructor(status, codigo, mensaje, detalles = null) {
    super(mensaje);
    this.name = 'ApiError';
    this.status = status;
    this.codigo = codigo;
    this.mensaje = mensaje;
    this.detalles = detalles ?? null;
  }
}

export function formatError(codigo, mensaje, detalles = null) {
  return {
    error: {
      codigo,
      mensaje,
      detalles: detalles ?? null,
    },
  };
}
