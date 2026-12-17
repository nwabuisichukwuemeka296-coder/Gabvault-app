const test = require('node:test');
const assert = require('node:assert/strict');
const {
  requireNonEmptyString,
  validateEmail,
  parsePositiveInt,
  parseNonNegativeNumber,
  parseNonNegativeInt,
  validateDateRange,
} = require('../src/utils/validators');
const { AppError } = require('../src/utils/errors');

test('requireNonEmptyString validates strings and max length', () => {
  assert.equal(requireNonEmptyString('GABVAULT', 'Name'), null);
  assert.ok(requireNonEmptyString('   ', 'Name'));
  assert.ok(requireNonEmptyString('abcd', 'Code', 3));
});

test('validateEmail accepts valid emails and rejects invalid ones', () => {
  assert.equal(validateEmail('admin@gabvault.com'), null);
  assert.ok(validateEmail('not-an-email'));
});

test('numeric parsers reject invalid values with AppError', () => {
  assert.equal(parsePositiveInt('5', 'Quantity'), 5);
  assert.throws(() => parsePositiveInt(0, 'Quantity'), AppError);
  assert.throws(() => parsePositiveInt(1.5, 'Quantity'), AppError);
  assert.equal(parseNonNegativeNumber('0', 'Price'), 0);
  assert.throws(() => parseNonNegativeNumber(-1, 'Price'), AppError);
  assert.equal(parseNonNegativeInt('0', 'Stock'), 0);
  assert.throws(() => parseNonNegativeInt(-2, 'Stock'), AppError);
});

test('validateDateRange validates YYYY-MM-DD and ordering', () => {
  assert.doesNotThrow(() => validateDateRange('2026-12-01', '2026-12-17'));
  assert.throws(() => validateDateRange('2026-12-20', '2026-12-01'), AppError);
  assert.throws(() => validateDateRange('12/01/2026', ''), AppError);
});
