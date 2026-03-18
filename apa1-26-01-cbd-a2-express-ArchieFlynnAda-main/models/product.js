/**
 
 # models/product.js
 
 # The "base" Product model — the single source of truth for fields that
 # are common across every product type: id, name, price, quantity, type.
 
 # ARCHITECTURE — Concrete Table Inheritance (CTI):
 # Each subtype (Clothing, Electronic, Book, Grocery, Toy) lives in its own
 # table and references Products.id via a Foreign Key.
 # The alternative — Single Table Inheritance (STI) — would store every
 # possible column in one table, leaving most rows full of NULLs.
 # CTI trades a JOIN per query for a clean, normalised schema. For a stock
 # system at this scale, that trade-off strongly favours CTI} sequelize 
 
 */



module.exports = (sequelize, DataTypes) => {
    const Product = sequelize.define('Product', {
      id: {
        type: DataTypes.STRING,
        primaryKey: true
      },
      name: {
        type: DataTypes.STRING,
        allowNull: false
      },

      // Stored as a Float in GBP. Due to SQlite not enforicng decimal, so float used for precision
      price: {
        type: DataTypes.FLOAT,
        allowNull: false
      },
      //Discriminator - tells the controller which sub table to Join (E.G 'clothing', 'electronic')
      quantity: {
        type: DataTypes.INTEGER,
        allowNull: false
      
      
      },
      type: {
        type: DataTypes.STRING,
        allowNull: false
      }
    });
  
    Product.associate = (models) => {
      Product.hasOne(models.Clothing);
      Product.hasOne(models.Electronic);
      Product.hasOne(models.Book);
      Product.hasOne(models.Grocery);
      Product.hasOne(models.Toy);
    };
  
    return Product;
  };
  