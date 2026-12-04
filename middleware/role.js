function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).render('error', {
      title: 'Access denied',
      status: 403,
      message: 'Only administrators can perform this action.',
    });
  }
  next();
}
module.exports = { requireAdmin };
