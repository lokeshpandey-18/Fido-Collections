const fs = require('fs');
const files = ['index.html', 'shop.html', 'pents.html', 'product-view.html', 'checkout.html', 'contact.html', 'admin.html', 'login.html', 'orders.html'];

files.forEach(f => {
    if (!fs.existsSync(f)) return;
    let c = fs.readFileSync(f, 'utf8');
    c = c.replace(/<link rel="apple-touch-icon" href="assets\/app_icon\.png">/g, '<link rel="icon" type="image/x-icon" href="assets/app_icon.png">\n    <link rel="apple-touch-icon" href="assets/app_icon.png">');
    c = c.replace(/setTimeout\(\(\) => controller\.abort\(\), 15000\)/g, 'setTimeout(() => controller.abort(), 25000)');
    fs.writeFileSync(f, c);
    console.log('Updated ' + f);
});
