const fs = require('fs');
const path = require('path');

const dir = __dirname;
const files = fs.readdirSync(dir);

const htmlFiles = files.filter(f => f.endsWith('.html'));

const scriptTag = '<script src="js/sale-timer.js"></script>\n</head>';

for (const file of htmlFiles) {
    const filePath = path.join(dir, file);
    let content = fs.readFileSync(filePath, 'utf8');
    
    if (content.includes('js/sale-timer.js')) {
        console.log(`Skipping ${file}, already injected.`);
        continue;
    }

    if (content.includes('</head>')) {
        content = content.replace('</head>', scriptTag);
        fs.writeFileSync(filePath, content, 'utf8');
        console.log(`Injected into ${file}`);
    } else {
        console.log(`Could not find </head> in ${file}`);
    }
}
