const fs = require('fs');
const viewPath = 'c:/Users/lokes/Documents/Fido/frontend/product-view.html';
let content = fs.readFileSync(viewPath, 'utf8');

// 1. Lazy Loading
content = content.replace('class="w-full h-full object-cover"', 'loading="lazy" class="w-full h-full object-cover"');

// 2. Caching Logic
const newFetchLatestData = `        async function fetchLatestData() {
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
        }`;

content = content.replace(/async function fetchLatestData\(\) \{[\s\S]*?\}/, newFetchLatestData);

fs.writeFileSync(viewPath, content);
console.log('Optimized product-view.html');
