/**
 #Toy-Specific attributes.
 #Safety attribues ("batteryOperated") 
 with Notnull=True due to their importance
 */

module.exports = (sequelize, DataTypes) => {
    const Toy = sequelize.define('Toy', {
//String Value such as ("18-24" / "8-12")
      ageGroup: {
        type: DataTypes.STRING,
        allowNull: true,
      },

      material:{
        type: DataTypes.STRING,
        allowNull: true,
      },
//Boolean, either has batteries or doesnt
      batteryOperated: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      }, 
    });
  
    Toy.associate = (models) => {
      Toy.belongsTo(models.Product);
    };
  
    return Toy;
  };
  
  