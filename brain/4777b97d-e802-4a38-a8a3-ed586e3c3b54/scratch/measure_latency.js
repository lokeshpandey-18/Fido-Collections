const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = "https://tljzamfrachwtjafkimi.supabase.co";
const supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsanphbWZyYWNod3RqYWZraW1pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc4MDU2OTYsImV4cCI6MjA5MzM4MTY5Nn0.jOO43D_jwGbQI9ZOFIdotB49J_EAYv42RbBAMSIcXwY";

const supabase = createClient(supabaseUrl, supabaseKey);

async function test() {
    console.log("Starting Supabase fetch timer...");
    const start = Date.now();
    try {
        const { data, error } = await supabase
            .from('global_state')
            .select('data')
            .eq('id', 'main')
            .single();

        const duration = (Date.now() - start) / 1000;
        if (error) {
            console.log(`Fetch failed after ${duration}s. Error:`, error.message);
        } else {
            const size = JSON.stringify(data).length;
            console.log(`Fetch succeeded in ${duration}s. Size: ${(size / 1024 / 1024).toFixed(2)} MB`);
        }
    } catch (e) {
        console.log(`Fetch error after ${(Date.now() - start) / 1000}s:`, e.message);
    }
}

test();
