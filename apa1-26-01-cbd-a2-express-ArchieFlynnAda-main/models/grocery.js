/**
 # Grocery-specific Atributes
 #Expiry Date added as a critcal buisness resource
 */

module.exports = (sequelize, DataTypes) => {

  
    const Grocery = sequelize.define('Grocery', {
//#Expiry as date not timestamps
      expirationDate:{
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
//#Text in case of nutritionalInfo exceeding 255+ Characters
      nutritionalInfo: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
//#Boolean value used enforces definitive value of false
      organic: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false
      },
    });
  
    Grocery.associate = (models) => {
      Grocery.belongsTo(models.Product);
    };
  
    return Grocery;
  };
  
  