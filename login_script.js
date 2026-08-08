const puppeteer = require('puppeteer');
const fs = require('fs');

(async () => {
  const browser = await puppeteer.launch({ headless: "new", defaultViewport: { width: 1280, height: 800 } });
  const page = await browser.newPage();
  
  console.log("Navigating to Supabase...");
  await page.goto('https://app.supabase.com/sign-in', { waitUntil: 'networkidle2' });
  
  await page.waitForSelector('input[type="email"]');
  await page.type('input[type="email"]', 'lokeshpandey523@gmail.com');
  
  await page.waitForSelector('input[type="password"]');
  await page.type('input[type="password"]', 'Lokesh#01');
  
  console.log("Submitting login...");
  await page.click('button[type="submit"]'); // Adjust selector if needed, let's try just hitting Enter
  await page.keyboard.press('Enter');
  
  await new Promise(r => setTimeout(r, 5000));
  
  await page.screenshot({ path: 'login_attempt.png' });
  console.log("Screenshot saved as login_attempt.png");
  
  await browser.close();
})();
