const crypto = require('node:crypto');
function csrf(req, res, next) {
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  res.locals.csrfToken = req.session.csrfToken;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const token = req.body?._csrf;
  const expected = req.session.csrfToken;
  if (
    typeof token !== 'string' ||
    !/^[a-f\d]{64}$/.test(token) ||
    !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected))
  ) {
    return res
      .status(403)
      .render('error', {
        title: 'Form expired',
        status: 403,
        message: 'This form is invalid or expired. Reload the page and try again.',
      });
  }
  next();
}
module.exports = csrf;
