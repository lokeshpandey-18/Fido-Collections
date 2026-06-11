const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

const supabaseUrl = "https://tljzamfrachwtjafkimi.supabase.co";
const supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsanphbWZyYWNod3RqYWZraW1pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc4MDU2OTYsImV4cCI6MjA5MzM4MTY5Nn0.jOO43D_jwGbQI9ZOFIdotB49J_EAYv42RbBAMSIcXwY";

const supabase = createClient(supabaseUrl, supabaseKey);
const backupPath = path.join(__dirname, 'supabase_backup.json');

async function run() {
    try {
        console.log("1. Fetching live state from Supabase...");
        const { data, error } = await supabase
            .from('global_state')
            .select('data')
            .eq('id', 'main')
            .single();

        if (error) {
            console.error("Failed to fetch from Supabase:", error);
            return;
        }

        const state = data.data;
        const initialSize = JSON.stringify(state).length;
        console.log(`Original size in Supabase: ${(initialSize / 1024 / 1024).toFixed(2)} MB`);

        // 2. Save backup
        fs.writeFileSync(backupPath, JSON.stringify(state, null, 2));
        console.log(`Backup saved to ${backupPath}`);

        // 3. Optimize state
        // 3.1. Delete guest carts
        let guestCount = 0;
        if (state.carts) {
            Object.keys(state.carts).forEach(key => {
                if (key.startsWith('guest_')) {
                    delete state.carts[key];
                    guestCount++;
                }
            });
        }
        console.log(`Deleted ${guestCount} guest carts.`);

        // 3.2. Clear base64 images from carts
        let cartItemCount = 0;
        if (state.carts) {
            Object.keys(state.carts).forEach(key => {
                state.carts[key].forEach(item => {
                    if (item.image && item.image.startsWith('data:image')) {
                        item.image = '';
                        cartItemCount++;
                    }
                });
            });
        }
        console.log(`Cleared images from ${cartItemCount} cart items.`);

        // 3.3. Clear base64 images from orders
        let orderItemCount = 0;
        if (state.orders) {
            state.orders.forEach(order => {
                if (order.items) {
                    order.items.forEach(item => {
                        if (item.image && item.image.startsWith('data:image')) {
                            item.image = '';
                            orderItemCount++;
                        }
                    });
                }
            });
        }
        console.log(`Cleared images from ${orderItemCount} order items.`);

        const finalSize = JSON.stringify(state).length;
        console.log(`Optimized size: ${(finalSize / 1024 / 1024).toFixed(2)} MB`);

        // 4. Write back to Supabase
        console.log("2. Uploading optimized state to Supabase...");
        const { error: uploadError } = await supabase
            .from('global_state')
            .upsert({ id: 'main', data: state });

        if (uploadError) {
            console.error("Upload failed:", uploadError);
        } else {
            console.log("Optimization successfully applied and uploaded to Supabase!");
        }

    } catch (e) {
        console.error("Fatal error:", e);
    }
}

run();
