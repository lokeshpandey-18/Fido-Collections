const fs = require('fs');
const data = JSON.parse(fs.readFileSync('c:/Users/lokes/Documents/Fido/backend/data.json', 'utf8'));
console.log('Keys:', Object.keys(data));
if (data.settings) console.log('Settings Keys:', Object.keys(data.settings));
console.log('Sample Product:', data.products ? data.products[0]?.name : 'None');
