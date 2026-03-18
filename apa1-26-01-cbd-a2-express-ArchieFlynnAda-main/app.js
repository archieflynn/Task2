/**
 #Main, Adding env variable
 */



const express = require('express');
const path    = require('path');    // ADD THIS LINE
const app     = express();
const port    = process.env.PORT || 3000;
const db      = require('./models');
const productRoutes = require('./routes/productRoutes');

app.set('view engine', 'pug');
app.set('views', path.join(__dirname, 'views')); // CHANGE THIS LINE
app.use(express.static('./public'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use('/', productRoutes);

db.sequelize.sync().then(() => {
  if (require.main === module) {
    app.listen(port, () => {
      console.log(`Server listening on port ${port}`);
      console.log('Database synchronised');
    });
  }
}).catch((error) => {
  console.error('Unable to synchronise the database:', error);
});

module.exports = app;
