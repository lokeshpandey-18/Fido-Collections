const fs = require('fs');
const path = require('path');

const filesToFix = [
    'c:/Users/lokes/Documents/Fido/frontend/index.html',
    'c:/Users/lokes/Documents/Fido/frontend/shop.html',
    'c:/Users/lokes/Documents/Fido/frontend/product-view.html'
];

const authUIReplacement = `        function updateAuthUI() {
            const userOptions = document.getElementById('user-options');
            const userEmail = localStorage.getItem('currentUserEmail');
            if (localStorage.getItem('isLoggedIn') === 'true') {
                userOptions.innerHTML = \`
                    <div class="px-4 py-2 border-b border-gray-50 mb-1">
                        <p class="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-0">Logged in as</p>
                        <p class="text-[10px] font-bold text-black truncate lowercase">\${userEmail || 'User'}</p>
                    </div>
                    <a href="orders.html" class="block px-4 py-3 text-[11px] font-bold uppercase text-gray-700 hover:bg-gray-50 no-underline">📦 My Orders</a>
                    <button onclick="handleSignOut()" class="w-full text-left block px-4 py-3 text-[11px] font-bold uppercase text-red-600 hover:bg-red-50 border-t border-gray-50 bg-transparent cursor-pointer">Sign Out</button>\`;
            } else {
                userOptions.innerHTML = \`<a href="login.html" class="block px-4 py-3 text-[11px] font-bold uppercase text-gray-700 hover:bg-gray-50 no-underline">🔑 Sign In</a>\`;
            }
        }`;

const signOutReplacement = `        function handleSignOut() { localStorage.clear(); window.location.reload(); }`;

filesToFix.forEach(filePath => {
    try {
        let content = fs.readFileSync(filePath, 'utf8');
        
        // Replace updateAuthUI
        content = content.replace(/function updateAuthUI\(\) \{[\s\S]*?\}\s*\}/g, (match) => {
             // Handle nested structure if needed, but the regex above might be too greedy or not enough
             // Let's try a simpler approach for these specific files
             return match;
        });

        // Better approach: find the pattern and replace it
        if (content.includes('function updateAuthUI()')) {
            const startIdx = content.indexOf('function updateAuthUI()');
            const endIdx = content.indexOf('}', content.indexOf('}', startIdx) + 1) + 1;
            // This is still risky. Let's just use string replacement for the known blocks.
        }

        // Final attempt with known blocks
        content = content.replace(/function updateAuthUI\(\) \{[\s\S]*?if \(localStorage\.getItem\('isLoggedIn'\) === 'true'\) \{[\s\S]*?\} else \{[\s\S]*?\}[\s\S]*?\}/, authUIReplacement);
        content = content.replace(/function handleSignOut\(\) \{ localStorage\.removeItem\([\s\S]*?\}/, signOutReplacement);
        content = content.replace(/onclick="localStorage\.clear\(\); window\.location\.reload\(\);"/g, 'onclick="handleSignOut()"');

        // Add handleSignOut if missing
        if (content.includes('updateAuthUI') && !content.includes('function handleSignOut')) {
             content = content.replace('window.onload', signOutReplacement + '\n\n        window.onload');
        }

        fs.writeFileSync(filePath, content);
        console.log(`Fixed ${filePath}`);
    } catch (e) {
        console.error(`Error fixing ${filePath}: ${e.message}`);
    }
});

// Fix orders.html double html tag
const ordersPath = 'c:/Users/lokes/Documents/Fido/frontend/orders.html';
let ordersContent = fs.readFileSync(ordersPath, 'utf8');
ordersContent = ordersContent.replace(/<\/html>\s*<\/html>/g, '</html>');
fs.writeFileSync(ordersPath, ordersContent);
console.log('Fixed orders.html');

// Fix admin.html to add sign out
const adminPath = 'c:/Users/lokes/Documents/Fido/frontend/admin.html';
let adminContent = fs.readFileSync(adminPath, 'utf8');
if (!adminContent.includes('handleSignOut')) {
    adminContent = adminContent.replace(
        '<button onclick="refreshAll()" class="bg-white text-black text-xs font-bold px-4 py-2 rounded-full shadow-lg">Refresh Data</button>',
        '<button onclick="refreshAll()" class="bg-white text-black text-xs font-bold px-4 py-2 rounded-full shadow-lg">Refresh</button>\n            <button onclick="handleSignOut()" class="border border-white/30 text-white text-xs font-bold px-4 py-2 rounded-full hover:bg-red-600 hover:border-red-600 transition">Sign Out</button>'
    );
    adminContent = adminContent.replace(
        'window.onload = refreshAll;',
        'function handleSignOut() { localStorage.clear(); window.location.href = "index.html"; }\n        window.onload = refreshAll;'
    );
}
fs.writeFileSync(adminPath, adminContent);
console.log('Fixed admin.html');
