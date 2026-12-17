/**
 * Frontend-Backend API Integration Module
 * Connects all six HTML pages to the Express REST API via same-origin relative URLs
 * (with an optional window.RESUME_API_BASE_URL override).
 * using safe DOM construction (no innerHTML with untrusted/DB values).
 */

(function () {
  const API_BASE_URL =
    (typeof window !== 'undefined' && window.RESUME_API_BASE_URL) || '';
  const FALLBACK_PROFILE_IMG = 'assets/images/profile-placeholder.svg';

  // Per-page in-memory cache to avoid duplicate GET requests on the same page load
  const requestCache = new Map();

  /**
   * Fetches JSON from a backend GET endpoint and caches the promise per path.
   * @param {string} endpoint
   * @returns {Promise<object>}
   */
  function fetchApi(endpoint) {
    if (requestCache.has(endpoint)) {
      return requestCache.get(endpoint);
    }

    const requestPromise = fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'GET',
      headers: { Accept: 'application/json' }
    })
      .then(async (response) => {
        let payload = null;
        try {
          payload = await response.json();
        } catch (parseErr) {
          throw new Error(`Invalid JSON response from ${endpoint} (HTTP ${response.status}).`);
        }

        if (!response.ok || !payload || payload.success === false) {
          const message =
            (payload && (payload.error || payload.message)) ||
            `Request failed with status ${response.status}.`;
          throw new Error(message);
        }

        return payload;
      })
      .catch((error) => {
        if (error instanceof TypeError) {
          throw new Error(`Cannot reach backend server at ${API_BASE_URL || window.location.origin}. Please ensure the Express server is running.`);
        }
        throw error;
      });

    requestCache.set(endpoint, requestPromise);
    return requestPromise;
  }

  function withPersonScope(endpoint, personId) {
    if (!personId) {
      return endpoint;
    }
    const separator = endpoint.includes('?') ? '&' : '?';
    return `${endpoint}${separator}person_id=${encodeURIComponent(personId)}`;
  }

  async function submitContactMessage(messagePayload) {
    let response;
    try {
      response = await fetch(`${API_BASE_URL}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(messagePayload)
      });
    } catch (error) {
      if (error instanceof TypeError) {
        throw new Error(`Cannot reach backend server at ${API_BASE_URL || window.location.origin}. Please ensure the Express server is running.`);
      }
      throw error;
    }

    let payload = null;
    try {
      payload = await response.json();
    } catch (parseErr) {
      throw new Error(`Invalid JSON response from /api/contact (HTTP ${response.status}).`);
    }

    if (!response.ok || !payload || payload.success === false) {
      const message =
        (payload && (payload.error || payload.message)) ||
        `Request failed with status ${response.status}.`;
      throw new Error(message);
    }

    return payload;
  }

  /**
   * Safely creates an element with optional className and textContent.
   */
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

  /**
   * Validates that a URL is safe for href/src (http://, https://, or relative path).
   */
  function getSafeUrl(url, allowRelative = false) {
    if (typeof url !== 'string') {
      return null;
    }
    const trimmed = url.trim();
    if (!trimmed) {
      return null;
    }
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    if (allowRelative && /^(\/|assets\/)/i.test(trimmed)) {
      return trimmed;
    }
    return null;
  }

  /**
   * Formats an ISO date string (YYYY-MM-DD or timestamp) cleanly.
   */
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

  function formatDateRange(startDate, endDate, isCurrent) {
    const start = formatDate(startDate);
    const end = isCurrent ? 'Present' : formatDate(endDate);
    if (start && end) {
      return `${start} – ${end}`;
    }
    if (start) {
      return start;
    }
    if (end) {
      return end;
    }
    return 'Dates not specified';
  }

  function getInitials(fullName) {
    if (typeof fullName !== 'string' || !fullName.trim()) {
      return 'RB';
    }
    const words = fullName.trim().split(/\s+/);
    if (words.length === 1) {
      return words[0].slice(0, 2).toUpperCase();
    }
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  }

  function renderStatusCard(container, title, message, isError = false) {
    if (!container) {
      return;
    }
    container.replaceChildren();
    const card = createEl('div', 'card');
    if (isError) {
      const alert = createEl('div', 'form-feedback error', message);
      alert.style.marginBottom = '0';
      card.appendChild(createEl('h3', '', title));
      card.appendChild(alert);
    } else {
      card.appendChild(createEl('h3', '', title));
      card.appendChild(createEl('p', '', message));
    }
    container.appendChild(card);
  }

  function renderInlineBanner(el, message, type) {
    if (!el) {
      return;
    }
    if (!message) {
      el.textContent = '';
      el.className = 'form-feedback';
      return;
    }
    el.textContent = message;
    el.className = `form-feedback ${type}`;
  }

  /**
   * Updates shared header brand and footer owner name across all six pages.
   */
  function applySharedProfileChrome(profile) {
    const markEl = document.getElementById('brand-mark');
    const nameEl = document.getElementById('brand-name');
    const footerEl = document.getElementById('footer-owner-name');

    if (profile && profile.full_name) {
      if (markEl) markEl.textContent = getInitials(profile.full_name);
      if (nameEl) nameEl.textContent = profile.full_name;
      if (footerEl) footerEl.textContent = `${profile.full_name} — Resume & Bio-data Website.`;
    } else {
      if (markEl) markEl.textContent = 'RB';
      if (nameEl) nameEl.textContent = 'Resume & Bio-data';
      if (footerEl) footerEl.textContent = 'Resume & Bio-data Website.';
    }
  }

  /**
   * Loads /api/personal-info once and returns the primary profile (or null).
   */
  async function loadPrimaryProfile() {
    const payload = await fetchApi('/api/personal-info');
    const rows = Array.isArray(payload.data) ? payload.data : [];
    const profile = rows.length > 0 ? rows[0] : null;
    applySharedProfileChrome(profile);
    return profile;
  }

  /* ==========================================================================
     Page Initializers
     ========================================================================== */

  async function initHomePage() {
    const statusEl = document.getElementById('hero-status');
    const nameEl = document.getElementById('hero-name');
    const headlineEl = document.getElementById('hero-headline');
    const summaryEl = document.getElementById('hero-summary');
    const objectiveEl = document.getElementById('hero-objective');
    const photoEl = document.getElementById('hero-profile-img');
    const captionEl = document.getElementById('hero-photo-caption');
    const resumeLinkEl = document.getElementById('hero-resume-link');

    if (!nameEl) {
      return;
    }

    renderInlineBanner(statusEl, 'Loading profile from backend...', 'success');

    try {
      const profile = await loadPrimaryProfile();

      if (!profile) {
        renderInlineBanner(statusEl, '', '');
        nameEl.textContent = 'Resume & Bio-data Portfolio';
        if (headlineEl) headlineEl.textContent = 'No personal profile found in database yet.';
        if (summaryEl) summaryEl.textContent = 'Add a record to the personal_info table to display your introduction here.';
        if (objectiveEl) objectiveEl.textContent = 'No career objective added yet.';
        return;
      }

      renderInlineBanner(statusEl, '', '');
      nameEl.textContent = `Hello, I'm ${profile.full_name}`;
      if (headlineEl) {
        headlineEl.textContent = profile.headline || 'Headline not provided yet.';
      }
      if (summaryEl) {
        summaryEl.textContent = profile.bio_summary || 'Bio summary not provided yet.';
      }
      if (objectiveEl) {
        objectiveEl.textContent = profile.career_objective || 'Career objective not provided yet.';
      }

      if (photoEl) {
        const safeImg = getSafeUrl(profile.profile_image_url, true);
        if (safeImg) {
          photoEl.src = safeImg;
          photoEl.alt = `Profile photograph of ${profile.full_name}`;
          if (captionEl) captionEl.textContent = profile.full_name;
        } else {
          photoEl.src = FALLBACK_PROFILE_IMG;
          photoEl.alt = `Profile placeholder for ${profile.full_name}`;
          if (captionEl) captionEl.textContent = profile.full_name;
        }
      }

      if (resumeLinkEl) {
        const safeResume = getSafeUrl(profile.resume_document_url, true);
        if (safeResume) {
          resumeLinkEl.href = safeResume;
          resumeLinkEl.style.display = 'inline-flex';
        } else {
          resumeLinkEl.style.display = 'none';
        }
      }
    } catch (err) {
      renderInlineBanner(statusEl, err.message, 'error');
      nameEl.textContent = 'Resume & Bio-data Portfolio';
      if (headlineEl) headlineEl.textContent = 'Profile data unavailable';
      if (summaryEl) summaryEl.textContent = 'Could not load profile details from the backend server.';
    }
  }

  async function initAboutPage() {
    const statusEl = document.getElementById('about-status');
    const biodataListEl = document.getElementById('biodata-list');
    const summaryEl = document.getElementById('about-summary');
    const objectiveEl = document.getElementById('about-objective');
    const strengthsGridEl = document.getElementById('strengths-grid');

    if (!biodataListEl) {
      return;
    }

    renderInlineBanner(statusEl, 'Loading personal information from backend...', 'success');

    try {
      const profile = await loadPrimaryProfile();

      if (!profile) {
        renderInlineBanner(statusEl, '', '');
        biodataListEl.replaceChildren();
        const emptyItem = createEl('li', 'biodata-item');
        emptyItem.appendChild(createEl('span', 'biodata-label', 'Status'));
        emptyItem.appendChild(createEl('span', 'biodata-value', 'No personal_info records found in the database.'));
        biodataListEl.appendChild(emptyItem);
        if (summaryEl) summaryEl.textContent = 'No professional summary added yet.';
        if (objectiveEl) objectiveEl.textContent = 'No career objective added yet.';
        renderStatusCard(strengthsGridEl, 'No Strengths Listed', 'Add personal_strengths to your personal_info record to display them here.');
        return;
      }

      renderInlineBanner(statusEl, '', '');

      const fields = [
        ['Full Name', profile.full_name],
        ['Date of Birth', profile.date_of_birth ? formatDate(profile.date_of_birth) : 'Not provided'],
        ['Nationality', profile.nationality || 'Not provided'],
        [
          'Languages Known',
          Array.isArray(profile.languages_known) && profile.languages_known.length > 0
            ? profile.languages_known.join(', ')
            : 'Not provided'
        ],
        ['Location', profile.location || 'Not provided'],
        [
          'Interests',
          Array.isArray(profile.interests) && profile.interests.length > 0
            ? profile.interests.join(', ')
            : 'Not provided'
        ]
      ];

      biodataListEl.replaceChildren();
      for (const [label, value] of fields) {
        const li = createEl('li', 'biodata-item');
        li.appendChild(createEl('span', 'biodata-label', label));
        li.appendChild(createEl('span', 'biodata-value', value));
        biodataListEl.appendChild(li);
      }

      if (summaryEl) {
        summaryEl.textContent = profile.bio_summary || 'Professional summary not provided yet.';
      }
      if (objectiveEl) {
        objectiveEl.textContent = profile.career_objective || 'Career objective not provided yet.';
      }

      if (strengthsGridEl) {
        const strengths = Array.isArray(profile.personal_strengths) ? profile.personal_strengths : [];
        if (strengths.length === 0) {
          renderStatusCard(
            strengthsGridEl,
            'No Personal Strengths Added',
            'No entries found in personal_strengths for this profile.'
          );
        } else {
          strengthsGridEl.replaceChildren();
          for (const strength of strengths) {
            const card = createEl('article', 'card');
            card.appendChild(createEl('h3', '', strength));
            strengthsGridEl.appendChild(card);
          }
        }
      }
    } catch (err) {
      renderInlineBanner(statusEl, err.message, 'error');
      biodataListEl.replaceChildren();
      renderStatusCard(strengthsGridEl, 'Unable to Load Strengths', err.message, true);
    }
  }

  async function initEducationPage() {
    const timelineEl = document.getElementById('education-timeline');
    const highlightsEl = document.getElementById('education-highlights');

    if (!timelineEl) {
      return;
    }

    renderStatusCard(timelineEl, 'Loading Education...', 'Fetching educational qualifications from the backend.');

    let profile;
    try {
      profile = await loadPrimaryProfile();
    } catch (err) {
      renderStatusCard(timelineEl, 'Failed to Load Education', err.message, true);
      if (highlightsEl) {
        renderStatusCard(highlightsEl, 'Failed to Load Highlights', err.message, true);
      }
      return;
    }

    if (!profile || !profile.id) {
      renderStatusCard(
        timelineEl,
        'No Personal Profile Found',
        'Add a personal_info record before viewing education details.'
      );
      if (highlightsEl) {
        renderStatusCard(
          highlightsEl,
          'No Academic Highlights',
          'Academic achievements will appear here once a personal profile and education records are added.'
        );
      }
      return;
    }

    try {
      const eduPayload = await fetchApi(withPersonScope('/api/education', profile.id));

      const records = Array.isArray(eduPayload.data) ? eduPayload.data : [];

      if (records.length === 0) {
        renderStatusCard(
          timelineEl,
          'No Education Records Found',
          'The education table is currently empty. Add records via the API or database to display them here.'
        );
        if (highlightsEl) {
          renderStatusCard(highlightsEl, 'No Academic Highlights', 'Academic achievements will appear here once education records are added.');
        }
        return;
      }

      timelineEl.replaceChildren();
      const allAchievements = [];

      for (const item of records) {
        const card = createEl('article', 'timeline-card');

        const meta = createEl('div', 'timeline-meta');
        const headingText = item.field_of_study
          ? `${item.degree_or_course} — ${item.field_of_study}`
          : item.degree_or_course;
        meta.appendChild(createEl('h3', '', headingText));
        meta.appendChild(
          createEl('span', 'timeline-period', formatDateRange(item.start_date, item.end_date, item.is_current))
        );
        card.appendChild(meta);

        card.appendChild(createEl('p', 'timeline-org', item.institution_name));

        if (item.description) {
          card.appendChild(createEl('p', '', item.description));
        }

        const bullets = [];
        if (item.grade_or_gpa) {
          bullets.push(`Grade / GPA: ${item.grade_or_gpa}`);
        }
        if (Array.isArray(item.achievements)) {
          for (const ach of item.achievements) {
            bullets.push(ach);
            allAchievements.push({ title: item.degree_or_course, text: ach });
          }
        }

        if (bullets.length > 0) {
          const ul = createEl('ul', 'bullet-list');
          for (const text of bullets) {
            ul.appendChild(createEl('li', '', text));
          }
          card.appendChild(ul);
        }

        timelineEl.appendChild(card);
      }

      if (highlightsEl) {
        if (allAchievements.length === 0) {
          renderStatusCard(
            highlightsEl,
            'No Academic Achievements Listed',
            'Add entries to the achievements array on any education record to showcase them here.'
          );
        } else {
          highlightsEl.replaceChildren();
          for (const ach of allAchievements) {
            const card = createEl('article', 'card');
            card.appendChild(createEl('h3', '', ach.title));
            card.appendChild(createEl('p', '', ach.text));
            highlightsEl.appendChild(card);
          }
        }
      }
    } catch (err) {
      renderStatusCard(timelineEl, 'Failed to Load Education', err.message, true);
      if (highlightsEl) {
        renderStatusCard(highlightsEl, 'Failed to Load Highlights', err.message, true);
      }
    }
  }

  function formatCategoryTitle(category) {
    const labels = {
      programming: 'Programming Languages',
      language: 'Programming Languages',
      frontend: 'Frontend Development',
      backend: 'Backend Development',
      database: 'Databases',
      ai: 'Artificial Intelligence',
      machine_learning: 'Machine Learning',
      cloud: 'Cloud & DevOps',
      tools: 'Development Tools',
      interpersonal: 'Interpersonal Skills',
      professional: 'Professional Skills',
      fullstack: 'Full-Stack'
    };
    const key = String(category || '').trim().toLowerCase();
    if (labels[key]) {
      return labels[key];
    }
    return key
      .split(/[_-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ') || 'General Skills';
  }

  async function initSkillsAndProjectsPage() {
    const skillsGridEl = document.getElementById('skills-grid');
    const filterBarEl = document.getElementById('projects-filter-bar');
    const projectsGridEl = document.getElementById('projects-grid');

    if (!skillsGridEl && !projectsGridEl) {
      return;
    }

    if (skillsGridEl) {
      renderStatusCard(skillsGridEl, 'Loading Skills...', 'Fetching skills from the backend.');
    }
    if (projectsGridEl) {
      renderStatusCard(projectsGridEl, 'Loading Projects...', 'Fetching projects from the backend.');
    }

    let profile = null;
    let profileError = null;
    try {
      profile = await loadPrimaryProfile();
    } catch (err) {
      profileError = err;
    }

    if (profileError) {
      if (skillsGridEl) {
        renderStatusCard(skillsGridEl, 'Failed to Load Skills', profileError.message, true);
      }
      if (projectsGridEl) {
        renderStatusCard(projectsGridEl, 'Failed to Load Projects', profileError.message, true);
      }
      return;
    }

    if (!profile || !profile.id) {
      if (skillsGridEl) {
        renderStatusCard(
          skillsGridEl,
          'No Skills Found',
          'Add a personal_info record before viewing skills.'
        );
      }
      if (projectsGridEl) {
        if (filterBarEl) filterBarEl.replaceChildren();
        renderStatusCard(
          projectsGridEl,
          'No Projects Found',
          'Add a personal_info record before viewing projects.'
        );
      }
      return;
    }

    const [skillsRes, projectsRes] = await Promise.allSettled([
      fetchApi(withPersonScope('/api/skills', profile.id)),
      fetchApi(withPersonScope('/api/projects', profile.id))
    ]);

    // Render Skills
    if (skillsGridEl) {
      if (skillsRes.status === 'rejected') {
        renderStatusCard(skillsGridEl, 'Failed to Load Skills', skillsRes.reason.message, true);
      } else {
        const skills = Array.isArray(skillsRes.value.data) ? skillsRes.value.data : [];
        if (skills.length === 0) {
          renderStatusCard(
            skillsGridEl,
            'No Skills Found',
            'The skills table is currently empty. Add skills via the API or database to display them here.'
          );
        } else {
          const grouped = new Map();
          for (const skill of skills) {
            const cat = (skill.category || 'other').trim().toLowerCase();
            if (!grouped.has(cat)) {
              grouped.set(cat, []);
            }
            grouped.get(cat).push(skill);
          }

          skillsGridEl.replaceChildren();
          for (const [category, items] of grouped.entries()) {
            const card = createEl('article', 'card');
            card.appendChild(createEl('h3', '', formatCategoryTitle(category)));

            const meter = createEl('div', 'skill-meter');
            for (const skill of items) {
              const row = createEl('div', 'skill-row');
              const header = createEl('div', 'skill-row-header');
              header.appendChild(createEl('span', '', skill.name));
              header.appendChild(createEl('span', '', skill.proficiency_label || `${skill.proficiency_percent}%`));
              row.appendChild(header);

              const track = createEl('div', 'progress-track');
              const fill = createEl('div', 'progress-fill');
              const pct = Math.max(0, Math.min(100, Number(skill.proficiency_percent) || 0));
              fill.style.width = `${pct}%`;
              track.appendChild(fill);
              row.appendChild(track);
              meter.appendChild(row);
            }

            card.appendChild(meter);
            skillsGridEl.appendChild(card);
          }
        }
      }
    }

    // Render Projects
    if (projectsGridEl) {
      if (projectsRes.status === 'rejected') {
        renderStatusCard(projectsGridEl, 'Failed to Load Projects', projectsRes.reason.message, true);
      } else {
        const projects = Array.isArray(projectsRes.value.data) ? projectsRes.value.data : [];
        if (projects.length === 0) {
          if (filterBarEl) filterBarEl.replaceChildren();
          renderStatusCard(
            projectsGridEl,
            'No Projects Found',
            'The projects table is currently empty. Add projects via the API or database to display them here.'
          );
        } else {
          const categories = Array.from(
            new Set(projects.map((p) => String(p.category || 'other').toLowerCase()))
          );

          if (filterBarEl) {
            filterBarEl.replaceChildren();
            const allBtn = createEl('button', 'filter-btn active', 'All Projects');
            allBtn.type = 'button';
            allBtn.setAttribute('data-filter', 'all');
            filterBarEl.appendChild(allBtn);

            for (const cat of categories) {
              const btn = createEl('button', 'filter-btn', formatCategoryTitle(cat));
              btn.type = 'button';
              btn.setAttribute('data-filter', cat);
              filterBarEl.appendChild(btn);
            }
          }

          projectsGridEl.replaceChildren();
          for (const project of projects) {
            const card = createEl('article', 'card project-card');
            card.setAttribute('data-category', String(project.category || 'other').toLowerCase());

            const safeThumb = getSafeUrl(project.thumbnail_url, true);
            if (safeThumb) {
              const img = createEl('img', 'profile-photo');
              img.src = safeThumb;
              img.alt = `${project.title} preview`;
              img.style.marginBottom = '1rem';
              card.appendChild(img);
            }

            card.appendChild(createEl('h3', '', project.title));
            if (project.start_date || project.end_date) {
              card.appendChild(
                createEl('p', 'timeline-org', formatDateRange(project.start_date, project.end_date, false))
              );
            }
            card.appendChild(createEl('p', '', project.description));

            if (Array.isArray(project.technologies) && project.technologies.length > 0) {
              const tags = createEl('div', 'tag-list');
              project.technologies.forEach((tech, idx) => {
                tags.appendChild(createEl('span', idx < 3 ? 'tag tag-primary' : 'tag', tech));
              });
              card.appendChild(tags);
            }

            const linksRow = createEl('div', 'hero-actions');
            linksRow.style.marginTop = '1rem';
            const safeLive = getSafeUrl(project.live_url, false);
            const safeRepo = getSafeUrl(project.repository_url, false);

            if (safeLive) {
              const liveA = createEl('a', 'card-link', 'Live Demo →');
              liveA.href = safeLive;
              liveA.target = '_blank';
              liveA.rel = 'noopener noreferrer';
              liveA.style.marginTop = '0';
              linksRow.appendChild(liveA);
            }
            if (safeRepo) {
              const repoA = createEl('a', 'card-link', 'Source Code →');
              repoA.href = safeRepo;
              repoA.target = '_blank';
              repoA.rel = 'noopener noreferrer';
              repoA.style.marginTop = '0';
              linksRow.appendChild(repoA);
            }
            if (linksRow.childElementCount > 0) {
              card.appendChild(linksRow);
            }

            projectsGridEl.appendChild(card);
          }
        }
      }
    }
  }

  async function initExperienceAndCertificationsPage() {
    const expTimelineEl = document.getElementById('experience-timeline');
    const certGridEl = document.getElementById('certifications-grid');
    const expHighlightsEl = document.getElementById('experience-highlights');

    if (!expTimelineEl && !certGridEl) {
      return;
    }

    if (expTimelineEl) {
      renderStatusCard(expTimelineEl, 'Loading Experience...', 'Fetching work and internship experience from the backend.');
    }
    if (certGridEl) {
      renderStatusCard(certGridEl, 'Loading Certifications...', 'Fetching certifications from the backend.');
    }
    if (expHighlightsEl) {
      renderStatusCard(expHighlightsEl, 'Loading Highlights...', 'Fetching key highlights from the backend.');
    }

    let profile = null;
    let profileError = null;
    try {
      profile = await loadPrimaryProfile();
    } catch (err) {
      profileError = err;
    }

    if (profileError) {
      if (expTimelineEl) {
        renderStatusCard(expTimelineEl, 'Failed to Load Experience', profileError.message, true);
      }
      if (certGridEl) {
        renderStatusCard(certGridEl, 'Failed to Load Certifications', profileError.message, true);
      }
      if (expHighlightsEl) {
        renderStatusCard(expHighlightsEl, 'Failed to Load Highlights', profileError.message, true);
      }
      return;
    }

    if (!profile || !profile.id) {
      if (expTimelineEl) {
        renderStatusCard(
          expTimelineEl,
          'No Experience Records Found',
          'Add a personal_info record before viewing experience.'
        );
      }
      if (certGridEl) {
        renderStatusCard(
          certGridEl,
          'No Certifications Found',
          'Add a personal_info record before viewing certifications.'
        );
      }
      if (expHighlightsEl) {
        renderStatusCard(
          expHighlightsEl,
          'No Experience Highlights Listed',
          'Experience highlights will appear here once a profile and experience records are added.'
        );
      }
      return;
    }

    const [expRes, certRes] = await Promise.allSettled([
      fetchApi(withPersonScope('/api/experience', profile.id)),
      fetchApi(withPersonScope('/api/certifications', profile.id))
    ]);

    // Render Experience
    if (expTimelineEl) {
      if (expRes.status === 'rejected') {
        renderStatusCard(expTimelineEl, 'Failed to Load Experience', expRes.reason.message, true);
        if (expHighlightsEl) {
          renderStatusCard(expHighlightsEl, 'Failed to Load Highlights', expRes.reason.message, true);
        }
      } else {
        const records = Array.isArray(expRes.value.data) ? expRes.value.data : [];
        const allHighlights = [];

        if (records.length === 0) {
          renderStatusCard(
            expTimelineEl,
            'No Experience Records Found',
            'The experience table is currently empty. Add internship or work records to display them here.'
          );
        } else {
          expTimelineEl.replaceChildren();
          for (const item of records) {
            const card = createEl('article', 'timeline-card');

            const meta = createEl('div', 'timeline-meta');
            meta.appendChild(createEl('h3', '', item.role_title));
            meta.appendChild(
              createEl('span', 'timeline-period', formatDateRange(item.start_date, item.end_date, item.is_current))
            );
            card.appendChild(meta);

            const orgParts = [item.organization_name];
            if (item.location) orgParts.push(item.location);
            if (item.experience_type) orgParts.push(formatCategoryTitle(item.experience_type));
            card.appendChild(createEl('p', 'timeline-org', orgParts.join(' · ')));

            if (item.description) {
              card.appendChild(createEl('p', '', item.description));
            }

            if (Array.isArray(item.highlights) && item.highlights.length > 0) {
              const ul = createEl('ul', 'bullet-list');
              for (const highlight of item.highlights) {
                ul.appendChild(createEl('li', '', highlight));
                allHighlights.push({ title: `${item.role_title} — ${item.organization_name}`, text: highlight });
              }
              card.appendChild(ul);
            }

            if (Array.isArray(item.tools_used) && item.tools_used.length > 0) {
              const tags = createEl('div', 'tag-list');
              for (const tool of item.tools_used) {
                tags.appendChild(createEl('span', 'tag', tool));
              }
              card.appendChild(tags);
            }

            expTimelineEl.appendChild(card);
          }
        }

        if (expHighlightsEl) {
          if (allHighlights.length === 0) {
            renderStatusCard(
              expHighlightsEl,
              'No Experience Highlights Listed',
              'Add entries to highlights on any experience record to showcase them here.'
            );
          } else {
            expHighlightsEl.replaceChildren();
            for (const hl of allHighlights) {
              const card = createEl('article', 'card');
              card.appendChild(createEl('h3', '', hl.title));
              card.appendChild(createEl('p', '', hl.text));
              expHighlightsEl.appendChild(card);
            }
          }
        }
      }
    }

    // Render Certifications
    if (certGridEl) {
      if (certRes.status === 'rejected') {
        renderStatusCard(certGridEl, 'Failed to Load Certifications', certRes.reason.message, true);
      } else {
        const certs = Array.isArray(certRes.value.data) ? certRes.value.data : [];
        if (certs.length === 0) {
          renderStatusCard(
            certGridEl,
            'No Certifications Found',
            'The certifications table is currently empty. Add certifications to display them here.'
          );
        } else {
          certGridEl.replaceChildren();
          for (const cert of certs) {
            const card = createEl('article', 'card');

            card.appendChild(createEl('h3', '', cert.title));

            const metaParts = [cert.issuing_organization];
            if (cert.issue_date) {
              metaParts.push(`Issued ${formatDate(cert.issue_date)}`);
            }
            if (cert.does_not_expire) {
              metaParts.push('No Expiration');
            } else if (cert.expiry_date) {
              metaParts.push(`Expires ${formatDate(cert.expiry_date)}`);
            }
            card.appendChild(createEl('p', 'timeline-org', metaParts.join(' · ')));

            if (cert.credential_id) {
              card.appendChild(createEl('p', '', `Credential ID: ${cert.credential_id}`));
            }

            const toggleBtn = createEl('button', 'btn btn-outline toggle-details-btn', 'Toggle Details');
            toggleBtn.type = 'button';
            toggleBtn.style.marginTop = '0.75rem';
            card.appendChild(toggleBtn);

            const panel = createEl('div', 'details-panel');
            panel.style.display = 'none';
            panel.style.marginTop = '0.9rem';

            if (cert.description) {
              panel.appendChild(createEl('p', '', cert.description));
            }

            const safeImg = getSafeUrl(cert.certificate_image_url, true);
            if (safeImg) {
              const img = createEl('img', 'profile-photo');
              img.src = safeImg;
              img.alt = `${cert.title} certificate`;
              img.style.marginTop = '0.75rem';
              panel.appendChild(img);
            }

            const linkList = createEl('div', 'hero-actions');
            linkList.style.marginTop = '0.75rem';

            const safeVerify = getSafeUrl(cert.credential_url, false);
            if (safeVerify) {
              const verifyLink = createEl('a', 'card-link', 'Verify Credential →');
              verifyLink.href = safeVerify;
              verifyLink.target = '_blank';
              verifyLink.rel = 'noopener noreferrer';
              verifyLink.style.marginTop = '0';
              linkList.appendChild(verifyLink);
            }

            const safeDoc = getSafeUrl(cert.certificate_document_url, true);
            if (safeDoc) {
              const docLink = createEl('a', 'card-link', 'Certificate Document →');
              docLink.href = safeDoc;
              docLink.target = '_blank';
              docLink.rel = 'noopener noreferrer';
              docLink.style.marginTop = '0';
              linkList.appendChild(docLink);
            }

            if (linkList.childElementCount > 0) {
              panel.appendChild(linkList);
            }

            if (panel.childElementCount === 0) {
              panel.appendChild(createEl('p', '', 'No additional certificate details or links provided.'));
            }

            card.appendChild(panel);
            certGridEl.appendChild(card);
          }
        }
      }
    }
  }

  async function initContactPage() {
    const contactListEl = document.getElementById('contact-info-list');
    const statusEl = document.getElementById('contact-info-status');

    if (!contactListEl) {
      return;
    }

    renderInlineBanner(statusEl, 'Loading contact & social links from backend...', 'success');

    let profileRes;
    try {
      profileRes = { status: 'fulfilled', value: await loadPrimaryProfile() };
    } catch (err) {
      profileRes = { status: 'rejected', reason: err };
    }

    let socialRes;
    if (profileRes.status === 'fulfilled' && profileRes.value && profileRes.value.id) {
      try {
        socialRes = {
          status: 'fulfilled',
          value: await fetchApi(withPersonScope('/api/social-links', profileRes.value.id))
        };
      } catch (err) {
        socialRes = { status: 'rejected', reason: err };
      }
    } else {
      socialRes = { status: 'fulfilled', value: { data: [] } };
    }

    contactListEl.replaceChildren();
    let hasError = false;
    const errorMessages = [];

    if (profileRes.status === 'rejected') {
      hasError = true;
      errorMessages.push(profileRes.reason.message);
    } else if (profileRes.value) {
      const p = profileRes.value;
      const directItems = [
        { label: 'Email', value: p.email, href: p.email ? `mailto:${p.email}` : null },
        { label: 'Phone', value: p.phone, href: null },
        { label: 'Location', value: p.location, href: null }
      ];

      for (const item of directItems) {
        if (!item.value) continue;
        const li = createEl('li', 'contact-info-item');
        const box = createEl('div');
        box.appendChild(createEl('strong', '', item.label));
        if (item.href) {
          const a = createEl('a', '', item.value);
          a.href = item.href;
          box.appendChild(a);
        } else {
          box.appendChild(createEl('span', '', item.value));
        }
        li.appendChild(box);
        contactListEl.appendChild(li);
      }
    }

    if (socialRes.status === 'rejected') {
      hasError = true;
      errorMessages.push(socialRes.reason.message);
    } else {
      const links = Array.isArray(socialRes.value.data) ? socialRes.value.data : [];
      for (const link of links) {
        const safeUrl = getSafeUrl(link.url, false);
        if (!safeUrl) continue;
        const li = createEl('li', 'contact-info-item');
        const box = createEl('div');
        box.appendChild(createEl('strong', '', link.platform));
        const a = createEl('a', '', link.display_label || safeUrl);
        a.href = safeUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        box.appendChild(a);
        li.appendChild(box);
        contactListEl.appendChild(li);
      }
    }

    if (hasError) {
      renderInlineBanner(statusEl, errorMessages[0], 'error');
    } else if (contactListEl.childElementCount === 0) {
      renderInlineBanner(statusEl, '', '');
      const li = createEl('li', 'contact-info-item');
      li.appendChild(createEl('span', '', 'No contact details or social links found in the database yet.'));
      contactListEl.appendChild(li);
    } else {
      renderInlineBanner(statusEl, '', '');
    }
  }

  window.ResumeApi = {
    submitContactMessage
  };

  document.addEventListener('DOMContentLoaded', () => {
    const pageName = window.location.pathname.split('/').pop() || 'index.html';

    if (pageName === 'index.html') {
      initHomePage();
    } else if (pageName === 'about.html') {
      initAboutPage();
    } else if (pageName === 'education.html') {
      initEducationPage();
    } else if (pageName === 'skills.html') {
      initSkillsAndProjectsPage();
    } else if (pageName === 'experience.html') {
      initExperienceAndCertificationsPage();
    } else if (pageName === 'contact.html') {
      initContactPage();
    } else {
      loadPrimaryProfile().catch(() => null);
    }
  });
})();
