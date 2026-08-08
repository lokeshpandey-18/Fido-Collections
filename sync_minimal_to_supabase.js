/**
 * sync_minimal_to_supabase.js
 * Pushes ONLY product metadata (no images at all) to Supabase.
 * This keeps the payload tiny (~5KB) to avoid quota issues.
 * Products will show on the site without images - re-upload via Admin Panel.
 */

const fs   = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, 'api', '.env') });

const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;

console.log('🔗 Connecting to Supabase:', supabaseUrl);

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ SUPABASE_URL or SUPABASE_KEY not found in api/.env');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

function stripBase64(val) {
  if (typeof val === 'string' && val.startsWith('data:image')) return '';
  return val;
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

  // Strip ALL base64 from products
  const cleanProducts = (data.products || []).map(p => {
    const cleaned = { ...p };

    // Remove main images
    cleaned.image     = stripBase64(p.image     || '');
    cleaned.imageSide = stripBase64(p.imageSide || '');

    // Remove colorImages entirely (they have all the base64)
    if (cleaned.colorImages) {
      const cleanColorImages = {};
      for (const [colorName, imgs] of Object.entries(cleaned.colorImages)) {
        cleanColorImages[colorName] = {
          front: stripBase64(imgs.front || ''),
          back:  stripBase64(imgs.back  || '')
        };
      }
      cleaned.colorImages = cleanColorImages;
    }

    return cleaned;
  });

  // Strip base64 from settings
  const cleanSettings = { ...data.settings };
  cleanSettings.logo       = stripBase64(cleanSettings.logo       || '');
  cleanSettings.heroBanner = stripBase64(cleanSettings.heroBanner || '');

  const cleanData = {
    products:  cleanProducts,
    orders:    data.orders    || [],
    pincodes:  data.pincodes  || {},
    settings:  cleanSettings,
    visitors:  data.visitors  || { total: 0, emails: [] },
    users:     data.users     || {}
  };

  const payloadBytes = Buffer.byteLength(JSON.stringify(cleanData), 'utf8');
  const payloadKB    = (payloadBytes / 1024).toFixed(1);

  console.log(`\n📦 ${cleanProducts.length} products`);
  console.log(`📐 Clean payload: ${payloadKB} KB (all base64 stripped)`);

  console.log('\n🛍️  Products:');
  cleanProducts.forEach((p, i) => {
    console.log(`  ${i + 1}. [${p.id}] ${p.name} | ₹${p.price}`);
  });

  console.log('\n🔄 Uploading to Supabase...');

  const { error } = await supabase
    .from('global_state')
    .upsert({ id: 'main', data: cleanData });

  if (error) {
    console.error('❌ Supabase sync failed:', error.message || JSON.stringify(error));
    process.exit(1);
  }

  console.log('✅ Supabase synced successfully!');
  console.log('🚀 Products should now load at fidocollection.vercel.app');
  console.log('⚠️  Images will be blank until you re-upload via Admin Panel → Edit Product');
}

sync().catch(err => {
  console.error('❌ Unexpected error:', err.message);
  process.exit(1);
});
