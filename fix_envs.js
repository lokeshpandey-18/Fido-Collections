const { execSync } = require('child_process');
const fs = require('fs');

const envFile = fs.readFileSync('backend/.env', 'utf8');
const lines = envFile.split('\n');

const envsToUpdate = ['SUPABASE_URL', 'SUPABASE_KEY', 'ADMIN_EMAIL', 'ADMIN_PASS', 'EMAIL_USER', 'EMAIL_PASS'];
const environments = ['production', 'preview', 'development'];

for (const line of lines) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  
  const [key, ...valueParts] = trimmed.split('=');
  const value = valueParts.join('=').replace(/^"|"$/g, '');
  
  if (envsToUpdate.includes(key)) {
    console.log(`Updating ${key}...`);
    for (const env of environments) {
      try {
        execSync(`npx vercel env rm ${key} ${env} --yes`, { stdio: 'ignore' });
      } catch(e) {}
    }
    
    try {
      execSync(`npx vercel env add ${key} production`, {
        input: value + '\n',
        stdio: 'ignore'
      });
      console.log(`✅ Added ${key} to production`);
    } catch(e) {
      console.error(`❌ Failed to add ${key}`);
    }
  }
}
console.log("Done updating essential env variables.");
