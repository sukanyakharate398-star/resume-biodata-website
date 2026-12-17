const path = require('path');
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');

// Load environment variables from backend/.env
dotenv.config({ path: path.join(__dirname, '.env') });

const { testDatabaseConnection } = require('./config/database');
const personalInfoRoutes = require('./routes/personalInfo');
const educationRoutes = require('./routes/education');
const certificationRoutes = require('./routes/certifications');
const skillRoutes = require('./routes/skills');
const projectRoutes = require('./routes/projects');
const experienceRoutes = require('./routes/experience');
const socialLinkRoutes = require('./routes/socialLinks');
const contactRoutes = require('./routes/contact');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 5000;
const frontendPath = path.join(__dirname, '..', 'frontend');

app.disable('x-powered-by');

// Configure CORS for local frontend communication.
// Always allow the origins the Express server itself serves the frontend on,
// even when FRONTEND_ORIGIN only lists external dev-server origins.
const configuredOrigins = (
  process.env.FRONTEND_ORIGIN ||
  'http://localhost:5000,http://127.0.0.1:5000,http://localhost:5500,http://127.0.0.1:5500'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const sameServerOrigins = [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`];
// Render exposes the public service URL via RENDER_EXTERNAL_URL; include it so
// same-origin POST requests (which send an Origin header) are accepted in production.
const deploymentOrigins = [process.env.RENDER_EXTERNAL_URL]
  .filter(Boolean)
  .map((origin) => origin.trim().replace(/\/+$/, ''));
const allowedOrigins = Array.from(
  new Set([...sameServerOrigins, ...configuredOrigins, ...deploymentOrigins])
);

app.use(
  cors({
    origin: function (origin, callback) {
      // Allow requests with no Origin header (e.g., curl, Invoke-WebRequest, health probes)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const corsError = new Error(`Origin ${origin} is not allowed by CORS`);
      corsError.status = 403;
      return callback(corsError);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);

// Parse incoming JSON and URL-encoded payloads
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API index endpoint
app.get('/api', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to the Resume & Bio-data Website Backend API.',
    healthEndpoint: '/api/health',
    databaseHealthEndpoint: '/api/db-health'
  });
});

// Health-check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    status: 'ok',
    message: 'Resume & Bio-data backend server is running.',
    environment: process.env.NODE_ENV || 'development',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

// Database health-check endpoint
app.get('/api/db-health', async (req, res, next) => {
  try {
    const dbStatus = await testDatabaseConnection();

    if (!dbStatus.connected) {
      return res.status(503).json({
        success: false,
        status: 'error',
        message: 'Supabase PostgreSQL connection failed.',
        error: dbStatus.error,
        timestamp: new Date().toISOString()
      });
    }

    return res.status(200).json({
      success: true,
      status: 'ok',
      message: 'Supabase PostgreSQL connection successful.',
      databaseTime: dbStatus.databaseTime,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return next(err);
  }
});

// Resume & Bio-data resource routes
app.use('/api/personal-info', personalInfoRoutes);
app.use('/api/education', educationRoutes);
app.use('/api/certifications', certificationRoutes);
app.use('/api/skills', skillRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/experience', experienceRoutes);
app.use('/api/social-links', socialLinkRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/admin', adminRoutes);

// Serve the frontend from the same server for simple local demonstration
app.use(express.static(frontendPath));

// 404 Not Found handler for unmatched routes
app.use((req, res, next) => {
  const notFoundError = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  notFoundError.status = 404;
  next(notFoundError);
});

// Centralized error-handling middleware
app.use((err, req, res, next) => {
  // Handle malformed JSON bodies cleanly
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      error: 'Invalid JSON payload.'
    });
  }

  // Map PostgreSQL constraint/input error codes safely without exposing internals
  const pgErrorMap = {
    '22P02': { status: 400, message: 'Invalid UUID, date, or parameter syntax.' },
    '22007': { status: 400, message: 'Invalid date or timestamp format.' },
    '22008': { status: 400, message: 'Date or timestamp value is out of range.' },
    '22001': { status: 400, message: 'Input value exceeds maximum allowed character length.' },
    '23502': { status: 400, message: 'A required field is missing.' },
    '23503': { status: 400, message: 'Referenced parent record (person_id) does not exist.' },
    '23505': { status: 409, message: 'A record with these unique details already exists.' },
    '23514': { status: 400, message: 'Input fails a database validation constraint.' }
  };

  if (err.code && pgErrorMap[err.code]) {
    const mapped = pgErrorMap[err.code];
    console.error(`[PG Error ${err.code}] ${req.method} ${req.originalUrl}`);
    return res.status(mapped.status).json({
      success: false,
      error: mapped.message
    });
  }

  const statusCode = err.status || err.statusCode || 500;
  const message = statusCode >= 500
    ? 'Internal Server Error'
    : err.message || 'Request error';

  console.error(`[Error ${statusCode}] ${req.method} ${req.originalUrl} -> ${err.message}`);

  return res.status(statusCode).json({
    success: false,
    error: message
  });
});

// Start the server
const server = app.listen(PORT, async () => {
  console.log(`Backend server running on http://localhost:${PORT} (${process.env.NODE_ENV || 'development'})`);

  const dbStatus = await testDatabaseConnection();
  if (dbStatus.connected) {
    console.log('Supabase PostgreSQL connection verified.');
  } else {
    console.warn('Supabase PostgreSQL not connected yet:', dbStatus.error);
  }
});

server.on('error', (err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
