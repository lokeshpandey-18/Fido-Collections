const fs = require('fs');
const data = JSON.parse(fs.readFileSync('c:/Users/lokes/Documents/Fido/backend/data.json', 'utf8'));
console.log(JSON.stringify(data.settings, null, 2));
