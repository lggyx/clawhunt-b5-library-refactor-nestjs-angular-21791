'use strict';

const path = require('path');
const { createApp } = require('./src/app');

const port = Number(process.env.PORT) || 3000;
const seedPath = process.env.SEED_PATH || path.join(__dirname, 'data', 'seed.json');
createApp(seedPath).listen(port, '127.0.0.1', () => {
  console.log('library-service listening on ' + port);
});
