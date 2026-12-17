const {
  createCrudRouter,
  createHttpError,
  normalizeOptionalDate,
  normalizeOptionalUrl,
  normalizeStringArray,
  normalizeBoolean,
  normalizeInteger,
  requireNonEmptyField,
  requireUuidField
} = require('../utils/apiHelpers');

const ALLOWED_CATEGORIES = ['frontend', 'backend', 'fullstack', 'database', 'other'];

const ALLOWED_COLUMNS = [
  'person_id',
  'title',
  'category',
  'description',
  'technologies',
  'live_url',
  'repository_url',
  'thumbnail_url',
  'start_date',
  'end_date',
  'is_featured',
  'display_order'
];

function validateProjectFields(body, isCreate) {
  const payload = {};

  if (isCreate || body.person_id !== undefined) {
    payload.person_id = requireUuidField(body.person_id, 'person_id');
  }
  if (isCreate || body.title !== undefined) {
    payload.title = requireNonEmptyField(body.title, 'title');
  }
  if (isCreate || body.category !== undefined) {
    const category = requireNonEmptyField(body.category, 'category').toLowerCase();
    if (!ALLOWED_CATEGORIES.includes(category)) {
      throw createHttpError(
        400,
        `category must be one of: ${ALLOWED_CATEGORIES.join(', ')}.`
      );
    }
    payload.category = category;
  }
  if (isCreate || body.description !== undefined) {
    payload.description = requireNonEmptyField(body.description, 'description');
  }

  if (body.technologies !== undefined) payload.technologies = normalizeStringArray(body.technologies, 'technologies', false);
  if (body.live_url !== undefined) payload.live_url = normalizeOptionalUrl(body.live_url, 'live_url', false);
  if (body.repository_url !== undefined) payload.repository_url = normalizeOptionalUrl(body.repository_url, 'repository_url', false);
  if (body.thumbnail_url !== undefined) payload.thumbnail_url = normalizeOptionalUrl(body.thumbnail_url, 'thumbnail_url', true);
  if (body.start_date !== undefined) payload.start_date = normalizeOptionalDate(body.start_date, 'start_date');
  if (body.end_date !== undefined) payload.end_date = normalizeOptionalDate(body.end_date, 'end_date');
  if (body.is_featured !== undefined) payload.is_featured = normalizeBoolean(body.is_featured, 'is_featured');
  if (body.display_order !== undefined) payload.display_order = normalizeInteger(body.display_order, 'display_order');

  if (payload.start_date && payload.end_date && payload.end_date < payload.start_date) {
    throw createHttpError(400, 'end_date cannot be earlier than start_date.');
  }

  return payload;
}

module.exports = createCrudRouter({
  tableName: 'projects',
  resourceLabel: 'Project',
  pluralLabel: 'Projects',
  allowedColumns: ALLOWED_COLUMNS,
  orderBy: 'display_order ASC, created_at DESC',
  allowedFilters: {
    person_id: { column: 'person_id', type: 'uuid' },
    category: { column: 'category', type: 'string' }
  },
  prepareCreate: (body) => validateProjectFields(body, true),
  prepareUpdate: (body) => validateProjectFields(body, false)
});
