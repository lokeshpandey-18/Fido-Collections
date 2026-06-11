const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = "https://tljzamfrachwtjafkimi.supabase.co";
const supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsanphbWZyYWNod3RqYWZraW1pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc4MDU2OTYsImV4cCI6MjA5MzM4MTY5Nn0.jOO43D_jwGbQI9ZOFIdotB49J_EAYv42RbBAMSIcXwY";

const supabase = createClient(supabaseUrl, supabaseKey);

async function test() {
    try {
        console.log("Fetching from Supabase...");
        const { data, error } = await supabase
            .from('global_state')
            .select('data')
            .eq('id', 'main')
            .single();

        if (error) {
            console.error("Supabase Error:", error);
            return;
        }

        if (!data || !data.data) {
            console.log("No data found inside global_state for 'main'");
            return;
        }

        const state = data.data;
        console.log("Supabase State Keys:", Object.keys(state));
        console.log("Number of Products:", state.products ? state.products.length : 0);
        console.log("Settings:", state.settings);
        
        if (state.products && state.products.length > 0) {
            console.log("First Product sample:", {
                id: state.products[0].id,
                name: state.products[0].name,
                isExclusive: state.products[0].isExclusive,
                category: state.products[0].category,
                qty: state.products[0].qty
            });
            console.log("Exclusive products:", state.products.filter(p => p.isExclusive).map(p => p.name));
        }
    } catch (e) {
        console.error("Fatal:", e);
    }
}

test();
