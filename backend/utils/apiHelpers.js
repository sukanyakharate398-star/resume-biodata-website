const express = require('express');
const { pool } = require('../config/database');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HTTP_URL_REGEX = /^https?:\/\/.+/i;
const MEDIA_URL_REGEX = /^(https?:\/\/.+|\/.+)/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Creates an Error with an HTTP status code attached.
 * @param {number} status
 * @param {string} message
 * @returns {Error}
 */
function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Wraps an async Express route handler and forwards rejections to next().
 * @param {Function} fn
 * @returns {Function}
 */
function asyncHandler(fn) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidEmail(value) {
  return typeof value === 'string' && EMAIL_REGEX.test(value.trim());
}

function isValidHttpUrl(value) {
  return typeof value === 'string' && HTTP_URL_REGEX.test(value.trim());
}

function isValidMediaUrl(value) {
  return typeof value === 'string' && MEDIA_URL_REGEX.test(value.trim());
}

function isValidDateString(value) {
  if (typeof value !== 'string' || !DATE_REGEX.test(value.trim())) {
    return false;
  }
  const trimmed = value.trim();
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  return parsed.toISOString().slice(0, 10) === trimmed;
}

/**
 * Normalizes an optional text field: trims strings, converts blank strings to null.
 */
function normalizeOptionalText(value, fieldName) {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw createHttpError(400, `${fieldName} must be a string or null.`);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalizes an optional date field (`YYYY-MM-DD` or null).
 */
function normalizeOptionalDate(value, fieldName) {
  if (value === undefined) {
    return undefined;
  }
  if (value === null || value === '') {
    return null;
  }
  if (!isValidDateString(value)) {
    throw createHttpError(400, `${fieldName} must be a valid date in YYYY-MM-DD format.`);
  }
  return value.trim();
}

/**
 * Normalizes an optional URL field with either strict http(s) or media path rules.
 */
function normalizeOptionalUrl(value, fieldName, allowRelativePath = false) {
  if (value === undefined) {
    return undefined;
  }
  if (value === null || value === '') {
    return null;
  }
  const validator = allowRelativePath ? isValidMediaUrl : isValidHttpUrl;
  if (!validator(value)) {
    const rule = allowRelativePath
      ? 'must start with http://, https://, or /'
      : 'must start with http:// or https://';
    throw createHttpError(400, `${fieldName} ${rule}.`);
  }
  return value.trim();
}

/**
 * Normalizes a string array column (PostgreSQL TEXT[]).
 */
function normalizeStringArray(value, fieldName, allowNull = false) {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    if (allowNull) {
      return null;
    }
    return [];
  }
  if (!Array.isArray(value)) {
    throw createHttpError(400, `${fieldName} must be an array of strings.`);
  }
  const cleaned = [];
  for (const item of value) {
    if (typeof item !== 'string') {
      throw createHttpError(400, `All items in ${fieldName} must be strings.`);
    }
    const trimmed = item.trim();
    if (trimmed.length > 0) {
      cleaned.push(trimmed);
    }
  }
  return cleaned;
}

function normalizeBoolean(value, fieldName) {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'boolean') {
    throw createHttpError(400, `${fieldName} must be a boolean.`);
  }
  return value;
}

function normalizeInteger(value, fieldName, min = -2147483648, max = 2147483647) {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw createHttpError(400, `${fieldName} must be an integer between ${min} and ${max}.`);
  }
  return value;
}

function requirePlainObject(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createHttpError(400, 'Request body must be a valid JSON object.');
  }
}

function requireNonEmptyField(value, fieldName) {
  if (!isNonEmptyString(value)) {
    throw createHttpError(400, `${fieldName} is required and must be a non-empty string.`);
  }
  return value.trim();
}

function requireUuidField(value, fieldName) {
  if (!isValidUuid(value)) {
    throw createHttpError(400, `${fieldName} is required and must be a valid UUID.`);
  }
  return value.trim();
}

function sendSuccess(res, statusCode, message, data, extra = {}) {
  return res.status(statusCode).json({
    success: true,
    message,
    ...extra,
    data
  });
}

/**
 * Builds a standardized Express Router for a PostgreSQL table using parameterized SQL.
 * @param {object} config
 */
function createCrudRouter(config) {
  const {
    tableName,
    resourceLabel,
    pluralLabel,
    allowedColumns,
    orderBy,
    allowedFilters = {},
    prepareCreate,
    prepareUpdate,
    allowDelete = true,
    deleteDisabledMessage
  } = config;

  const router = express.Router();

  // GET all records (with optional allow-listed query filters)
  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const conditions = [];
      const values = [];

      for (const [queryKey, filterDef] of Object.entries(allowedFilters)) {
        const rawValue = req.query[queryKey];
        if (rawValue === undefined || rawValue === '') {
          continue;
        }
        if (filterDef.type === 'uuid') {
          if (!isValidUuid(rawValue)) {
            throw createHttpError(400, `Query parameter '${queryKey}' must be a valid UUID.`);
          }
          values.push(rawValue.trim());
        } else {
          values.push(String(rawValue).trim());
        }
        conditions.push(`${filterDef.column} = $${values.length}`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const sql = `SELECT * FROM ${tableName} ${whereClause} ORDER BY ${orderBy};`;
      const result = await pool.query(sql, values);

      return sendSuccess(
        res,
        200,
        `${pluralLabel} retrieved successfully.`,
        result.rows,
        { count: result.rows.length }
      );
    })
  );

  // GET single record by UUID
  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const { id } = req.params;
      if (!isValidUuid(id)) {
        throw createHttpError(400, `Invalid UUID format for ${resourceLabel} id.`);
      }

      const sql = `SELECT * FROM ${tableName} WHERE id = $1;`;
      const result = await pool.query(sql, [id.trim()]);

      if (result.rows.length === 0) {
        throw createHttpError(404, `${resourceLabel} not found.`);
      }

      return sendSuccess(res, 200, `${resourceLabel} retrieved successfully.`, result.rows[0]);
    })
  );

  // POST create a new record
  router.post(
    '/',
    asyncHandler(async (req, res) => {
      requirePlainObject(req.body);
      const payload = prepareCreate(req.body);

      const columns = [];
      const placeholders = [];
      const values = [];

      for (const col of allowedColumns) {
        if (payload[col] !== undefined) {
          columns.push(col);
          values.push(payload[col]);
          placeholders.push(`$${values.length}`);
        }
      }

      if (columns.length === 0) {
        throw createHttpError(400, 'No valid fields provided for creation.');
      }

      const sql = `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *;`;
      const result = await pool.query(sql, values);

      return sendSuccess(res, 201, `${resourceLabel} created successfully.`, result.rows[0]);
    })
  );

  // PUT update an existing record by UUID
  router.put(
    '/:id',
    asyncHandler(async (req, res) => {
      const { id } = req.params;
      if (!isValidUuid(id)) {
        throw createHttpError(400, `Invalid UUID format for ${resourceLabel} id.`);
      }

      requirePlainObject(req.body);
      const payload = prepareUpdate(req.body);

      const setClauses = [];
      const values = [];

      for (const col of allowedColumns) {
        if (payload[col] !== undefined) {
          values.push(payload[col]);
          setClauses.push(`${col} = $${values.length}`);
        }
      }

      if (setClauses.length === 0) {
        throw createHttpError(400, 'Provide at least one valid field to update.');
      }

      values.push(id.trim());
      const sql = `UPDATE ${tableName} SET ${setClauses.join(', ')} WHERE id = $${values.length} RETURNING *;`;
      const result = await pool.query(sql, values);

      if (result.rows.length === 0) {
        throw createHttpError(404, `${resourceLabel} not found.`);
      }

      return sendSuccess(res, 200, `${resourceLabel} updated successfully.`, result.rows[0]);
    })
  );

  // DELETE a record by UUID (if enabled for this resource)
  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      if (!allowDelete) {
        res.set('Allow', 'GET, POST, PUT');
        throw createHttpError(
          405,
          deleteDisabledMessage || `Deleting ${resourceLabel} records directly is not allowed.`
        );
      }

      const { id } = req.params;
      if (!isValidUuid(id)) {
        throw createHttpError(400, `Invalid UUID format for ${resourceLabel} id.`);
      }

      const sql = `DELETE FROM ${tableName} WHERE id = $1 RETURNING *;`;
      const result = await pool.query(sql, [id.trim()]);

      if (result.rows.length === 0) {
        throw createHttpError(404, `${resourceLabel} not found.`);
      }

      return sendSuccess(res, 200, `${resourceLabel} deleted successfully.`, result.rows[0]);
    })
  );

  return router;
}

module.exports = {
  createHttpError,
  asyncHandler,
  isValidUuid,
  isNonEmptyString,
  isValidEmail,
  isValidHttpUrl,
  isValidMediaUrl,
  isValidDateString,
  normalizeOptionalText,
  normalizeOptionalDate,
  normalizeOptionalUrl,
  normalizeStringArray,
  normalizeBoolean,
  normalizeInteger,
  requirePlainObject,
  requireNonEmptyField,
  requireUuidField,
  sendSuccess,
  createCrudRouter
};
