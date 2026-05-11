const { execSync } = require('child_process');
const fs = require('fs');

// Read directly without dotenv to avoid missing module issues
const envFile = fs.readFileSync('backend/.env', 'utf8');
const lines = envFile.split('\n');

for (const line of lines) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  
  const [key, ...valueParts] = trimmed.split('=');
  if (!key || valueParts.length === 0) continue;
  
  const value = valueParts.join('=').replace(/^"|"$/g, '');
  if (key === 'PORT') continue;
  
  console.log(`Adding ${key}...`);
  try {
    execSync(`npx vercel env rm ${key} production preview development --yes`, { stdio: 'ignore' });
  } catch(e) {} // ignore rm errors
  
  try {
    execSync(`npx vercel env add ${key} production`, {
      input: value + '\n',
      stdio: ['pipe', 'inherit', 'inherit']
    });
  } catch(e) {
    console.error(`Failed to add ${key}`);
  }
}
console.log("Done adding env variables.");
