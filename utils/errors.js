class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
function userMessage(error) {
  if (error.code === 11000)
    return 'That SKU, name, email, or stock request already exists. Please use a unique value.';
  if (error.name === 'ValidationError')
    return Object.values(error.errors)
      .map((item) => item.message)
      .join(' ');
  if (error.name === 'CastError') return 'The selected record is invalid.';
  if (error instanceof AppError) return error.message;
  return null;
}
function notFound(record, label = 'Record') {
  if (!record) throw new AppError(`${label} was not found.`, 404);
  return record;
}
module.exports = { AppError, userMessage, notFound };
