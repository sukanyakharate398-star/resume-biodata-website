const crypto = require('crypto');
const express = require('express');
const {
  asyncHandler,
  createHttpError,
  requireNonEmptyField,
  requirePlainObject
} = require('../utils/apiHelpers');

const router = express.Router();
const TOKEN_TTL_SECONDS = 8 * 60 * 60;
const SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function getAdminCredentials() {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD || 'admin123';
  return { username, password };
}

function safeCompare(left, right) {
  const leftHash = crypto.createHash('sha256').update(String(left)).digest();
  const rightHash = crypto.createHash('sha256').update(String(right)).digest();
  return crypto.timingSafeEqual(leftHash, rightHash);
}

function signToken(username) {
  const payload = {
    sub: username,
    role: 'admin',
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) {
    return null;
  }
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) {
    return null;
  }
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(actualBuffer, expectedBuffer)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload || payload.role !== 'admin' || typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch (err) {
    return null;
  }
}

function getBearerToken(req) {
  const header = req.headers.authorization;
  if (typeof header !== 'string') {
    return null;
  }
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    requirePlainObject(req.body);
    const username = requireNonEmptyField(req.body.username, 'username');
    const password = requireNonEmptyField(req.body.password, 'password');
    const credentials = getAdminCredentials();

    if (!safeCompare(username, credentials.username) || !safeCompare(password, credentials.password)) {
      throw createHttpError(401, 'Invalid username or password.');
    }

    const token = signToken(username);
    return res.status(200).json({
      success: true,
      message: 'Admin login successful.',
      data: {
        token,
        username,
        expiresInSeconds: TOKEN_TTL_SECONDS
      }
    });
  })
);

router.get(
  '/session',
  asyncHandler(async (req, res) => {
    const payload = verifyToken(getBearerToken(req));
    if (!payload) {
      res.set('WWW-Authenticate', 'Bearer');
      throw createHttpError(401, 'Admin session is invalid or has expired.');
    }
    return res.status(200).json({
      success: true,
      message: 'Admin session is valid.',
      data: {
        username: payload.sub,
        expiresAt: new Date(payload.exp * 1000).toISOString()
      }
    });
  })
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    return res.status(200).json({
      success: true,
      message: 'Admin logout successful.',
      data: null
    });
  })
);

module.exports = router;
