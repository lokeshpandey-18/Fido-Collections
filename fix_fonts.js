const fs = require('fs');

const files = ['admin.html', 'login.html', 'orders.html', 'index.html', 'shop.html', 'pents.html', 'checkout.html', 'product-view.html'];

files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');

    // Remove the bad preload
    content = content.replace(/<link rel="preload" href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]+" as="style">\n?/g, '');

    // Replace @import with <link rel="stylesheet"> just before the <style> tag
    const importRegex = /@import url\('?(https:\/\/fonts\.googleapis\.com\/css2\?[^']+)'?\);/;
    const match = content.match(importRegex);
    
    if (match) {
        const url = match[1];
        content = content.replace(importRegex, ''); // Remove the @import
        
        // Add the stylesheet link right before <style>
        content = content.replace(/<style>/, `<link href="${url}" rel="stylesheet">\n    <style>`);
        
        fs.writeFileSync(file, content);
        console.log(`Fixed fonts in ${file}`);
    } else {
        console.log(`No @import found in ${file}`);
    }
});
