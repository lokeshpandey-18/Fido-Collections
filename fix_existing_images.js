const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, 'api', '.env') });

const cloudinary = require('cloudinary').v2;
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key:    process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

const dataPath = path.join(__dirname, 'api', 'data.json');
let data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

function applyCloudinaryTransform(url, w, h) {
    if (!url || typeof url !== 'string') return url;
    if (url.includes('cloudinary.com') && url.includes('/upload/')) {
        let match = url.match(/\/upload\/(v\d+\/.*)/);
        if (match) {
            // Raw URL
            return url.replace('/upload/', `/upload/w_${w},h_${h},c_fill,q_auto,f_auto/`);
        }
        
        let matchTransform = url.match(/\/upload\/([a-zA-Z0-9_,]+)\/(v\d+\/.*)/);
        if (matchTransform) {
            // Already transformed
            const existingTransforms = matchTransform[1];
            if (!existingTransforms.includes(`w_${w}`)) {
                return url.replace(/\/upload\/[a-zA-Z0-9_,]+\//, `/upload/w_${w},h_${h},c_fill,q_auto,f_auto/`);
            }
        }
    }
    return url;
}

data.products.forEach(p => {
    p.image = applyCloudinaryTransform(p.image, 600, 800);
    if (p.imageSide) p.imageSide = applyCloudinaryTransform(p.imageSide, 600, 800);
    
    if (p.colorImages) {
        for (const key in p.colorImages) {
            if (p.colorImages[key].front) {
                p.colorImages[key].front = applyCloudinaryTransform(p.colorImages[key].front, 600, 800);
            }
            if (p.colorImages[key].back) {
                p.colorImages[key].back = applyCloudinaryTransform(p.colorImages[key].back, 600, 800);
            }
        }
    }
});

// Save locally
fs.writeFileSync(dataPath, JSON.stringify(data, null, 2));

// Upload to Cloudinary JSON store
async function upload() {
    console.log("Uploading fixed data to Cloudinary...");
    const jsonString = JSON.stringify(data);
    await new Promise((resolve, reject) => {
        const { Readable } = require('stream');
        const uploadStream = cloudinary.uploader.upload_stream(
            { public_id: 'fido_db/global_state', resource_type: 'raw', overwrite: true, invalidate: true },
            (error, result) => { if (error) reject(error); else resolve(result); }
        );
        Readable.from(jsonString).pipe(uploadStream);
    });
    console.log("Database URLs have been fixed to 3:4 aspect ratio natively!");
}

upload().catch(console.error);
