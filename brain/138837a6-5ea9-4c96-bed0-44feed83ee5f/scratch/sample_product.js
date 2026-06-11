const fs = require('fs');
const data = JSON.parse(fs.readFileSync('c:/Users/lokes/Documents/Fido/backend/data.json', 'utf8'));
if (data.products && data.products.length > 0) {
    const p = data.products[0];
    console.log('Product Keys:', Object.keys(p));
    const categories = new Set(data.products.map(x => x.category));
    console.log('Categories:', Array.from(categories));
    console.log('Total Products:', data.products.length);
} else {
    console.log("No products found");
}
