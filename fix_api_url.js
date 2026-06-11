const fs = require('fs');

const files = fs.readdirSync('.').filter(f => f.endsWith('.html'));

for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  
  // Replace multiline logic like:
  // const API_URL = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  //     ? 'http://localhost:5000/api'
  //     : '/api';
  content = content.replace(/const\s+API_URL\s*=\s*\([^)]+\)\s*\?\s*['"]http:\/\/localhost:5000\/api['"]\s*:\s*['"]\/api['"];/g, "const API_URL = '/api';");
  
  // Replace single line logic like:
  // const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.hostname === '' ? 'http://localhost:5000/api' : '/api';
  content = content.replace(/const\s+API_URL\s*=\s*window\.location\.hostname[^?]+\?\s*['"]http:\/\/localhost:5000\/api['"]\s*:\s*['"]\/api['"];/g, "const API_URL = '/api';");

  // General fallback just in case
  content = content.replace(/const\s+API_URL\s*=\s*(?:'|")http:\/\/localhost:5000\/api(?:'|");/g, "const API_URL = '/api';");
  
  fs.writeFileSync(file, content);
}
console.log('Fixed API_URL in all HTML files.');
