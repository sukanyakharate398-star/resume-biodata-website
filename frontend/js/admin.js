(function () {
  'use strict';

  const API_BASE =
    (typeof window !== 'undefined' && window.RESUME_API_BASE_URL) || '';
  const TOKEN_KEY = 'resume_admin_token';
  const USERNAME_KEY = 'resume_admin_username';
  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const HTTP_URL_REGEX = /^https?:\/\/.+/i;
  const RELATIVE_URL_REGEX = /^(https?:\/\/.+|\/.+)/i;
  const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

  const state = {
    token: sessionStorage.getItem(TOKEN_KEY) || '',
    username: sessionStorage.getItem(USERNAME_KEY) || '',
    profiles: [],
    profile: null,
    records: {},
    activeResource: 'personal_info',
    editingId: null,
    editingResource: null,
    hasLoaded: false
  };

  let statusTimer = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) {
      el.className = className;
    }
    if (text !== undefined && text !== null) {
      el.textContent = String(text);
    }
    return el;
  }

  function showFeedback(el, message, type) {
    if (!el) {
      return;
    }
    if (!message) {
      el.textContent = '';
      el.className = 'form-feedback';
      return;
    }
    el.textContent = message;
    el.className = `form-feedback ${type || 'success'}`;
  }

  function showStatus(message, type) {
    const el = byId('admin-status');
    if (statusTimer) {
      clearTimeout(statusTimer);
      statusTimer = null;
    }
    showFeedback(el, message, type);
    if (el && message && type === 'success') {
      statusTimer = setTimeout(() => {
        if (el.textContent === message) {
          showFeedback(el, '', '');
        }
      }, 5000);
    }
  }

  function titleCase(value) {
    const str = String(value || '').trim();
    if (!str) {
      return '';
    }
    return str
      .split(/[_-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  function formatDate(value) {
    if (!value) {
      return '';
    }
    const str = String(value).slice(0, 10);
    const parts = str.split('-');
    if (parts.length !== 3) {
      return str;
    }
    const date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
    if (Number.isNaN(date.getTime())) {
      return str;
    }
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC'
    });
  }

  function formatPeriod(start, end, isCurrent) {
    const startText = formatDate(start);
    const endText = isCurrent ? 'Present' : formatDate(end);
    if (startText && endText) {
      return `${startText} – ${endText}`;
    }
    if (startText) {
      return startText;
    }
    if (endText) {
      return endText;
    }
    return '';
  }

  function withPersonScope(endpoint, personId) {
    if (!personId) {
      return endpoint;
    }
    const separator = endpoint.includes('?') ? '&' : '?';
    return `${endpoint}${separator}person_id=${encodeURIComponent(personId)}`;
  }

  function isValidDate(value) {
    if (!DATE_REGEX.test(value)) {
      return false;
    }
    const parsed = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) {
      return false;
    }
    return parsed.toISOString().slice(0, 10) === value;
  }

  const EXPERIENCE_TYPE_OPTIONS = [
    { value: 'internship', label: 'Internship' },
    { value: 'full_time', label: 'Full-time' },
    { value: 'part_time', label: 'Part-time' },
    { value: 'freelance', label: 'Freelance' },
    { value: 'volunteer', label: 'Volunteer' },
    { value: 'academic', label: 'Academic / Event' }
  ];

  const PROJECT_CATEGORY_OPTIONS = [
    { value: 'frontend', label: 'Frontend' },
    { value: 'backend', label: 'Backend' },
    { value: 'fullstack', label: 'Full-Stack' },
    { value: 'database', label: 'Database' },
    { value: 'other', label: 'Other' }
  ];

  const RESOURCES = {
    personal_info: {
      label: 'Personal Info',
      statLabel: 'Profile',
      singular: 'Personal Information',
      endpoint: '/api/personal-info',
      allowCreate: true,
      allowDelete: false,
      description: 'The primary profile. Child records are linked to this record using its real UUID.',
      dateOrder: [],
      fields: [
        { name: 'full_name', label: 'Full Name', type: 'text', required: true, maxlength: 150, placeholder: 'e.g. Sukanya M Kharate' },
        { name: 'email', label: 'Email Address', type: 'email', required: true, maxlength: 255, placeholder: 'name@example.com' },
        { name: 'phone', label: 'Phone', type: 'text', maxlength: 30, placeholder: '+91 ...' },
        { name: 'date_of_birth', label: 'Date of Birth', type: 'date' },
        { name: 'nationality', label: 'Nationality', type: 'text', maxlength: 100, placeholder: 'e.g. Indian' },
        { name: 'location', label: 'Location', type: 'text', maxlength: 150, placeholder: 'City, State, Country' },
        { name: 'headline', label: 'Professional Headline', type: 'text', maxlength: 200, full: true, placeholder: 'Short professional headline' },
        { name: 'bio_summary', label: 'Bio Summary', type: 'textarea', full: true, placeholder: 'Short professional summary' },
        { name: 'career_objective', label: 'Career Objective', type: 'textarea', full: true, placeholder: 'Career objective' },
        { name: 'languages_known', label: 'Languages Known', type: 'textarea', array: true, full: true, placeholder: 'One language per line' },
        { name: 'interests', label: 'Interests', type: 'textarea', array: true, full: true, placeholder: 'One interest per line' },
        { name: 'personal_strengths', label: 'Personal Strengths', type: 'textarea', array: true, full: true, placeholder: 'One strength per line' },
        { name: 'profile_image_url', label: 'Profile Image URL', type: 'url', allowRelative: true, placeholder: 'https://... or /assets/...' },
        { name: 'resume_document_url', label: 'Resume Document URL', type: 'url', allowRelative: true, placeholder: 'https://... or /assets/...' }
      ],
      summary(record) {
        return {
          title: record.full_name || 'Unnamed profile',
          meta: [record.email, record.phone].filter(Boolean).join(' · '),
          description: record.headline || record.bio_summary || '',
          chips: [record.id === (state.profile && state.profile.id) ? 'Primary profile' : 'Profile']
        };
      }
    },
    education: {
      label: 'Education',
      statLabel: 'Education',
      singular: 'Education Record',
      endpoint: '/api/education',
      allowCreate: true,
      allowDelete: true,
      description: 'Academic qualifications and school records for the primary profile.',
      dateOrder: [['start_date', 'end_date']],
      fields: [
        { name: 'institution_name', label: 'Institution Name', type: 'text', required: true, maxlength: 200, full: true, placeholder: 'School or college name' },
        { name: 'degree_or_course', label: 'Degree / Course', type: 'text', required: true, maxlength: 200, placeholder: 'e.g. Bachelor of Engineering' },
        { name: 'field_of_study', label: 'Field of Study', type: 'text', maxlength: 150, placeholder: 'e.g. Computer Science Engineering' },
        { name: 'start_date', label: 'Start Date', type: 'date' },
        { name: 'end_date', label: 'End Date', type: 'date' },
        { name: 'is_current', label: 'Currently Studying Here', type: 'checkbox', default: false },
        { name: 'grade_or_gpa', label: 'Grade / GPA', type: 'text', maxlength: 50, placeholder: 'e.g. 85' },
        { name: 'display_order', label: 'Display Order', type: 'number', required: true, default: 0 },
        { name: 'description', label: 'Description', type: 'textarea', full: true, placeholder: 'Optional academic notes' },
        { name: 'achievements', label: 'Achievements', type: 'textarea', array: true, full: true, placeholder: 'One achievement per line' }
      ],
      summary(record) {
        const heading = record.field_of_study
          ? `${record.degree_or_course} — ${record.field_of_study}`
          : record.degree_or_course;
        return {
          title: heading || 'Education record',
          meta: [record.institution_name, formatPeriod(record.start_date, record.end_date, record.is_current), record.grade_or_gpa ? `Grade: ${record.grade_or_gpa}` : '']
            .filter(Boolean)
            .join(' · '),
          description: record.description || '',
          chips: record.is_current ? ['Current'] : []
        };
      }
    },
    skills: {
      label: 'Skills',
      statLabel: 'Skills',
      singular: 'Skill',
      endpoint: '/api/skills',
      allowCreate: true,
      allowDelete: true,
      description: 'Technical, AI, cloud, tool, and professional skills.',
      dateOrder: [],
      fields: [
        { name: 'name', label: 'Skill Name', type: 'text', required: true, maxlength: 100, placeholder: 'e.g. Python' },
        { name: 'category', label: 'Category', type: 'text', required: true, maxlength: 80, placeholder: 'e.g. programming', datalist: ['programming', 'web_development', 'ai', 'cloud', 'tools', 'professional'] },
        { name: 'proficiency_label', label: 'Proficiency Label', type: 'text', required: true, maxlength: 50, default: 'Not self-rated', placeholder: 'e.g. Not self-rated' },
        { name: 'proficiency_percent', label: 'Proficiency Percent (0–100)', type: 'number', required: true, min: 0, max: 100, default: 0 },
        { name: 'is_featured', label: 'Featured Skill', type: 'checkbox', default: true },
        { name: 'display_order', label: 'Display Order', type: 'number', required: true, default: 0 }
      ],
      summary(record) {
        return {
          title: record.name || 'Skill',
          meta: [titleCase(record.category), record.proficiency_label].filter(Boolean).join(' · '),
          description: '',
          chips: [`${Number(record.proficiency_percent) || 0}%`, record.is_featured ? 'Featured' : ''].filter(Boolean)
        };
      }
    },
    certifications: {
      label: 'Certifications',
      statLabel: 'Certifications',
      singular: 'Certification',
      endpoint: '/api/certifications',
      allowCreate: true,
      allowDelete: true,
      description: 'Certifications, courses, badges, training, and participation records.',
      dateOrder: [['issue_date', 'expiry_date']],
      fields: [
        { name: 'title', label: 'Title', type: 'text', required: true, maxlength: 200, full: true, placeholder: 'Certification or course title' },
        { name: 'issuing_organization', label: 'Issuing Organization', type: 'text', required: true, maxlength: 200, full: true, placeholder: 'e.g. Microsoft, Oracle, Kaggle' },
        { name: 'issue_date', label: 'Issue Date', type: 'date' },
        { name: 'expiry_date', label: 'Expiry Date', type: 'date' },
        { name: 'does_not_expire', label: 'Does Not Expire', type: 'checkbox', default: false },
        { name: 'credential_id', label: 'Credential ID', type: 'text', maxlength: 150 },
        { name: 'credential_url', label: 'Credential Verification URL', type: 'url', placeholder: 'https://...' },
        { name: 'certificate_image_url', label: 'Certificate Image URL', type: 'url', allowRelative: true, placeholder: 'https://... or /assets/...' },
        { name: 'certificate_document_url', label: 'Certificate Document URL', type: 'url', allowRelative: true, placeholder: 'https://... or /assets/...' },
        { name: 'display_order', label: 'Display Order', type: 'number', required: true, default: 0 },
        { name: 'description', label: 'Description', type: 'textarea', full: true, placeholder: 'Optional details' }
      ],
      summary(record) {
        return {
          title: record.title || 'Certification',
          meta: [record.issuing_organization, record.issue_date ? formatDate(record.issue_date) : 'Date not specified', record.does_not_expire ? 'No Expiration' : '']
            .filter(Boolean)
            .join(' · '),
          description: record.description || '',
          chips: [record.credential_id ? `ID: ${record.credential_id}` : '', record.credential_url ? 'Verifiable' : ''].filter(Boolean)
        };
      }
    },
    experience: {
      label: 'Experience',
      statLabel: 'Experience',
      singular: 'Experience Record',
      endpoint: '/api/experience',
      allowCreate: true,
      allowDelete: true,
      description: 'Internships, work experience, and academic or volunteer activities.',
      dateOrder: [['start_date', 'end_date']],
      fields: [
        { name: 'role_title', label: 'Role / Title', type: 'text', required: true, maxlength: 200, full: true, placeholder: 'e.g. Web Development Virtual Intern' },
        { name: 'organization_name', label: 'Organization', type: 'text', required: true, maxlength: 200, full: true, placeholder: 'Company, college, or event organizer' },
        { name: 'experience_type', label: 'Experience Type', type: 'select', required: true, default: 'internship', options: EXPERIENCE_TYPE_OPTIONS },
        { name: 'location', label: 'Location', type: 'text', maxlength: 150, placeholder: 'City, State' },
        { name: 'start_date', label: 'Start Date', type: 'date', required: true },
        { name: 'end_date', label: 'End Date', type: 'date' },
        { name: 'is_current', label: 'Currently Ongoing', type: 'checkbox', default: false },
        { name: 'display_order', label: 'Display Order', type: 'number', required: true, default: 0 },
        { name: 'description', label: 'Description', type: 'textarea', full: true, placeholder: 'Short description' },
        { name: 'highlights', label: 'Highlights', type: 'textarea', array: true, full: true, placeholder: 'One highlight per line' },
        { name: 'tools_used', label: 'Tools Used', type: 'textarea', array: true, full: true, placeholder: 'One tool per line' }
      ],
      summary(record) {
        return {
          title: record.role_title || 'Experience record',
          meta: [record.organization_name, titleCase(record.experience_type), formatPeriod(record.start_date, record.end_date, record.is_current), record.location]
            .filter(Boolean)
            .join(' · '),
          description: record.description || '',
          chips: Array.isArray(record.tools_used) ? record.tools_used : []
        };
      }
    },
    projects: {
      label: 'Projects',
      statLabel: 'Projects',
      singular: 'Project',
      endpoint: '/api/projects',
      allowCreate: true,
      allowDelete: true,
      description: 'Portfolio projects with technologies, descriptions, and working links.',
      dateOrder: [['start_date', 'end_date']],
      fields: [
        { name: 'title', label: 'Project Title', type: 'text', required: true, maxlength: 200, full: true, placeholder: 'Project name' },
        { name: 'category', label: 'Category', type: 'select', required: true, default: 'frontend', options: PROJECT_CATEGORY_OPTIONS },
        { name: 'display_order', label: 'Display Order', type: 'number', required: true, default: 0 },
        { name: 'description', label: 'Description', type: 'textarea', required: true, full: true, placeholder: 'What the project does' },
        { name: 'technologies', label: 'Technologies', type: 'textarea', array: true, full: true, placeholder: 'One technology per line' },
        { name: 'repository_url', label: 'Repository URL', type: 'url', placeholder: 'https://github.com/...' },
        { name: 'live_url', label: 'Live Demo URL', type: 'url', placeholder: 'https://...' },
        { name: 'thumbnail_url', label: 'Thumbnail URL', type: 'url', allowRelative: true, placeholder: 'https://... or /assets/...' },
        { name: 'start_date', label: 'Start Date', type: 'date' },
        { name: 'end_date', label: 'End Date', type: 'date' },
        { name: 'is_featured', label: 'Featured Project', type: 'checkbox', default: true }
      ],
      summary(record) {
        return {
          title: record.title || 'Project',
          meta: [titleCase(record.category), formatPeriod(record.start_date, record.end_date, false), record.is_featured ? 'Featured' : '']
            .filter(Boolean)
            .join(' · '),
          description: record.description || '',
          chips: Array.isArray(record.technologies) ? record.technologies : []
        };
      }
    },
    social_links: {
      label: 'Social Links',
      statLabel: 'Social Links',
      singular: 'Social Link',
      endpoint: '/api/social-links',
      allowCreate: true,
      allowDelete: true,
      description: 'Verified external profile links such as GitHub.',
      dateOrder: [],
      fields: [
        { name: 'platform', label: 'Platform', type: 'text', required: true, maxlength: 80, placeholder: 'e.g. GitHub' },
        { name: 'url', label: 'Profile URL', type: 'url', required: true, placeholder: 'https://github.com/...' },
        { name: 'display_label', label: 'Display Label', type: 'text', maxlength: 150, placeholder: 'e.g. GitHub Profile' },
        { name: 'display_order', label: 'Display Order', type: 'number', required: true, default: 0 }
      ],
      summary(record) {
        return {
          title: record.platform || 'Social link',
          meta: record.display_label || '',
          description: record.url || '',
          chips: []
        };
      }
    }
  };

  const RESOURCE_KEYS = Object.keys(RESOURCES);
  const CHILD_RESOURCE_KEYS = RESOURCE_KEYS.filter((key) => key !== 'personal_info');

  async function apiRequest(path, options) {
    const opts = options || {};
    const headers = { Accept: 'application/json' };
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (state.token && !opts.skipAuth) {
      headers.Authorization = `Bearer ${state.token}`;
    }

    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        method: opts.method || 'GET',
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
      });
    } catch (error) {
      throw new Error(`Cannot reach backend server at ${API_BASE || window.location.origin}. Please ensure the Express server is running.`);
    }

    let payload = null;
    try {
      payload = await response.json();
    } catch (error) {
      throw new Error(`Invalid JSON response from ${path} (HTTP ${response.status}).`);
    }

    if (!response.ok || !payload || payload.success === false) {
      const message =
        (payload && (payload.error || payload.message)) ||
        `Request failed with status ${response.status}.`;
      const requestError = new Error(message);
      requestError.status = response.status;
      throw requestError;
    }

    return payload;
  }

  function setFieldError(input, errorEl, message) {
    if (!input || !errorEl) {
      return;
    }
    if (message) {
      input.classList.add('is-invalid');
      input.classList.remove('is-valid');
      errorEl.textContent = message;
      errorEl.classList.add('visible');
    } else {
      input.classList.remove('is-invalid');
      errorEl.textContent = '';
      errorEl.classList.remove('visible');
    }
  }

  function clearLoginForm() {
    const form = byId('admin-login-form');
    if (!form) {
      return;
    }
    const username = byId('admin-username');
    const password = byId('admin-password');
    if (username) {
      username.value = '';
      setFieldError(username, byId('admin-username-error'), '');
    }
    if (password) {
      password.value = '';
      setFieldError(password, byId('admin-password-error'), '');
    }
    showFeedback(byId('login-feedback'), '', '');
  }

  function showLoginView(message) {
    byId('login-view').hidden = false;
    byId('dashboard-view').hidden = true;
    byId('admin-logout-btn').hidden = true;
    byId('admin-loading').hidden = true;
    byId('dashboard-content').hidden = true;
    if (message) {
      showFeedback(byId('login-feedback'), message, 'error');
    }
    const usernameInput = byId('admin-username');
    if (usernameInput) {
      usernameInput.focus();
    }
  }

  function showDashboardView() {
    byId('login-view').hidden = true;
    byId('dashboard-view').hidden = false;
    byId('admin-logout-btn').hidden = false;
  }

  function clearSession() {
    state.token = '';
    state.username = '';
    state.profiles = [];
    state.profile = null;
    state.records = {};
    state.hasLoaded = false;
    state.editingId = null;
    state.editingResource = null;
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USERNAME_KEY);
    closeForm();
  }

  function expireSession(message) {
    clearSession();
    showLoginView(message || 'Your admin session has expired. Please sign in again.');
  }

  function validateLogin() {
    const username = byId('admin-username');
    const password = byId('admin-password');
    let valid = true;
    const usernameMessage = username.value.trim() ? '' : 'Please enter the admin username.';
    const passwordMessage = password.value ? '' : 'Please enter the admin password.';
    setFieldError(username, byId('admin-username-error'), usernameMessage);
    setFieldError(password, byId('admin-password-error'), passwordMessage);
    if (usernameMessage) {
      valid = false;
    }
    if (passwordMessage) {
      valid = false;
    }
    return valid;
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();
    const feedbackEl = byId('login-feedback');
    showFeedback(feedbackEl, '', '');

    if (!validateLogin()) {
      showFeedback(feedbackEl, 'Please enter your username and password.', 'error');
      return;
    }

    const username = byId('admin-username').value.trim();
    const password = byId('admin-password').value;
    const submitBtn = byId('admin-login-btn');
    const originalText = submitBtn ? submitBtn.textContent : 'Sign In';

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing In...';
    }

    try {
      const response = await apiRequest('/api/admin/login', {
        method: 'POST',
        body: { username, password },
        skipAuth: true
      });
      state.token = response.data.token;
      state.username = response.data.username;
      sessionStorage.setItem(TOKEN_KEY, state.token);
      sessionStorage.setItem(USERNAME_KEY, state.username);
      byId('admin-password').value = '';
      showDashboardView();
      await loadDashboardData();
    } catch (error) {
      showFeedback(feedbackEl, error.message || 'Login failed.', 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
      }
    }
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/admin/logout', { method: 'POST' });
    } catch (error) {
      if (error.status === 401) {
        clearSession();
        showLoginView('You have been logged out.');
        return;
      }
    }
    clearSession();
    clearLoginForm();
    showLoginView();
    showFeedback(byId('login-feedback'), 'You have been logged out successfully.', 'success');
  }

  async function verifyExistingSession() {
    if (!state.token) {
      showLoginView();
      return;
    }

    byId('login-view').hidden = true;
    byId('dashboard-view').hidden = false;
    byId('dashboard-content').hidden = true;
    byId('admin-loading').hidden = false;

    try {
      const response = await apiRequest('/api/admin/session');
      state.username = response.data.username || state.username;
      sessionStorage.setItem(USERNAME_KEY, state.username);
      showDashboardView();
      await loadDashboardData();
    } catch (error) {
      if (error.status === 401) {
        expireSession('Your admin session has expired. Please sign in again.');
      } else {
        clearSession();
        showLoginView(error.message);
      }
    }
  }

  async function loadDashboardData(options) {
    const opts = options || {};
    const loadingEl = byId('admin-loading');
    const contentEl = byId('dashboard-content');

    if (!state.hasLoaded) {
      loadingEl.hidden = false;
      contentEl.hidden = true;
    }

    try {
      const profilesResponse = await apiRequest('/api/personal-info');
      state.profiles = Array.isArray(profilesResponse.data) ? profilesResponse.data : [];
      state.profile = state.profiles.length > 0 ? state.profiles[0] : null;

      const records = { personal_info: state.profiles };
      const results = await Promise.allSettled(
        CHILD_RESOURCE_KEYS.map(async (key) => {
          if (!state.profile) {
            return { key, rows: [] };
          }
          const response = await apiRequest(withPersonScope(RESOURCES[key].endpoint, state.profile.id));
          return { key, rows: Array.isArray(response.data) ? response.data : [] };
        })
      );

      let firstError = null;
      results.forEach((result) => {
        if (result.status === 'fulfilled') {
          records[result.value.key] = result.value.rows;
        } else {
          firstError = firstError || result.reason;
        }
      });
      state.records = records;
      state.hasLoaded = true;

      loadingEl.hidden = true;
      contentEl.hidden = false;
      renderAll();

      if (firstError) {
        if (firstError.status === 401) {
          expireSession(firstError.message);
        } else {
          showStatus(`Some data could not be loaded: ${firstError.message}`, 'error');
        }
      } else if (opts.successMessage) {
        showStatus(opts.successMessage, 'success');
      }
    } catch (error) {
      loadingEl.hidden = true;
      if (error.status === 401) {
        expireSession(error.message);
      } else {
        if (!state.hasLoaded) {
          contentEl.hidden = true;
        }
        showStatus(error.message, 'error');
      }
    }
  }

  function renderAll() {
    renderOverview();
    renderStats();
    renderTabs();
    renderActiveResource();
  }

  function renderOverview() {
    const nameEl = byId('admin-profile-name');
    const metaEl = byId('admin-profile-meta');
    if (!state.profile) {
      nameEl.textContent = 'No personal profile yet';
      metaEl.textContent = 'Create the personal information record first. All other records are linked to its real person_id.';
      return;
    }
    nameEl.textContent = state.profile.full_name;
    metaEl.textContent = [state.profile.email, state.profile.phone].filter(Boolean).join(' · ');
  }

  function renderStats() {
    const statsEl = byId('admin-stats');
    statsEl.replaceChildren();
    for (const key of RESOURCE_KEYS) {
      const card = createEl('div', 'admin-stat-card');
      const count = Array.isArray(state.records[key]) ? state.records[key].length : 0;
      card.appendChild(createEl('strong', '', String(count)));
      card.appendChild(createEl('span', '', RESOURCES[key].statLabel));
      statsEl.appendChild(card);
    }
  }

  function renderTabs() {
    const tabsEl = byId('admin-tabs');
    tabsEl.replaceChildren();
    for (const key of RESOURCE_KEYS) {
      const config = RESOURCES[key];
      const count = Array.isArray(state.records[key]) ? state.records[key].length : 0;
      const tab = createEl('button', `admin-tab${key === state.activeResource ? ' active' : ''}`, `${config.label} (${count})`);
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(key === state.activeResource));
      tab.addEventListener('click', () => selectResource(key));
      tabsEl.appendChild(tab);
    }
  }

  function selectResource(key) {
    if (!RESOURCES[key]) {
      return;
    }
    state.activeResource = key;
    closeForm();
    renderTabs();
    renderActiveResource();
  }

  function renderActiveResource() {
    const key = state.activeResource;
    const config = RESOURCES[key];
    const records = Array.isArray(state.records[key]) ? state.records[key] : [];
    const needsProfile = key !== 'personal_info' && !state.profile;

    byId('resource-title').textContent = config.label;
    byId('resource-description').textContent = config.description;

    const addBtn = byId('add-record-btn');
    const addBlocked =
      !config.allowCreate || needsProfile || (key === 'personal_info' && state.profiles.length > 0);
    addBtn.hidden = addBlocked;
    addBtn.textContent = key === 'personal_info' ? 'Create Profile' : `Add ${config.singular}`;

    byId('profile-required-notice').hidden = !needsProfile;

    const listEl = byId('records-list');
    listEl.replaceChildren();

    if (needsProfile) {
      return;
    }

    if (records.length === 0) {
      listEl.appendChild(
        createEl(
          'div',
          'admin-empty',
          key === 'personal_info'
            ? 'No personal profile yet. Use the form to create the first record.'
            : `No ${config.label.toLowerCase()} records found for this profile.`
        )
      );
    } else {
      for (const record of records) {
        listEl.appendChild(renderRecordCard(key, config, record));
      }
    }

    if (key === 'personal_info' && !state.profile && byId('record-form-panel').hidden) {
      openForm('personal_info', null);
    }
  }

  function renderRecordCard(key, config, record) {
    const summary = config.summary(record);
    const card = createEl('article', 'admin-record-card');
    card.appendChild(createEl('h3', '', summary.title));

    if (summary.meta) {
      card.appendChild(createEl('p', 'admin-record-meta', summary.meta));
    }
    if (summary.description) {
      card.appendChild(createEl('p', 'admin-record-description', summary.description));
    }
    if (Array.isArray(summary.chips) && summary.chips.length > 0) {
      const chipsWrap = createEl('div');
      for (const chip of summary.chips) {
        chipsWrap.appendChild(createEl('span', 'admin-chip', chip));
      }
      card.appendChild(chipsWrap);
    }

    const actions = createEl('div', 'admin-record-actions');
    const editBtn = createEl('button', 'btn btn-outline admin-btn-sm', 'Edit');
    editBtn.type = 'button';
    editBtn.addEventListener('click', () => openForm(key, record));
    actions.appendChild(editBtn);

    if (config.allowDelete) {
      const deleteBtn = createEl('button', 'btn admin-btn-danger admin-btn-sm', 'Delete');
      deleteBtn.type = 'button';
      deleteBtn.addEventListener('click', () => handleDelete(key, record, summary.title));
      actions.appendChild(deleteBtn);
    }

    card.appendChild(actions);
    return card;
  }

  function makeInputId(fieldName) {
    return `admin-field-${fieldName}`;
  }

  function getFieldValue(field, record) {
    if (field.type === 'checkbox') {
      if (record && record[field.name] !== undefined && record[field.name] !== null) {
        return Boolean(record[field.name]);
      }
      return Boolean(field.default);
    }
    if (record && record[field.name] !== undefined && record[field.name] !== null) {
      if (Array.isArray(record[field.name])) {
        return record[field.name].join('\n');
      }
      if (field.type === 'date') {
        return String(record[field.name]).slice(0, 10);
      }
      return String(record[field.name]);
    }
    if (field.default !== undefined && field.default !== null) {
      return String(field.default);
    }
    return '';
  }

  function renderFormFields(config, record) {
    const fieldsEl = byId('record-form-fields');
    fieldsEl.replaceChildren();

    for (const field of config.fields) {
      const wrapper = createEl('div', `admin-form-field${field.full ? ' full' : ''}`);
      const inputId = makeInputId(field.name);

      if (field.type === 'checkbox') {
        const label = createEl('label', 'admin-checkbox-label');
        label.setAttribute('for', inputId);
        const input = createEl('input');
        input.type = 'checkbox';
        input.id = inputId;
        input.name = field.name;
        input.checked = Boolean(getFieldValue(field, record));
        label.appendChild(input);
        label.appendChild(createEl('span', '', field.label));
        wrapper.appendChild(label);
      } else {
        const label = createEl('label');
        label.setAttribute('for', inputId);
        label.appendChild(document.createTextNode(field.label));
        if (field.required) {
          label.appendChild(createEl('span', 'required-mark', ' *'));
        }
        wrapper.appendChild(label);

        let input;
        if (field.type === 'textarea') {
          input = createEl('textarea', 'form-control');
          input.rows = field.array ? 4 : 3;
        } else if (field.type === 'select') {
          input = createEl('select', 'form-control');
          for (const option of field.options || []) {
            const optionEl = createEl('option', '', option.label);
            optionEl.value = option.value;
            input.appendChild(optionEl);
          }
        } else {
          input = createEl('input', 'form-control');
          input.type = field.type === 'url' ? 'url' : field.type;
        }

        input.id = inputId;
        input.name = field.name;
        input.value = getFieldValue(field, record);
        if (field.placeholder) {
          input.placeholder = field.placeholder;
        }
        if (field.required) {
          input.required = true;
        }
        if (field.maxlength) {
          input.maxLength = field.maxlength;
        }
        if (field.min !== undefined) {
          input.min = String(field.min);
        }
        if (field.max !== undefined) {
          input.max = String(field.max);
        }

        if (Array.isArray(field.datalist) && field.datalist.length > 0) {
          const listId = `admin-datalist-${field.name}`;
          input.setAttribute('list', listId);
          const datalist = createEl('datalist');
          datalist.id = listId;
          for (const item of field.datalist) {
            const option = createEl('option');
            option.value = item;
            datalist.appendChild(option);
          }
          wrapper.appendChild(input);
          wrapper.appendChild(datalist);
        } else {
          wrapper.appendChild(input);
        }
      }

      const hintText = field.array
        ? 'Enter one item per line.'
        : field.allowRelative
          ? 'Use an http(s) URL or a path starting with /.'
          : '';
      if (hintText) {
        wrapper.appendChild(createEl('span', 'field-hint', hintText));
      }

      const errorEl = createEl('span', 'field-error');
      errorEl.id = `record-error-${field.name}`;
      wrapper.appendChild(errorEl);
      fieldsEl.appendChild(wrapper);
    }

    syncConditionalFields(config);
  }

  function syncConditionalFields(config) {
    const form = byId('record-form');
    const currentCheckbox = form.elements.namedItem('is_current');
    const endDateInput = form.elements.namedItem('end_date');
    if (currentCheckbox && endDateInput) {
      if (currentCheckbox.checked) {
        endDateInput.value = '';
        endDateInput.disabled = true;
      } else {
        endDateInput.disabled = false;
      }
    }

    const doesNotExpire = form.elements.namedItem('does_not_expire');
    const expiryInput = form.elements.namedItem('expiry_date');
    if (doesNotExpire && expiryInput) {
      if (doesNotExpire.checked) {
        expiryInput.value = '';
        expiryInput.disabled = true;
      } else {
        expiryInput.disabled = false;
      }
    }
  }

  function openForm(resourceKey, record) {
    const config = RESOURCES[resourceKey];
    if (!config) {
      return;
    }
    if (resourceKey !== 'personal_info' && !state.profile) {
      showStatus('Create a personal information record first.', 'error');
      return;
    }
    if (resourceKey === 'personal_info' && !record && state.profiles.length > 0) {
      showStatus('A personal profile already exists. Edit the existing profile instead.', 'error');
      return;
    }

    state.editingResource = resourceKey;
    state.editingId = record ? record.id : null;

    const panel = byId('record-form-panel');
    byId('record-form-title').textContent = record
      ? `Edit ${config.singular}`
      : `Add ${config.singular}`;
    byId('record-form-subtitle').textContent = record
      ? 'Update the existing record and save your changes.'
      : resourceKey === 'personal_info'
        ? 'Create the primary profile. Child records will use its real person_id.'
        : `Create a new record linked to ${state.profile.full_name}.`;

    showFeedback(byId('record-form-feedback'), '', '');
    renderFormFields(config, record);
    panel.hidden = false;
    byId('record-save-btn').textContent = record ? 'Save Changes' : 'Create Record';
    byId('record-save-btn').disabled = false;
  }

  function closeForm() {
    const panel = byId('record-form-panel');
    if (panel) {
      panel.hidden = true;
    }
    const form = byId('record-form');
    if (form) {
      form.reset();
    }
    const fieldsEl = byId('record-form-fields');
    if (fieldsEl) {
      fieldsEl.replaceChildren();
    }
    showFeedback(byId('record-form-feedback'), '', '');
    state.editingId = null;
    state.editingResource = null;
  }

  function validateRecordForm(config) {
    const form = byId('record-form');
    const payload = {};
    const errors = [];
    let firstInvalid = null;

    for (const field of config.fields) {
      const input = form.elements.namedItem(field.name);
      if (!input) {
        continue;
      }
      const errorEl = document.getElementById(`record-error-${field.name}`);
      setFieldError(input, errorEl, '');

      const isCheckbox = field.type === 'checkbox';
      const rawValue = isCheckbox ? input.checked : input.value.trim();
      let message = '';

      if (!isCheckbox && field.required && !rawValue) {
        message = `${field.label} is required.`;
      } else if (!isCheckbox && field.type === 'email' && rawValue && !EMAIL_REGEX.test(rawValue)) {
        message = 'Enter a valid email address.';
      } else if (!isCheckbox && field.type === 'url' && rawValue) {
        const pattern = field.allowRelative ? RELATIVE_URL_REGEX : HTTP_URL_REGEX;
        if (!pattern.test(rawValue)) {
          message = field.allowRelative
            ? 'Enter an http(s) URL or a path starting with /.'
            : 'Enter a valid http(s) URL.';
        }
      } else if (!isCheckbox && field.type === 'date' && rawValue && !isValidDate(rawValue)) {
        message = 'Enter a valid date in YYYY-MM-DD format.';
      } else if (!isCheckbox && field.type === 'number' && rawValue) {
        if (!/^-?\d+$/.test(rawValue)) {
          message = 'Enter a whole number.';
        } else {
          const num = Number(rawValue);
          if (field.min !== undefined && num < field.min) {
            message = `${field.label} must be at least ${field.min}.`;
          } else if (field.max !== undefined && num > field.max) {
            message = `${field.label} must be at most ${field.max}.`;
          }
        }
      } else if (!isCheckbox && field.type === 'select' && rawValue) {
        const allowed = (field.options || []).some((option) => option.value === rawValue);
        if (!allowed) {
          message = 'Select a valid option.';
        }
      }

      if (message) {
        setFieldError(input, errorEl, message);
        errors.push({ field: field.name, message });
        firstInvalid = firstInvalid || input;
        continue;
      }

      if (isCheckbox) {
        payload[field.name] = Boolean(input.checked);
      } else if (field.array) {
        const seen = new Set();
        payload[field.name] = rawValue
          .split(/\r?\n/)
          .map((item) => item.trim())
          .filter((item) => {
            if (!item || seen.has(item)) {
              return false;
            }
            seen.add(item);
            return true;
          });
      } else if (field.type === 'number') {
        payload[field.name] = rawValue === '' ? null : Number(rawValue);
      } else if (field.type === 'date') {
        payload[field.name] = rawValue || null;
      } else {
        payload[field.name] = rawValue || null;
      }
    }

    for (const [startName, endName] of config.dateOrder || []) {
      const startValue = payload[startName];
      const endValue = payload[endName];
      if (startValue && endValue && endValue < startValue) {
        const endField = config.fields.find((field) => field.name === endName);
        const startField = config.fields.find((field) => field.name === startName);
        const endInput = form.elements.namedItem(endName);
        const endErrorEl = document.getElementById(`record-error-${endName}`);
        const message = `${endField ? endField.label : endName} cannot be earlier than ${startField ? startField.label : startName}.`;
        setFieldError(endInput, endErrorEl, message);
        errors.push({ field: endName, message });
        firstInvalid = firstInvalid || endInput;
      }
    }

    if (payload.is_current === true && 'end_date' in payload) {
      payload.end_date = null;
    }
    if (payload.does_not_expire === true && 'expiry_date' in payload) {
      payload.expiry_date = null;
    }

    return { valid: errors.length === 0, payload, errors, firstInvalid };
  }

  async function handleRecordSubmit(event) {
    event.preventDefault();
    const resourceKey = state.editingResource;
    const config = RESOURCES[resourceKey];
    if (!config) {
      return;
    }

    const formFeedback = byId('record-form-feedback');
    showFeedback(formFeedback, '', '');

    const validation = validateRecordForm(config);
    if (!validation.valid) {
      showFeedback(formFeedback, 'Please correct the highlighted fields before saving.', 'error');
      if (validation.firstInvalid) {
        validation.firstInvalid.focus();
      }
      return;
    }

    const isEdit = Boolean(state.editingId);
    const payload = validation.payload;

    if (!isEdit) {
      if (resourceKey !== 'personal_info') {
        if (!state.profile) {
          showFeedback(formFeedback, 'Create a personal information record first.', 'error');
          return;
        }
        payload.person_id = state.profile.id;
      } else if (state.profiles.length > 0) {
        showFeedback(formFeedback, 'A personal profile already exists. Edit the existing profile instead.', 'error');
        return;
      }
    }

    const saveBtn = byId('record-save-btn');
    const originalText = saveBtn.textContent;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      const path = isEdit ? `${config.endpoint}/${state.editingId}` : config.endpoint;
      await apiRequest(path, {
        method: isEdit ? 'PUT' : 'POST',
        body: payload
      });
      const label = resourceKey === 'personal_info' ? 'Personal information' : config.singular;
      const successMessage = `${label} ${isEdit ? 'updated' : 'created'} successfully.`;
      closeForm();
      await loadDashboardData({ successMessage });
    } catch (error) {
      if (error.status === 401) {
        expireSession(error.message);
        return;
      }
      showFeedback(formFeedback, error.message || 'The record could not be saved.', 'error');
      saveBtn.disabled = false;
      saveBtn.textContent = originalText;
    }
  }

  async function handleDelete(resourceKey, record, title) {
    const config = RESOURCES[resourceKey];
    if (!config || !config.allowDelete) {
      return;
    }
    const confirmed = window.confirm(`Delete "${title}"? This action cannot be undone.`);
    if (!confirmed) {
      return;
    }

    try {
      await apiRequest(`${config.endpoint}/${record.id}`, { method: 'DELETE' });
      if (state.editingId === record.id) {
        closeForm();
      }
      await loadDashboardData({ successMessage: `${config.singular} deleted successfully.` });
    } catch (error) {
      if (error.status === 401) {
        expireSession(error.message);
        return;
      }
      showStatus(error.message || 'The record could not be deleted.', 'error');
    }
  }

  async function handleRefresh() {
    closeForm();
    await loadDashboardData({ successMessage: 'Data refreshed successfully.' });
  }

  function bindEvents() {
    const loginForm = byId('admin-login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', handleLoginSubmit);
    }

    const usernameInput = byId('admin-username');
    const passwordInput = byId('admin-password');
    if (usernameInput) {
      usernameInput.addEventListener('input', () => setFieldError(usernameInput, byId('admin-username-error'), ''));
    }
    if (passwordInput) {
      passwordInput.addEventListener('input', () => setFieldError(passwordInput, byId('admin-password-error'), ''));
    }

    const logoutBtn = byId('admin-logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', handleLogout);
    }

    const addBtn = byId('add-record-btn');
    if (addBtn) {
      addBtn.addEventListener('click', () => openForm(state.activeResource, null));
    }

    const refreshBtn = byId('refresh-resource-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', handleRefresh);
    }

    const adminRefreshBtn = byId('admin-refresh-btn');
    if (adminRefreshBtn) {
      adminRefreshBtn.addEventListener('click', handleRefresh);
    }

    const recordForm = byId('record-form');
    if (recordForm) {
      recordForm.addEventListener('submit', handleRecordSubmit);
      recordForm.addEventListener('change', (event) => {
        if (event.target && ['is_current', 'does_not_expire'].includes(event.target.name)) {
          syncConditionalFields(RESOURCES[state.editingResource] || {});
        }
      });
    }

    const cancelBtn = byId('record-cancel-btn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', closeForm);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const yearEl = byId('current-year');
    if (yearEl) {
      yearEl.textContent = new Date().getFullYear();
    }
    bindEvents();
    verifyExistingSession();
  });
})();
