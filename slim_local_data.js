const fs = require('fs');
const path = require('path');

function stripBase64(str) {
  if (typeof str !== 'string') return str;
  if (str.startsWith('data:image')) return '';
  return str;
}

const dataPath = path.join(__dirname, 'api', 'data.json');
let data;
try {
  data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
} catch (e) {
  console.error('❌ Failed to parse api/data.json:', e.message);
  process.exit(1);
}

const slimProducts = (data.products || []).map(p => ({
  ...p,
  image:     stripBase64(p.image),
  imageSide: stripBase64(p.imageSide),
  colors: (p.colors || []).map(c =>
    typeof c === 'object' ? { ...c, image: stripBase64(c.image) } : c
  )
}));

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

fs.writeFileSync(dataPath, JSON.stringify(slimData, null, 2));

console.log('✅ Local api/data.json has been slimmed down (base64 stripped)');
