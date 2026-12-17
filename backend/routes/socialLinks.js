const {
  createCrudRouter,
  createHttpError,
  isValidHttpUrl,
  normalizeOptionalText,
  normalizeInteger,
  requireNonEmptyField,
  requireUuidField
} = require('../utils/apiHelpers');

const ALLOWED_COLUMNS = [
  'person_id',
  'platform',
  'url',
  'display_label',
  'display_order'
];

function validateSocialLinkFields(body, isCreate) {
  const payload = {};

  if (isCreate || body.person_id !== undefined) {
    payload.person_id = requireUuidField(body.person_id, 'person_id');
  }
  if (isCreate || body.platform !== undefined) {
    payload.platform = requireNonEmptyField(body.platform, 'platform');
  }
  if (isCreate || body.url !== undefined) {
    const url = requireNonEmptyField(body.url, 'url');
    if (!isValidHttpUrl(url)) {
      throw createHttpError(400, 'url must start with http:// or https://.');
    }
    payload.url = url;
  }
  if (body.display_label !== undefined) {
    payload.display_label = normalizeOptionalText(body.display_label, 'display_label');
  }
  if (body.display_order !== undefined) {
    payload.display_order = normalizeInteger(body.display_order, 'display_order');
  }

  return payload;
}

module.exports = createCrudRouter({
  tableName: 'social_links',
  resourceLabel: 'Social link',
  pluralLabel: 'Social links',
  allowedColumns: ALLOWED_COLUMNS,
  orderBy: 'display_order ASC, platform ASC',
  allowedFilters: {
    person_id: { column: 'person_id', type: 'uuid' }
  },
  prepareCreate: (body) => validateSocialLinkFields(body, true),
  prepareUpdate: (body) => validateSocialLinkFields(body, false)
});
