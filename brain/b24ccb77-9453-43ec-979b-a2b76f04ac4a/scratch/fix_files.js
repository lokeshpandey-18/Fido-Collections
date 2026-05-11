const fs = require('fs');
const path = require('path');

const checkoutPath = 'c:/Users/lokes/Documents/Fido/frontend/checkout.html';
let checkout = fs.readFileSync(checkoutPath, 'utf8');

// Fix placeOrder function in checkout.html
checkout = checkout.replace(
    /currentOrderData = \{ name, pincode, phone, address, total: subtotal \+ deliveryCost \};/g,
    `// Prevent multiple clicks
            const btn = document.getElementById('place-order-btn');
            if (btn) {
                btn.disabled = true;
                btn.innerText = "Processing Order...";
            }
            currentOrderData = { name, pincode, phone, address, total: subtotal + deliveryCost };`
);

fs.writeFileSync(checkoutPath, checkout);

const shopPath = 'c:/Users/lokes/Documents/Fido/frontend/shop.html';
let shop = fs.readFileSync(shopPath, 'utf8');

// Fix user profile icon in shop.html
shop = shop.replace(
    /<button class="text-xl flex items-center focus:outline-none border-0 bg-transparent cursor-pointer">👤<\/button>/g,
    '<button onclick="toggleUserMenu()" class="text-xl flex items-center focus:outline-none border-0 bg-transparent cursor-pointer">👤</button>'
);

shop = shop.replace(
    /<div class="absolute right-0 mt-2 w-48 bg-white\/90 backdrop-blur-xl border border-gray-100 shadow-xl rounded-md opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 z-\[120\]">/g,
    '<div id="user-dropdown" class="absolute right-0 mt-2 w-48 bg-white/90 backdrop-blur-xl border border-gray-100 shadow-xl rounded-md opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 z-[120]">'
);

// Add toggleUserMenu function to shop.html
if (!shop.includes('function toggleUserMenu()')) {
    shop = shop.replace(
        'window.onload = async () => {',
        `function toggleUserMenu() {
            const dropdown = document.getElementById('user-dropdown');
            dropdown.classList.toggle('opacity-0');
            dropdown.classList.toggle('invisible');
            dropdown.classList.toggle('opacity-100');
            dropdown.classList.toggle('visible');
        }

        // Close dropdown when clicking outside
        window.addEventListener('click', (e) => {
            const dropdown = document.getElementById('user-dropdown');
            const button = dropdown.previousElementSibling;
            if (dropdown && button && !dropdown.contains(e.target) && !button.contains(e.target)) {
                dropdown.classList.add('opacity-0', 'invisible');
                dropdown.classList.remove('opacity-100', 'visible');
            }
        });

        window.onload = async () => {`
    );
}

fs.writeFileSync(shopPath, shop);
console.log("Fixed checkout.html and shop.html successfully!");
