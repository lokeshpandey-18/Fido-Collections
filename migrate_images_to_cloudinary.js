/**
 * migrate_images_to_cloudinary.js
 * Reads backend/data.json (original with base64 images),
 * uploads each product image to Cloudinary, replaces base64 with URLs,
 * then saves the result to api/data.json AND uploads state to Cloudinary.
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

function isBase64(val) {
    return typeof val === 'string' && val.startsWith('data:image');
}

async function uploadBase64(base64str, folder, publicId) {
    if (!isBase64(base64str)) return base64str || '';
    try {
        const result = await cloudinary.uploader.upload(base64str, {
            folder,
            public_id: publicId,
            overwrite: true,
            resource_type: 'image'
        });
        return result.secure_url;
    } catch (e) {
        console.warn(`    ⚠️  Upload failed for ${publicId}: ${e.message}`);
        return '';
    }
}

async function uploadJSON(jsonData) {
    const jsonString = JSON.stringify(jsonData);
    return new Promise((resolve, reject) => {
        const { Readable } = require('stream');
        const uploadStream = cloudinary.uploader.upload_stream(
            { public_id: 'fido_db/global_state', resource_type: 'raw', overwrite: true, invalidate: true },
            (error, result) => { if (error) reject(error); else resolve(result); }
        );
        Readable.from(jsonString).pipe(uploadStream);
    });
}

async function main() {
    // Use backend/data.json as source (has original images)
    const srcPath = path.join(__dirname, 'backend', 'data.json');
    const dstPath = path.join(__dirname, 'api', 'data.json');

    console.log('📂 Reading backend/data.json...');
    let data;
    try {
        data = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
    } catch (e) {
        console.error('❌ Failed:', e.message);
        process.exit(1);
    }

    console.log(`📦 ${data.products?.length || 0} products found`);
    console.log('🖼️  Uploading images to Cloudinary...\n');

    const products = data.products || [];

    for (let i = 0; i < products.length; i++) {
        const p = products[i];
        const pid = p.id;
        console.log(`[${i + 1}/${products.length}] ${p.name}`);

        // Upload main image
        if (isBase64(p.image)) {
            process.stdout.write('    main image... ');
            p.image = await uploadBase64(p.image, `fido_products/${pid}`, 'main');
            console.log(p.image ? '✅' : '❌');
        }

        // Upload side image
        if (isBase64(p.imageSide)) {
            process.stdout.write('    side image... ');
            p.imageSide = await uploadBase64(p.imageSide, `fido_products/${pid}`, 'side');
            console.log(p.imageSide ? '✅' : '❌');
        }

        // Upload colorImages
        if (p.colorImages && typeof p.colorImages === 'object') {
            for (const [colorName, imgs] of Object.entries(p.colorImages)) {
                const slug = colorName.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
                if (isBase64(imgs.front)) {
                    process.stdout.write(`    ${colorName} front... `);
                    imgs.front = await uploadBase64(imgs.front, `fido_products/${pid}`, `${slug}_front`);
                    console.log(imgs.front ? '✅' : '❌');
                }
                if (isBase64(imgs.back)) {
                    process.stdout.write(`    ${colorName} back... `);
                    imgs.back = await uploadBase64(imgs.back, `fido_products/${pid}`, `${slug}_back`);
                    console.log(imgs.back ? '✅' : '❌');
                }
            }
        }

        // Ensure main image is set from first color if missing
        if (!p.image && p.colorImages) {
            const firstKey = Object.keys(p.colorImages)[0];
            if (firstKey && p.colorImages[firstKey].front) {
                p.image = p.colorImages[firstKey].front;
            }
        }
    }

    // Strip base64 from settings too
    const settings = data.settings || {};
    if (isBase64(settings.logo)) {
        console.log('\nUploading logo...');
        settings.logo = await uploadBase64(settings.logo, 'fido_settings', 'logo');
    }
    if (isBase64(settings.heroBanner)) {
        console.log('Uploading hero banner...');
        settings.heroBanner = await uploadBase64(settings.heroBanner, 'fido_settings', 'hero_banner');
    }

    const cleanData = {
        products:  products,
        orders:    data.orders   || [],
        pincodes:  data.pincodes || {},
        settings:  settings,
        visitors:  data.visitors || { total: 0, emails: [] },
        users:     data.users    || {},
        carts:     data.carts    || {}
    };

    // Save updated data locally
    fs.writeFileSync(dstPath, JSON.stringify(cleanData, null, 2));
    console.log('\n💾 Saved updated api/data.json');

    // Upload state to Cloudinary
    console.log('☁️  Uploading state to Cloudinary...');
    const result = await uploadJSON(cleanData);
    console.log('✅ State uploaded:', result.secure_url);
    console.log('\n🚀 Done! Products with images will appear on the live site after deployment.');
}

main().catch(e => { console.error('❌', e.message); process.exit(1); });
