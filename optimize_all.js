const fs = require('fs');

function processHtmlFile(filename) {
    if (!fs.existsSync(filename)) return;
    let content = fs.readFileSync(filename, 'utf8');
    
    // 1. Add Preload Links
    if (!content.includes('as="style"')) {
        content = content.replace(
            '<link href="css/tailwind.css" rel="stylesheet">',
            '<link rel="preload" href="css/tailwind.css" as="style">\n    <link rel="preload" href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;700;900&display=swap" as="style">\n    <link href="css/tailwind.css" rel="stylesheet">'
        );
    }

    // 2. Add getOptimizedImage to product-view.html if not present
    if (filename === 'product-view.html' && !content.includes('function getOptimizedImage')) {
        const helper = `\n    function getOptimizedImage(url, width=800) {
        if (!url) return '';
        if (url.includes('cloudinary.com') && !url.includes('upload/f_auto,q_auto')) {
            return url.replace('/upload/', \`/upload/f_auto,q_auto,w_\${width}/\`);
        }
        return url;
    }\n`;
        content = content.replace('function applySettings(s) {', helper + '\n    function applySettings(s) {');
        
        // Use in initSwiper
        content = content.replace(
            '<img src="${img}" loading="lazy"',
            '<img src="${getOptimizedImage(img)}" loading="lazy"'
        );
        // Use in applySettings
        content = content.replace(
            "url(' + s.heroBanner + ')",
            "url(' + getOptimizedImage(s.heroBanner, 1600) + ')"
        );
    }

    // 3. Update applySettings in index.html to optimize heroBanner
    if (filename === 'index.html') {
        content = content.replace(
            "url(' + s.heroBanner + ')",
            "url(' + getOptimizedImage(s.heroBanner, 1600) + ')"
        );
    }

    fs.writeFileSync(filename, content);
    console.log(`Optimized ${filename}`);
}

['index.html', 'shop.html', 'pents.html', 'product-view.html', 'checkout.html'].forEach(processHtmlFile);
