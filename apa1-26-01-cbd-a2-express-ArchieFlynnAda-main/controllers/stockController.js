 /** 
 

 # Handles all business logic for the stock management system.
 # Routes delegate to these functions — controllers never touch the view
 
 # Structure:
 #   Helpers      — small, reusable pure functions (DRY)
 #   Read         — index, getDetails, dashboard
 #   Search/Sort  — search, sort
 #   Create       — getCreateForm, create
 #   Update       — getEditForm, update
 #   Delete       — deleteProduct
 #   Currency     — convertCurrency

*/


const db = require('../models');
const { Op } = require('sequelize');
const axios = require('axios');

const LOW_STOCK_THRESHOLD = 5;
//#prevents bad strings reaching the URL
const SUPPORTED_CURRENCIES = ['GBP', 'USD', 'EUR', 'JPY', 'CAD', 'AUD'];

//#returns the sequelize include array for all five product sub types
const getAllIncludes = () => [
  { model: db.Clothing,   required: false },
  { model: db.Electronic, required: false },
  { model: db.Book,       required: false },
  { model: db.Grocery,    required: false },
  { model: db.Toy,        required: false },
];

//#Map product type 'string' to its sub type model.

const subtypeModelMap = {
  clothing:   db.Clothing,
  electronic: db.Electronic,
  book:       db.Book,
  grocery:    db.Grocery,
  toy:        db.Toy,
};
// # Maps each product type to the specific fields it stores in its subtype table.
const subtypeFieldsMap = {
  clothing:   ['size', 'material', 'color', 'brand', 'gender'],
  electronic: ['brand', 'warranty', 'model', 'powerConsumption', 'dimensions'],
  book:       ['author', 'isbn', 'genre', 'publicationDate'],
  grocery:    ['expirationDate', 'nutritionalInfo', 'organic'],
  toy:        ['ageGroup', 'material', 'batteryOperated'],
};

//#only picks the fiields relevant to the given product. from the request body.

/** 

 * @param {string} type     
 * @param {object} body     
 * @returns {object}       
 */


const extractSubtypeData = (type, body) => {
  const allowedFields = subtypeFieldsMap[type] || [];

  return allowedFields.reduce((acc, field) => {
    //# Only include the field if the form actually submitted a value for it
    if (body[field] !== undefined) {
      acc[field] = body[field];
    }
    return acc;
  }, {});
};


exports.index = async (req, res) => {
      try {
        const products = await db.Product.findAll({
          include: getAllIncludes(),
          order: [['name', 'ASC']],
        });
    
    res.render('index', { products: products });
  } catch (err) {
    console.error('index error:', err);
    res.status(500).send("Error fetching products.");
  }
};

//Fetches using FK returning all subtye data.
exports.getDetails = async (req, res) => {
  try {
    const product = await db.Product.findByPk(req.params.id, {
      include: getAllIncludes(),
    });

    if (!product) {
      return res.status(404).render('404', { message: 'Product not found.' });
    }

    res.render('details', { product });
  } catch (err) {
    console.error('getDetails error:', err);
    res.status(500).send('Error fetching product details.');
  }
};

/**
 # GET /dashboard
 #Sorts stock stats 
 */


exports.dashboard = async (req, res) => {
  try {
    const allProducts = await db.Product.findAll({ include: getAllIncludes() });

    const totalProducts   = allProducts.length;
    const totalUnits      = allProducts.reduce((sum, p) => sum + p.quantity, 0);
    const lowStockItems   = allProducts.filter(p => p.quantity <= LOW_STOCK_THRESHOLD);
    const outOfStockItems = allProducts.filter(p => p.quantity === 0);

    // #Build a per-category breakdown: { clothing: 2, book: 3, ... }
    // #Using reduce here keeps the logic in one pass over the array rather
    // #than five separate database COUNT queries


    const categoryBreakdown = allProducts.reduce((acc, p) => {
      acc[p.type] = (acc[p.type] || 0) + 1;
      return acc;
    }, {});

    res.render('dashboard', {
      totalProducts,
      totalUnits,
      lowStockItems,
      outOfStockItems,
      categoryBreakdown,
      lowStockThreshold: LOW_STOCK_THRESHOLD,
    });
  } catch (err) {
    console.error('dashboard error:', err);
    res.status(500).send('Error loading dashboard.');
  }
};

//arches products by name (partial match) and optionally filters by type.
exports.search = async (req, res) => {
  try {
    const { query, type } = req.query;

    //# Build the WHERE clause dynamically — only add the type filter if provided
    const whereClause = {
      name: { [Op.like]: `%${query || ''}%` },
    };

    if (type && type !== 'all') {
      whereClause.type = type;
    }

    const products = await db.Product.findAll({
      where:   whereClause,
      include: getAllIncludes(),
    });

    res.render('index', { products, searchQuery: query, filterType: type });
  } catch (err) {
    console.error('search error:', err);
    res.status(500).send('Error searching products.');
  }
};
//# Sorts products by a validated field and direction
//# SQL injection prevention via a crafted 'by' query parameter
exports.sort = async (req, res) => {
  try {
    const { by = 'name', dir = 'ASC' } = req.query;

    //# Whitelist prevents a malicious `by=password` style injection into ORDER BY
    const allowedFields = ['name', 'price', 'quantity', 'type'];
    const allowedDirs   = ['ASC', 'DESC'];

    const sortField = allowedFields.includes(by)  ? by  : 'name';
    const sortDir   = allowedDirs.includes(dir.toUpperCase()) ? dir.toUpperCase() : 'ASC';

    const products = await db.Product.findAll({
      include: getAllIncludes(),
      order:   [[sortField, sortDir]],
    });

    res.render('index', { products, sortBy: sortField, sortDir });
  } catch (err) {
    console.error('sort error:', err);
    res.status(500).send('Error sorting products.');
  }
};

//# renders the create form. the type query param pre-selects the product
exports.getCreateForm = (req, res) => {
  try {
    res.render('form', {
      action:       '/product/create',
      buttonLabel:  'Add Product',
      product:      null,
      selectedType: req.query.type || 'clothing',
    });
  } catch (err) {
    console.error('getCreateForm error:', err);
    res.status(500).send('Error loading create form.');
  }
};

//# Create the base product row first, them the subtype row

exports.create = async (req, res) => {
  try {
    const { id, name, price, quantity, type } = req.body;

    //# Reject unknown types early — keeps the error close to its source
    if (!subtypeModelMap[type]) {
      return res.status(400).send(`Invalid product type: "${type}".`);
    }

    //# Validate price and quantity are sensible numbers
    if (parseFloat(price) < 0) {
      return res.status(400).send('Price cannot be negative.');
    }
    if (parseInt(quantity, 10) < 0) {
      return res.status(400).send('Quantity cannot be negative.');
    }

    //# insert the base Product row
    const product = await db.Product.create({ id, name, price, quantity, type });

    //# insert the subtype row, linked by ProductId FK
    const subtypeData = extractSubtypeData(type, req.body);
    await subtypeModelMap[type].create({ ProductId: product.id, ...subtypeData });

    res.redirect('/');
  } catch (err) {
    console.error('create error:', err);

    //#Surface Sequelize validation errors as a 400 rather than a generic 500
    if (err.name === 'SequelizeValidationError' || err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).send(`Validation error: ${err.message}`);
    }

    res.status(500).send('Error creating product.');
  }
};
//#form.pug used as template, in which uses for the URL to post too
//
exports.getEditForm = async (req, res) => {
  try {
    const product = await db.Product.findByPk(req.params.id, {
      include: getAllIncludes(),
    });

    if (!product) {
      return res.status(404).send('Product not found.');
    }

    res.render('form', {
      action:       `/product/update/${product.id}`,
      buttonLabel:  'Save Changes',
      product,
      selectedType: product.type,
    });
  } catch (err) {
    console.error('getEditForm error:', err);
    res.status(500).send('Error loading edit form.');
  }
};

//#Updates the base Product fields, then updates the corresponding subtype row
exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, price, quantity } = req.body;

    if (parseFloat(price) < 0) {
      return res.status(400).send('Price cannot be negative.');
    }
    if (parseInt(quantity, 10) < 0) {
      return res.status(400).send('Quantity cannot be negative.');
    }

    //# update shared Product fields
    const product = await db.Product.findByPk(id);

    if (!product) {
      return res.status(404).send('Product not found.');
    }

    await product.update({ name, price, quantity });

    //# update the subtype row for this product's type
    const SubtypeModel = subtypeModelMap[product.type];
    const subtypeData  = extractSubtypeData(product.type, req.body);

    await SubtypeModel.update(subtypeData, { where: { ProductId: id } });

    res.redirect(`/details/${id}`);
  } catch (err) {
    console.error('update error:', err);

    if (err.name === 'SequelizeValidationError') {
      return res.status(400).send(`Validation error: ${err.message}`);
    }

    res.status(500).send('Error updating product.');
  }
};

//#* Deletes the subtype row first, then the base Product row.
//#USING POST NOT DELETE

exports.deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    const product = await db.Product.findByPk(id);

    if (!product) {
      return res.status(404).send('Product not found.');
    }

    // #remove the subtype record to avoid FK violations
    const SubtypeModel = subtypeModelMap[product.type];
    await SubtypeModel.destroy({ where: { ProductId: id } });

    // #now safe to remove the base product
    await product.destroy();

    res.redirect('/');
  } catch (err) {
    console.error('deleteProduct error:', err);
    res.status(500).send('Error deleting product.');
  }
};


exports.convertCurrency = async (req, res) => {
  const { id }             = req.params;
  const targetCurrency     = (req.query.currency || 'GBP').toUpperCase();

  //# Validate the requested currency before making any external calls
  if (!SUPPORTED_CURRENCIES.includes(targetCurrency)) {
    return res.status(400).send(`Unsupported currency: "${targetCurrency}". Supported: ${SUPPORTED_CURRENCIES.join(', ')}`);
  }

  try {
    const product = await db.Product.findByPk(id, { include: getAllIncludes() });

    if (!product) {
      return res.status(404).send('Product not found.');
    }

 
    if (targetCurrency === 'GBP') {
      return res.render('details', {
        product,
        convertedPrice:   product.price.toFixed(2),
        targetCurrency:   'GBP',
        originalCurrency: 'GBP',
      });
    }

    const apiResponse  = await axios.get('https://api.exchangerate-api.com/v4/latest/GBP');
    const exchangeRate = apiResponse.data.rates[targetCurrency];

  
    if (!exchangeRate) {
      return res.status(502).send(`Exchange rate unavailable for ${targetCurrency}.`);
    }

    const convertedPrice = (product.price * exchangeRate).toFixed(2);

    res.render('details', {
      product,
      convertedPrice,
      targetCurrency,
      originalCurrency: 'GBP',
    });
  } catch (err) {
    console.error('convertCurrency error:', err);
    if (err.request) {
      return res.status(503).send('Currency conversion service is currently unavailable. Please try again later.');
    }

    res.status(500).send('Error converting currency.');
  }
};
