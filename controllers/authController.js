const bcrypt = require('bcryptjs');
const User = require('../models/User');
const v = require('../utils/validation');
const { userMessage } = require('../utils/errors');
const { flash } = require('../utils/view');
// A real work factor prevents an unknown-email shortcut from skipping bcrypt.
const dummyHash = bcrypt.hashSync('unused-dummy-password', 12);
exports.loginPage = (req, res) => {
  if (req.user) return res.redirect(302, '/dashboard');
  res.render('auth/login', { title: 'Sign in', error: null, email: '' });
};
exports.login = async (req, res) => {
  let email = '';
  try {
    email = v.email(req.body.email, true);
  } catch (error) {
    return res
      .status(400)
      .render('auth/login', { title: 'Sign in', error: userMessage(error), email: '' });
  }
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (Buffer.byteLength(password, 'utf8') > 72)
    return res
      .status(400)
      .render('auth/login', { title: 'Sign in', error: 'Invalid email or password.', email });
  const user = await User.findOne({ email }).select('+passwordHash');
  const valid = await bcrypt.compare(password, user?.passwordHash || dummyHash);
  if (!user || !user.active || !valid)
    return res
      .status(401)
      .render('auth/login', { title: 'Sign in', error: 'Invalid email or password.', email });
  await new Promise((resolve, reject) =>
    req.session.regenerate((error) => (error ? reject(error) : resolve()))
  );
  req.session.userId = String(user._id);
  flash(req, 'success', `Welcome back, ${user.name.split(' ')[0]}.`);
  await new Promise((resolve, reject) =>
    req.session.save((error) => (error ? reject(error) : resolve()))
  );
  res.redirect(303, '/dashboard');
};
exports.logout = async (req, res) => {
  await new Promise((resolve, reject) =>
    req.session.destroy((error) => (error ? reject(error) : resolve()))
  );
  res.clearCookie('inventra.sid', {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: req.app.locals.config.production,
  });
  res.redirect(303, '/login');
};
