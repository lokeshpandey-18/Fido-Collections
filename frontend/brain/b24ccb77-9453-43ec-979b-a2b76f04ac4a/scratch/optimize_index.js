const fs = require('fs');
const indexPath = 'c:/Users/lokes/Documents/Fido/frontend/index.html';
let content = fs.readFileSync(indexPath, 'utf8');

// 1. Lazy Loading
content = content.replace('class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110', 'loading="lazy" class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110');

// 2. Caching Logic
const newWindowOnload = `        window.onload = async () => {
            updateAuthUI();
            
            // Instant Load from Cache
            const cachedData = localStorage.getItem('fido_data_cache');
            if (cachedData) {
                try {
                    const data = JSON.parse(cachedData);
                    globalProducts = data.products || [];
                    if (data.settings) {
                        if (data.settings.logo) {
                            const logoImg = document.getElementById('main-logo-img');
                            if(logoImg) {
                                logoImg.src = data.settings.logo;
                                logoImg.classList.remove('hidden');
                            }
                        }
                        if (data.settings.heroBanner) {
                            document.body.style.backgroundImage = \`linear-gradient(rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.7)), url(\${data.settings.heroBanner})\`;
                        }
                    }
                    renderProducts();
                } catch(e) { console.error("Cache parse error", e); }
            }

            await fetchCart();
            
            try {
                const res = await fetch(\`\${API_URL}/data\`);
                const data = await res.json();
                
                // Update Cache
                localStorage.setItem('fido_data_cache', JSON.stringify(data));
                
                globalProducts = data.products || [];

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

                if (data.settings.logo) {
                    const logoImg = document.getElementById('main-logo-img');
                    if(logoImg) {
                        logoImg.src = data.settings.logo;
                        logoImg.classList.remove('hidden');
                    }
                }

                if (data.settings.heroBanner) {
                    document.body.style.backgroundImage = \`linear-gradient(rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.7)), url(\${data.settings.heroBanner})\`;
                }
                renderProducts();
            } catch (err) {
                console.error("Failed to load data", err);
                if (!globalProducts.length) {
                    document.getElementById('product-grid').innerHTML = \`<p class="col-span-full text-center text-red-500 py-20 uppercase tracking-widest text-xs font-bold">Failed to connect to backend server.</p>\`;
                }
            }
        };`;

content = content.replace(/window\.onload = async \(\) => \{[\s\S]*?\};/, newWindowOnload);

fs.writeFileSync(indexPath, content);
console.log('Optimized index.html');
