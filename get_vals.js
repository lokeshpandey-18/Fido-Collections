const fs = require('fs');
const data = JSON.parse(fs.readFileSync('c:/Users/lokes/Documents/Fido/backend/data.json', 'utf8'));
console.log('Logo:', data.settings.logo ? data.settings.logo.substring(0, 50) + '...' : 'None');
console.log('Banner:', data.settings.heroBanner ? data.settings.heroBanner.substring(0, 50) + '...' : 'None');
