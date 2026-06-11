const fs = require('fs');

function fix(filename) {
    let content = fs.readFileSync(filename, 'utf-8');
    
    // Replace applySettings(globalSettings);\s+renderShop();
    content = content.replace(/applySettings\(globalSettings\);\s+renderShop\(\);/g, 'applySettings(globalSettings);\n                isFetchingProducts = false;\n                renderShop();');
    
    // Replace console.error("Fetch error", err);\s+if (!globalProducts.length) {
    content = content.replace(/console\.error\("Fetch error", err\);\s+if \(!globalProducts\.length\) \{/g, 'console.error("Fetch error", err);\n                isFetchingProducts = false;\n                if (!globalProducts.length) {');
    
    // For pents.html specifically
    content = content.replace(/console\.error\(err\);\s+\}/g, 'console.error(err);\n                isFetchingProducts = false;\n                renderShop();\n            }');
    
    fs.writeFileSync(filename, content);
    console.log(filename, 'fixed');
}

fix('shop.html');
fix('pents.html');
