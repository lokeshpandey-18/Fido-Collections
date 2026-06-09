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

const DEFAULT_DATA = {
    products: [],
    orders: [],
    pincodes: {},
    settings: {},
    carts: {},
    visitors: { total: 0, emails: [] }
};

let serverCache = null;
let lastCacheUpdate = 0;
const CACHE_DURATION = 60000; // 60 seconds

const LOCAL_DB = process.env.VERCEL ? '/tmp/data.json' : path.join(__dirname, 'data.json');

let syncTimeout = null;
const SYNC_DEBOUNCE_TIME = 2000; // 2 seconds

async function readData() {
    // 1. Memory Cache
    if (serverCache && (Date.now() - lastCacheUpdate < CACHE_DURATION)) {
        return serverCache;
    }

    try {
        const fetchPromise = supabase
            .from('global_state')
            .select('data')
            .eq('id', 'main')
            .single();

        const timeoutPromise = new Promise((_, reject) => 
            setTimeout(() => reject(new Error("Supabase Timeout")), 30000)
        );

        const { data, error } = await Promise.race([fetchPromise, timeoutPromise]);
        
        if (error || !data) {
            if (error && error.code === 'PGRST116') {
                console.log("No data found, using local fallback...");
            } else {
                console.error("Supabase Error:", error?.message || error);
            }
            throw new Error("Supabase Fetch Failed");
        }

        serverCache = { ...DEFAULT_DATA, ...(data.data || {}) };
        lastCacheUpdate = Date.now();
        
        // Update local fallback file in background
        fs.writeFile(LOCAL_DB, JSON.stringify(serverCache), (err) => {
            if (err) console.error("Local Save Error:", err);
        });

        return serverCache;
    } catch (err) {
        console.warn("Using Local Fallback:", err.message);
        
        // Try to load from local file
        if (fs.existsSync(LOCAL_DB)) {
            try {
                const localData = JSON.parse(fs.readFileSync(LOCAL_DB, 'utf8'));
                serverCache = { ...DEFAULT_DATA, ...localData };
                lastCacheUpdate = Date.now();
                return serverCache;
            } catch (e) {
                console.error("Local Parse Error:", e);
            }
        }
        if (!serverCache) {
            serverCache = { ...DEFAULT_DATA };
        }
        if (!serverCache.visitors) serverCache.visitors = { total: 0, emails: [] };
        return serverCache;
    }
}

async function writeData(jsonData) {
    // 1. Update Memory Cache
    serverCache = jsonData;
    lastCacheUpdate = Date.now();

    // 2. Update Local File (Fast)
    try {
        fs.writeFileSync(LOCAL_DB, JSON.stringify(jsonData));
    } catch (err) {
        console.error("Local Write Error:", err);
    }

    // 3. Update Supabase
    // Vercel Serverless requires awaiting the background task before responding
    console.log("🔄 Syncing to Supabase...");
    try {
        const { error } = await supabase.from('global_state').upsert({ id: 'main', data: jsonData });
        if (error) {
            console.error("❌ Supabase Sync Error:", error.message || error);
        } else {
            console.log("✅ Supabase Synced Successfully");
        }
    } catch (err) {
        console.error("⚠️ Supabase Sync Fatal Error:", err);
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
app.get('/api/data', async (req, res) => {
    res.json(await readData());
});

// =========================
// MIGRATION ENDPOINT (Temporary)
// =========================
// Removed broken migration endpoint

// =========================
// PRODUCTS ENDPOINTS
// =========================
app.get('/api/products', async (req, res) => {
    const data = await readData();
    const products = data.products || [];
    res.json([...products].reverse());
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

app.get('/api/orders/:id', async (req, res) => {
    const data = await readData();
    const order = data.orders.find(o => o.orderId === req.params.id);
    if (order) {
        res.json(order);
    } else {
        res.status(404).json({ message: "Order not found" });
    }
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

// Visitor Tracking
app.post('/api/track-visit', async (req, res) => {
    try {
        const { email } = req.body || {};
        const data = await readData();
        if (!data.visitors) data.visitors = { total: 0, emails: [] };
        
        data.visitors.total++;
        let isNewVisitor = false;
        
        if (email && email.includes('@')) {
            const trimmedEmail = email.trim().toLowerCase();
            const existing = data.visitors.emails.find(v => v.email === trimmedEmail);
            if (existing) {
                existing.lastVisit = new Date().toISOString();
                existing.count = (existing.count || 1) + 1;
            } else {
                data.visitors.emails.unshift({ email: trimmedEmail, lastVisit: new Date().toISOString(), count: 1 });
                isNewVisitor = true;
            }
            if (data.visitors.emails.length > 1000) data.visitors.emails.pop();
        }
        
        // Save to Database only if a new email was registered/logged in to save bandwidth/speed,
        // or if we just want to update memory cache for returning sessions
        if (isNewVisitor) {
            await writeData(data);
        } else if (typeof serverCache !== 'undefined') {
            serverCache = data;
        }
        
        res.json({ success: true });
    } catch (err) {
        console.error("Track Visit Error:", err);
        res.status(500).json({ success: false, message: err.message });
    }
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
// AI STYLE RECOMMENDATION ENDPOINT
// =========================
app.post('/api/recommend-style', async (req, res) => {
    try {
        const { image, dominantColor, vibe, category, faceDetected, skinColor } = req.body;
        
        const data = await readData();
        let catalogProducts = data.products || [];
        
        // Filter catalog based on target category if specified
        if (category && category !== 'all') {
            if (category === 'Kurti') {
                catalogProducts = catalogProducts.filter(p => !p.category || p.category === 'Short Kurtis');
            } else if (category === 'Pent') {
                catalogProducts = catalogProducts.filter(p => p.category === 'Pent');
            }
        }
        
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
Do not include any markdown formatting (like \`\`\`json) in your output. Return ONLY the raw JSON array (or the error JSON object if not fashion-related or if no face is found).`;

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
        
        // Score each product based on color similarity and skin tone suitability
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
        res.json({ success: true, message: 'OTP Verified', hasPassword });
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
    data.users[email] = { ...data.users[email], password: password };
    await writeData(data);
    res.json({ success: true, message: 'Password set successfully' });
});

app.post('/api/auth/login-password', async (req, res) => {
    let { email, password } = req.body;
    if (email) email = email.trim().toLowerCase();
    const data = await readData();
    const user = data.users && data.users[email];
    if (user && user.password === password) {
        res.json({ success: true, message: 'Login success' });
    } else {
        res.status(401).json({ success: false, message: 'Invalid email or password' });
    }
});

app.post('/api/auth/admin-login', (req, res) => {
    const { email, password } = req.body;
    const adminEmail = process.env.ADMIN_EMAIL ? process.env.ADMIN_EMAIL.trim().toLowerCase() : '';
    const adminPass = process.env.ADMIN_PASS ? process.env.ADMIN_PASS.trim() : '';
    if (email.trim().toLowerCase() === adminEmail && password === adminPass) {
        res.json({ success: true, role: 'admin' });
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

// Final Fallback for SPA routing: serve index.html for all other non-API routes
app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ message: "API route not found" });
    }
    res.sendFile(path.join(__dirname, '../index.html'));
});

if (require.main === module) {
    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => {
        console.log(`🚀 Server running on http://localhost:${PORT}`);
        startKeepAlive();
    });
}

module.exports = app;