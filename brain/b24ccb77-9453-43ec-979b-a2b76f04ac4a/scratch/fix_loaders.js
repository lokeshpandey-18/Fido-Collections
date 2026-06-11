const fs = require('fs');

function processIndex() {
    let html = fs.readFileSync('index.html', 'utf8');
    
    // Add isFetchingProducts
    if (!html.includes('let isFetchingProducts = true;')) {
        html = html.replace('let cart = [];', 'let cart = [];\n        let isFetchingProducts = true;');
    }
    
    // Update renderProducts
    html = html.replace(
        'if (displayProducts.length === 0) {\n                grid.innerHTML = `<p class="col-span-full text-center text-gray-400 py-20 uppercase tracking-widest text-xs italic">Loading Collection...</p>`;\n                return;\n            }',
        'if (displayProducts.length === 0) {\n                if (isFetchingProducts) return;\n                grid.innerHTML = `<p class="col-span-full text-center text-gray-400 py-20 uppercase tracking-widest text-xs italic">No Products Found</p>`;\n                return;\n            }'
    );
    
    // Update init (success and error paths)
    if (!html.includes('isFetchingProducts = false;')) {
        html = html.replace(
            /if \(data.settings && data.settings.heroBanner\) \{[\s\S]*?renderProducts\(\);\n            \} catch \(err\) \{ if \(err.name === 'AbortError'\) return;\n                if \(statusEl\) statusEl.classList.add\('hidden'\);\n                console.error\("Failed to load data", err\);\n                if \(!globalProducts.length\) \{/,
            `if (data.settings && data.settings.heroBanner) {
                    document.body.style.backgroundImage = \`linear-gradient(rgba(255, 255, 255, 0.75), rgba(255, 255, 255, 0.75)), url(\${data.settings.heroBanner})\`;
                }
                isFetchingProducts = false;
                renderProducts();
            } catch (err) { if (err.name === 'AbortError') return;
                if (statusEl) statusEl.classList.add('hidden');
                console.error("Failed to load data", err);
                isFetchingProducts = false;
                if (!globalProducts.length) {`
        );
    }
    
    fs.writeFileSync('index.html', html);
    console.log('index.html updated');
}

function processShop() {
    let html = fs.readFileSync('shop.html', 'utf8');
    
    // Add isFetchingProducts
    if (!html.includes('let isFetchingProducts = true;')) {
        html = html.replace('let cart = [];', 'let cart = [];\n        let isFetchingProducts = true;');
    }
    
    // Update renderShop
    html = html.replace(
        /if \(filtered.length === 0\) \{\n                const msg = globalProducts.length === 0 \? 'No Products Found' : 'No Products Match Filters';\n                grid.innerHTML = `<p class="col-span-full text-center text-gray-400 py-20 uppercase tracking-widest text-xs italic">\$\{msg\}<\/p>`;\n                document.getElementById\('product-count'\).innerText = '0 Products';\n                return;\n            \}/,
        `if (filtered.length === 0) {
                if (isFetchingProducts && globalProducts.length === 0) return;
                const msg = globalProducts.length === 0 ? 'No Products Found' : 'No Products Match Filters';
                grid.innerHTML = \`<p class="col-span-full text-center text-gray-400 py-20 uppercase tracking-widest text-xs italic">\${msg}</p>\`;
                document.getElementById('product-count').innerText = '0 Products';
                return;
            }`
    );
    
    // Update init
    if (!html.includes('isFetchingProducts = false;')) {
        html = html.replace(
            /applySettings\(globalSettings\);\n                renderShop\(\);\n            \} catch \(err\) \{ if \(err.name === 'AbortError'\) return;\n                if \(statusEl\) statusEl.classList.add\('hidden'\);\n                console.error\("Fetch error", err\);\n                if \(!globalProducts.length\) \{/,
            `applySettings(globalSettings);
                isFetchingProducts = false;
                renderShop();
            } catch (err) { if (err.name === 'AbortError') return;
                if (statusEl) statusEl.classList.add('hidden');
                console.error("Fetch error", err);
                isFetchingProducts = false;
                if (!globalProducts.length) {`
        );
    }
    
    fs.writeFileSync('shop.html', html);
    console.log('shop.html updated');
}

function processPents() {
    let html = fs.readFileSync('pents.html', 'utf8');
    
    // Add isFetchingProducts
    if (!html.includes('let isFetchingProducts = true;')) {
        html = html.replace('let cart = [];', 'let cart = [];\n        let isFetchingProducts = true;');
    }
    
    // Update renderShop
    html = html.replace(
        /if \(filtered.length === 0\) \{\n                grid.innerHTML = `\n                    <div class="flex flex-col items-center justify-center py-20 text-center w-full col-span-full">\n                        <h1 class="text-4xl md:text-7xl font-black uppercase tracking-tighter text-\[#ff4d4d\] blink mb-4">Opening soon!<\/h1>\n                        <p class="text-\[10px\] md:text-xs tracking-\[0.4em\] uppercase text-gray-500 font-bold">New collection of premium pents is arriving soon<\/p>\n                    <\/div>`;\n                document.getElementById\('product-count'\).innerText = '0 Products';\n                return;\n            \}/,
        `if (filtered.length === 0) {
                if (isFetchingProducts && globalProducts.length === 0) return;
                grid.innerHTML = \`
                    <div class="flex flex-col items-center justify-center py-20 text-center w-full col-span-full">
                        <h1 class="text-4xl md:text-7xl font-black uppercase tracking-tighter text-[#ff4d4d] blink mb-4">Opening soon!</h1>
                        <p class="text-[10px] md:text-xs tracking-[0.4em] uppercase text-gray-500 font-bold">New collection of premium pents is arriving soon</p>
                    </div>\`;
                document.getElementById('product-count').innerText = '0 Products';
                return;
            }`
    );
    
    // Update init
    if (!html.includes('isFetchingProducts = false;')) {
        html = html.replace(
            /applySettings\(globalSettings\);\n                renderShop\(\);\n            \} catch \(err\) \{ if \(err.name === 'AbortError'\) return; console.error\(err\); \}/,
            `applySettings(globalSettings);
                isFetchingProducts = false;
                renderShop();
            } catch (err) { if (err.name === 'AbortError') return; console.error(err); isFetchingProducts = false; renderShop(); }`
        );
    }
    
    fs.writeFileSync('pents.html', html);
    console.log('pents.html updated');
}

processIndex();
processShop();
processPents();
