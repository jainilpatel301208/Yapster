export const notFound = (req, res, next) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  res.status(404);
  next(error);
};

export const errorHandler = (err, req, res, next) => {
  // Handle malformed JSON request bodies from express.json()
  if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON payload in request body.',
    });
  }

  // Handle Mongoose validation errors cleanly as 400
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors || {})
      .map((e) => e.message)
      .join(' ');
    return res.status(400).json({
      success: false,
      message: message || 'Validation failed.',
    });
  }

  // Handle Mongoose CastError as 404
  if (err.name === 'CastError') {
    return res.status(404).json({
      success: false,
      message: 'Invalid resource ID format.',
    });
  }

  // Handle MongoDB duplicate key error as 409
  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern || {});
    const fieldName = fields[0] || 'Value';
    return res.status(409).json({
      success: false,
      message: `${fieldName} already exists.`,
    });
  }

  const statusCode =
    err.statusCode || (res.statusCode && res.statusCode !== 200 ? res.statusCode : 500);
  res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal Server Error',
    stack: process.env.NODE_ENV === 'production' ? null : err.stack,
  });
};
