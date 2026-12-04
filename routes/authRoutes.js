const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { requireLogin } = require('../middleware/auth');
const auth = require('../controllers/authController');
module.exports = function authRoutes(config) {
  const router = express.Router();
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    skip: () => config.nodeEnv === 'test',
    handler: (req, res) =>
      res.status(429).render('error', {
        title: 'Try again later',
        status: 429,
        message: 'Too many sign-in attempts. Please try again in 15 minutes.',
      }),
  });
  router.get('/login', auth.loginPage);
  router.post('/login', loginLimiter, auth.login);
  router.post('/logout', requireLogin, auth.logout);
  return router;
};
