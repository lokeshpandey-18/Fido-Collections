const fs = require('fs');

const files = ['shop.html', 'pents.html', 'product-view.html', 'index.html', 'style-match.html', 'wishlist.html'];

files.forEach(file => {
    if (!fs.existsSync(file)) return;
    
    let content = fs.readFileSync(file, 'utf8');
    
    // Fix the corrupted lines:
    // 1. In saveCart
    content = content.replace(/localStorage\.setItem\(\s*\x0cido_cart_time_.*?,/g, "localStorage.setItem(`fido_cart_time_${getUserId()}`,");
    
    // 2. In fetchCart
    content = content.replace(/localStorage\.getItem\(\s*\x0cido_cart_time_.*?\);/g, "localStorage.getItem(`fido_cart_time_${getUserId()}`);");

    fs.writeFileSync(file, content, 'utf8');
    console.log(`Fixed ${file}`);
});
