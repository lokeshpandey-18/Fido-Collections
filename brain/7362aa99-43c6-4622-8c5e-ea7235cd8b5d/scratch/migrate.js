const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://tljzamfrachwtjafkimi.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsanphbWZyYWNod3RqYWZraW1pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc4MDU2OTYsImV4cCI6MjA5MzM4MTY5Nn0.jOO43D_jwGbQI9ZOFIdotB49J_EAYv42RbBAMSIcXwY';
const supabase = createClient(supabaseUrl, supabaseKey);

async function migrate() {
    try {
        console.log("Reading backend/data.json...");
        const data = JSON.parse(fs.readFileSync('backend/data.json', 'utf8'));
        console.log('Read local data, length of products:', data.products ? data.products.length : 0);
        
        console.log("Upserting into Supabase...");
        const { error } = await supabase.from('global_state').upsert({ id: 'main', data: data });
        if (error) {
            console.error('Supabase Error:', error);
        } else {
            console.log('Successfully migrated data to Supabase!');
        }
    } catch (e) {
        console.error('Migration failed:', e);
    }
}
migrate();
