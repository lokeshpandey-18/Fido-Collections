/**
 * sync_to_cloudinary.js
 * One-time script: uploads api/data.json to Cloudinary as a raw JSON file.
 * This seeds the remote database so the live site can load products.
 * Run with: node sync_to_cloudinary.js
 */

const fs   = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, 'api', '.env') });

const cloudinary = require('cloudinary').v2;
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key:    process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

function stripBase64(val) {
    if (typeof val === 'string' && val.startsWith('data:image')) return '';
    return val || '';
}

async function sync() {
    const dataPath = path.join(__dirname, 'api', 'data.json');
    if (!fs.existsSync(dataPath)) {
        console.error('❌ api/data.json not found!');
        process.exit(1);
    }

    let data;
    try {
        data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
    } catch (e) {
        console.error('❌ Failed to parse api/data.json:', e.message);
        process.exit(1);
    }

    // Strip ALL base64 images so payload stays small
    const cleanProducts = (data.products || []).map(p => {
        const cleaned = { ...p, image: stripBase64(p.image), imageSide: stripBase64(p.imageSide) };
        if (cleaned.colorImages) {
            const clean = {};
            for (const [k, imgs] of Object.entries(cleaned.colorImages)) {
                clean[k] = { front: stripBase64(imgs.front), back: stripBase64(imgs.back) };
            }
            cleaned.colorImages = clean;
        }
        return cleaned;
    });

    const cleanSettings = {
        ...data.settings,
        logo:       stripBase64(data.settings?.logo),
        heroBanner: stripBase64(data.settings?.heroBanner)
    };

    const cleanData = {
        products:  cleanProducts,
        orders:    data.orders   || [],
        pincodes:  data.pincodes || {},
        settings:  cleanSettings,
        visitors:  data.visitors || { total: 0, emails: [] },
        users:     data.users    || {},
        carts:     data.carts    || {}
    };

    const jsonString  = JSON.stringify(cleanData);
    const payloadKB   = (Buffer.byteLength(jsonString, 'utf8') / 1024).toFixed(1);

    console.log(`📦 ${cleanProducts.length} products`);
    console.log(`📐 Payload: ${payloadKB} KB`);
    console.log(`☁️  Cloudinary cloud: ${process.env.CLOUDINARY_CLOUD_NAME}`);
    console.log('\n🔄 Uploading to Cloudinary...');

    const result = await new Promise((resolve, reject) => {
        const { Readable } = require('stream');
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                public_id:     'fido_db/global_state',
                resource_type: 'raw',
                overwrite:     true,
                invalidate:    true
            },
            (error, result) => {
                if (error) reject(error);
                else resolve(result);
            }
        );
        Readable.from(jsonString).pipe(uploadStream);
    });

    console.log('✅ Uploaded successfully!');
    console.log('🔗 URL:', result.secure_url);
    console.log('🚀 Products will now load on fidocollection.vercel.app after deployment!');
}

sync().catch(err => {
    console.error('❌ Unexpected error:', err.message);
    process.exit(1);
});
