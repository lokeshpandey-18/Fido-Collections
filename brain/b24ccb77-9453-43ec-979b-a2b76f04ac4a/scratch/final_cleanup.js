const fs = require('fs');

// orders.html
const ordersPath = 'c:/Users/lokes/Documents/Fido/frontend/orders.html';
let ordersContent = fs.readFileSync(ordersPath, 'utf8');
ordersContent = ordersContent.replace(
    '<div>\n            <a href="index.html" class="btn btn-dark btn-sm rounded-pill px-3">HOME</a>\n            <a href="shop.html" class="btn btn-dark btn-sm rounded-pill px-3">SHOP</a>\n        </div>',
    '<div>\n            <a href="index.html" class="btn btn-dark btn-sm rounded-pill px-3">HOME</a>\n            <a href="shop.html" class="btn btn-dark btn-sm rounded-pill px-3">SHOP</a>\n            <button onclick="localStorage.clear(); window.location.href=\'index.html\';" class="btn btn-outline-danger btn-sm rounded-pill px-3 ms-2">SIGN OUT</button>\n        </div>'
);
fs.writeFileSync(ordersPath, ordersContent);
console.log('Fixed orders.html');

// checkout.html
const checkoutPath = 'c:/Users/lokes/Documents/Fido/frontend/checkout.html';
let checkoutContent = fs.readFileSync(checkoutPath, 'utf8');
checkoutContent = checkoutContent.replace("localStorage.removeItem('walusha_cart');", "// Cart cleared on server");
fs.writeFileSync(checkoutPath, checkoutContent);
console.log('Fixed checkout.html');
