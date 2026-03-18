/**
 #npm run database:prebuild
 #Orginal Script would've deleted data after the sever restart.
 #
 */





const db = require('../models');
const { Product, Clothing, Electronic, Book, Grocery, Toy } = db;

async function prebuildDatabase() {
  try {
    // Sync the database and create tables
    await db.sequelize.sync({ force: true });

    console.log('Database synced. Creating sample data...');
    //Id is used as FK
    await Product.bulkCreate([
      { id: 'CLO001', name: 'Classic T-Shirt',        price: 19.99,  quantity: 100, type: 'clothing'   },
      { id: 'CLO002', name: 'Slim Fit Jeans',          price: 49.99,  quantity: 50,  type: 'clothing'   },
      { id: 'ELE001', name: 'Smartphone X2000',        price: 599.99, quantity: 30,  type: 'electronic' },
      { id: 'ELE002', name: 'UltraBook Laptop',        price: 999.99, quantity: 20,  type: 'electronic' },
      { id: 'BK001',  name: 'Nineteen Eighty-Four',    price: 8.99,   quantity: 75,  type: 'book'       },
      { id: 'BK002',  name: 'A Brief History of Time', price: 11.99,  quantity: 40,  type: 'book'       },
      { id: 'GRO001', name: 'Organic Whole Milk',      price: 1.35,   quantity: 200, type: 'grocery'    },
      { id: 'GRO002', name: 'Sourdough Bread',         price: 2.50,   quantity: 60,  type: 'grocery'    },
      { id: 'TOY001', name: 'Building Blocks Set',     price: 24.99,  quantity: 45,  type: 'toy'        },
      { id: 'TOY002', name: 'Remote Control Car',      price: 39.99,  quantity: 3,   type: 'toy'        }, // quantity 3 — triggers low-stock warning
    ]);

    
    // Create sample clothing items
    await Clothing.bulkCreate([
      { ProductId: 'CLO001', size: 'M', material: 'Cotton', colour: 'White', brand: 'FashionCo', gender: 'Unisex' },
      { ProductId: 'CLO002', size: '32', material: 'Denim', colour: 'Blue', brand: 'DenimWear', gender: 'Unisex' },
    ]);

    // Create sample electronics items
    await Electronic.bulkCreate([
      { ProductId: 'ELE001', brand: 'TechGiant', warranty: '1 year', model: 'X2000', powerConsumption: 5, dimensions: '150x75x8mm' },
      { ProductId: 'ELE002', brand: 'LaptopPro', warranty: '2 years', model: 'UltraBook', powerConsumption: 45, dimensions: '350x240x18mm' },
    ]);

    await Book.bulkCreate([
      { ProductId: 'BK001', author: 'George Orwell',   isbn: '978-0451524935', genre: 'Dystopian Fiction', publicationDate: '1949-06-08' },
      { ProductId: 'BK002', author: 'Stephen Hawking', isbn: '978-0553380163', genre: 'Popular Science',   publicationDate: '1988-04-01' },
    ]);

    await Grocery.bulkCreate([
      { ProductId: 'GRO001', expirationDate: '2025-09-01', nutritionalInfo: 'Calories: 61kcal, Fat: 3.3g, Protein: 3.2g per 100ml', organic: true  },
      { ProductId: 'GRO002', expirationDate: '2025-06-20', nutritionalInfo: 'Calories: 265kcal, Carbs: 50g, Protein: 9g per 100g',  organic: false },
    ]);

    await Toy.bulkCreate([
      { ProductId: 'TOY001', ageGroup: '3+', material: 'Plastic', batteryOperated: false },
      { ProductId: 'TOY002', ageGroup: '8+', material: 'Plastic', batteryOperated: true  },
    ]);

    console.log('Sample data created successfully.');
  } catch (error) {
    console.error('Error creating sample data:', error);
  } finally {
    await db.sequelize.close(); //close the connection, because leaving it open hangs the node process. 
  }
}

prebuildDatabase();

