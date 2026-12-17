const {
  createCrudRouter,
  normalizeBoolean,
  normalizeInteger,
  requireNonEmptyField,
  requireUuidField
} = require('../utils/apiHelpers');

const ALLOWED_COLUMNS = [
  'person_id',
  'name',
  'category',
  'proficiency_label',
  'proficiency_percent',
  'is_featured',
  'display_order'
];

function validateSkillFields(body, isCreate) {
  const payload = {};

  if (isCreate || body.person_id !== undefined) {
    payload.person_id = requireUuidField(body.person_id, 'person_id');
  }
  if (isCreate || body.name !== undefined) {
    payload.name = requireNonEmptyField(body.name, 'name');
  }
  if (isCreate || body.category !== undefined) {
    payload.category = requireNonEmptyField(body.category, 'category');
  }
  if (body.proficiency_label !== undefined) {
    payload.proficiency_label = requireNonEmptyField(body.proficiency_label, 'proficiency_label');
  }
  if (body.proficiency_percent !== undefined) {
    payload.proficiency_percent = normalizeInteger(body.proficiency_percent, 'proficiency_percent', 0, 100);
  }
  if (body.is_featured !== undefined) {
    payload.is_featured = normalizeBoolean(body.is_featured, 'is_featured');
  }
  if (body.display_order !== undefined) {
    payload.display_order = normalizeInteger(body.display_order, 'display_order');
  }

  return payload;
}

module.exports = createCrudRouter({
  tableName: 'skills',
  resourceLabel: 'Skill',
  pluralLabel: 'Skills',
  allowedColumns: ALLOWED_COLUMNS,
  orderBy: 'display_order ASC, name ASC',
  allowedFilters: {
    person_id: { column: 'person_id', type: 'uuid' },
    category: { column: 'category', type: 'string' }
  },
  prepareCreate: (body) => validateSkillFields(body, true),
  prepareUpdate: (body) => validateSkillFields(body, false)
});
