-- =============================================================================
-- Resume & Biodata Website — Proposed PostgreSQL Schema (Supabase)
-- =============================================================================
-- Notes:
--   1. Existing table `contact_messages` (id, name, email, message, created_at)
--      already exists in the `public` schema and is preserved untouched.
--   2. Uses PostgreSQL 13+ built-in `gen_random_uuid()` for UUID primary keys.
--   3. Do not run automatically; review carefully before executing in Supabase.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Shared trigger function to automatically refresh `updated_at` on row updates
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 1. personal_info
-- Core owner profile, bio-data fields, career objective, and resume/photo links.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS personal_info (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name           VARCHAR(150) NOT NULL,
  headline            VARCHAR(200),
  bio_summary         TEXT,
  career_objective    TEXT,
  date_of_birth       DATE,
  nationality         VARCHAR(100),
  languages_known     TEXT[],
  interests           TEXT[],
  personal_strengths  TEXT[],
  email               VARCHAR(255) NOT NULL,
  phone               VARCHAR(30),
  location            VARCHAR(150),
  profile_image_url   TEXT,
  resume_document_url TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_personal_info_email UNIQUE (email),
  CONSTRAINT chk_personal_info_name CHECK (char_length(btrim(full_name)) > 0),
  CONSTRAINT chk_personal_info_email CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT chk_personal_info_profile_img CHECK (
    profile_image_url IS NULL OR profile_image_url ~* '^(https?://|/)'
  ),
  CONSTRAINT chk_personal_info_resume_doc CHECK (
    resume_document_url IS NULL OR resume_document_url ~* '^(https?://|/)'
  )
);

DROP TRIGGER IF EXISTS trg_personal_info_updated_at ON personal_info;
CREATE TRIGGER trg_personal_info_updated_at
  BEFORE UPDATE ON personal_info
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. education
-- Supports multiple academic qualifications linked to personal_info.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS education (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id         UUID NOT NULL REFERENCES personal_info(id) ON DELETE CASCADE,
  institution_name  VARCHAR(200) NOT NULL,
  degree_or_course  VARCHAR(200) NOT NULL,
  field_of_study    VARCHAR(150),
  start_date        DATE,
  end_date          DATE,
  is_current        BOOLEAN NOT NULL DEFAULT FALSE,
  grade_or_gpa      VARCHAR(50),
  description       TEXT,
  achievements      TEXT[] NOT NULL DEFAULT '{}',
  display_order     INT NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_education_date_order CHECK (
    end_date IS NULL OR start_date IS NULL OR end_date >= start_date
  )
);

CREATE INDEX IF NOT EXISTS idx_education_person_order
  ON education (person_id, display_order, end_date DESC NULLS FIRST, start_date DESC);

DROP TRIGGER IF EXISTS trg_education_updated_at ON education;
CREATE TRIGGER trg_education_updated_at
  BEFORE UPDATE ON education
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. certifications
-- Supports multiple certifications with credential IDs, verification URLs,
-- and certificate image or document URLs.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS certifications (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id                UUID NOT NULL REFERENCES personal_info(id) ON DELETE CASCADE,
  title                    VARCHAR(200) NOT NULL,
  issuing_organization     VARCHAR(200) NOT NULL,
  issue_date               DATE,
  expiry_date              DATE,
  does_not_expire          BOOLEAN NOT NULL DEFAULT FALSE,
  credential_id            VARCHAR(150),
  credential_url           TEXT,
  certificate_image_url    TEXT,
  certificate_document_url TEXT,
  description              TEXT,
  display_order            INT NOT NULL DEFAULT 0,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_certifications_dates CHECK (
    expiry_date IS NULL OR issue_date IS NULL OR expiry_date >= issue_date
  ),
  CONSTRAINT chk_certifications_credential_url CHECK (
    credential_url IS NULL OR credential_url ~* '^https?://'
  ),
  CONSTRAINT chk_certifications_image_url CHECK (
    certificate_image_url IS NULL OR certificate_image_url ~* '^(https?://|/)'
  ),
  CONSTRAINT chk_certifications_document_url CHECK (
    certificate_document_url IS NULL OR certificate_document_url ~* '^(https?://|/)'
  )
);

CREATE INDEX IF NOT EXISTS idx_certifications_person_order
  ON certifications (person_id, display_order, issue_date DESC);

CREATE INDEX IF NOT EXISTS idx_certifications_credential_id
  ON certifications (credential_id)
  WHERE credential_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_certifications_updated_at ON certifications;
CREATE TRIGGER trg_certifications_updated_at
  BEFORE UPDATE ON certifications
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. skills
-- Technical, AI/ML, cloud, tool, interpersonal, and professional skills.
-- Category is flexible (e.g., 'programming', 'frontend', 'backend', 'database',
-- 'ai', 'machine_learning', 'cloud', 'tools', 'interpersonal', 'professional').
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS skills (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id           UUID NOT NULL REFERENCES personal_info(id) ON DELETE CASCADE,
  name                VARCHAR(100) NOT NULL,
  category            VARCHAR(80) NOT NULL,
  proficiency_label   VARCHAR(50) NOT NULL DEFAULT 'Intermediate',
  proficiency_percent SMALLINT NOT NULL DEFAULT 75,
  is_featured         BOOLEAN NOT NULL DEFAULT TRUE,
  display_order       INT NOT NULL DEFAULT 0,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_skills_person_name UNIQUE (person_id, name),
  CONSTRAINT chk_skills_category_nonempty CHECK (char_length(btrim(category)) > 0),
  CONSTRAINT chk_skills_proficiency_percent CHECK (
    proficiency_percent BETWEEN 0 AND 100
  )
);

CREATE INDEX IF NOT EXISTS idx_skills_person_category
  ON skills (person_id, category, display_order);

DROP TRIGGER IF EXISTS trg_skills_updated_at ON skills;
CREATE TRIGGER trg_skills_updated_at
  BEFORE UPDATE ON skills
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. projects
-- Portfolio projects with category filtering, tech tags, and optional links.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS projects (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id       UUID NOT NULL REFERENCES personal_info(id) ON DELETE CASCADE,
  title           VARCHAR(200) NOT NULL,
  category        VARCHAR(50) NOT NULL,
  description     TEXT NOT NULL,
  technologies    TEXT[] NOT NULL DEFAULT '{}',
  live_url        TEXT,
  repository_url  TEXT,
  thumbnail_url   TEXT,
  start_date      DATE,
  end_date        DATE,
  is_featured     BOOLEAN NOT NULL DEFAULT TRUE,
  display_order   INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_projects_category CHECK (
    category IN ('frontend', 'backend', 'fullstack', 'database', 'other')
  ),
  CONSTRAINT chk_projects_dates CHECK (
    end_date IS NULL OR start_date IS NULL OR end_date >= start_date
  ),
  CONSTRAINT chk_projects_live_url CHECK (
    live_url IS NULL OR live_url ~* '^https?://'
  ),
  CONSTRAINT chk_projects_repo_url CHECK (
    repository_url IS NULL OR repository_url ~* '^https?://'
  ),
  CONSTRAINT chk_projects_thumb_url CHECK (
    thumbnail_url IS NULL OR thumbnail_url ~* '^(https?://|/)'
  )
);

CREATE INDEX IF NOT EXISTS idx_projects_person_category
  ON projects (person_id, category, display_order);

DROP TRIGGER IF EXISTS trg_projects_updated_at ON projects;
CREATE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. experience
-- Internships, work experience, and academic/volunteer roles.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS experience (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id         UUID NOT NULL REFERENCES personal_info(id) ON DELETE CASCADE,
  role_title        VARCHAR(200) NOT NULL,
  organization_name VARCHAR(200) NOT NULL,
  experience_type   VARCHAR(50) NOT NULL DEFAULT 'internship',
  location          VARCHAR(150),
  start_date        DATE NOT NULL,
  end_date          DATE,
  is_current        BOOLEAN NOT NULL DEFAULT FALSE,
  description       TEXT,
  highlights        TEXT[] NOT NULL DEFAULT '{}',
  tools_used        TEXT[] NOT NULL DEFAULT '{}',
  display_order     INT NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_experience_type CHECK (
    experience_type IN ('internship', 'full_time', 'part_time', 'freelance', 'volunteer', 'academic')
  ),
  CONSTRAINT chk_experience_dates CHECK (
    end_date IS NULL OR end_date >= start_date
  ),
  CONSTRAINT chk_experience_current_end CHECK (
    NOT (is_current = TRUE AND end_date IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_experience_person_order
  ON experience (person_id, display_order, start_date DESC);

DROP TRIGGER IF EXISTS trg_experience_updated_at ON experience;
CREATE TRIGGER trg_experience_updated_at
  BEFORE UPDATE ON experience
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. social_links
-- External profile links (LinkedIn, GitHub, Portfolio, etc.).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS social_links (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id     UUID NOT NULL REFERENCES personal_info(id) ON DELETE CASCADE,
  platform      VARCHAR(80) NOT NULL,
  url           TEXT NOT NULL,
  display_label VARCHAR(150),
  display_order INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_social_links_person_platform UNIQUE (person_id, platform),
  CONSTRAINT chk_social_links_url CHECK (url ~* '^https?://')
);

CREATE INDEX IF NOT EXISTS idx_social_links_person_order
  ON social_links (person_id, display_order);

DROP TRIGGER IF EXISTS trg_social_links_updated_at ON social_links;
CREATE TRIGGER trg_social_links_updated_at
  BEFORE UPDATE ON social_links
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();
