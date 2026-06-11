const fs = require('fs');

function patch(filename) {
    let content = fs.readFileSync(filename, 'utf-8');
    
    if (!content.includes('let isFetchingProducts = true;')) {
        content = content.replace('let cart = [];', 'let cart = [];\n        let isFetchingProducts = true;');
    }
    
    // Patch renderShop
    if (!content.includes('if (isFetchingProducts && globalProducts.length === 0) return;')) {
        content = content.replace(
            'if (filtered.length === 0) {',
            'if (filtered.length === 0) {\n                if (isFetchingProducts && globalProducts.length === 0) return;'
        );
    }
    
    // Patch init success
    if (content.includes('applySettings(globalSettings);\n                renderShop();')) {
        content = content.replace(
            'applySettings(globalSettings);\n                renderShop();',
            'applySettings(globalSettings);\n                isFetchingProducts = false;\n                renderShop();'
        );
    } else if (content.includes('applySettings(globalSettings);\n                    renderShop();')) { // Maybe indention differs
        content = content.replace(
            'applySettings(globalSettings);\n                    renderShop();',
            'applySettings(globalSettings);\n                    isFetchingProducts = false;\n                    renderShop();'
        );
    }
    
    // Patch init error shop.html
    if (content.includes('console.error("Fetch error", err);\n                if (!globalProducts.length) {')) {
        content = content.replace(
            'console.error("Fetch error", err);\n                if (!globalProducts.length) {',
            'console.error("Fetch error", err);\n                isFetchingProducts = false;\n                if (!globalProducts.length) {'
        );
    }

    // Patch init error pents.html
    if (content.includes("} catch (err) { if (err.name === 'AbortError') return; console.error(err); }")) {
        content = content.replace(
            "} catch (err) { if (err.name === 'AbortError') return; console.error(err); }",
            "} catch (err) { if (err.name === 'AbortError') return; console.error(err); isFetchingProducts = false; renderShop(); }"
        );
    }

    fs.writeFileSync(filename, content);
    console.log(filename, 'patched');
}

patch('shop.html');
patch('pents.html');
