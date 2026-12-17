const { AppError } = require('./errors');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function requireNonEmptyString(value, fieldLabel, maxLen = 255) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return `${fieldLabel} is required.`;
  }
  if (value.trim().length > maxLen) {
    return `${fieldLabel} must be at most ${maxLen} characters.`;
  }
  return null;
}

function validateEmail(email) {
  if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    return 'Please provide a valid email address.';
  }
  return null;
}

function parsePositiveInt(value, fieldLabel) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(`${fieldLabel} must be a positive whole number.`, 400);
  }
  return num;
}

function parseNonNegativeNumber(value, fieldLabel) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new AppError(`${fieldLabel} must be a non-negative number.`, 400);
  }
  return num;
}

function parseNonNegativeInt(value, fieldLabel) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) {
    throw new AppError(`${fieldLabel} must be a non-negative whole number.`, 400);
  }
  return num;
}

function validateDateRange(startDate, endDate) {
  if (startDate && !DATE_REGEX.test(startDate)) {
    throw new AppError('startDate must use YYYY-MM-DD format.', 400);
  }
  if (endDate && !DATE_REGEX.test(endDate)) {
    throw new AppError('endDate must use YYYY-MM-DD format.', 400);
  }
  if (startDate && endDate && startDate > endDate) {
    throw new AppError('startDate cannot be later than endDate.', 400);
  }
}

module.exports = {
  requireNonEmptyString,
  validateEmail,
  parsePositiveInt,
  parseNonNegativeNumber,
  parseNonNegativeInt,
  validateDateRange,
};
