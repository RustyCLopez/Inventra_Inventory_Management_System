function flash(req, type, message) {
  req.session.flash = { type, message };
}
function viewHelpers(req, res, next) {
  const currentPath = req.path;
  const background = req.path.startsWith('/api/') || req.get('X-Inventra-Live') === '1';
  res.locals.flash = background ? null : req.session.flash || null;
  if (!background) delete req.session.flash;
  res.locals.currentPath = currentPath;
  res.locals.money = (value) =>
    new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(value / 100);
  res.locals.number = (value) => new Intl.NumberFormat('en-PH').format(value);
  res.locals.date = (value) =>
    new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' }).format(
      new Date(value)
    );
  res.locals.dateTime = (value) =>
    new Intl.DateTimeFormat('en-PH', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Manila',
    }).format(new Date(value));
  res.locals.stockStatus = (product) =>
    product.quantity === 0
      ? 'Out of stock'
      : product.quantity <= product.reorderLevel
        ? 'Low stock'
        : 'In stock';
  res.locals.queryLink = (changes) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(req.query))
      if (typeof value === 'string' && key !== 'page') query.set(key, value);
    for (const [key, value] of Object.entries(changes))
      if (value) query.set(key, value);
      else query.delete(key);
    return `${currentPath}?${query}`;
  };
  res.locals.pageLink = (page) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(req.query)) {
      if (typeof value === 'string' && key !== 'page') query.set(key, value);
    }
    query.set('page', String(page));
    return `${currentPath}?${query}`;
  };
  next();
}
module.exports = { flash, viewHelpers };
