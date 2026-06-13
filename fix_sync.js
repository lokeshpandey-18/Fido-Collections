const fs = require('fs');

const files = ['shop.html', 'pents.html', 'product-view.html', 'index.html', 'style-match.html', 'wishlist.html', 'checkout.html'];

files.forEach(file => {
    if (!fs.existsSync(file)) return;
    
    let content = fs.readFileSync(file, 'utf8');
    
    // Change the 3-second lockout to 15 minutes (900000 ms) to prevent stale server carts from overwriting fresh local carts
    content = content.replace(/Date\.now\(\)\s*-\s*lastCartUpdate\s*>\s*3000/g, "Date.now() - lastCartUpdate > 900000");
    
    // In checkout.html, fix strict equality in validateCartItems
    if (file === 'checkout.html') {
        content = content.replace(/globalProducts\.find\(p\s*=>\s*p\.id\s*===\s*item\.id\)/g, "globalProducts.find(p => p.id == item.id)");
    }

    fs.writeFileSync(file, content, 'utf8');
    console.log(`Updated ${file}`);
});
