const { initialize } = require('../services/runtime');
// Reuse the app, MongoDB pool and session store across warm Vercel invocations.
module.exports = async function handler(req, res) {
  try {
    const app = await initialize();
    return app(req, res);
  } catch (error) {
    console.error(
      'Inventra initialization failed:',
      error.name,
      error.code || 'configuration/database'
    );
    res.statusCode = 503;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(
      'Inventra is temporarily unavailable. Check the server environment and MongoDB Atlas connection.'
    );
  }
};
