const {
  createCrudRouter,
  createHttpError,
  isValidEmail,
  normalizeOptionalText,
  normalizeOptionalDate,
  normalizeOptionalUrl,
  normalizeStringArray,
  requireNonEmptyField
} = require('../utils/apiHelpers');

const ALLOWED_COLUMNS = [
  'full_name',
  'headline',
  'bio_summary',
  'career_objective',
  'date_of_birth',
  'nationality',
  'languages_known',
  'interests',
  'personal_strengths',
  'email',
  'phone',
  'location',
  'profile_image_url',
  'resume_document_url'
];

function validateCommonFields(body, isCreate) {
  const payload = {};

  if (isCreate || body.full_name !== undefined) {
    payload.full_name = requireNonEmptyField(body.full_name, 'full_name');
  }

  if (isCreate || body.email !== undefined) {
    const email = requireNonEmptyField(body.email, 'email');
    if (!isValidEmail(email)) {
      throw createHttpError(400, 'email must be a valid email address.');
    }
    payload.email = email;
  }

  if (body.headline !== undefined) payload.headline = normalizeOptionalText(body.headline, 'headline');
  if (body.bio_summary !== undefined) payload.bio_summary = normalizeOptionalText(body.bio_summary, 'bio_summary');
  if (body.career_objective !== undefined) payload.career_objective = normalizeOptionalText(body.career_objective, 'career_objective');
  if (body.date_of_birth !== undefined) payload.date_of_birth = normalizeOptionalDate(body.date_of_birth, 'date_of_birth');
  if (body.nationality !== undefined) payload.nationality = normalizeOptionalText(body.nationality, 'nationality');
  if (body.languages_known !== undefined) payload.languages_known = normalizeStringArray(body.languages_known, 'languages_known', true);
  if (body.interests !== undefined) payload.interests = normalizeStringArray(body.interests, 'interests', true);
  if (body.personal_strengths !== undefined) payload.personal_strengths = normalizeStringArray(body.personal_strengths, 'personal_strengths', true);
  if (body.phone !== undefined) payload.phone = normalizeOptionalText(body.phone, 'phone');
  if (body.location !== undefined) payload.location = normalizeOptionalText(body.location, 'location');
  if (body.profile_image_url !== undefined) payload.profile_image_url = normalizeOptionalUrl(body.profile_image_url, 'profile_image_url', true);
  if (body.resume_document_url !== undefined) payload.resume_document_url = normalizeOptionalUrl(body.resume_document_url, 'resume_document_url', true);

  return payload;
}

module.exports = createCrudRouter({
  tableName: 'personal_info',
  resourceLabel: 'Personal info',
  pluralLabel: 'Personal info records',
  allowedColumns: ALLOWED_COLUMNS,
  orderBy: 'created_at DESC',
  prepareCreate: (body) => validateCommonFields(body, true),
  prepareUpdate: (body) => validateCommonFields(body, false),
  allowDelete: false,
  deleteDisabledMessage:
    'Direct deletion of personal_info is disabled to prevent accidental deletion of linked education, certification, skill, project, experience, and social link records.'
});
