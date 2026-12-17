/**
 * Client-side form validation for the Contact page (contact.html).
 * Uses plain JavaScript validation helpers alongside DOM/jQuery UI updates.
 */

function isNonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidEmail(email) {
  if (!isNonEmpty(email)) {
    return false;
  }
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailPattern.test(email.trim());
}

/**
 * Validates a single field by element ID and displays/clears its inline error.
 * @param {string} fieldId
 * @returns {boolean}
 */
function validateContactField(fieldId) {
  const input = document.getElementById(fieldId);
  const errorEl = document.getElementById(`${fieldId}-error`);
  if (!input || !errorEl) {
    return true;
  }

  const value = input.value.trim();
  let errorMessage = '';

  if (fieldId === 'name') {
    if (!isNonEmpty(value)) {
      errorMessage = 'Please enter your full name.';
    } else if (value.length < 2) {
      errorMessage = 'Name must be at least 2 characters long.';
    }
  } else if (fieldId === 'email') {
    if (!isNonEmpty(value)) {
      errorMessage = 'Please enter your email address.';
    } else if (!isValidEmail(value)) {
      errorMessage = 'Please enter a valid email address (e.g., name@example.com).';
    }
  } else if (fieldId === 'subject') {
    if (!isNonEmpty(value)) {
      errorMessage = 'Please enter a subject for your message.';
    } else if (value.length < 3) {
      errorMessage = 'Subject must be at least 3 characters long.';
    }
  } else if (fieldId === 'message') {
    if (!isNonEmpty(value)) {
      errorMessage = 'Please enter your message.';
    } else if (value.length < 10) {
      errorMessage = 'Message must be at least 10 characters long.';
    }
  }

  if (errorMessage) {
    input.classList.add('is-invalid');
    input.classList.remove('is-valid');
    errorEl.textContent = errorMessage;
    errorEl.classList.add('visible');
    return false;
  }

  input.classList.remove('is-invalid');
  input.classList.add('is-valid');
  errorEl.textContent = '';
  errorEl.classList.remove('visible');
  return true;
}

document.addEventListener('DOMContentLoaded', () => {
  const contactForm = document.getElementById('contact-form');
  if (!contactForm) {
    return;
  }

  const feedbackEl = document.getElementById('form-feedback');
  const fields = ['name', 'email', 'subject', 'message'];

  // Validate individual fields on blur and clear errors while typing
  fields.forEach((fieldId) => {
    const input = document.getElementById(fieldId);
    if (!input) {
      return;
    }

    input.addEventListener('blur', () => {
      validateContactField(fieldId);
    });

    input.addEventListener('input', () => {
      if (input.classList.contains('is-invalid')) {
        validateContactField(fieldId);
      }
    });
  });

  // Validate entire form on submit
  contactForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const results = fields.map((fieldId) => validateContactField(fieldId));
    const isFormValid = results.every(Boolean);

    if (!feedbackEl) {
      return;
    }

    if (!isFormValid) {
      feedbackEl.textContent = 'Please fix the highlighted errors before submitting.';
      feedbackEl.className = 'form-feedback error';
      return;
    }

    const senderName = document.getElementById('name').value.trim();
    const senderEmail = document.getElementById('email').value.trim();
    const subject = document.getElementById('subject').value.trim();
    const message = document.getElementById('message').value.trim();
    const submitButton = contactForm.querySelector('button[type="submit"]');

    if (!window.ResumeApi || typeof window.ResumeApi.submitContactMessage !== 'function') {
      feedbackEl.textContent = 'Contact service is unavailable. Please try again later.';
      feedbackEl.className = 'form-feedback error';
      return;
    }

    const originalButtonText = submitButton ? submitButton.textContent : '';
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = 'Sending...';
    }
    feedbackEl.textContent = 'Sending your message...';
    feedbackEl.className = 'form-feedback success';

    try {
      await window.ResumeApi.submitContactMessage({
        name: senderName,
        email: senderEmail,
        subject,
        message
      });

      feedbackEl.textContent = `Thank you, ${senderName}! Your message has been sent successfully.`;
      feedbackEl.className = 'form-feedback success';

      contactForm.reset();
      fields.forEach((fieldId) => {
        const input = document.getElementById(fieldId);
        if (input) {
          input.classList.remove('is-valid', 'is-invalid');
        }
      });
    } catch (error) {
      feedbackEl.textContent = error.message || 'Your message could not be sent. Please try again.';
      feedbackEl.className = 'form-feedback error';
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = originalButtonText;
      }
    }
  });
});
