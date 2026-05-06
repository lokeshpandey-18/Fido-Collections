const express = require('express'); // Updated: 2026-05-05 13:03
const cors = require('cors');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const app = express();

// Increase payload size limit to handle large base64 images
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

const DEFAULT_DATA = {
    products: [],
    orders: [],
    pincodes: {},
    settings: {},
    carts: {}
};

let serverCache = null;
let lastCacheUpdate = 0;
const CACHE_DURATION = 60000; // 60 seconds

async function readData() {
    // Check if cache is valid
    if (serverCache && (Date.now() - lastCacheUpdate < CACHE_DURATION)) {
        return serverCache;
    }

    const { data, error } = await supabase
        .from('global_state')
        .select('data')
        .eq('id', 'main')
        .single();
    
    if (error || !data) {
        if (error && error.code === 'PGRST116') {
            await writeData(DEFAULT_DATA);
            serverCache = DEFAULT_DATA;
            lastCacheUpdate = Date.now();
            return DEFAULT_DATA;
        }
        console.error("Error reading from Supabase:", error);
        return serverCache || DEFAULT_DATA;
    }

    serverCache = data.data || DEFAULT_DATA;
    lastCacheUpdate = Date.now();
    return serverCache;
}

async function writeData(jsonData) {
    // Update cache immediately for responsiveness
    serverCache = jsonData;
    lastCacheUpdate = Date.now();

    const { error } = await supabase
        .from('global_state')
        .upsert({ id: 'main', data: jsonData });
    
    if (error) {
        console.error("Error writing to Supabase:", error);
    }
}

app.get('/.well-known/appspecific/com.chrome.devtools.json', (req, res) => {
    res.status(200).json({});
});

// Serve Frontend Static Files
app.use(express.static(path.join(__dirname, '../frontend')));


// =========================
// GET ALL DATA (For initial load)
// =========================
app.get('/api/data', async (req, res) => {
    res.json(await readData());
});

// =========================
// MIGRATION ENDPOINT (Temporary)
// =========================
app.get('/api/migrate', async (req, res) => {
    try {
        if (!fs.existsSync(DB_FILE)) {
            return res.status(404).json({ message: "No local data.json found" });
        }
        const localData = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
        
        if (isSupabaseMode) {
            await writeData(localData);
            return res.json({ message: "Migration successful!", count: localData.products?.length });
        } else {
            return res.status(400).json({ message: "Supabase not configured, migration skipped." });
        }
    } catch (err) {
        console.error("Migration error:", err);
        res.status(500).json({ error: err.message });
    }
});

// =========================
// PRODUCTS ENDPOINTS
// =========================
app.get('/api/products', async (req, res) => {
    const data = await readData();
    res.json(data.products.reverse());
});

app.get('/api/products/:id', async (req, res) => {
    const data = await readData();
    const product = data.products.find(p => p.id == req.params.id);
    if (product) {
        res.json(product);
    } else {
        res.status(404).json({ message: "Product not found" });
    }
});

app.post('/api/products', async (req, res) => {
    const data = await readData();
    const newProduct = {
        id: Date.now(),
        ...req.body
    };
    data.products.push(newProduct);
    await writeData(data);
    res.status(201).json({ message: "Product added successfully", data: [newProduct] });
});

app.delete('/api/products/:id', async (req, res) => {
    const data = await readData();
    data.products = data.products.filter(p => p.id != req.params.id);
    await writeData(data);
    res.json({ message: "Product deleted successfully" });
});

app.put('/api/products/:id', async (req, res) => {
    const data = await readData();
    const index = data.products.findIndex(p => p.id == req.params.id);
    if (index > -1) {
        data.products[index] = { ...data.products[index], ...req.body };
        await writeData(data);
        res.json({ message: "Product updated successfully", data: [data.products[index]] });
    } else {
        res.status(404).json({ message: "Product not found" });
    }
});

// =========================
// ORDERS ENDPOINTS
// =========================
app.get('/api/orders/user/:userEmail', async (req, res) => {
    const data = await readData();
    const myOrders = data.orders.filter(o => o.userEmail === req.params.userEmail);
    res.json(myOrders);
});

app.post('/api/orders', async (req, res) => {
    const data = await readData();
    const newOrder = {
        orderId: `ORD-${Math.floor(100000 + Math.random() * 900000)}`,
        date: new Date().toLocaleDateString(),
        ...req.body
    };
    data.orders.push(newOrder);
    
    // Decrease product quantities and remove selected colors
    if (newOrder.items) {
        newOrder.items.forEach(item => {
            const pIndex = data.products.findIndex(p => p.id == item.id);
            if (pIndex > -1) {
                const product = data.products[pIndex];
                // Remove specific color if it exists
                if (item.color && product.colors) {
                    product.colors = product.colors.filter(c => {
                        const cName = typeof c === 'object' ? c.name : c;
                        return cName !== item.color;
                    });
                }
                // Decrease total quantity
                product.qty = Math.max(0, product.qty - (item.qty || 1));
            }
        });
    }

    await writeData(data);
    res.status(201).json({ message: "Order placed successfully", orderId: newOrder.orderId });
});

app.put('/api/orders/:id', async (req, res) => {
    const data = await readData();
    const index = data.orders.findIndex(o => o.orderId == req.params.id);
    if (index > -1) {
        const oldOrder = data.orders[index];
        const newStatus = req.body.status;
        
        // Handle cancellation: restore stock only if it's changing TO Cancelled from something else
        if (newStatus === 'Cancelled' && oldOrder.status !== 'Cancelled') {
            if (oldOrder.items) {
                oldOrder.items.forEach(item => {
                    const pIndex = data.products.findIndex(p => p.id == item.id);
                    if (pIndex > -1) {
                        data.products[pIndex].qty += (item.qty || 1);
                    }
                });
            }
        }
        
        // Handle re-activation: if changing FROM Cancelled back to something else, reduce stock again
        if (oldOrder.status === 'Cancelled' && newStatus !== 'Cancelled' && newStatus) {
            if (oldOrder.items) {
                oldOrder.items.forEach(item => {
                    const pIndex = data.products.findIndex(p => p.id == item.id);
                    if (pIndex > -1) {
                        data.products[pIndex].qty = Math.max(0, data.products[pIndex].qty - (item.qty || 1));
                    }
                });
            }
        }

        data.orders[index] = { ...oldOrder, ...req.body };
        await writeData(data);
        res.json({ message: "Order updated successfully" });
    } else {
        res.status(404).json({ message: "Order not found" });
    }
});

// =========================
// PINCODES ENDPOINTS
// =========================
app.get('/api/pincodes/:pin', async (req, res) => {
    const data = await readData();
    const pinInfo = data.pincodes[req.params.pin];
    if (pinInfo) {
        res.json(pinInfo);
    } else {
        res.status(404).json({ message: "Pincode not found" });
    }
});

app.post('/api/pincodes', async (req, res) => {
    const data = await readData();
    data.pincodes = { ...data.pincodes, ...req.body };
    await writeData(data);
    res.json({ message: "Pincode updated successfully" });
});

app.delete('/api/pincodes/:pin', async (req, res) => {
    const data = await readData();
    delete data.pincodes[req.params.pin];
    await writeData(data);
    res.json({ message: "Pincode deleted successfully" });
});

// =========================
// SETTINGS ENDPOINTS
// =========================
app.get('/api/settings', async (req, res) => {
    const data = await readData();
    res.json(data.settings || {});
});

app.post('/api/settings', async (req, res) => {
    const data = await readData();
    data.settings = { ...data.settings, ...req.body };
    await writeData(data);
    res.json({ message: "Settings updated successfully" });
});

// =========================
// CARTS ENDPOINTS
// =========================
app.get('/api/carts/:userId', async (req, res) => {
    const data = await readData();
    if (!data.carts) data.carts = {};
    res.json(data.carts[req.params.userId] || []);
});

app.post('/api/carts/:userId', async (req, res) => {
    const data = await readData();
    if (!data.carts) data.carts = {};
    data.carts[req.params.userId] = req.body || [];
    await writeData(data);
    res.json({ message: "Cart updated", cart: data.carts[req.params.userId] });
});

// =========================
// AUTH ENDPOINTS (UPDATE START)
// =========================
let otpStorage = {};

app.post('/api/auth/send-otp', async (req, res) => {
    let { email } = req.body;
    if (email) email = email.trim().toLowerCase();
    const emailPattern = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    
    if (!email || !emailPattern.test(email)) {
        return res.status(400).json({ success: false, message: 'Invalid email format' });
    }

    const otp = Math.floor(100000 + Math.random() * 900000);
    otpStorage[email] = { otp, expires: Date.now() + 300000 };

    try {
        const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'api-key': process.env.BREVO_API_KEY,
                'content-type': 'application/json'
            },
            body: JSON.stringify({
                sender: { name: "FIDO Collections", email: "fidocollections@gmail.com" },
                to: [{ email: email }],
                subject: `${otp} is your FIDO Code`,
                htmlContent: `<div style="text-align:center;font-family:sans-serif;"><h2>FIDO COLLECTIONS</h2><p>Your OTP is:</p><h1 style="letter-spacing:10px;">${otp}</h1></div>`
            })
        });

        const data = await brevoRes.json();
        
        if (brevoRes.ok) {
            console.log("Brevo API successfully sent email to:", email, "| MessageId:", data.messageId);
            res.json({ success: true, message: 'OTP Sent' });
        } else {
            console.error("Brevo API Error:", data);
            throw new Error(data.message || 'Brevo API rejected the request');
        }
    } catch (err) {
        console.error("Error sending OTP via Brevo to:", email, err.message);
        console.log("\n=========================================");
        console.log(`[DEVELOPMENT MODE] Email failed.`);
        console.log(`YOUR OTP FOR ${email} IS: ${otp}`);
        console.log("=========================================\n");
        res.json({ success: true, message: `Mail Error: ${err.message}` });
    }
});

app.post('/api/auth/verify-otp', (req, res) => {
    let { email, otp } = req.body;
    if (email) email = email.trim().toLowerCase();
    const record = otpStorage[email];

    if (record && record.otp == otp && Date.now() < record.expires) {
        delete otpStorage[email];
        res.json({ success: true, message: 'Login Success' });
    } else {
        res.status(400).json({ success: false, message: 'Invalid or Expired OTP' });
    }
});

app.post('/api/auth/admin-login', (req, res) => {
    const { email, password } = req.body;
    
    // Check against secure environment variables (trimming to avoid space issues)
    const adminEmail = process.env.ADMIN_EMAIL ? process.env.ADMIN_EMAIL.trim().toLowerCase() : '';
    const adminPass = process.env.ADMIN_PASS ? process.env.ADMIN_PASS.trim() : '';

    const inputEmail = email ? email.trim().toLowerCase() : '';
    const inputPass = password ? password.trim() : '';

    if (inputEmail === adminEmail && inputPass === adminPass) {
        res.json({ success: true, role: 'admin' });
    } else {
        res.status(401).json({ success: false, message: "Invalid Admin Credentials" });
    }
});
// =========================
// AUTH ENDPOINTS (UPDATE END)
// =========================

// Final Fallback for SPA routing: serve index.html for all other non-API routes
app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ message: "API route not found" });
    }
    res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
});