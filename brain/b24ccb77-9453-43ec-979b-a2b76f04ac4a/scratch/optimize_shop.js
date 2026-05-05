const fs = require('fs');
const shopPath = 'c:/Users/lokes/Documents/Fido/frontend/shop.html';
let content = fs.readFileSync(shopPath, 'utf8');

// 1. Add Search Bar HTML
const searchHTML = \`
            <div class="mb-6 relative">
                <input type="text" id="search-input" oninput="renderShop()" placeholder="Search products..." class="w-full bg-white/50 border border-white/40 p-4 rounded-xl outline-none focus:border-black transition-all text-sm font-bold uppercase tracking-wider placeholder:text-gray-400">
                <i class="fas fa-search absolute right-5 top-1/2 -translate-y-1/2 text-gray-400"></i>
            </div>\`;

content = content.replace('<h1 class="text-3xl md:text-5xl font-black tracking-tighter uppercase text-center mb-8">Short Kurtis</h1>', '<h1 class="text-3xl md:text-5xl font-black tracking-tighter uppercase text-center mb-8">Short Kurtis</h1>' + searchHTML);

// 2. Add Search Logic to renderShop
content = content.replace('const priceSort = document.getElementById(\'price-sort\').value;', 'const priceSort = document.getElementById(\'price-sort\').value;\n            const searchQuery = document.getElementById(\'search-input\').value.toLowerCase();');
content = content.replace('let filtered = [...globalProducts];', 'let filtered = globalProducts.filter(p => p.name.toLowerCase().includes(searchQuery));');

// 3. Lazy Loading and Image formatting
content = content.replace('class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110', 'loading="lazy" class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110');

// 4. Caching Logic for shop.html
const newWindowOnload = \`        window.onload = async () => {
            updateAuthUI();
            
            // Instant Load from Cache
            const cachedData = localStorage.getItem('fido_data_cache');
            if (cachedData) {
                try {
                    const data = JSON.parse(cachedData);
                    globalProducts = data.products || [];
                    globalSettings = data.settings || {};
                    if (globalSettings.heroBanner) {
                        document.body.style.backgroundImage = \\\`linear-gradient(rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.7)), url(\\\${globalSettings.heroBanner})\\\`;
                    }
                    if (globalSettings.logo) {
                        const logoImg = document.getElementById('main-logo-img');
                        if(logoImg) {
                            logoImg.src = globalSettings.logo;
                            logoImg.classList.remove('hidden');
                        }
                    }
                    renderShop();
                } catch(e) { console.error("Cache parse error", e); }
            }

            await fetchCart();
            try {
                const res = await fetch(\\\`\\\${API_URL}/data\\\`);
                const data = await res.json();
                
                // Update Cache
                localStorage.setItem('fido_data_cache', JSON.stringify(data));
                
                globalProducts = data.products || [];
                globalSettings = data.settings || {};

                let updated = false;
                cart = cart.filter(item => {
                    const realProduct = globalProducts.find(p => p.id == item.id);
                    if (!realProduct || realProduct.qty <= 0) { updated = true; return false; }
                    if (item.price !== realProduct.price) { item.price = realProduct.price; updated = true; }
                    if (item.qty > realProduct.qty) { item.qty = realProduct.qty; updated = true; }
                    return true;
                });
                if (updated) {
                    await saveCart();
                    updateUI();
                }

                if (globalSettings.heroBanner) {
                    document.body.style.backgroundImage = \\\`linear-gradient(rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.7)), url(\\\${globalSettings.heroBanner})\\\`;
                }
                
                if (globalSettings.logo) {
                    const logoImg = document.getElementById('main-logo-img');
                    if(logoImg) {
                        logoImg.src = globalSettings.logo;
                        logoImg.classList.remove('hidden');
                    }
                }
                
                renderShop();
            } catch (err) {
                console.error("Failed to load data", err);
                if (!globalProducts.length) {
                    document.getElementById('shop-grid').innerHTML = \\\`<p class="col-span-full text-center text-red-500 py-20 uppercase tracking-widest text-xs font-bold">Failed to connect to backend server.</p>\\\`;
                }
            }
        };\`;

content = content.replace(/window\.onload = async \(\) => \{[\s\S]*?\};/, newWindowOnload);

fs.writeFileSync(shopPath, content);
console.log('Optimized shop.html and added search');
