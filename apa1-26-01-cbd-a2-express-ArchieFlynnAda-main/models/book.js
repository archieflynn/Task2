/**
 # Book-Specific Attributes
 # Linked to products via Foreign Key "Product Id"
 */



module.exports = (sequelize, DataTypes) => {
    const Book = sequelize.define('Book', {

      author: {
        type: DataTypes.STRING,
        allowNull: false, //In case of anoymous / no author
      },

      isbn: {
        type: DataTypes.STRING,
        allowNull: true,
        unique: true,
      },

      genre: {
        type: DataTypes.STRING,
        allowNull: true,
      },

      // Dateonly used (YYYY-MM-DD)
      // DATETIME could have potenital timezone conversion issues so best to avoid.
      publicationDate: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
    });
  
    Book.associate = (models) => {
      Book.belongsTo(models.Product);
    };
  
    return Book;
  };
  
  