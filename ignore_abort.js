const fs = require('fs');

const files = ['index.html', 'shop.html', 'pents.html', 'product-view.html'];

files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');

    // Replace the generic catch block with one that ignores AbortError
    const targetCatch = /} catch \(err\) {\n(\s*)if \(statusEl\) statusEl\.classList\.add\('hidden'\);\n\s*console\.error\("Failed to load data", err\);/g;
    
    const replacement = `} catch (err) {\n$1if (statusEl) statusEl.classList.add('hidden');\n$1if (err.name === 'AbortError') return console.warn('Fetch aborted (likely due to page navigation).');\n$1console.error("Failed to load data", err);`;
    
    content = content.replace(targetCatch, replacement);
    
    // Also fix fetchCart and other fetches just in case
    const targetCartCatch = /} catch \(err\) {\n\s*console\.error\("Failed to load cart", err\);/g;
    const replacementCart = `} catch (err) {\n                if (err.name === 'AbortError') return;\n                console.error("Failed to load cart", err);`;
    
    content = content.replace(targetCartCatch, replacementCart);

    fs.writeFileSync(file, content);
    console.log(`Updated error handling in ${file}`);
});
