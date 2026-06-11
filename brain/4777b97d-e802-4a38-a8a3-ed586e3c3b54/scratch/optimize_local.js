const fs = require('fs');
const path = require('path');

const filePath = 'c:/Users/lokes/Documents/Fido/backend/data.json';

try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    console.log("Original Size:", (fs.statSync(filePath).size / 1024 / 1024).toFixed(2), "MB");

    // 1. Delete all guest carts
    if (data.carts) {
        let guestCount = 0;
        Object.keys(data.carts).forEach(key => {
            if (key.startsWith('guest_')) {
                delete data.carts[key];
                guestCount++;
            }
        });
        console.log(`Deleted ${guestCount} guest carts.`);
    }

    // 2. Remove base64 images from remaining carts
    if (data.carts) {
        Object.keys(data.carts).forEach(key => {
            data.carts[key].forEach(item => {
                if (item.image && item.image.startsWith('data:image')) {
                    item.image = ''; // Clear base64 image
                }
            });
        });
    }

    // 3. Remove base64 images from orders
    if (data.orders) {
        let orderItemCount = 0;
        data.orders.forEach(order => {
            if (order.items) {
                order.items.forEach(item => {
                    if (item.image && item.image.startsWith('data:image')) {
                        item.image = ''; // Clear base64 image
                        orderItemCount++;
                    }
                });
            }
        });
        console.log(`Cleared images in ${orderItemCount} order items.`);
    }

    // Write optimized data back to a temp file first
    const tempPath = 'c:/Users/lokes/Documents/Fido/backend/data_optimized.json';
    fs.writeFileSync(tempPath, JSON.stringify(data));
    console.log("Optimized Size:", (fs.statSync(tempPath).size / 1024 / 1024).toFixed(2), "MB");

} catch (err) {
    console.error("Optimization failed:", err);
}
