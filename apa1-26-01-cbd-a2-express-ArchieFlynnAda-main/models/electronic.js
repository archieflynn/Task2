/**
 # Electronics Specific attributes.
 # New Fields added like Model identifier / number, Wattage, dimensions.
 */



module.exports = (sequelize, DataTypes) => {
  const Electronic = sequelize.define("Electronic", {

    brand: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    warranty: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    model: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    powerConsumption: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },

    dimensions: {
      type: DataTypes.STRING,
      allowNull: true,
    }
  });

  Electronic.associate = (models) => {
    Electronic.belongsTo(models.Product);
  };

  return Electronic;
};
