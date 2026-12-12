const mongoose = require('mongoose');
const { AppError } = require('./errors');
function text(value, label, max, required = false) {
  if (typeof value !== 'string') {
    if (required) throw new AppError(`${label} is required.`);
    return '';
  }
  const result = value.trim();
  if (required && !result) throw new AppError(`${label} is required.`);
  if (result.length > max) throw new AppError(`${label} must be ${max} characters or fewer.`);
  return result;
}
function integer(value, label, min = 0, max = 1000000) {
  if (typeof value !== 'string' || !/^-?\d+$/.test(value.trim()))
    throw new AppError(`${label} must be a whole number.`);
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < min || result > max)
    throw new AppError(`${label} must be between ${min} and ${max}.`);
  return result;
}
function money(value, label = 'Unit cost') {
  if (typeof value !== 'string' || !/^\d{1,7}(\.\d{1,2})?$/.test(value))
    throw new AppError(`${label} must be a nonnegative amount with up to two decimal places.`);
  const result = Math.round(Number(value) * 100);
  if (result > 100000000) throw new AppError(`${label} cannot exceed \u20b11,000,000.00.`);
  return result;
}
function decimal(value, label, min, max) {
  if (typeof value !== 'string' || !/^\d+(\.\d{1,2})?$/.test(value.trim()))
    throw new AppError(`${label} must be a number with up to two decimal places.`);
  const result = Number(value);
  if (!Number.isFinite(result) || result < min || result > max)
    throw new AppError(`${label} must be between ${min} and ${max}.`);
  return result;
}
function email(value, required = false) {
  const result = text(value, 'Email', 120, required).toLowerCase();
  if (result && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result))
    throw new AppError('Enter a valid email address.');
  return result;
}
function id(value, label = 'Record') {
  if (typeof value !== 'string' || !mongoose.isObjectIdOrHexString(value))
    throw new AppError(`${label} is invalid.`, 400);
  return value.toLowerCase();
}
function choice(value, values, label) {
  if (!values.includes(value)) throw new AppError(`Choose a valid ${label.toLowerCase()}.`);
  return value;
}
function password(value) {
  if (
    typeof value !== 'string' ||
    value.length < 10 ||
    Buffer.byteLength(value, 'utf8') > 72 ||
    !/[a-z]/.test(value) ||
    !/[A-Z]/.test(value) ||
    !/\d/.test(value)
  )
    throw new AppError(
      'Password needs at least 10 characters, uppercase, lowercase, and a number, and at most 72 UTF-8 bytes.'
    );
  return value;
}
function escapedSearch(value) {
  return text(value, 'Search', 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function paging(query) {
  const parsed = Number(query.page);
  return {
    page: Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, 100000) : 1,
    limit: 10,
  };
}
module.exports = {
  text,
  integer,
  money,
  decimal,
  email,
  id,
  choice,
  password,
  escapedSearch,
  paging,
};
