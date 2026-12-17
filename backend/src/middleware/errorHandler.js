const { AppError } = require('../utils/errors');

function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  // Handle MySQL constraint errors cleanly
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      success: false,
      message: 'A record with that unique value already exists.',
    });
  }

  if (err.code === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(409).json({
      success: false,
      message: 'Cannot delete this record because other records depend on it.',
    });
  }

  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({
      success: false,
      message: 'Referenced category, product, or user does not exist.',
    });
  }

  if (err.code === 'ECONNREFUSED' || err.code === 'ER_ACCESS_DENIED_ERROR' || err.code === 'ER_BAD_DB_ERROR') {
    return res.status(503).json({
      success: false,
      message: 'Database connection is unavailable. Please verify MySQL configuration and run db:setup.',
    });
  }

  const statusCode = err.statusCode || 500;
  const payload = {
    success: false,
    message: statusCode >= 500 ? 'Internal server error.' : err.message,
  };

  if (err.details) {
    payload.details = err.details;
  }

  if (statusCode >= 500 && process.env.NODE_ENV !== 'production') {
    payload.debug = err.message;
  }

  res.status(statusCode).json(payload);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
