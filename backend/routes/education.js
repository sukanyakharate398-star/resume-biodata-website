const {
  createCrudRouter,
  createHttpError,
  normalizeOptionalText,
  normalizeOptionalDate,
  normalizeStringArray,
  normalizeBoolean,
  normalizeInteger,
  requireNonEmptyField,
  requireUuidField
} = require('../utils/apiHelpers');

const ALLOWED_COLUMNS = [
  'person_id',
  'institution_name',
  'degree_or_course',
  'field_of_study',
  'start_date',
  'end_date',
  'is_current',
  'grade_or_gpa',
  'description',
  'achievements',
  'display_order'
];

function validateEducationFields(body, isCreate) {
  const payload = {};

  if (isCreate || body.person_id !== undefined) {
    payload.person_id = requireUuidField(body.person_id, 'person_id');
  }
  if (isCreate || body.institution_name !== undefined) {
    payload.institution_name = requireNonEmptyField(body.institution_name, 'institution_name');
  }
  if (isCreate || body.degree_or_course !== undefined) {
    payload.degree_or_course = requireNonEmptyField(body.degree_or_course, 'degree_or_course');
  }

  if (body.field_of_study !== undefined) payload.field_of_study = normalizeOptionalText(body.field_of_study, 'field_of_study');
  if (body.start_date !== undefined) payload.start_date = normalizeOptionalDate(body.start_date, 'start_date');
  if (body.end_date !== undefined) payload.end_date = normalizeOptionalDate(body.end_date, 'end_date');
  if (body.is_current !== undefined) payload.is_current = normalizeBoolean(body.is_current, 'is_current');
  if (body.grade_or_gpa !== undefined) payload.grade_or_gpa = normalizeOptionalText(body.grade_or_gpa, 'grade_or_gpa');
  if (body.description !== undefined) payload.description = normalizeOptionalText(body.description, 'description');
  if (body.achievements !== undefined) payload.achievements = normalizeStringArray(body.achievements, 'achievements', false);
  if (body.display_order !== undefined) payload.display_order = normalizeInteger(body.display_order, 'display_order');

  if (payload.start_date && payload.end_date && payload.end_date < payload.start_date) {
    throw createHttpError(400, 'end_date cannot be earlier than start_date.');
  }

  return payload;
}

module.exports = createCrudRouter({
  tableName: 'education',
  resourceLabel: 'Education record',
  pluralLabel: 'Education records',
  allowedColumns: ALLOWED_COLUMNS,
  orderBy: 'display_order ASC, end_date DESC NULLS FIRST, start_date DESC',
  allowedFilters: {
    person_id: { column: 'person_id', type: 'uuid' }
  },
  prepareCreate: (body) => validateEducationFields(body, true),
  prepareUpdate: (body) => validateEducationFields(body, false)
});
