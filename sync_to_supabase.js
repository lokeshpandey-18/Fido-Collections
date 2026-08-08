/**
 * sync_to_supabase.js
 * One-time script: reads local api/data.json and pushes it to Supabase.
 * Run with: node sync_to_supabase.js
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

  console.log(`📦 Loaded ${data.products?.length ?? 0} products from api/data.json`);
  console.log(`📋 Orders: ${data.orders?.length ?? 0}`);
  console.log(`⚙️  Settings keys: ${Object.keys(data.settings || {}).join(', ') || 'none'}`);

  console.log('\n🔄 Uploading to Supabase (this may take a moment)...');

  const { error } = await supabase
    .from('global_state')
    .upsert({ id: 'main', data: data });

  if (error) {
    console.error('❌ Supabase sync failed:', error.message || error);
    process.exit(1);
  }

  console.log('✅ Supabase synced successfully!');
  console.log('🚀 Your site products should now load at fidocollection.vercel.app');
}

sync().catch(err => {
  console.error('❌ Unexpected error:', err);
  process.exit(1);
});
