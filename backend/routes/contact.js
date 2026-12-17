const express = require('express');
const { pool } = require('../config/database');
const {
  asyncHandler,
  createHttpError,
  isValidEmail,
  requireNonEmptyField,
  requirePlainObject
} = require('../utils/apiHelpers');

const router = express.Router();

router.post(
  '/',
  asyncHandler(async (req, res) => {
    requirePlainObject(req.body);

    const name = requireNonEmptyField(req.body.name, 'name');
    const email = requireNonEmptyField(req.body.email, 'email');
    const subject = requireNonEmptyField(req.body.subject, 'subject').replace(/\s+/g, ' ');
    const message = requireNonEmptyField(req.body.message, 'message');

    if (!isValidEmail(email)) {
      throw createHttpError(400, 'email must be a valid email address.');
    }
    if (name.length > 100) {
      throw createHttpError(400, 'name must be 100 characters or fewer.');
    }
    if (email.length > 255) {
      throw createHttpError(400, 'email must be 255 characters or fewer.');
    }
    if (subject.length > 200) {
      throw createHttpError(400, 'subject must be 200 characters or fewer.');
    }
    if (message.length < 10) {
      throw createHttpError(400, 'message must be at least 10 characters long.');
    }
    if (message.length > 10000) {
      throw createHttpError(400, 'message must be 10000 characters or fewer.');
    }

    const storedMessage = `[Subject: ${subject}]\n\n${message}`;

    const result = await pool.query(
      'INSERT INTO contact_messages (name, email, message) VALUES ($1, $2, $3) RETURNING id, created_at;',
      [name, email, storedMessage]
    );

    return res.status(201).json({
      success: true,
      message: 'Message sent successfully.',
      data: result.rows[0]
    });
  })
);

module.exports = router;
