const {
  createCrudRouter,
  createHttpError,
  normalizeOptionalText,
  normalizeOptionalDate,
  normalizeOptionalUrl,
  normalizeBoolean,
  normalizeInteger,
  requireNonEmptyField,
  requireUuidField
} = require('../utils/apiHelpers');

const ALLOWED_COLUMNS = [
  'person_id',
  'title',
  'issuing_organization',
  'issue_date',
  'expiry_date',
  'does_not_expire',
  'credential_id',
  'credential_url',
  'certificate_image_url',
  'certificate_document_url',
  'description',
  'display_order'
];

function validateCertificationFields(body, isCreate) {
  const payload = {};

  if (isCreate || body.person_id !== undefined) {
    payload.person_id = requireUuidField(body.person_id, 'person_id');
  }
  if (isCreate || body.title !== undefined) {
    payload.title = requireNonEmptyField(body.title, 'title');
  }
  if (isCreate || body.issuing_organization !== undefined) {
    payload.issuing_organization = requireNonEmptyField(body.issuing_organization, 'issuing_organization');
  }

  if (body.issue_date !== undefined) payload.issue_date = normalizeOptionalDate(body.issue_date, 'issue_date');
  if (body.expiry_date !== undefined) payload.expiry_date = normalizeOptionalDate(body.expiry_date, 'expiry_date');
  if (body.does_not_expire !== undefined) payload.does_not_expire = normalizeBoolean(body.does_not_expire, 'does_not_expire');
  if (body.credential_id !== undefined) payload.credential_id = normalizeOptionalText(body.credential_id, 'credential_id');
  if (body.credential_url !== undefined) payload.credential_url = normalizeOptionalUrl(body.credential_url, 'credential_url', false);
  if (body.certificate_image_url !== undefined) payload.certificate_image_url = normalizeOptionalUrl(body.certificate_image_url, 'certificate_image_url', true);
  if (body.certificate_document_url !== undefined) payload.certificate_document_url = normalizeOptionalUrl(body.certificate_document_url, 'certificate_document_url', true);
  if (body.description !== undefined) payload.description = normalizeOptionalText(body.description, 'description');
  if (body.display_order !== undefined) payload.display_order = normalizeInteger(body.display_order, 'display_order');

  if (payload.issue_date && payload.expiry_date && payload.expiry_date < payload.issue_date) {
    throw createHttpError(400, 'expiry_date cannot be earlier than issue_date.');
  }

  return payload;
}

module.exports = createCrudRouter({
  tableName: 'certifications',
  resourceLabel: 'Certification',
  pluralLabel: 'Certifications',
  allowedColumns: ALLOWED_COLUMNS,
  orderBy: 'display_order ASC, issue_date DESC NULLS LAST',
  allowedFilters: {
    person_id: { column: 'person_id', type: 'uuid' }
  },
  prepareCreate: (body) => validateCertificationFields(body, true),
  prepareUpdate: (body) => validateCertificationFields(body, false)
});
