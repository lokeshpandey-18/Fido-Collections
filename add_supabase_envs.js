const { execSync } = require('child_process');

const url = "https://tljzamfrachwtjafkimi.supabase.co";
const key = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsanphbWZyYWNod3RqYWZraW1pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc4MDU2OTYsImV4cCI6MjA5MzM4MTY5Nn0.jOO43D_jwGbQI9ZOFIdotB49J_EAYv42RbBAMSIcXwY";

try {
  execSync(`npx vercel env add SUPABASE_URL production`, { input: url });
  console.log("Added SUPABASE_URL");
} catch(e) { console.error("Error URL", e.stdout?.toString(), e.stderr?.toString()); }

try {
  execSync(`npx vercel env add SUPABASE_KEY production`, { input: key });
  console.log("Added SUPABASE_KEY");
} catch(e) { console.error("Error KEY", e.stdout?.toString(), e.stderr?.toString()); }
