const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'backend', 'data.json');

try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const initialSize = fs.statSync(filePath).size;

    console.log(`Initial size: ${(initialSize / 1024 / 1024).toFixed(2)} MB`);

    if (data.carts) {
        const guestCarts = Object.keys(data.carts).filter(key => key.startsWith('guest_'));
        console.log(`Found ${guestCarts.length} guest carts.`);
        
        // Remove guest carts older than 24 hours (based on timestamp in key guest_1234567890)
        const now = Date.now();
        const oneDay = 24 * 60 * 60 * 1000;
        
        let removedCount = 0;
        guestCarts.forEach(key => {
            const timestamp = parseInt(key.split('_')[1]);
            if (now - timestamp > oneDay) {
                delete data.carts[key];
                removedCount++;
            }
        });
        
        console.log(`Removed ${removedCount} old guest carts.`);
    }

    fs.writeFileSync(filePath, JSON.stringify(data));
    const finalSize = fs.statSync(filePath).size;
    console.log(`Final size: ${(finalSize / 1024 / 1024).toFixed(2)} MB`);
    console.log(`Saved ${((initialSize - finalSize) / 1024 / 1024).toFixed(2)} MB`);

} catch (err) {
    console.error("Cleanup failed:", err);
}
