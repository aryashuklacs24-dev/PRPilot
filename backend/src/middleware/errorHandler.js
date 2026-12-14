
function notFoundHandler(req, res, next) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
}

function errorHandler(err, req, res, next) {
  console.error("[PRPilot] Server error:", err.message);

  if (res.headersSent) {
    return next(err);
  }


  const statusCode =
    Number.isInteger(err.statusCode) &&
    err.statusCode >= 400 &&
    err.statusCode <= 599
      ? err.statusCode
      : 500;

  const safeMessages = {
    400: "Invalid request.",
    401: "Authentication failed.",
    403: "Access forbidden.",
    404: "Resource not found.",
    413: "Request payload is too large.",
    429: "Too many requests. Please try again later.",
    500: "An unexpected server error occurred.",
    502: "An upstream service failed to respond correctly.",
    503: "Service temporarily unavailable."
  };

  const responseBody = {
    success: false,
    message:
      statusCode === 429
        ? "GitHub API rate limit exceeded. Please retry later."
        : safeMessages[statusCode] ||
          "Request could not be completed."
  };

  if (
    statusCode === 429 &&
    Number.isFinite(err.retryAfterSeconds) &&
    err.retryAfterSeconds >= 0
  ) {
    responseBody.retryAfterSeconds = err.retryAfterSeconds;
  }

  return res.status(statusCode).json(responseBody);
}

module.exports = {
  notFoundHandler,
  errorHandler
};
