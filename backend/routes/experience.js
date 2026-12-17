const {
  createCrudRouter,
  createHttpError,
  isValidDateString,
  normalizeOptionalText,
  normalizeOptionalDate,
  normalizeStringArray,
  normalizeBoolean,
  normalizeInteger,
  requireNonEmptyField,
  requireUuidField
} = require('../utils/apiHelpers');

const ALLOWED_EXPERIENCE_TYPES = [
  'internship',
  'full_time',
  'part_time',
  'freelance',
  'volunteer',
  'academic'
];

const ALLOWED_COLUMNS = [
  'person_id',
  'role_title',
  'organization_name',
  'experience_type',
  'location',
  'start_date',
  'end_date',
  'is_current',
  'description',
  'highlights',
  'tools_used',
  'display_order'
];

function validateExperienceFields(body, isCreate) {
  const payload = {};

  if (isCreate || body.person_id !== undefined) {
    payload.person_id = requireUuidField(body.person_id, 'person_id');
  }
  if (isCreate || body.role_title !== undefined) {
    payload.role_title = requireNonEmptyField(body.role_title, 'role_title');
  }
  if (isCreate || body.organization_name !== undefined) {
    payload.organization_name = requireNonEmptyField(body.organization_name, 'organization_name');
  }
  if (isCreate || body.start_date !== undefined) {
    if (!isValidDateString(body.start_date)) {
      throw createHttpError(400, 'start_date is required and must be a valid YYYY-MM-DD date.');
    }
    payload.start_date = body.start_date.trim();
  }
  if (body.experience_type !== undefined) {
    const expType = requireNonEmptyField(body.experience_type, 'experience_type').toLowerCase();
    if (!ALLOWED_EXPERIENCE_TYPES.includes(expType)) {
      throw createHttpError(
        400,
        `experience_type must be one of: ${ALLOWED_EXPERIENCE_TYPES.join(', ')}.`
      );
    }
    payload.experience_type = expType;
  }

  if (body.location !== undefined) payload.location = normalizeOptionalText(body.location, 'location');
  if (body.end_date !== undefined) payload.end_date = normalizeOptionalDate(body.end_date, 'end_date');
  if (body.is_current !== undefined) payload.is_current = normalizeBoolean(body.is_current, 'is_current');
  if (body.description !== undefined) payload.description = normalizeOptionalText(body.description, 'description');
  if (body.highlights !== undefined) payload.highlights = normalizeStringArray(body.highlights, 'highlights', false);
  if (body.tools_used !== undefined) payload.tools_used = normalizeStringArray(body.tools_used, 'tools_used', false);
  if (body.display_order !== undefined) payload.display_order = normalizeInteger(body.display_order, 'display_order');

  if (payload.start_date && payload.end_date && payload.end_date < payload.start_date) {
    throw createHttpError(400, 'end_date cannot be earlier than start_date.');
  }
  if (payload.is_current === true && payload.end_date) {
    throw createHttpError(400, 'end_date must be null when is_current is true.');
  }

  return payload;
}

module.exports = createCrudRouter({
  tableName: 'experience',
  resourceLabel: 'Experience record',
  pluralLabel: 'Experience records',
  allowedColumns: ALLOWED_COLUMNS,
  orderBy: 'display_order ASC, start_date DESC',
  allowedFilters: {
    person_id: { column: 'person_id', type: 'uuid' }
  },
  prepareCreate: (body) => validateExperienceFields(body, true),
  prepareUpdate: (body) => validateExperienceFields(body, false)
});
