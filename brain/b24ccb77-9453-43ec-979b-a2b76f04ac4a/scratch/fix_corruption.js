const fs = require('fs');

// 1. Fix shop.html
const shopPath = 'c:/Users/lokes/Documents/Fido/frontend/shop.html';
let shopContent = fs.readFileSync(shopPath, 'utf8');

// Find the start of the script section to replace it entirely
const shopScriptStart = shopContent.indexOf('<script>');
const shopScriptEnd = shopContent.lastIndexOf('</script>') + 9;

const cleanShopScript = `<script>
        const API_URL = 'https://fido-collections.onrender.com/api';
        let globalProducts = [];
        let globalSettings = {};
        let cart = [];

        function getUserId() {
            let id = localStorage.getItem('currentUserEmail');
            if (!id) {
                id = localStorage.getItem('guestId');
                if (!id) {
                    id = 'guest_' + Date.now();
                    localStorage.setItem('guestId', id);
                }
            }
            return id;
        }

        async function fetchCart() {
            try {
                const res = await fetch(\`\${API_URL}/carts/\${getUserId()}\`);
                cart = await res.json() || [];
            } catch (err) {
                console.error("Failed to load cart", err);
            }
            updateUI();
        }

        async function saveCart() {
            try {
                await fetch(\`\${API_URL}/carts/\${getUserId()}\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(cart)
                });
            } catch (err) {
                console.error("Failed to save cart", err);
            }
        }

        function renderShop() {
            const stockFilter = document.getElementById('stock-filter').value;
            const priceSort = document.getElementById('price-sort').value;
            const searchInput = document.getElementById('search-input');
            const searchQuery = searchInput ? searchInput.value.toLowerCase() : '';
            const grid = document.getElementById('shop-grid');

            let filtered = globalProducts.filter(p => p.name.toLowerCase().includes(searchQuery));

            if (stockFilter === 'in-stock') filtered = filtered.filter(p => p.qty > 0);
            if (stockFilter === 'out-of-stock') filtered = filtered.filter(p => p.qty <= 0);

            if (priceSort === 'low-high') filtered.sort((a, b) => a.price - b.price);
            if (priceSort === 'high-low') filtered.sort((a, b) => b.price - a.price);

            if(filtered.length === 0) {
                grid.innerHTML = \`<p class="col-span-full text-center text-gray-400 py-20 uppercase tracking-widest text-xs italic">No items found.</p>\`;
                return;
            }

            grid.innerHTML = filtered.map(p => {
                const isSoldOut = p.qty <= 0;
                const isLowStock = p.qty > 0 && p.qty <= 2;

                return \`
                <div class="group bg-white/40 backdrop-blur-sm border border-white/20 p-3 hover:shadow-2xl transition-all duration-300 relative rounded-lg">
                    <a href="product-view.html?id=\${p.id}" class="block relative overflow-hidden aspect-[3/4] bg-gray-100 mb-4 no-underline rounded-md">
                        \${isSoldOut ? \`<div class="stock-tag tag-sold">SOLD OUT</div>\` : (isLowStock ? \`<div class="stock-tag tag-low">ONLY \${p.qty} LEFT!</div>\` : '')}
                        <img src="\${p.image}" loading="lazy" class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 \${isSoldOut ? 'opacity-40 grayscale' : ''}">
                    </a>
                    <div class="text-center px-2">
                        <h3 class="text-[11px] font-black uppercase truncate tracking-widest text-black">\${p.name}</h3>
                        <p class="text-sm font-black mt-1 text-black">Rs.\${p.price} <span class="text-gray-500 line-through font-normal text-[10px] ml-2">Rs.\${p.oldPrice || (p.price + 500)}</span></p>
                    </div>
                    <button onclick="addToCart(\${p.id})" \${isSoldOut ? 'disabled' : ''} 
                        class="mt-4 w-full border border-black py-2 text-[10px] font-black uppercase transition duration-300 relative z-10 \${isSoldOut ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed' : 'hover:bg-black hover:text-white cursor-pointer'}">
                        \${isSoldOut ? 'OUT OF STOCK' : 'Add To Cart'}
                    </button>
                </div>\`;
            }).join('');
        }

        async function addToCart(id) {
            const product = globalProducts.find(p => p.id == id);
            if (!product || product.qty <= 0) return;
            
            const existingIndex = cart.findIndex(item => item.id == id && item.size === "Free Size");
            if (existingIndex > -1) {
                if(cart[existingIndex].qty < product.qty) {
                    cart[existingIndex].qty += 1;
                } else {
                    showToast("Max stock reached");
                    return;
                }
            } else {
                cart.push({ id: product.id, name: product.name, price: product.price, image: product.image, size: "Free Size", qty: 1 });
            }
            updateUI();
            toggleCart();
            await saveCart();
        }

        function updateUI() {
            const count = cart.reduce((s, i) => s + i.qty, 0);
            document.getElementById('cart-count').innerText = count;
            const container = document.getElementById('cart-items');
            container.innerHTML = cart.length === 0 ? 
                \`<p class="text-center text-gray-400 text-[10px] py-10 uppercase tracking-widest font-bold">Cart is empty</p>\` :
                cart.map((item, idx) => \`
                    <div class="flex justify-between items-center text-[10px] border-b border-gray-100 pb-4">
                        <div class="flex items-center gap-3">
                            <img src="\${item.image}" class="w-10 h-12 object-cover rounded">
                            <div><p class="font-black uppercase tracking-widest text-black">\${item.name}</p><p class="text-gray-500 font-bold">Rs.\${item.price} x \${item.qty}</p></div>
                        </div>
                        <button onclick="removeFromCart(\${idx})" class="text-red-500 font-black uppercase text-[9px] bg-transparent border-0 cursor-pointer">Remove</button>
                    </div>\`).join('');
            
            const total = cart.reduce((s, i) => s + (i.price * i.qty), 0);
            document.getElementById('cart-total').innerText = 'Rs. ' + total;
        }

        async function removeFromCart(idx) {
            cart.splice(idx, 1);
            await saveCart();
            updateUI();
        }

        function toggleCart() { 
            document.getElementById('cart-sidebar').classList.toggle('translate-x-full'); 
            document.getElementById('cart-overlay').classList.toggle('hidden'); 
        }

        function handleCheckout() {
            if (!localStorage.getItem('isLoggedIn')) { window.location.href = 'login.html'; return; }
            if (cart.length === 0) return;
            window.location.href = 'checkout.html';
        }

        function updateAuthUI() {
            const userOptions = document.getElementById('user-options');
            const userEmail = localStorage.getItem('currentUserEmail');
            if (localStorage.getItem('isLoggedIn') === 'true') {
                userOptions.innerHTML = \`
                    <div class="px-4 py-2 border-b border-gray-50 mb-1">
                        <p class="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-0">Logged in as</p>
                        <p class="text-[10px] font-bold text-black truncate lowercase">\${userEmail || 'User'}</p>
                    </div>
                    <a href="orders.html" class="block px-4 py-3 text-[11px] font-bold uppercase text-gray-700 hover:bg-gray-50 no-underline">📦 My Orders</a>
                    <button onclick="handleSignOut()" class="w-full text-left block px-4 py-3 text-[11px] font-bold uppercase text-red-600 hover:bg-red-50 border-t border-gray-50 cursor-pointer bg-transparent">Sign Out</button>\`;
            } else {
                userOptions.innerHTML = \`<a href="login.html" class="block px-4 py-3 text-[11px] font-bold uppercase text-gray-700 hover:bg-gray-50 no-underline">🔑 Sign In</a>\`;
            }
        }

        function handleSignOut() { localStorage.clear(); window.location.reload(); }

        function toggleUserMenu() {
            const dropdown = document.getElementById('user-dropdown');
            dropdown.classList.toggle('opacity-0');
            dropdown.classList.toggle('invisible');
            dropdown.classList.toggle('opacity-100');
            dropdown.classList.toggle('visible');
        }

        // Close dropdown when clicking outside
        window.addEventListener('click', (e) => {
            const dropdown = document.getElementById('user-dropdown');
            const button = dropdown ? dropdown.previousElementSibling : null;
            if (dropdown && button && !dropdown.contains(e.target) && !button.contains(e.target)) {
                dropdown.classList.add('opacity-0', 'invisible');
                dropdown.classList.remove('opacity-100', 'visible');
            }
        });

        window.onload = async () => {
            updateAuthUI();
            const cachedData = localStorage.getItem('fido_data_cache');
            if (cachedData) {
                try {
                    const data = JSON.parse(cachedData);
                    globalProducts = data.products || [];
                    globalSettings = data.settings || {};
                    if (globalSettings.heroBanner) { document.body.style.backgroundImage = 'linear-gradient(rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.7)), url(' + globalSettings.heroBanner + ')'; }
                    if (globalSettings.logo) { const logoImg = document.getElementById('main-logo-img'); if(logoImg) { logoImg.src = globalSettings.logo; logoImg.classList.remove('hidden'); } }
                    renderShop();
                } catch(e) {}
            }
            await fetchCart();
            try {
                const res = await fetch(API_URL + '/data');
                const data = await res.json();
                localStorage.setItem('fido_data_cache', JSON.stringify(data));
                globalProducts = data.products || [];
                globalSettings = data.settings || {};
                
                // Sync Cart quantities with stock
                let updated = false;
                cart = cart.filter(item => {
                    const realProduct = globalProducts.find(p => p.id == item.id);
                    if (!realProduct || realProduct.qty <= 0) { updated = true; return false; }
                    if (item.price !== realProduct.price) { item.price = realProduct.price; updated = true; }
                    if (item.qty > realProduct.qty) { item.qty = realProduct.qty; updated = true; }
                    return true;
                });
                if (updated) { await saveCart(); updateUI(); }
                
                if (globalSettings.heroBanner) { document.body.style.backgroundImage = 'linear-gradient(rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.7)), url(' + globalSettings.heroBanner + ')'; }
                if (globalSettings.logo) { const logoImg = document.getElementById('main-logo-img'); if(logoImg) { logoImg.src = globalSettings.logo; logoImg.classList.remove('hidden'); } }
                renderShop();
            } catch (err) { if (!globalProducts.length) { document.getElementById('shop-grid').innerHTML = '<p class="col-span-full text-center text-red-500 py-20 uppercase tracking-widest text-xs font-bold">Failed to connect to backend server.</p>'; } }
        };
    </script>`;

shopContent = shopContent.substring(0, shopScriptStart) + cleanShopScript + shopContent.substring(shopScriptEnd);
fs.writeFileSync(shopPath, shopContent);
console.log('Fixed and cleaned shop.html');

// 2. Fix product-view.html
const viewPath = 'c:/Users/lokes/Documents/Fido/frontend/product-view.html';
let viewContent = fs.readFileSync(viewPath, 'utf8');

const viewScriptStart = viewContent.indexOf('<script>');
const viewScriptEnd = viewContent.lastIndexOf('</script>') + 9;

const cleanViewScript = \`<script src="https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js"></script>
    <script>
        const API_URL = 'https://fido-collections.onrender.com/api';
        let currentProduct = null;
        let cart = [];
        let currentQty = 1;

        function getUserId() {
            let id = localStorage.getItem('currentUserEmail');
            if (!id) {
                id = localStorage.getItem('guestId');
                if (!id) {
                    id = 'guest_' + Date.now();
                    localStorage.setItem('guestId', id);
                }
            }
            return id;
        }

        async function fetchCart() {
            try {
                const res = await fetch(\\\`\\\${API_URL}/carts/\\\${getUserId()}\\\`);
                cart = await res.json() || [];
            } catch (err) {
                console.error("Failed to load cart", err);
            }
            updateUI();
        }

        async function saveCart() {
            try {
                await fetch(\\\`\\\${API_URL}/carts/\\\${getUserId()}\\\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(cart)
                });
            } catch (err) {
                console.error("Failed to save cart", err);
            }
        }

        async function fetchLatestData() {
            // Instant Load from Cache
            const cachedData = localStorage.getItem('fido_data_cache');
            if (cachedData) {
                try {
                    const data = JSON.parse(cachedData);
                    const products = data.products || [];
                    const urlParams = new URLSearchParams(window.location.search);
                    const productId = urlParams.get('id');
                    if (productId) { currentProduct = products.find(p => p.id == productId); }
                    else { currentProduct = products[products.length - 1]; }
                    
                    if (currentProduct) {
                        loadProductDetails();
                        if (data.settings) {
                            if (data.settings.heroBanner) { document.body.style.backgroundImage = 'linear-gradient(rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.7)), url(' + data.settings.heroBanner + ')'; }
                            if (data.settings.logo) { const logoImg = document.getElementById('main-logo-img'); if(logoImg) { logoImg.src = data.settings.logo; logoImg.classList.remove('hidden'); } }
                        }
                    }
                } catch(e) {}
            }

            try {
                const res = await fetch(API_URL + '/data');
                const data = await res.json();
                localStorage.setItem('fido_data_cache', JSON.stringify(data));
                const products = data.products || [];
                const urlParams = new URLSearchParams(window.location.search);
                const productId = urlParams.get('id');

                if (productId) { currentProduct = products.find(p => p.id == productId); }
                else { currentProduct = products[products.length - 1]; }

                let updated = false;
                cart = cart.filter(item => {
                    const realProduct = products.find(p => p.id == item.id);
                    if (!realProduct || realProduct.qty <= 0) { updated = true; return false; }
                    if (item.price !== realProduct.price) { item.price = realProduct.price; updated = true; }
                    if (item.qty > realProduct.qty) { item.qty = realProduct.qty; updated = true; }
                    return true;
                });
                if (updated) { await saveCart(); updateUI(); }
                
                if (currentProduct) {
                    loadProductDetails();
                    if (data.settings && data.settings.heroBanner) { document.body.style.backgroundImage = 'linear-gradient(rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.7)), url(' + data.settings.heroBanner + ')'; }
                    if (data.settings && data.settings.logo) { const logoImg = document.getElementById('main-logo-img'); if(logoImg) { logoImg.src = data.settings.logo; logoImg.classList.remove('hidden'); } }
                }
            } catch (err) { console.error("Fetch error:", err); }
        }

        function loadProductDetails() {
            const p = currentProduct;
            if(!p) return;
            document.getElementById('p-name').innerText = p.name;
            document.getElementById('p-price').innerText = \`Rs. \${p.price}\`;
            document.getElementById('p-old-price').innerText = \`Rs. \${p.oldPrice || (p.price + 500)}\`;
            document.getElementById('p-desc').innerText = p.description || "Premium cotton short kurti.";

            const tagContainer = document.getElementById('stock-tag-container');
            const addBtn = document.getElementById('add-to-cart-btn');

            tagContainer.innerHTML = '';
            addBtn.disabled = false;
            addBtn.innerText = "Add to Cart";
            addBtn.className = "w-full bg-black text-white py-5 font-bold uppercase tracking-[0.3em] text-[11px] hover:bg-neutral-800 transition-all shadow-xl rounded-full border-0 cursor-pointer";

            if (p.qty <= 0) {
                tagContainer.innerHTML = \`<div class="stock-tag tag-sold">SOLD OUT</div>\`;
                addBtn.innerText = "OUT OF STOCK";
                addBtn.disabled = true;
                addBtn.className = "w-full bg-gray-300 text-gray-500 py-5 font-bold uppercase tracking-[0.3em] text-[11px] rounded-full cursor-not-allowed border-0";
            } else if (p.qty <= 2) {
                tagContainer.innerHTML = \`<div class="stock-tag tag-low">ONLY \${p.qty} LEFT!</div>\`;
            }

            const wrapper = document.getElementById('image-wrapper');
            let imgHTML = \`<div class="swiper-slide aspect-[3/4]"><img src="\${p.image}" loading="lazy" class="w-full h-full object-cover"></div>\`;
            if(p.imageSide) imgHTML += \`<div class="swiper-slide aspect-[3/4]"><img src="\${p.imageSide}" class="w-full h-full object-cover"></div>\`;
            wrapper.innerHTML = imgHTML;

            new Swiper(".mySwiper", {
                loop: true,
                pagination: { el: ".swiper-pagination", clickable: true },
                navigation: { nextEl: ".swiper-button-next", prevEl: ".swiper-button-prev" },
            });
        }

        function changeQty(val) {
            if(!currentProduct) return;
            let newQty = currentQty + val;
            if (newQty < 1) return;
            if (newQty > currentProduct.qty) {
                showToast(\`Only \${currentProduct.qty} items available in stock.\`);
                return;
            }
            currentQty = newQty;
            document.getElementById('qty-value').innerText = currentQty;
        }

        document.getElementById('add-to-cart-btn').addEventListener('click', async () => {
            if(!currentProduct || currentProduct.qty <= 0) return;
            
            const existingIndex = cart.findIndex(item => item.id === currentProduct.id && item.size === "Free Size");
            if(existingIndex > -1) {
                const totalInCart = cart[existingIndex].qty + currentQty;
                if(totalInCart > currentProduct.qty) {
                    showToast(\`Cannot add more. Max stock is \${currentProduct.qty}\`);
                    return;
                }
                cart[existingIndex].qty = totalInCart;
            } else {
                cart.push({ id: currentProduct.id, name: currentProduct.name, price: currentProduct.price, image: currentProduct.image, size: "Free Size", qty: currentQty });
            }
            updateUI(); 
            toggleCart();
            saveCart().catch(err => console.error("Failed to sync cart", err));
        });

        function updateUI() {
            const count = cart.reduce((s, i) => s + i.qty, 0);
            document.getElementById('cart-count').innerText = count;
            const container = document.getElementById('cart-items');
            
            container.innerHTML = cart.length === 0 ? 
                \`<p class="text-center text-gray-400 text-[10px] py-10 uppercase tracking-widest font-bold">Cart is empty</p>\` :
                cart.map((item, idx) => \`
                    <div class="flex justify-between items-center text-[10px] border-b border-gray-100 pb-4">
                        <div class="flex items-center gap-3">
                            <img src="\${item.image}" class="w-10 h-12 object-cover rounded">
                            <div><p class="font-black uppercase tracking-widest text-black">\${item.name}</p><p class="text-gray-500 font-bold">Rs.\${item.price} x \${item.qty}</p></div>
                        </div>
                        <button onclick="removeFromCart(\${idx})" class="text-red-500 font-black uppercase text-[9px] bg-transparent border-0 cursor-pointer">Remove</button>
                    </div>\`).join('');
            
            const total = cart.reduce((s, i) => s + (i.price * i.qty), 0);
            document.getElementById('cart-total').innerText = 'Rs. ' + total;
        }

        function toggleCart() {
            document.getElementById('cart-sidebar').classList.toggle('translate-x-full');
            document.getElementById('cart-overlay').classList.toggle('hidden');
        }

        async function removeFromCart(idx) {
            cart.splice(idx, 1);
            await saveCart();
            updateUI();
        }

        function handleCheckout() {
            if (!localStorage.getItem('isLoggedIn')) { window.location.href = 'login.html'; return; }
            if (cart.length === 0) return;
            window.location.href = 'checkout.html';
        }

        function updateAuthUI() {
            const userOptions = document.getElementById('user-options');
            const userEmail = localStorage.getItem('currentUserEmail');
            if (localStorage.getItem('isLoggedIn') === 'true') {
                userOptions.innerHTML = \`
                    <div class="px-4 py-2 border-b border-gray-50 mb-1">
                        <p class="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-0">Logged in as</p>
                        <p class="text-[10px] font-bold text-black truncate lowercase">\${userEmail || 'User'}</p>
                    </div>
                    <a href="orders.html" class="block px-4 py-3 text-[11px] font-bold uppercase text-gray-700 hover:bg-gray-50 no-underline">📦 My Orders</a>
                    <button onclick="handleSignOut()" class="w-full text-left block px-4 py-3 text-[11px] font-bold uppercase text-red-600 hover:bg-red-50 border-t border-gray-50 bg-transparent cursor-pointer">Sign Out</button>\`;
            } else {
                userOptions.innerHTML = \`<a href="login.html" class="block px-4 py-3 text-[11px] font-bold uppercase text-gray-700 hover:bg-gray-50 no-underline">🔑 Sign In</a>\`;
            }
        }

        function handleSignOut() { localStorage.clear(); window.location.reload(); }

        window.onload = async () => {
            updateAuthUI();
            await fetchCart();
            fetchLatestData();
        };
    </script>\`;

viewContent = viewContent.substring(0, viewScriptStart) + cleanViewScript + viewContent.substring(viewScriptEnd);
fs.writeFileSync(viewPath, viewContent);
console.log('Fixed and cleaned product-view.html');
