/**
 * sync_slim_to_supabase.js
 * Syncs product data to Supabase but strips large base64 images first.
 * This keeps the payload small enough for Supabase free tier.
 * Run with: node sync_slim_to_supabase.js
 */

const fs   = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, 'api', '.env') });

const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ SUPABASE_URL or SUPABASE_KEY not found in api/.env');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

function stripBase64(str) {
  if (typeof str !== 'string') return str;
  // Keep cloudinary/http URLs as-is; strip data:image/... base64 blobs
  if (str.startsWith('data:image')) return '';
  return str;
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

  console.log(`📦 Original: ${data.products?.length ?? 0} products`);

  // Strip base64 images from products
  const slimProducts = (data.products || []).map(p => ({
    ...p,
    image:     stripBase64(p.image),
    imageSide: stripBase64(p.imageSide),
    // Strip base64 from color swatches if any
    colors: (p.colors || []).map(c =>
      typeof c === 'object' ? { ...c, image: stripBase64(c.image) } : c
    )
  }));

  // Strip base64 from settings
  const slimSettings = { ...data.settings };
  if (slimSettings.heroBanner && slimSettings.heroBanner.startsWith('data:image')) {
    slimSettings.heroBanner = '';
  }
  if (slimSettings.logo && slimSettings.logo.startsWith('data:image')) {
    slimSettings.logo = '';
  }

  const slimData = {
    ...data,
    products: slimProducts,
    settings: slimSettings
  };

  const payloadStr = JSON.stringify(slimData);
  const payloadKB  = (Buffer.byteLength(payloadStr, 'utf8') / 1024).toFixed(1);
  console.log(`📐 Slim payload: ${payloadKB} KB (base64 images stripped)`);
  console.log(`📋 Orders: ${data.orders?.length ?? 0}`);
  console.log(`⚙️  Settings keys: ${Object.keys(slimSettings).join(', ') || 'none'}`);

  // Log product names & image URLs so we know what's being sent
  console.log('\n🛍️  Products to sync:');
  slimProducts.forEach((p, i) => {
    const imgPreview = p.image
      ? (p.image.length > 60 ? p.image.substring(0, 60) + '...' : p.image)
      : '(no image)';
    console.log(`  ${i + 1}. [${p.id}] ${p.name} — img: ${imgPreview}`);
  });

  console.log('\n🔄 Uploading to Supabase...');

  const { error } = await supabase
    .from('global_state')
    .upsert({ id: 'main', data: slimData });

  if (error) {
    console.error('❌ Supabase sync failed:', error.message || JSON.stringify(error));
    process.exit(1);
  }

  console.log('✅ Supabase synced successfully!');
  console.log('🚀 Products should now load at fidocollection.vercel.app');
  console.log('\n⚠️  NOTE: Products with base64 images will show no image on the site.');
  console.log('   Re-upload those product images via the Admin Panel → Edit Product.');
}

sync().catch(err => {
  console.error('❌ Unexpected error:', err);
  process.exit(1);
});
