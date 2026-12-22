export class AppError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err, _req, res, _next) {
  let status = err.status || 500;
  let code = err.code || (status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
  let message = err.message || 'Something went wrong.';
  let details = err.details ?? null;

  if (err.code === 11000) {
    status = 409;
    code = 'DUPLICATE';
    const field = Object.keys(err.keyPattern || {})[0] || 'record';
    message = `A record with that ${field} already exists.`;
    details = null;
  } else if (err.name === 'CastError') {
    status = 400;
    code = 'INVALID_ID';
    message = `Invalid ${err.path || 'identifier'}.`;
    details = null;
  }

  if (status === 500 && process.env.NODE_ENV === 'production') {
    message = 'Something went wrong.';
  }

  if (status === 500) {
    console.error('[error]', err);
  }

  res.status(status).json({
    error: {
      code,
      message,
      details,
    },
  });
}
