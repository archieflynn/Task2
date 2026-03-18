/**
 #Every File that needs DB Access uses this index as a module. 
 #Sequelized Used to retun all models
 #Centralized Approach, prevents multiple connection pools
 */


const { Sequelize, DataTypes } = require('sequelize');
const config = require('../config/database.js');

const sequelize = new Sequelize({
  dialect: config.dialect,
  storage: config.storage,
  logging: false, //toggle for Debugging
});

const db = {};

db.sequelize = sequelize;
db.Sequelize = Sequelize;

// ---- Register Models, each model contained 
// and independently testable
db.Product = require('./product.js')(sequelize, DataTypes);
db.Clothing = require('./clothing.js')(sequelize, DataTypes);
db.Electronic = require('./electronic.js')(sequelize, DataTypes);
db.Book       = require('./book.js')(sequelize, DataTypes);
db.Grocery    = require('./grocery.js')(sequelize, DataTypes);
db.Toy        = require('./toy.js')(sequelize, DataTypes);

// associations to prevent ciricular imports
Object.keys(db).forEach(modelName => {
  if (db[modelName].associate) {
    db[modelName].associate(db);
  }
});

module.exports = db;

