const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer'); // Naya added
const dns = require('dns');
require('dotenv').config();

// Force IPv4 to fix Render ENETUNREACH error for Nodemailer
dns.setDefaultResultOrder('ipv4first');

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

async function readData() {
    const { data, error } = await supabase
        .from('global_state')
        .select('data')
        .eq('id', 'main')
        .single();
    
    if (error || !data) {
        if (error && error.code === 'PGRST116') {
            // Row not found, create it
            await writeData(DEFAULT_DATA);
            return DEFAULT_DATA;
        }
        console.error("Error reading from Supabase:", error);
        return DEFAULT_DATA; // Fallback to avoid crashes
    }
    return data.data || DEFAULT_DATA;
}

async function writeData(jsonData) {
    const { error } = await supabase
        .from('global_state')
        .upsert({ id: 'main', data: jsonData });
    
    if (error) {
        console.error("Error writing to Supabase:", error);
    }
}

// HOME ROUTE
app.get('/', (req, res) => {
    res.send("Fido Server is Live! 🚀 (Supabase Mode)");
});

app.get('/.well-known/appspecific/com.chrome.devtools.json', (req, res) => {
    res.status(200).json({});
});

// =========================
// GET ALL DATA (For initial load)
// =========================
app.get('/api/data', async (req, res) => {
    res.json(await readData());
});

// =========================
// PRODUCTS ENDPOINTS
// =========================
app.get('/api/products', async (req, res) => {
    const data = await readData();
    res.json(data.products.reverse());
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
    
    // Decrease product quantities
    if (newOrder.items) {
        newOrder.items.forEach(item => {
            const pIndex = data.products.findIndex(p => p.id == item.id);
            if (pIndex > -1) {
                data.products[pIndex].qty = Math.max(0, data.products[pIndex].qty - (item.qty || 1));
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
        data.orders[index] = { ...data.orders[index], ...req.body };
        
        // Handle cancellation: restore stock
        if (req.body.status === 'Cancelled') {
            data.orders[index].items.forEach(item => {
                const pIndex = data.products.findIndex(p => p.id == item.id);
                if (pIndex > -1) {
                    data.products[pIndex].qty += (item.qty || 1);
                }
            });
        }
        
        await writeData(data);
        res.json({ message: "Order updated successfully" });
    } else {
        res.status(404).json({ message: "Order not found" });
    }
});

// =========================
// PINCODES ENDPOINTS
// =========================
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

const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    },
    connectionTimeout: 10000, // 10 seconds to fail fast
    greetingTimeout: 10000,
    socketTimeout: 10000
});

app.post('/api/auth/send-otp', async (req, res) => {
    const { email } = req.body;
    const emailPattern = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    
    if (!email || !emailPattern.test(email)) {
        return res.status(400).json({ success: false, message: 'Invalid email format' });
    }

    const otp = Math.floor(100000 + Math.random() * 900000);
    otpStorage[email] = { otp, expires: Date.now() + 300000 };

    const mailOptions = {
        from: `"FIDO Collections" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: `${otp} is your FIDO Code`,
        html: `<div style="text-align:center;font-family:sans-serif;"><h2>FIDO COLLECTIONS</h2><p>Your OTP is:</p><h1 style="letter-spacing:10px;">${otp}</h1></div>`
    };

    try {
        const info = await transporter.sendMail(mailOptions);
        console.log("Email successfully sent to:", email, "| Response:", info.response);
        res.json({ success: true, message: 'OTP Sent' });
    } catch (err) {
        console.error("Nodemailer Error sending to:", email, err.message);
        console.log("\n=========================================");
        console.log(`[DEVELOPMENT MODE] Email failed.`);
        console.log(`YOUR OTP FOR ${email} IS: ${otp}`);
        console.log("=========================================\n");
        // Fallback: send the exact error to the client so we can see why Render is failing
        res.json({ success: true, message: `Mail Error: ${err.message}` });
    }
});

app.post('/api/auth/verify-otp', (req, res) => {
    const { email, otp } = req.body;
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

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
});