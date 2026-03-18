/**
 # Clothing-specific attributes. linked to products table via a ProductID froeign key
 # 
 * 
 */




module.exports = (sequelize, DataTypes) => {
  const Clothing = sequelize.define("Clothing", {
    size: {
      type: DataTypes.STRING,
      allowNull: true, // Not all clothing may use standard sizes (I.e A Scarf)
    },

    material: {
      type: DataTypes.STRING,
      allowNull: true, //Less error prone to include allowNull
    },

    color: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    brand: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    gender: {
      type: DataTypes.STRING,
      allowNull: true,  //in case of kids etc
    }
    
  });

  Clothing.associate = (models) => {
    Clothing.belongsTo(models.Product);
  };

  return Clothing;
};
