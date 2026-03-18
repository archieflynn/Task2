/**
 # Maps HTTPs verbs + Url paths to controller functions.
 #Routes are purely declarative

 #Foloowing this frame work:
 GET  /                       — list all products
 GET  /dashboard              — stock summary
 GET  /search                 — search products
 GET  /sort                   — sort products
 GET  /details/:id            — view a single product
 GET  /details/:id/convert    — convert price currency
 GET  /product/new            — show create form
 POST /product/create         — submit new product
 GET  /product/edit/:id       — show edit form
 POST /product/update/:id     — submit edits
 POST /product/delete/:id     — delete a product
 */



const express = require('express');
const router = express.Router();
const stockController = require('../controllers/stockController');

//#---Read---
router.get('/',               stockController.index);
router.get('/dashboard',      stockController.dashboard);
router.get('/details/:id',    stockController.getDetails);

//#--Sort & Seach
router.get('/search',         stockController.search);
router.get('/sort',           stockController.sort);

//#--Cuurency conversion--
router.get('/details/:id/convert', stockController.convertCurrency);

//#---Create---
router.get('/product/new',         stockController.getCreateForm);
router.post('/product/create',     stockController.create);

//#--Update--
router.get('/product/edit/:id',    stockController.getEditForm);
router.post('/product/update/:id', stockController.update);

//#---Delete--
router.post('/product/delete/:id', stockController.deleteProduct);


module.exports = router;

