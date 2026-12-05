const bcrypt = require('bcryptjs');
const User = require('../models/User');
const v = require('../utils/validation');
const { AppError, notFound, userMessage } = require('../utils/errors');
const { flash } = require('../utils/view');
exports.index = async (req, res) =>
  res.render('users/index', {
    title: 'Team & access',
    users: await User.find().sort({ createdAt: 1 }).lean(),
  });
exports.newForm = (req, res) =>
  res.render('users/form', {
    title: 'Add team member',
    account: { role: 'staff', active: true },
    editing: false,
    error: null,
  });
exports.editForm = async (req, res) =>
  res.render('users/form', {
    title: 'Edit team member',
    account: notFound(await User.findById(v.id(req.params.id)).lean(), 'User'),
    editing: true,
    error: null,
  });
exports.save = async (req, res, next) => {
  const editing = Boolean(req.params.id);
  try {
    const id = editing ? v.id(req.params.id).toLowerCase() : null;
    const data = {
      name: v.text(req.body.name, 'Full name', 80, true),
      email: v.email(req.body.email, true),
      role: v.choice(req.body.role, ['admin', 'staff'], 'Role'),
      active: v.choice(req.body.active, ['true', 'false'], 'Account status') === 'true',
    };
    if (
      editing &&
      id === String(req.user._id) &&
      (data.role !== 'admin' || !data.active)
    )
      throw new AppError('You cannot deactivate or demote your own administrator account.');
    if (!editing || req.body.password)
      data.passwordHash = await bcrypt.hash(v.password(req.body.password), 12);
    if (editing)
      notFound(
        await User.findByIdAndUpdate(id, { $set: data }, { runValidators: true }),
        'User'
      );
    else await User.create(data);
    flash(req, 'success', `Team member ${editing ? 'updated' : 'created'}.`);
    res.redirect(303, '/users');
  } catch (error) {
    const message = userMessage(error);
    if (!message) return next(error);
    res
      .status(error.status || 400)
      .render('users/form', {
        title: editing ? 'Edit team member' : 'Add team member',
        account: {
          ...req.body,
          password: undefined,
          _id: req.params.id,
          active: req.body.active === 'true',
        },
        editing,
        error: message,
      });
  }
};
