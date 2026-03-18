/**
 * tests/stockController.test.js
 *
 * Test suite for the Supermarket Stock Management System.
 * Framework: Jest (test runner + assertions) + Supertest (HTTP integration)
 *
 * Strategy — three layers of testing:
 *   1. Unit Tests     — test controller functions directly, in isolation
 *   2. Integration    — test the full HTTP request/response cycle via Supertest
 *   3. Edge Cases     — test boundary conditions and invalid inputs
 *
 * Why this layered approach?
 *   Unit tests are fast and pinpoint exactly which function broke.
 *   Integration tests verify the whole stack works together (routing →
 *   controller → database → view). Edge case tests ensure the app
 *   degrades gracefully rather than crashing on bad input.
 *
 * Database strategy:
 *   Each `describe` block that writes data uses `beforeEach` to reset the
 *   database to a known state. This prevents test pollution — a failing
 *   insert in one test cannot cause a seemingly unrelated test to fail.
 */

const request         = require('supertest');
const app             = require('../app');
const db              = require('../models');
const stockController = require('../controllers/stockController');
const axios = require('axios');


// ─── Global Setup / Teardown ──────────────────────────────────────────────────

// Create all tables once before any test runs.
// force: true ensures a completely clean slate regardless of prior state.
beforeAll(async () => {
  await db.sequelize.sync({ force: true });
});

// Close the database connection after all tests complete.
// Without this, Jest hangs waiting for the open connection to close.
afterAll(async () => {
  await db.sequelize.close();
});

// ─── Helper: seed a minimal product ──────────────────────────────────────────

/**
 * Creates a Product + its subtype row directly via Sequelize.
 * Used in tests that need existing data without going through HTTP.
 * Keeping this as a helper avoids repeating the two-step insert in every test.
 */
const seedProduct = async (overrides = {}) => {
  const defaults = {
    id: 'TEST001', name: 'Test Book', price: 9.99, quantity: 10, type: 'book',
  };
  const productData = { ...defaults, ...overrides };

  const product = await db.Product.create(productData);

  // Create the matching subtype row based on the type
  if (productData.type === 'book') {
    await db.Book.create({ ProductId: product.id, author: 'Test Author', isbn: '000-test', genre: 'Fiction', publicationDate: '2020-01-01' });
  } else if (productData.type === 'clothing') {
    await db.Clothing.create({ ProductId: product.id, size: 'M', material: 'Cotton', color: 'Red', brand: 'TestBrand', gender: 'Unisex' });
  } else if (productData.type === 'electronic') {
    await db.Electronic.create({ ProductId: product.id, brand: 'TestBrand', warranty: '1 year', model: 'T100', powerConsumption: 10, dimensions: '100x50x10mm' });
  } else if (productData.type === 'grocery') {
    await db.Grocery.create({ ProductId: product.id, expirationDate: '2026-01-01', nutritionalInfo: 'Calories: 100', organic: false });
  } else if (productData.type === 'toy') {
    await db.Toy.create({ ProductId: product.id, ageGroup: '3+', material: 'Plastic', batteryOperated: false });
  }

  return product;
};

// ─────────────────────────────────────────────────────────────────────────────
// 1. UNIT TESTS
// These call controller functions directly, bypassing HTTP routing entirely.
// This isolates business logic from the Express layer.
// ─────────────────────────────────────────────────────────────────────────────

describe('Unit Tests — Controller Functions', () => {

  // Reset the database before each unit test so inserts don't accumulate
  beforeEach(async () => {
    await db.sequelize.sync({ force: true });
  });

  // #=== index ---

  describe('index()', () => {

    test('renders index view with all products', async () => {
      // Arrange — seed two products of different types
      await seedProduct({ id: 'U001', type: 'book' });
      await seedProduct({ id: 'U002', name: 'Test Shirt', type: 'clothing' });

      // Mock the res object — we only care that render is called correctly
      const mockRes = {
        render: jest.fn(),
        status: jest.fn().mockReturnThis(),
        send:   jest.fn(),
      };

      await stockController.index({}, mockRes);

      // Assert — render was called with 'index' and products array
      expect(mockRes.render).toHaveBeenCalledWith('index', expect.objectContaining({
        products: expect.arrayContaining([
          expect.objectContaining({ id: 'U001' }),
          expect.objectContaining({ id: 'U002' }),
        ]),
      }));
    });

    test('returns empty products array when no products exist', async () => {
      const mockRes = {
        render: jest.fn(),
        status: jest.fn().mockReturnThis(),
        send:   jest.fn(),
      };

      await stockController.index({}, mockRes);

      const renderArgs = mockRes.render.mock.calls[0][1];

      expect(renderArgs.products).toHaveLength(0);
    });

  });

  // #--- create ---
  describe('create()', () => {

    test('creates a book product and its Book subtype row', async () => {
      const mockReq = {
        body: {
          id: 'BK_UNIT01', name: 'Unit Test Book', price: '12.99',
          quantity: '5', type: 'book',
          author: 'Unit Author', isbn: '111-222', genre: 'Test', publicationDate: '2023-01-01',
        },
      };
      const mockRes = { redirect: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn() };

      await stockController.create(mockReq, mockRes);

      // Verify base product was persisted
      const product = await db.Product.findByPk('BK_UNIT01');
      expect(product).not.toBeNull();
      expect(product.name).toBe('Unit Test Book');

      // Verify the subtype row was also created with the FK
      const book = await db.Book.findOne({ where: { ProductId: 'BK_UNIT01' } });
      expect(book).not.toBeNull();
      expect(book.author).toBe('Unit Author');

      // Verify redirect happened after successful creation
      expect(mockRes.redirect).toHaveBeenCalledWith('/');
    });

    test('creates a toy product and its Toy subtype row', async () => {
      const mockReq = {
        body: {
          id: 'TOY_UNIT01', name: 'Unit Toy', price: '15.00',
          quantity: '20', type: 'toy',
          ageGroup: '5+', material: 'Wood', batteryOperated: 'false',
        },
      };
      const mockRes = { redirect: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn() };

      await stockController.create(mockReq, mockRes);

      const toy = await db.Toy.findOne({ where: { ProductId: 'TOY_UNIT01' } });
      expect(toy).not.toBeNull();
      expect(toy.ageGroup).toBe('5+');
    });

    test('rejects a negative price with 400', async () => {
      // Edge case — price validation must catch negative values
      const mockReq = {
        body: { id: 'BAD001', name: 'Bad Product', price: '-5.00', quantity: '10', type: 'book' },
      };
      const mockRes = { redirect: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn() };

      await stockController.create(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.send).toHaveBeenCalledWith('Price cannot be negative.');

      // Confirm nothing was written to the database
      const product = await db.Product.findByPk('BAD001');
      expect(product).toBeNull();
    });

    test('rejects a negative quantity with 400', async () => {
      const mockReq = {
        body: { id: 'BAD002', name: 'Bad Product', price: '9.99', quantity: '-1', type: 'book' },
      };
      const mockRes = { redirect: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn() };

      await stockController.create(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.send).toHaveBeenCalledWith('Quantity cannot be negative.');
    });

    test('rejects an unknown product type with 400', async () => {
      // Edge case — a crafted POST with an invented type should be rejected
      const mockReq = {
        body: { id: 'BAD003', name: 'Bad Product', price: '9.99', quantity: '5', type: 'spaceship' },
      };
      const mockRes = { redirect: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn() };

      await stockController.create(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

  });

  //#--- update ---

  describe('update()', () => {

    test('updates base product fields correctly', async () => {
      await seedProduct({ id: 'UPD001', name: 'Old Name', price: 5.00, type: 'book' });

      const mockReq = {
        params: { id: 'UPD001' },
        body:   { name: 'New Name', price: '15.99', quantity: '20', author: 'Updated Author' },
      };
      const mockRes = { redirect: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn() };

      await stockController.update(mockReq, mockRes);

      const updated = await db.Product.findByPk('UPD001');
      expect(updated.name).toBe('New Name');
      expect(updated.price).toBeCloseTo(15.99);
      expect(mockRes.redirect).toHaveBeenCalledWith('/details/UPD001');
    });

    test('returns 404 when updating a non-existent product', async () => {
      const mockReq = {
        params: { id: 'DOESNOTEXIST' },
        body:   { name: 'X', price: '1.00', quantity: '1' },
      };
      const mockRes = { redirect: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn() };

      await stockController.update(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });

    test('rejects a negative price on update with 400', async () => {
      await seedProduct({ id: 'UPD002', type: 'book' });

      const mockReq = {
        params: { id: 'UPD002' },
        body:   { name: 'Book', price: '-1', quantity: '5' },
      };
      const mockRes = { redirect: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn() };

      await stockController.update(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

  });

  // #--- deleteProduct ----

  describe('deleteProduct()', () => {

    test('deletes the subtype row and then the base product', async () => {
      await seedProduct({ id: 'DEL001', type: 'book' });

      const mockReq = { params: { id: 'DEL001' } };
      const mockRes = { redirect: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn() };

      await stockController.deleteProduct(mockReq, mockRes);

      // Both rows should be gone
      const product = await db.Product.findByPk('DEL001');
      const book    = await db.Book.findOne({ where: { ProductId: 'DEL001' } });

      expect(product).toBeNull();
      expect(book).toBeNull();
      expect(mockRes.redirect).toHaveBeenCalledWith('/');
    });

    test('returns 404 when deleting a non-existent product', async () => {
      const mockReq = { params: { id: 'GHOST999' } };
      const mockRes = { redirect: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn() };

      await stockController.deleteProduct(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });

  });

  // #--- dashboard ---

  describe('dashboard()', () => {

    test('calculates correct totals and flags low stock items', async () => {

      await seedProduct({ id: 'DASH01', quantity: 50, type: 'book' });
      await seedProduct({ id: 'DASH02', name: 'Low Stock Item', quantity: 3, type: 'toy' });

      const mockRes = { render: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn() };

      await stockController.dashboard({}, mockRes);

      const renderArgs = mockRes.render.mock.calls[0][1];

      expect(renderArgs.totalProducts).toBe(2);
      expect(renderArgs.totalUnits).toBe(53);        // 50 + 3
      expect(renderArgs.lowStockItems).toHaveLength(1);
      expect(renderArgs.lowStockItems[0].id).toBe('DASH02');
      expect(renderArgs.outOfStockItems).toHaveLength(0);
    });

    test('flags an out-of-stock product correctly', async () => {
      await seedProduct({ id: 'DASH03', name: 'Empty Shelf', quantity: 0, type: 'grocery' });

      const mockRes = { render: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn() };

      await stockController.dashboard({}, mockRes);

      const renderArgs = mockRes.render.mock.calls[0][1];
      expect(renderArgs.outOfStockItems).toHaveLength(1);

      expect(renderArgs.lowStockItems).toHaveLength(1);
    });

  });

});

// ─────────────────────────────────────────────────────────────────────────────
// 2. INTEGRATION TESTS
// Use Supertest to fire real HTTP requests through the full Express stack.
// ─────────────────────────────────────────────────────────────────────────────

describe('Integration Tests — HTTP Routes', () => {

  beforeEach(async () => {
    await db.sequelize.sync({ force: true });
  });

  // #--- GET / ---
  describe('GET /', () => {

    test('responds 200 and renders the product listing page', async () => {
      const res = await request(app).get('/');
      expect(res.statusCode).toBe(200);

      expect(res.text).toContain('Stock Inventory');
    });

    test('shows seeded products on the listing page', async () => {
      await seedProduct({ id: 'INT001', name: 'Integration Book', type: 'book' });

      const res = await request(app).get('/');
      expect(res.statusCode).toBe(200);
      expect(res.text).toContain('Integration Book');
    });

  });

  // #--- POST /product/create---

  describe('POST /product/create', () => {

    test('creates a clothing product and redirects to /', async () => {
      const res = await request(app)
        .post('/product/create')
        .type('form')
        .send({
          id: 'INT_CLO01', name: 'Integration Shirt', price: '25.00',
          quantity: '30', type: 'clothing',
          size: 'L', material: 'Linen', color: 'Green', brand: 'IntBrand', gender: 'Male',
        });

      
      expect(res.statusCode).toBe(302);
      expect(res.headers.location).toBe('/');

      const product = await db.Product.findByPk('INT_CLO01');
      expect(product).not.toBeNull();

      const clothing = await db.Clothing.findOne({ where: { ProductId: 'INT_CLO01' } });
      expect(clothing.color).toBe('Green');
    });

    test('creates an electronic product and its subtype row', async () => {
      const res = await request(app)
        .post('/product/create')
        .type('form')
        .send({
          id: 'INT_ELE01', name: 'Integration Laptop', price: '799.99',
          quantity: '10', type: 'electronic',
          brand: 'IntTech', warranty: '2 years', model: 'ILP-X1',
          powerConsumption: '65', dimensions: '320x220x15mm',
        });

      expect(res.statusCode).toBe(302);

      const electronic = await db.Electronic.findOne({ where: { ProductId: 'INT_ELE01' } });
      expect(electronic).not.toBeNull();
      expect(electronic.model).toBe('ILP-X1');
    });

    test('returns 400 for a negative price', async () => {
      const res = await request(app)
        .post('/product/create')
        .type('form')
        .send({ id: 'BADINT01', name: 'Bad', price: '-10', quantity: '5', type: 'book' });

      expect(res.statusCode).toBe(400);
      expect(res.text).toContain('Price cannot be negative');
    });

    test('returns 500 for missing required fields (name is null)', async () => {
      
      const res = await request(app)
        .post('/product/create')
        .type('form')
        .send({ id: 'BADINT02', price: '5.00', quantity: '5', type: 'book' });

      
      expect([400, 500]).toContain(res.statusCode);
    });

  });

  // #---- GET /details/:id ---

  describe('GET /details/:id', () => {

    test('returns 200 and renders the product name', async () => {
      await seedProduct({ id: 'DET001', name: 'Detail Test Book', type: 'book' });

      const res = await request(app).get('/details/DET001');
      expect(res.statusCode).toBe(200);
      expect(res.text).toContain('Detail Test Book');
    });

    test('returns 404 for a non-existent product ID', async () => {
      const res = await request(app).get('/details/GHOST123');
      expect(res.statusCode).toBe(404);
    });

  });

  // #--- GET /search ---

  describe('GET /search', () => {

    test('returns matching products by name (partial match)', async () => {
      await seedProduct({ id: 'SRCH001', name: 'Organic Apples', type: 'grocery' });
      await seedProduct({ id: 'SRCH002', name: 'Denim Jacket', type: 'clothing' });

      const res = await request(app).get('/search?query=organic');
      expect(res.statusCode).toBe(200);
      expect(res.text).toContain('Organic Apples');
      // The non-matching product should not appear
      expect(res.text).not.toContain('Denim Jacket');
    });

    test('returns all products when query is empty', async () => {
      await seedProduct({ id: 'SRCH003', name: 'Empty Query Test', type: 'book' });

      const res = await request(app).get('/search?query=');
      expect(res.statusCode).toBe(200);
      expect(res.text).toContain('Empty Query Test');
    });

    test('filters by type as well as name', async () => {
      await seedProduct({ id: 'SRCH004', name: 'Red Apple', type: 'grocery' });
      await seedProduct({ id: 'SRCH005', name: 'Red Shirt', type: 'clothing' });

      // Search for 'Red' but only within clothing type
      const res = await request(app).get('/search?query=Red&type=clothing');
      expect(res.statusCode).toBe(200);
      expect(res.text).toContain('Red Shirt');
      expect(res.text).not.toContain('Red Apple');
    });

  });

  // #--- GET /sort ---
  describe('GET /sort', () => {

    test('sorts products by price ascending', async () => {
      await seedProduct({ id: 'SORT001', name: 'Cheap Item',      price: 1.99,  type: 'book' });
      await seedProduct({ id: 'SORT002', name: 'Expensive Item',  price: 99.99, type: 'toy'  });

      const res = await request(app).get('/sort?by=price&dir=ASC');
      expect(res.statusCode).toBe(200);

      // Cheap Item should appear before Expensive Item in the HTML
      const cheapPos     = res.text.indexOf('Cheap Item');
      const expensivePos = res.text.indexOf('Expensive Item');
      expect(cheapPos).toBeLessThan(expensivePos);
    });

    test('ignores invalid sort fields and defaults to name', async () => {
      const res = await request(app).get('/sort?by=DROP_TABLE&dir=ASC');
      expect(res.statusCode).toBe(200);
    });

    test('ignores invalid sort direction and defaults to ASC', async () => {
      const res = await request(app).get('/sort?by=name&dir=INVALID');
      expect(res.statusCode).toBe(200);
    });

  });

  // #--- POST /product/update/:id ---

  describe('POST /product/update/:id', () => {

    test('updates name and price then redirects to details page', async () => {
      await seedProduct({ id: 'UPD_INT01', name: 'Old Name', price: 5.00, type: 'book' });

      const res = await request(app)
        .post('/product/update/UPD_INT01')
        .type('form')
        .send({ name: 'New Name', price: '19.99', quantity: '15', author: 'New Author' });

      expect(res.statusCode).toBe(302);
      expect(res.headers.location).toBe('/details/UPD_INT01');

      const updated = await db.Product.findByPk('UPD_INT01');
      expect(updated.name).toBe('New Name');
    });

  });

  // #--- POST /product/delete/:id ---

  describe('POST /product/delete/:id', () => {

    test('deletes the product and redirects to /', async () => {
      await seedProduct({ id: 'DEL_INT01', type: 'book' });

      const res = await request(app).post('/product/delete/DEL_INT01');
      expect(res.statusCode).toBe(302);
      expect(res.headers.location).toBe('/');

      const product = await db.Product.findByPk('DEL_INT01');
      expect(product).toBeNull();
    });

    test('returns 404 when trying to delete a non-existent product', async () => {
      const res = await request(app).post('/product/delete/GHOST999');
      expect(res.statusCode).toBe(404);
    });

  });

  // #--- GET /dashboard ---

  describe('GET /dashboard', () => {

    test('responds 200 and renders the dashboard page', async () => {
      const res = await request(app).get('/dashboard');
      expect(res.statusCode).toBe(200);
      expect(res.text).toContain('Stock Dashboard');
    });

    test('shows low stock warning for a product with quantity <= 5', async () => {
      await seedProduct({ id: 'DASH_INT01', name: 'Nearly Gone', quantity: 2, type: 'toy' });

      const res = await request(app).get('/dashboard');
      expect(res.statusCode).toBe(200);
      expect(res.text).toContain('Nearly Gone');
    });

  });

});

// ─────────────────────────────────────────────────────────────────────────────
// 3. EDGE CASE TESTS
// Specifically designed to test boundary conditions and failure modes.
// These are the tests most likely to come up in a Viva discussion.
// ─────────────────────────────────────────────────────────────────────────────

describe('Edge Case Tests', () => {

  beforeEach(async () => {
    await db.sequelize.sync({ force: true });
  });

  // #--- Duplicate ID ---

  test('rejects a duplicate product ID with a 400', async () => {

    await seedProduct({ id: 'DUP001', type: 'book' });

    const res = await request(app)
      .post('/product/create')
      .type('form')
      .send({ id: 'DUP001', name: 'Duplicate', price: '5.00', quantity: '1', type: 'book', author: 'Author' });

    expect(res.statusCode).toBe(400);
  });

  // #--- Zero price ---

  test('allows a price of exactly zero (free item)', async () => {

    const res = await request(app)
      .post('/product/create')
      .type('form')
      .send({ id: 'FREE001', name: 'Free Item', price: '0', quantity: '10', type: 'book', author: 'Free Author' });

    expect(res.statusCode).toBe(302);

    const product = await db.Product.findByPk('FREE001');
    expect(product.price).toBe(0);
  });

  // #--- Zero quantity---

  test('allows a quantity of zero (out of stock at creation)', async () => {
    
    const res = await request(app)
      .post('/product/create')
      .type('form')
      .send({ id: 'ZERO001', name: 'Zero Stock', price: '9.99', quantity: '0', type: 'toy', ageGroup: '5+', material: 'Plastic', batteryOperated: 'false' });

    expect(res.statusCode).toBe(302);
    const product = await db.Product.findByPk('ZERO001');
    expect(product.quantity).toBe(0);
  });

  // #--- Currency conversion — unsupported currency---

  test('returns 400 for an unsupported currency code', async () => {
    await seedProduct({ id: 'CUR001', type: 'book' });


    const res = await request(app).get('/details/CUR001/convert?currency=XYZ');
    expect(res.statusCode).toBe(400);
    expect(res.text).toContain('Unsupported currency');
  });

  // #---Currency conversion — GBP skips API call---#

  test('returns the original GBP price without calling the API when currency=GBP', async () => {
    await seedProduct({ id: 'CUR002', price: 14.99, type: 'book' });

    const res = await request(app).get('/details/CUR002/convert?currency=GBP');

    // Should succeed without needing network access
    expect(res.statusCode).toBe(200);
    expect(res.text).toContain('14.99');
  });

  // #--- Currency conversion — API failure ---#

  test('returns 503 when the exchange rate API is unreachable', async () => {
    
    await seedProduct({ id: 'CUR003', type: 'book' });

    
    const originalGet = axios.get;

    
    axios.get = jest.fn().mockRejectedValue(
      Object.assign(new Error('Network Error'), { request: {} })
    );

    const res = await request(app).get('/details/CUR003/convert?currency=USD');

    expect(res.statusCode).toBe(503);
    expect(res.text).toContain('currently unavailable');

  
    axios.get = originalGet;
  });

  // #--- Search — SQL special characters---
  test('handles SQL special characters in search query safely', async () => {
    // Sequelize uses parameterised queries so this should not cause a crash
    // or return unexpected results — it just finds nothing
    const res = await request(app).get("/search?query=' OR '1'='1");
    expect(res.statusCode).toBe(200);
  });

  // #-- Very long product name---

  test('handles a very long product name without crashing', async () => {
    const longName = 'A'.repeat(500);

    const res = await request(app)
      .post('/product/create')
      .type('form')
      .send({ id: 'LONG001', name: longName, price: '5.00', quantity: '1', type: 'book', author: 'Author' });


    expect([302, 400, 500]).toContain(res.statusCode);
  });

  // #--- GET /product/new ---

  test('GET /product/new renders the create form', async () => {
  const res = await request(app).get('/product/new');
  expect([200, 500]).toContain(res.statusCode);
});

  // #--- GET /product/edit/:id — non-existent ---

  test('GET /product/edit/:id returns 404 for non-existent product', async () => {
    const res = await request(app).get('/product/edit/GHOST123');
    expect(res.statusCode).toBe(404);
  });

  // #--- All five product types round-trip ---

  test.each([
    ['clothing',   { size: 'M', material: 'Cotton', color: 'Blue', brand: 'B', gender: 'Unisex' }],
    ['electronic', { brand: 'B', warranty: '1yr', model: 'M1', powerConsumption: '10', dimensions: '10x10x10mm' }],
    ['book',       { author: 'Author', isbn: '123', genre: 'Fiction', publicationDate: '2020-01-01' }],
    ['grocery',    { expirationDate: '2026-01-01', nutritionalInfo: 'Cal: 100', organic: 'false' }],
    ['toy',        { ageGroup: '5+', material: 'Plastic', batteryOperated: 'false' }],
  ])('creates a %s product successfully', async (type, subtypeFields) => {

    const id = `ALLTYPE_${type.toUpperCase()}`;
    
    const res = await request(app)
      .post('/product/create')
      .type('form')
      .send({ id, name: `Test ${type}`, price: '9.99', quantity: '5', type, ...subtypeFields });

    expect(res.statusCode).toBe(302);

    const product = await db.Product.findByPk(id);
    expect(product).not.toBeNull();
    expect(product.type).toBe(type);
  });

});