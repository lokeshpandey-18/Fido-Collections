const express = require('express'); // Updated: 2026-05-05 13:03
const cors = require('cors');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const startKeepAlive = require('./keep_alive');
const Razorpay = require('razorpay');

const app = express();

// Increase payload size limit to handle large base64 images
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error("CRITICAL: SUPABASE_URL or SUPABASE_KEY missing in .env");
} else {
    console.log("Supabase Configured:", supabaseUrl.substring(0, 15) + "...");
}

const supabase = createClient(supabaseUrl || 'https://placeholder.supabase.co', supabaseKey || 'placeholder');

// Cloudinary JSON DB config
const CLOUDINARY_DB_PUBLIC_ID = 'fido_db/global_state';

// Initialize Razorpay
const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder',
    key_secret: process.env.RAZORPAY_KEY_SECRET || 'placeholder_secret'
});

if (!process.env.RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID.includes('YOUR_KEY_ID')) {
    console.warn("⚠️ WARNING: Razorpay Key ID is missing or using placeholder in .env");
}
if (!process.env.RAZORPAY_KEY_SECRET || process.env.RAZORPAY_KEY_SECRET.includes('YOUR_KEY_SECRET')) {
    console.warn("⚠️ WARNING: Razorpay Key Secret is missing or using placeholder in .env");
}

// Initialize Cloudinary
const cloudinary = require('cloudinary').v2;
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

async function uploadBase64Images(obj, folder) {
    if (!obj) return;
    
    // Products
    if (obj.image && obj.image.startsWith('data:image')) {
        const res = await cloudinary.uploader.upload(obj.image, { folder });
        obj.image = res.secure_url;
    }
    if (obj.colorImages) {
        for (const [colorName, images] of Object.entries(obj.colorImages)) {
            if (images.front && images.front.startsWith('data:image')) {
                const res = await cloudinary.uploader.upload(images.front, { folder });
                images.front = res.secure_url;
            }
            if (images.back && images.back.startsWith('data:image')) {
                const res = await cloudinary.uploader.upload(images.back, { folder });
                images.back = res.secure_url;
            }
        }
    }

    // Settings
    if (obj.logo && obj.logo.startsWith('data:image')) {
        const res = await cloudinary.uploader.upload(obj.logo, { folder });
        obj.logo = res.secure_url;
    }
    if (obj.heroBanner && obj.heroBanner.startsWith('data:image')) {
        const res = await cloudinary.uploader.upload(obj.heroBanner, { folder });
        obj.heroBanner = res.secure_url;
    }
}

const crypto = require('crypto');
const JWT_SECRET = process.env.JWT_SECRET || 'fido_default_jwt_secret_key_12345';
if (!process.env.JWT_SECRET) {
    console.warn("⚠️ SECURITY WARNING: JWT_SECRET is not set in environment variables. Set a strong JWT_SECRET in Vercel!");
}

function hashPassword(password) {
    if (!password) return '';
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    return `${salt}:${hash}`;
}

function verifyPassword(password, storedPassword) {
    if (!storedPassword) return false;
    if (!storedPassword.includes(':')) {
        // Backward compatibility for existing plaintext passwords
        return password === storedPassword;
    }
    const [salt, hash] = storedPassword.split(':');
    const verifyHash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    return hash === verifyHash;
}

function generateToken(email, role = 'customer') {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const expires = Date.now() + 30 * 24 * 60 * 60 * 1000; // 30 days
    const payload = `${cleanEmail}:${role}:${expires}`;
    const signature = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('hex');
    return `${payload}:${signature}`;
}

function verifyToken(token) {
    if (!token) return null;
    const parts = token.split(':');
    if (parts.length !== 4) return null;
    const [email, role, expiresStr, signature] = parts;
    const expires = parseInt(expiresStr);
    if (Date.now() > expires) return null;

    const payload = `${email}:${role}:${expiresStr}`;
    const expectedSignature = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('hex');
    const sigBuf = Buffer.from(signature, 'hex');
    const expBuf = Buffer.from(expectedSignature, 'hex');
    if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
        return { email: String(email || '').trim().toLowerCase(), role };
    }
    return null;
}

function isAdmin(req, res, next) {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
    const decoded = verifyToken(token);
    if (decoded && decoded.role === 'admin') {
        next();
    } else {
        res.status(403).json({ success: false, message: 'Unauthorized: Admin access required' });
    }
}

const DEFAULT_DATA = {
    products: [],
    orders: [],
    pincodes: {},
    settings: {},
    carts: {},
    coupons: [],
    visitors: { total: 0, emails: [] }
};

let serverCache = null;
let lastCacheUpdate = 0;
const CACHE_DURATION = 60000; // 60 seconds

const LOCAL_DB = process.env.VERCEL ? '/tmp/data.json' : path.join(__dirname, 'data.json');

let syncTimeout = null;
const SYNC_DEBOUNCE_TIME = 2000; // 2 seconds

let isRevalidating = false;
let lastWriteTime = 0; // Guard: prevent revalidation from overwriting fresh writes
const WRITE_PROTECT_DURATION = 30000; // 30 seconds

async function revalidateCache() {
    if (isRevalidating) return;
    if (Date.now() - lastWriteTime < WRITE_PROTECT_DURATION) {
        console.log("⏳ Skipping revalidation — recent write detected, protecting cache.");
        lastCacheUpdate = Date.now();
        return;
    }
    isRevalidating = true;
    try {
        // Fetch state JSON from Cloudinary
        const publicId = CLOUDINARY_DB_PUBLIC_ID;
        const url = cloudinary.url(publicId, { resource_type: 'raw', secure: true }) + `?t=${Date.now()}`;
        
        const fetchPromise = fetch(url);
        const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error("Cloudinary Timeout")), 6000)
        );

        const response = await Promise.race([fetchPromise, timeoutPromise]);
        if (!response.ok) {
            throw new Error(`Cloudinary fetch failed: ${response.status}`);
        }
        const remoteData = await response.json();

        serverCache = { ...DEFAULT_DATA, ...remoteData };
        lastCacheUpdate = Date.now();

        // Update local fallback file
        fs.writeFile(LOCAL_DB, JSON.stringify(serverCache), (err) => {
            if (err) console.error("Local Save Error:", err);
        });
        console.log("✅ Cache revalidated from Cloudinary.");
    } catch (err) {
        console.warn("Revalidation failed:", err.message);
        // We MUST NOT set serverCache to DEFAULT_DATA here, otherwise a failed fetch
        // followed by a write (like track-visit) will overwrite the Cloudinary DB with empty data!
    } finally {
        isRevalidating = false;
    }
}

async function readData() {
    const now = Date.now();
    const isExpired = !serverCache || (now - lastCacheUpdate >= CACHE_DURATION);

    // 1. Memory Cache
    if (serverCache) {
        if (isExpired) {
            console.log("🔄 Cache expired. Revalidating from Supabase in background...");
            revalidateCache().catch(err => console.error("Background revalidation error:", err));
        }
        return serverCache;
    }

    // 2. Disk Cache Fallback (Immediate return if exists, then revalidate in background)
    if (fs.existsSync(LOCAL_DB)) {
        try {
            const localData = JSON.parse(fs.readFileSync(LOCAL_DB, 'utf8'));
            serverCache = { ...DEFAULT_DATA, ...localData };
            lastCacheUpdate = now;
            console.log("💾 Loaded database from disk cache. Revalidating from Supabase in background...");
            revalidateCache().catch(err => console.error("Background revalidation error:", err));
            return serverCache;
        } catch (e) {
            console.error("Local Parse Error:", e);
        }
    }

    // 3. Synchronous Fetch (If no memory or disk cache exists at all)
    console.log("🔄 Cache miss. Fetching from Supabase synchronously...");
    await revalidateCache();
    
    if (!serverCache) {
        throw new Error("CRITICAL: Failed to load data from Cloudinary. Refusing to return DEFAULT_DATA to prevent data wiping.");
    }
    return serverCache;
}

async function writeData(jsonData) {
    // 1. Update Memory Cache
    serverCache = jsonData;
    lastCacheUpdate = Date.now();
    lastWriteTime = Date.now();

    // 2. Update Local File (Fast)
    try {
        fs.writeFileSync(LOCAL_DB, JSON.stringify(jsonData));
    } catch (err) {
        console.error("Local Write Error:", err);
    }

    // 3. Upload to Cloudinary as raw JSON
    console.log("🔄 Syncing to Cloudinary...");
    try {
        const jsonString = JSON.stringify(jsonData);
        const uploadResult = await new Promise((resolve, reject) => {
            const uploadStream = cloudinary.uploader.upload_stream(
                {
                    public_id: CLOUDINARY_DB_PUBLIC_ID,
                    resource_type: 'raw',
                    overwrite: true,
                    invalidate: true
                },
                (error, result) => {
                    if (error) reject(error);
                    else resolve(result);
                }
            );
            const { Readable } = require('stream');
            Readable.from(jsonString).pipe(uploadStream);
        });
        console.log("✅ Cloudinary Synced:", uploadResult.secure_url);
    } catch (err) {
        console.error("⚠️ Cloudinary Sync Error:", err.message || err);
    }
}

app.get('/.well-known/appspecific/com.chrome.devtools.json', (req, res) => {
    res.status(200).json({});
});

// Serve Frontend Static Files
app.use(express.static(path.join(__dirname, '..')));


// =========================
// GET ALL DATA (For initial load)
// =========================
app.get('/api/data', isAdmin, async (req, res) => {
    const raw = await readData();
    // Never expose user password hashes in API responses
    const safeUsers = {};
    if (raw.users && typeof raw.users === 'object') {
        for (const [email, u] of Object.entries(raw.users)) {
            const { password, ...rest } = u || {};
            safeUsers[email] = rest;
        }
    }
    res.json({ ...raw, users: safeUsers });
});

app.get('/api/config', (req, res) => {
    res.json({
        googleClientId: process.env.GOOGLE_CLIENT_ID || '855848529235-dummyclientid.apps.googleusercontent.com'
    });
});

// =========================
// MIGRATION ENDPOINT (Temporary)
// =========================
// Removed broken migration endpoint

// =========================
// PRODUCTS ENDPOINTS
// =========================
function applyGlobalDiscount(product, settings) {
    if (!product) return product;
    const pct = Number(settings && settings.globalDiscountPercent ? settings.globalDiscountPercent : 0);
    if (!Number.isFinite(pct) || pct <= 0) return product;
    const d = Math.min(90, pct);
    const basePrice = Number(product.price || 0);
    if (!Number.isFinite(basePrice) || basePrice <= 0) return product;
    return {
        ...product,
        oldPrice: basePrice,
        discountPercent: d,
        price: Math.max(1, Math.round(basePrice * (1 - d / 100)))
    };
}

app.get('/api/products', async (req, res) => {
    const data = await readData();
    const products = (data.products || []).map(p => applyGlobalDiscount(p, data.settings));
    res.set('Cache-Control', 'no-store');
    res.json([...products].reverse());
});

app.get('/api/products/:id', async (req, res) => {
    const data = await readData();
    const product = data.products.find(p => p.id == req.params.id);
    if (product) {
        res.set('Cache-Control', 'no-store');
        res.json(applyGlobalDiscount(product, data.settings));
    } else {
        res.status(404).json({ message: "Product not found" });
    }
});

app.post('/api/products', isAdmin, async (req, res) => {
    try {
        const data = await readData();
        const newProduct = {
            id: Date.now(),
            ...req.body
        };
        await uploadBase64Images(newProduct, 'fido_products');
        data.products.push(newProduct);
        await writeData(data);
        res.status(201).json({ message: "Product added successfully", data: [newProduct] });
    } catch (error) {
        console.error("Product creation error:", error);
        res.status(500).json({ message: "Failed to add product" });
    }
});

app.delete('/api/products/:id', isAdmin, async (req, res) => {
    const data = await readData();
    data.products = data.products.filter(p => p.id != req.params.id);
    await writeData(data);
    res.json({ message: "Product deleted successfully" });
});

app.put('/api/products/:id', isAdmin, async (req, res) => {
    try {
        const data = await readData();
        const index = data.products.findIndex(p => p.id == req.params.id);
        if (index > -1) {
            const updatedProduct = { ...data.products[index], ...req.body };
            await uploadBase64Images(updatedProduct, 'fido_products');
            data.products[index] = updatedProduct;
            await writeData(data);
            res.json({ message: "Product updated successfully", data: [data.products[index]] });
        } else {
            res.status(404).json({ message: "Product not found" });
        }
    } catch (error) {
        console.error("Product update error:", error);
        res.status(500).json({ message: "Failed to update product" });
    }
});

// =========================
// ORDERS ENDPOINTS
// =========================
app.get('/api/orders/user/:userEmail', async (req, res) => {
    let email = req.params.userEmail;
    if (email) email = email.trim().toLowerCase();

    // Verify user authorization
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
    const decoded = verifyToken(token);
    if (!decoded || (decoded.email !== email && decoded.role !== 'admin')) {
        return res.status(403).json({ success: false, message: 'Unauthorized' });
    }

    let data = await readData();
    // Always fetch latest order statuses across Vercel serverless instances
    if (Date.now() - lastWriteTime >= WRITE_PROTECT_DURATION) {
        await revalidateCache();
        data = serverCache || data;
    }
    const myOrders = (data.orders || []).filter(o => o.userEmail && o.userEmail.trim().toLowerCase() === email);
    res.set('Cache-Control', 'no-store');
    res.json(myOrders);
});

app.get('/api/orders/:id', async (req, res) => {
    let data = await readData();
    if (Date.now() - lastWriteTime >= WRITE_PROTECT_DURATION) {
        await revalidateCache();
        data = serverCache || data;
    }
    const order = (data.orders || []).find(o => o.orderId === req.params.id);
    if (!order) {
        return res.status(404).json({ message: "Order not found" });
    }

    // Verify user authorization: user can only see their own order, unless they are admin
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
    const decoded = verifyToken(token);
    const orderUserEmail = order.userEmail ? order.userEmail.trim().toLowerCase() : '';
    if (!decoded || (decoded.email !== orderUserEmail && decoded.role !== 'admin')) {
        return res.status(403).json({ success: false, message: 'Unauthorized' });
    }

    res.set('Cache-Control', 'no-store');
    res.json(order);
});

app.post('/api/orders', async (req, res) => {
    const data = await readData();
    const newOrder = {
        orderId: `ORD-${Math.floor(100000 + Math.random() * 900000)}`,
        date: new Date().toLocaleDateString(),
        createdAt: new Date().toISOString(),
        ...req.body
    };
    data.orders.push(newOrder);

    // Track coupon usage if a valid coupon was applied
    if (newOrder.couponCode) {
        if (!Array.isArray(data.coupons)) data.coupons = [];
        const codeUpper = String(newOrder.couponCode).trim().toUpperCase();
        const coupon = data.coupons.find(c => c.code === codeUpper && c.active !== false);
        if (coupon) {
            coupon.usedCount = (coupon.usedCount || 0) + 1;
        }
    }
    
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

app.put('/api/orders/:id', isAdmin, async (req, res) => {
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
    const pin = req.params.pin;
    const pinInfo = data.pincodes[pin];
    
    // Strict Rule: COD only for 262402
    const isLocal = (pin === "262402");

    if (pinInfo) {
        res.json({
            ...pinInfo,
            codBlocked: !isLocal || pinInfo.codBlocked // Block COD if not local, or if explicitly blocked
        });
    } else {
        // Pan-India Logic: Default charge if not found
        const defaultCharge = data.settings.defaultDeliveryCharge || 99;
        res.json({ 
            charge: defaultCharge, 
            blocked: false, 
            codBlocked: !isLocal, // Block COD if not 262402
            onlineBlocked: false,
            isDefault: true 
        });
    }
});

app.post('/api/pincodes', isAdmin, async (req, res) => {
    const data = await readData();
    data.pincodes = { ...data.pincodes, ...req.body };
    await writeData(data);
    res.json({ message: "Pincode updated successfully" });
});

app.delete('/api/pincodes/:pin', isAdmin, async (req, res) => {
    const data = await readData();
    delete data.pincodes[req.params.pin];
    await writeData(data);
    res.json({ message: "Pincode deleted successfully" });
});

// =========================
// COUPONS ENDPOINTS
// =========================
function calculateCouponDiscount(coupon, subtotalAmount) {
    const sub = Math.max(0, Number(subtotalAmount) || 0);
    const val = Math.max(0, Number(coupon.value) || 0);
    let discount = 0;
    if (coupon.type === 'percent') {
        discount = Math.round((sub * Math.min(val, 100)) / 100);
        const cap = Number(coupon.maxDiscount) || 0;
        if (cap > 0) discount = Math.min(discount, cap);
    } else {
        discount = Math.round(val);
    }
    return Math.min(discount, sub);
}

app.get('/api/coupons', isAdmin, async (req, res) => {
    const data = await readData();
    res.json(Array.isArray(data.coupons) ? data.coupons : []);
});

app.post('/api/coupons', isAdmin, async (req, res) => {
    try {
        const data = await readData();
        if (!Array.isArray(data.coupons)) data.coupons = [];

        const code = String(req.body.code || '').trim().toUpperCase().replace(/\s+/g, '');
        const type = req.body.type === 'flat' ? 'flat' : 'percent';
        const value = Number(req.body.value);
        const minOrder = Math.max(0, Number(req.body.minOrder) || 0);
        const maxDiscount = Math.max(0, Number(req.body.maxDiscount) || 0);
        const active = req.body.active !== false;

        if (!code || code.length < 2) {
            return res.status(400).json({ success: false, message: 'Enter a valid coupon code (min 2 chars).' });
        }
        if (!Number.isFinite(value) || value <= 0) {
            return res.status(400).json({ success: false, message: 'Discount value must be greater than 0.' });
        }
        if (type === 'percent' && value > 100) {
            return res.status(400).json({ success: false, message: 'Percentage discount cannot exceed 100%.' });
        }

        const existingIndex = data.coupons.findIndex(c => c.code === code);
        if (existingIndex > -1) {
            data.coupons[existingIndex] = {
                ...data.coupons[existingIndex],
                type, value, minOrder, maxDiscount, active,
                updatedAt: new Date().toISOString()
            };
        } else {
            data.coupons.unshift({
                code, type, value, minOrder, maxDiscount, active,
                usedCount: 0,
                createdAt: new Date().toISOString()
            });
        }

        await writeData(data);
        res.status(201).json({ success: true, message: 'Coupon saved successfully', coupons: data.coupons });
    } catch (err) {
        console.error('Coupon save error:', err);
        res.status(500).json({ success: false, message: 'Failed to save coupon' });
    }
});

app.put('/api/coupons/:code', isAdmin, async (req, res) => {
    const data = await readData();
    if (!Array.isArray(data.coupons)) data.coupons = [];
    const code = String(req.params.code || '').trim().toUpperCase();
    const idx = data.coupons.findIndex(c => c.code === code);
    if (idx === -1) {
        return res.status(404).json({ success: false, message: 'Coupon not found' });
    }
    data.coupons[idx] = {
        ...data.coupons[idx],
        ...req.body,
        code,
        updatedAt: new Date().toISOString()
    };
    await writeData(data);
    res.json({ success: true, message: 'Coupon updated', coupon: data.coupons[idx] });
});

app.delete('/api/coupons/:code', isAdmin, async (req, res) => {
    const data = await readData();
    if (!Array.isArray(data.coupons)) data.coupons = [];
    const code = String(req.params.code || '').trim().toUpperCase();
    data.coupons = data.coupons.filter(c => c.code !== code);
    await writeData(data);
    res.json({ success: true, message: 'Coupon deleted' });
});

app.post('/api/coupons/validate', async (req, res) => {
    try {
        const code = String((req.body && req.body.code) || '').trim().toUpperCase();
        const subtotal = Number((req.body && req.body.subtotal) || 0);
        if (!code) {
            return res.status(400).json({ success: false, message: 'Please enter a coupon code.' });
        }

        let data = await readData();
        let coupons = Array.isArray(data.coupons) ? data.coupons : [];
        let coupon = coupons.find(c => c.code === code);

        // On Vercel serverless, another instance may have just saved the coupon.
        // If not found in cache, refresh once from Cloudinary before failing.
        if (!coupon && Date.now() - lastWriteTime >= WRITE_PROTECT_DURATION) {
            await revalidateCache();
            data = serverCache || data;
            coupons = Array.isArray(data.coupons) ? data.coupons : [];
            coupon = coupons.find(c => c.code === code);
        }

        if (!coupon) {
            return res.status(404).json({ success: false, message: 'Invalid coupon code.' });
        }
        if (coupon.active === false) {
            return res.status(400).json({ success: false, message: 'This coupon is currently inactive.' });
        }
        const minOrder = Number(coupon.minOrder) || 0;
        if (subtotal < minOrder) {
            return res.status(400).json({
                success: false,
                message: `Minimum order of Rs. ${minOrder} required for this coupon.`
            });
        }

        const discount = calculateCouponDiscount(coupon, subtotal);
        res.json({
            success: true,
            code: coupon.code,
            type: coupon.type,
            value: coupon.value,
            minOrder,
            maxDiscount: Number(coupon.maxDiscount) || 0,
            discount,
            message: coupon.type === 'percent'
                ? `${coupon.value}% off applied! You save Rs. ${discount}`
                : `Rs. ${discount} off applied!`
        });
    } catch (err) {
        console.error('Coupon validate error:', err);
        res.status(500).json({ success: false, message: 'Unable to validate coupon right now.' });
    }
});

// =========================
// SETTINGS ENDPOINTS
// =========================
app.get('/api/settings', async (req, res) => {
    const data = await readData();
    res.set('Cache-Control', 'no-store');
    res.json(data.settings || {});
});

// Visitor Tracking (non-blocking & throttled so page loads stay fast)
let lastVisitorSyncTime = 0;
app.post('/api/track-visit', async (req, res) => {
    try {
        const { email } = req.body || {};
        const data = await readData();
        if (!data.visitors) data.visitors = { total: 0, emails: [] };
        
        data.visitors.total = (data.visitors.total || 0) + 1;
        
        if (email && email.includes('@')) {
            const trimmedEmail = email.trim().toLowerCase();
            const existing = data.visitors.emails.find(v => v.email === trimmedEmail);
            if (existing) {
                existing.lastVisit = new Date().toISOString();
                existing.count = (existing.count || 1) + 1;
            } else {
                data.visitors.emails.unshift({ email: trimmedEmail, lastVisit: new Date().toISOString(), count: 1 });
            }
            if (data.visitors.emails.length > 1000) data.visitors.emails.pop();
        }
        
        // Update memory + local immediately and respond fast
        serverCache = data;
        lastCacheUpdate = Date.now();
        res.json({ success: true });

        // Throttle Cloudinary upload to at most once every 60 seconds in background
        if (Date.now() - lastVisitorSyncTime > 60000) {
            lastVisitorSyncTime = Date.now();
            writeData(data).catch(err => console.error('Visitor sync error:', err.message));
        }
    } catch (err) {
        res.status(500).json({ success: false });
    }
});

app.post('/api/settings', isAdmin, async (req, res) => {
    try {
        const data = await readData();
        const incoming = { ...req.body };
        if (incoming.globalDiscountPercent !== undefined) {
            const pct = Number(incoming.globalDiscountPercent);
            incoming.globalDiscountPercent = Number.isFinite(pct) && pct > 0 ? Math.min(90, Math.round(pct)) : 0;
        }
        const newSettings = { ...data.settings, ...incoming };
        await uploadBase64Images(newSettings, 'fido_settings');
        data.settings = newSettings;
        await writeData(data);
        res.json({ message: "Settings updated successfully", settings: newSettings });
    } catch (error) {
        console.error("Settings update error:", error);
        res.status(500).json({ message: "Failed to update settings" });
    }
});

// =========================
// CARTS ENDPOINTS (Fast & Case-Insensitive)
// =========================
app.get('/api/carts/:userId', async (req, res) => {
    const rawUserId = String(req.params.userId || '').trim();
    const userId = rawUserId.toLowerCase();
    if (!userId.startsWith('guest')) {
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
        const decoded = verifyToken(token);
        if (!decoded || (decoded.email !== userId && decoded.role !== 'admin')) {
            return res.status(403).json({ success: false, message: 'Unauthorized' });
        }
    }
    const data = await readData();
    if (!data.carts) data.carts = {};
    res.json(data.carts[userId] || data.carts[rawUserId] || []);
});

app.post('/api/carts/:userId', async (req, res) => {
    const rawUserId = String(req.params.userId || '').trim();
    const userId = rawUserId.toLowerCase();
    if (!userId.startsWith('guest')) {
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
        const decoded = verifyToken(token);
        if (!decoded || (decoded.email !== userId && decoded.role !== 'admin')) {
            return res.status(403).json({ success: false, message: 'Unauthorized' });
        }
    }
    const data = await readData();
    if (!data.carts) data.carts = {};
    data.carts[userId] = req.body || [];
    serverCache = data;
    lastCacheUpdate = Date.now();
    lastWriteTime = Date.now();
    try { fs.writeFileSync(LOCAL_DB, JSON.stringify(data)); } catch (e) {}

    // Respond immediately so Add-to-Cart / Checkout feels instant
    res.json({ message: "Cart updated", cart: data.carts[userId] });

    // Sync to Cloudinary in background
    writeData(data).catch(err => console.error('Cart sync error:', err.message));
});

// =========================
// AI STYLE RECOMMENDATION ENDPOINT
// =========================
app.post('/api/recommend-style', async (req, res) => {
    try {
        const { image, dominantColor, vibe, category, faceDetected, skinColor } = req.body;
        
        const data = await readData();
        let catalogProducts = data.products || [];
        
        // Kurti-only storefront: exclude any legacy Pent items from recommendations
        catalogProducts = catalogProducts.filter(p => !p.category || p.category !== 'Pent');
        
        if (catalogProducts.length === 0) {
            return res.json({ success: true, aiPowered: false, recommendations: [] });
        }
        
        // Check if Gemini API Key is available
        const geminiApiKey = process.env.GEMINI_API_KEY;
        
        if (geminiApiKey) {
            console.log("Using Gemini API for Visual Matching...");
            // Clean up base64 prefix if present
            let base64Data = image;
            let mimeType = 'image/jpeg';
            
            if (image && image.includes(';base64,')) {
                const parts = image.split(';base64,');
                mimeType = parts[0].split(':')[1];
                base64Data = parts[1];
            }
            
            // Format catalog products for prompt to save tokens and avoid noise
            const catalogSummary = catalogProducts.map(p => ({
                id: p.id,
                name: p.name,
                price: p.price,
                colors: p.colors || (p.color ? [p.color] : []),
                description: (p.description || '').substring(0, 150) + '...'
            }));
            
            const prompt = `You are a style advisor for Fido Collections, a premium fashion ethnic wear brand specializing in Kurtis and ethnic pants.
CRITICAL Face Detection Rule: First, check if there is a human face visible in the uploaded image.
If a human face is NOT detected in the image, you MUST return a JSON object with this exact error message: { "error": "No face found" }

If a human face IS detected:
1. Analyze the skin tone of the person in the image (e.g. Warm, Cool, Neutral, Dusky, Fair, Medium).
2. Recommend up to 3 products ONLY from the catalog below that best complement and suit their skin tone, the selected category specification ("${category || 'all'}"), and the selected vibe style ("${vibe || 'any'}"):
Catalog:
${JSON.stringify(catalogSummary)}

For each recommended product, return:
- Match percentage (integer between 50 and 100, adjusting it higher if the color suits their skin tone perfectly).
- A short explanation of why it suits their skin tone and style (1-2 sentences).
- Styling advice (e.g., what pants, accessories, or footwear to wear it with).

Respond with a JSON array in the following format:
[
  {
    "id": 123456789,
    "matchPercentage": 95,
    "reason": "This mustard kurti beautifully complements your warm skin tone and fits the casual vibe perfectly.",
    "stylingAdvice": "Pair this kurti with white pants and block heels."
  }
]
Do not include any markdown formatting (like \`\`\`json) in your output. Return ONLY the raw JSON array (or the error JSON object if no face is found).`;

            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${geminiApiKey}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    contents: [
                        {
                            parts: [
                                { text: prompt },
                                {
                                    inlineData: {
                                        mimeType: mimeType,
                                        data: base64Data
                                    }
                                }
                            ]
                        }
                    ],
                    generationConfig: {
                        responseMimeType: "application/json"
                    }
                })
            });
            
            const resData = await response.json();
            
            if (response.ok && resData.candidates && resData.candidates[0]?.content?.parts[0]?.text) {
                let text = resData.candidates[0].content.parts[0].text;
                // Parse recommendations
                try {
                    const parsed = JSON.parse(text);
                    if (parsed && typeof parsed === 'object' && parsed.error) {
                        return res.json({
                            success: false,
                            error: parsed.error,
                            aiPowered: true
                        });
                    }
                    
                    const recommendations = Array.isArray(parsed) ? parsed : [];
                    // Match with full product details
                    const fullRecommendations = recommendations.map(rec => {
                        const product = catalogProducts.find(p => p.id == rec.id);
                        if (product) {
                            return {
                                ...product,
                                matchPercentage: rec.matchPercentage,
                                reason: rec.reason,
                                stylingAdvice: rec.stylingAdvice
                            };
                        }
                        return null;
                    }).filter(Boolean);
                    
                    return res.json({
                        success: true,
                        aiPowered: true,
                        recommendations: fullRecommendations
                    });
                } catch (parseErr) {
                    console.error("Gemini Response Parse Error:", parseErr, "Raw Text:", text);
                }
            } else {
                console.error("Gemini API Request Failed:", resData);
            }
        }
        
        // Fallback or Native Matcher (if Gemini is not configured, or if it failed)
        console.log("Using Local Color-Matching Algorithm...");
        
        // If local mode is used and client did not detect a face, fail fast
        if (faceDetected === false) {
            return res.json({
                success: false,
                error: "No face found",
                aiPowered: false
            });
        }
        
        // Helper to convert color to RGB
        const colorToRgb = (color) => {
            if (!color) return null;
            let hex = '#ffffff';
            
            const colorName = typeof color === 'object' ? color.name : color;
            let colorCode = typeof color === 'object' ? color.code : color;
            
            if (colorCode && colorCode.startsWith('#')) {
                hex = colorCode;
            } else if (colorName) {
                const name = colorName.toLowerCase().trim();
                const customColors = {
                    'pista green': '#93c572', 'mustard': '#ffdb58', 'peach': '#ffe5b4', 'cream': '#fffdd0',
                    'navy blue': '#000080', 'maroon': '#800000', 'olive': '#808000', 'teal': '#008080',
                    'rust': '#b7410e', 'wine': '#722f37', 'magenta': '#ff00ff', 'cyan': '#00ffff',
                    'black': '#000000', 'white': '#ffffff', 'red': '#ff0000', 'green': '#008000',
                    'blue': '#0000ff', 'yellow': '#ffff00', 'pink': '#ffc0cb', 'grey': '#808080', 'gray': '#808080'
                };
                hex = customColors[name] || '#ffffff';
            }
            
            try {
                const r = parseInt(hex.slice(1, 3), 16);
                const g = parseInt(hex.slice(3, 5), 16);
                const b = parseInt(hex.slice(5, 7), 16);
                return { r, g, b };
            } catch (e) {
                return { r: 255, g: 255, b: 255 };
            }
        };
        
        // Determine skin tone category from skinColor RGB if available
        let skinToneName = "Neutral";
        let suitableColors = [];
        
        if (skinColor && typeof skinColor === 'object') {
            const { r, g, b } = skinColor;
            const brightness = (r * 299 + g * 587 + b * 114) / 1000;
            
            if (brightness < 120) {
                skinToneName = "Dusky / Deep";
                suitableColors = ['mustard', 'maroon', 'wine', 'navy blue', 'rust', 'pista green', 'peach', 'cream', 'olive'];
            } else if (brightness < 190) {
                skinToneName = "Medium / Olive";
                suitableColors = ['mustard', 'peach', 'pista green', 'olive', 'maroon', 'cream', 'rust', 'teal', 'navy blue'];
            } else {
                skinToneName = "Fair / Light";
                suitableColors = ['navy blue', 'pink', 'mint green', 'teal', 'wine', 'magenta', 'cyan', 'grey', 'maroon', 'black'];
            }
        }
        
        const targetColor = dominantColor || { r: 128, g: 128, b: 128 }; // Default grey
        
        		// Simplified recommendation: prioritize products whose colors match the user's skin tone
		// Filter by selected category if provided
		let filteredProducts = catalogProducts;
		if (category && category !== 'all') {
		    if (category === 'Kurti') {
		        filteredProducts = filteredProducts.filter(p => !p.category || p.category === 'Short Kurtis');
		    } else if (category === 'Pent') {
		        filteredProducts = filteredProducts.filter(p => p.category === 'Pent');
		    }
		}

		// Keep only products that have at least one suitable color for the detected skin tone
		const skinToneProducts = filteredProducts.filter(p => {
		    const productColors = p.colors || (p.color ? [p.color] : []);
		    return productColors.some(c => {
		        const colorName = typeof c === 'object' ? c.name : c;
		        return suitableColors.some(sc => colorName && colorName.toLowerCase().includes(sc));
		    });
		});

		// If none match skin tone, fall back to original filtered list
		const finalList = skinToneProducts.length > 0 ? skinToneProducts : filteredProducts;

		// Take up to 3 recommendations (simple deterministic order)
		const topRecommendations = finalList.slice(0, 3).map(p => ({
		    ...p,
		    matchPercentage: skinToneProducts.includes(p) ? 90 : 70,
		    reason: skinToneProducts.includes(p)
		        ? `The colors of this item complement your ${skinToneName} skin tone.`
		        : `This item matches your selected category.`,
		    stylingAdvice: p.category && p.category.toLowerCase().includes('pent')
		        ? "Pair these trousers with a complementary kurti and neutral accessories."
		        : "Style this kurti with matching bottoms and subtle jewelry."
		}));

		res.json({
		    success: true,
		    aiPowered: false,
		    recommendations: topRecommendations
		});
		return;
        const scoredProducts = catalogProducts.map(p => {
            const productColors = p.colors || (p.color ? [p.color] : []);
            if (productColors.length === 0) {
                return { product: p, distance: 1000, skinScoreBonus: 0 };
            }
            
            // Find minimum distance to any of the product's colors
            let minDistance = Infinity;
            let bestMatchingColorName = '';
            
            productColors.forEach(c => {
                const rgb = colorToRgb(c);
                if (rgb) {
                    const dist = Math.sqrt(
                        Math.pow(rgb.r - targetColor.r, 2) +
                        Math.pow(rgb.g - targetColor.g, 2) +
                        Math.pow(rgb.b - targetColor.b, 2)
                    );
                    if (dist < minDistance) {
                        minDistance = dist;
                        bestMatchingColorName = typeof c === 'object' ? c.name : c;
                    }
                }
            });
            
            // Calculate skin tone suitability bonus
            let skinScoreBonus = 0;
            if (suitableColors.length > 0 && bestMatchingColorName) {
                const colorLower = bestMatchingColorName.toLowerCase();
                const isSuitable = suitableColors.some(sc => colorLower.includes(sc));
                if (isSuitable) {
                    skinScoreBonus = 20;
                }
            }
            
            return { product: p, distance: minDistance, colorName: bestMatchingColorName, skinScoreBonus };
        });
        
        // Sort by distance with skin score bonus priority
        scoredProducts.sort((a, b) => {
            const scoreA = a.distance - a.skinScoreBonus * 5;
            const scoreB = b.distance - b.skinScoreBonus * 5;
            return scoreA - scoreB;
        });
        
        // Take top 3 recommendations
        const recommendations = scoredProducts.slice(0, 3).map((item, index) => {
            const maxDist = 441.67;
            let matchPercentage = Math.round(100 - (item.distance / maxDist) * 100);
            if (item.skinScoreBonus > 0) {
                matchPercentage += 5;
            }
            matchPercentage = Math.max(55, Math.min(98, matchPercentage)); // Clamp values
            
            // Adjust score based on vibe / keywords if applicable
            if (vibe) {
                const vibeLower = vibe.toLowerCase();
                const nameDesc = (item.product.name + ' ' + (item.product.description || '')).toLowerCase();
                if (nameDesc.includes(vibeLower)) {
                    matchPercentage = Math.min(99, matchPercentage + 10);
                }
            }
            
            // Generate friendly advice with skin tone styling connection
            let reason = `This item's color palette harmonizes perfectly with the tone of your uploaded image.`;
            if (item.skinScoreBonus > 0) {
                reason = `Highly recommended because this color beautifully complements your ${skinToneName} skin tone.`;
            } else if (item.colorName) {
                reason = `The ${item.colorName.toLowerCase()} tones in this item match the dominant colors detected in your image.`;
            }
            
            let stylingAdvice = "Pair this kurti with a contrasting lower (like off-white pants) and silver oxidised jewelry for a premium chic style.";
            if (item.product.name.toLowerCase().includes('pent') || item.product.category === 'Pent') {
                stylingAdvice = "Match these trousers with a short kurti or a printed top and flat sandals for a classic styling.";
            } else if (item.product.name.toLowerCase().includes('floral')) {
                stylingAdvice = "Style this floral print with simple white leggings and light earrings to let the prints stand out.";
            }
            
            return {
                ...item.product,
                matchPercentage,
                reason,
                stylingAdvice
            };
        });
        
        res.json({
            success: true,
            aiPowered: false,
            recommendations
        });
        
    } catch (error) {
        console.error("Style Recommendation Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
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

    const brevoApiKey = (process.env.BREVO_API_KEY || '').trim();
    const senderEmail = (process.env.BREVO_SENDER_EMAIL || 'fidocollections@gmail.com').trim();
    const senderName = (process.env.BREVO_SENDER_NAME || 'FIDO Collections').trim();

    if (!brevoApiKey) {
        console.error("BREVO_API_KEY is missing in environment variables.");
        return res.status(500).json({
            success: false,
            message: 'Email service is not configured. Please add a valid BREVO_API_KEY in Vercel Environment Variables.'
        });
    }

    try {
        const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'api-key': brevoApiKey,
                'content-type': 'application/json'
            },
            body: JSON.stringify({
                sender: { name: senderName, email: senderEmail },
                to: [{ email: email }],
                subject: `${otp} is your FIDO Code`,
                htmlContent: `<div style="text-align:center;font-family:sans-serif;"><h2>FIDO COLLECTIONS</h2><p>Your OTP is:</p><h1 style="letter-spacing:10px;">${otp}</h1><p style="color:#666;font-size:12px;">This code expires in 5 minutes.</p></div>`
            })
        });

        const data = await brevoRes.json();
        
        if (brevoRes.ok) {
            console.log("Brevo API successfully sent email to:", email, "| MessageId:", data.messageId);
            res.json({ success: true, message: 'OTP Sent' });
        } else {
            console.error("Brevo API Error:", brevoRes.status, data);
            const errorMsg = data.message || `Brevo API rejected the request (HTTP ${brevoRes.status})`;
            return res.status(502).json({
                success: false,
                message: `Unable to send OTP email: ${errorMsg}`
            });
        }
    } catch (err) {
        console.error("Error sending OTP via Brevo to:", email, err.message);
        return res.status(500).json({
            success: false,
            message: `Failed to send OTP email: ${err.message}`
        });
    }
});

app.post('/api/auth/verify-otp', async (req, res) => {
    let { email, otp } = req.body;
    if (email) email = email.trim().toLowerCase();
    const record = otpStorage[email];

    if (record && record.otp == otp && Date.now() < record.expires) {
        delete otpStorage[email];
        const data = await readData();
        if (!data.users) data.users = {};
        const user = data.users[email] || {};
        const hasPassword = !!user.password;
        // Issue a token so the user gets a session after OTP login
        const token = generateToken(email, user.role || 'customer');
        res.json({ success: true, message: 'OTP Verified', hasPassword, token });
    } else {
        res.status(400).json({ success: false, message: 'Invalid or Expired OTP' });
    }
});

app.get('/api/auth/check-user', async (req, res) => {
    let { email } = req.query;
    if (email) email = email.trim().toLowerCase();
    const data = await readData();
    const user = data.users && data.users[email];
    res.json({ hasPassword: !!(user && user.password) });
});

app.post('/api/auth/set-password', async (req, res) => {
    let { email, password } = req.body;
    if (email) email = email.trim().toLowerCase();
    const data = await readData();
    if (!data.users) data.users = {};
    data.users[email] = { ...data.users[email], password: hashPassword(password) };
    await writeData(data);
    res.json({ success: true, message: 'Password set successfully' });
});

app.get('/api/auth/profile', async (req, res) => {
    let { email } = req.query;
    if (email) email = email.trim().toLowerCase();
    if (!email) return res.status(400).json({ success: false, message: 'Email is required' });
    
    // Verify user authorization
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
    const decoded = verifyToken(token);
    if (!decoded || (decoded.email !== email && decoded.role !== 'admin')) {
        return res.status(403).json({ success: false, message: 'Unauthorized' });
    }

    const data = await readData();
    const user = data.users && data.users[email];
    if (user) {
        const { password, ...profile } = user;
        res.json({ success: true, profile });
    } else {
        res.json({ success: true, profile: {} });
    }
});

app.post('/api/auth/update-profile', async (req, res) => {
    let { email, name, phone, address, pincode, gender, dob, savedAddresses, savedCards } = req.body;
    if (email) email = email.trim().toLowerCase();
    if (!email) return res.status(400).json({ success: false, message: 'Email is required' });

    // Verify user authorization
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
    const decoded = verifyToken(token);
    if (!decoded || (decoded.email !== email && decoded.role !== 'admin')) {
        return res.status(403).json({ success: false, message: 'Unauthorized' });
    }

    const data = await readData();
    if (!data.users) data.users = {};
    const existing = data.users[email] || {};
    data.users[email] = {
        ...existing,
        name: name !== undefined ? name : (existing.name || ''),
        phone: phone !== undefined ? phone : (existing.phone || ''),
        address: address !== undefined ? address : (existing.address || ''),
        pincode: pincode !== undefined ? pincode : (existing.pincode || ''),
        gender: gender !== undefined ? gender : (existing.gender || ''),
        dob: dob !== undefined ? dob : (existing.dob || ''),
        savedAddresses: savedAddresses !== undefined ? savedAddresses : (existing.savedAddresses || []),
        savedCards: savedCards !== undefined ? savedCards : (existing.savedCards || [])
    };
    await writeData(data);
    res.json({ success: true, message: 'Profile updated successfully' });
});

app.post('/api/auth/register', async (req, res) => {
    let { email, password, name } = req.body;
    if (email) email = email.trim().toLowerCase();
    if (!email || !password) return res.status(400).json({ success: false, message: 'Email and password are required' });
    const data = await readData();
    if (!data.users) data.users = {};
    
    // Check if user already exists
    if (data.users[email] && data.users[email].password) {
        return res.status(400).json({ success: false, message: 'User already exists' });
    }
    
    data.users[email] = {
        ...data.users[email],
        password: hashPassword(password),
        name: name || '',
        role: 'customer'
    };
    await writeData(data);
    // Return a token directly so the frontend can log in without a second round-trip
    const token = generateToken(email, 'customer');
    res.json({ success: true, message: 'User registered successfully', token });
});

app.post('/api/auth/login-password', async (req, res) => {
    let { email, password } = req.body || {};
    if (email) email = email.trim().toLowerCase();
    if (!email || !password) {
        return res.status(400).json({ success: false, message: 'Email and password are required' });
    }
    let data = await readData();
    let user = data.users && data.users[email];

    // On Vercel serverless, a password just created on another instance may not be in cache yet.
    // Refresh once from Cloudinary before rejecting login!
    if ((!user || !verifyPassword(password, user.password)) && Date.now() - lastWriteTime >= WRITE_PROTECT_DURATION) {
        await revalidateCache();
        data = serverCache || data;
        user = data.users && data.users[email];
    }

    if (user && verifyPassword(password, user.password)) {
        // Automatically upgrade password to hash if it was plaintext
        if (user.password === password) {
            user.password = hashPassword(password);
            await writeData(data);
        }
        const token = generateToken(email, user.role || 'customer');
        res.json({ success: true, message: 'Login success', token });
    } else {
        res.status(401).json({ success: false, message: 'Invalid email or password' });
    }
});

app.post('/api/auth/google-login', async (req, res) => {
    let { email, name } = req.body;
    if (email) email = email.trim().toLowerCase();
    if (!email) return res.status(400).json({ success: false, message: 'Email is required' });
    const data = await readData();
    if (!data.users) data.users = {};
    if (!data.users[email]) {
        data.users[email] = {
            name: name || '',
            password: '',
            savedAddresses: [],
            savedCards: [],
            role: 'customer'
        };
        await writeData(data);
    }
    const token = generateToken(email, data.users[email].role || 'customer');
    res.json({ success: true, message: 'Google sign-in successful', token });
});

app.post('/api/auth/admin-login', (req, res) => {
    const { email, password } = req.body;
    const adminEmail = process.env.ADMIN_EMAIL ? process.env.ADMIN_EMAIL.trim().toLowerCase() : '';
    const adminPass = process.env.ADMIN_PASS ? process.env.ADMIN_PASS.trim() : '';
    if (email.trim().toLowerCase() === adminEmail && password === adminPass) {
        const token = generateToken(adminEmail, 'admin');
        res.json({ success: true, role: 'admin', token });
    } else {
        res.status(401).json({ success: false, message: "Invalid Admin Credentials" });
    }
});
// =========================
// AUTH ENDPOINTS (UPDATE END)
// =========================

// =========================
// RAZORPAY ENDPOINTS
// =========================

// 1. Create Razorpay Order
app.post('/api/razorpay/create-order', async (req, res) => {
    try {
        const { amount, currency = 'INR', receipt } = req.body;
        
        if (!amount) {
            return res.status(400).json({ success: false, message: "Amount is required" });
        }

        const options = {
            amount: Math.round(amount * 100), // Razorpay expects amount in paise (e.g. 500.00 -> 50000)
            currency,
            receipt: receipt || `receipt_${Date.now()}`,
        };

        const order = await razorpay.orders.create(options);
        res.json({ success: true, order });
    } catch (error) {
        console.error("Razorpay Order Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// 2. Verify Razorpay Payment
app.post('/api/razorpay/verify-payment', async (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
        
        const crypto = require('crypto');
        const hmac = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || 'placeholder_secret');
        
        hmac.update(razorpay_order_id + "|" + razorpay_payment_id);
        const generated_signature = hmac.digest('hex');
        
        if (generated_signature === razorpay_signature) {
            res.json({ success: true, message: "Payment verified successfully" });
        } else {
            res.status(400).json({ success: false, message: "Invalid payment signature" });
        }
    } catch (error) {
        console.error("Razorpay Verification Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Final Fallback for API routing
if (!process.env.VERCEL) {
    app.use(express.static(path.join(__dirname, '..')));
}
app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ message: "API route not found" });
    }
    // Static files are handled by Vercel, so we just 404 here for unknown API calls
    res.status(404).json({ message: "Not Found" });
});

if (require.main === module) {
    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => {
        console.log(`🚀 Server running on http://localhost:${PORT}`);
        startKeepAlive();
    });
}

module.exports = app;