const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const { encrypt, decrypt } = require('../utils/encryption');
const { deleteReference } = require('../services/inventory');
const { notFound, userMessage } = require('../utils/errors');
const v = require('../utils/validation');
const { flash } = require('../utils/view');
function controller(kind) {
  const isSupplier = kind === 'suppliers';
  const Model = isSupplier ? Supplier : Category;
  const label = isSupplier ? 'Supplier' : 'Category';
  const field = isSupplier ? 'supplier' : 'category';
  function parse(req) {
    const name = v.text(req.body.name, `${label} name`, isSupplier ? 100 : 80, true);
    const data = { name, nameKey: name.toLocaleLowerCase('en') };
    if (isSupplier) {
      Object.assign(data, {
        contactPerson: v.text(req.body.contactPerson, 'Contact person', 80),
        email: v.email(req.body.email),
        phone: v.text(req.body.phone, 'Phone', 30),
        address: v.text(req.body.address, 'Address', 240),
      });
      if (req.user.role === 'admin')
        data.privateNotesEncrypted = encrypt(
          v.text(req.body.privateNotes, 'Private notes', 2000),
          req.app.locals.config.encryptionKey
        );
    } else data.description = v.text(req.body.description, 'Description', 300);
    return data;
  }
  return {
    index: async (req, res) => {
      const q = v.text(req.query.q, 'Search', 100);
      const { page, limit } = v.paging(req.query);
      const filter = q ? { name: new RegExp(v.escapedSearch(q), 'i') } : {};
      const [records, total, counts] = await Promise.all([
        Model.find(filter)
          .sort({ name: 1, _id: 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        Model.countDocuments(filter),
        Product.aggregate([{ $group: { _id: `$${field}`, count: { $sum: 1 } } }]),
      ]);
      const pages = Math.max(1, Math.ceil(total / limit));
      if (page > pages) return res.redirect(302, res.locals.pageLink(pages));
      const productCounts = Object.fromEntries(
        counts.map((item) => [String(item._id), item.count])
      );
      res.render('catalog/index', {
        title: isSupplier ? 'Suppliers' : 'Categories',
        kind,
        isSupplier,
        records,
        total,
        productCounts,
        q,
        page,
        pages,
      });
    },
    newForm: (req, res) =>
      res.render('catalog/form', {
        title: `Add ${label.toLowerCase()}`,
        kind,
        isSupplier,
        record: {},
        editing: false,
        error: null,
      }),
    editForm: async (req, res) => {
      let query = Model.findById(v.id(req.params.id));
      if (isSupplier && req.user.role === 'admin') query = query.select('+privateNotesEncrypted');
      const record = notFound(await query.lean(), label);
      if (isSupplier && req.user.role === 'admin')
        record.privateNotes = decrypt(
          record.privateNotesEncrypted,
          req.app.locals.config.encryptionKey
        );
      res.render('catalog/form', {
        title: `Edit ${label.toLowerCase()}`,
        kind,
        isSupplier,
        record,
        editing: true,
        error: null,
      });
    },
    show: async (req, res) => {
      let query = Model.findById(v.id(req.params.id));
      if (isSupplier && req.user.role === 'admin') query = query.select('+privateNotesEncrypted');
      const record = notFound(await query.lean(), label);
      if (isSupplier && req.user.role === 'admin')
        record.privateNotes = decrypt(
          record.privateNotesEncrypted,
          req.app.locals.config.encryptionKey
        );
      const [products, totalProducts] = await Promise.all([
        Product.find({ [field]: record._id })
          .populate('category supplier')
          .sort({ name: 1 })
          .limit(50)
          .lean(),
        Product.countDocuments({ [field]: record._id }),
      ]);
      res.render('catalog/show', {
        title: record.name,
        kind,
        isSupplier,
        record,
        products,
        totalProducts,
      });
    },
    save: async (req, res, next) => {
      const editing = Boolean(req.params.id);
      try {
        const data = parse(req);
        const record = editing
          ? notFound(
              await Model.findByIdAndUpdate(
                v.id(req.params.id),
                { $set: data, $inc: { revision: 1 } },
                { returnDocument: 'after', runValidators: true }
              ),
              label
            )
          : await Model.create(data);
        flash(req, 'success', `${label} ${editing ? 'updated' : 'created'}.`);
        res.redirect(303, `/${kind}/${record._id}`);
      } catch (error) {
        const message = userMessage(error);
        if (!message) return next(error);
        res
          .status(error.status || 400)
          .render('catalog/form', {
            title: `${editing ? 'Edit' : 'Add'} ${label.toLowerCase()}`,
            kind,
            isSupplier,
            record: { ...req.body, _id: req.params.id },
            editing,
            error: message,
          });
      }
    },
    remove: async (req, res) => {
      await deleteReference(Model, field, v.id(req.params.id));
      flash(req, 'success', `${label} deleted.`);
      res.redirect(303, `/${kind}`);
    },
  };
}
module.exports = controller;
