const User = require('../models/User');
async function loadUser(req, res, next) {
  res.locals.currentUser = null;
  if (req.session.userId) {
    const user = await User.findById(req.session.userId).lean();
    if (user?.active) {
      req.user = user;
      res.locals.currentUser = user;
    } else delete req.session.userId;
  }
  next();
}
function requireLogin(req, res, next) {
  if (!req.user && req.path.startsWith('/api/'))
    return res.status(401).json({ message: 'Your session expired. Sign in to continue.' });
  if (!req.user) return res.redirect(['GET', 'HEAD'].includes(req.method) ? 302 : 303, '/login');
  next();
}
module.exports = { loadUser, requireLogin };
