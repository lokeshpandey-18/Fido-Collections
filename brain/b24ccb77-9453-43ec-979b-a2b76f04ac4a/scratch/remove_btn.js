const fs = require('fs');
const loginPath = 'c:/Users/lokes/Documents/Fido/frontend/login.html';
let content = fs.readFileSync(loginPath, 'utf8');

const target = `        <p class="mt-8 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
            <button onclick="localStorage.clear(); location.reload();" class="text-red-500 hover:underline bg-transparent border-0 cursor-pointer">Clear Previous Session</button>
        </p>

        <p class="mt-12 text-[9px] text-gray-400 font-medium leading-relaxed uppercase tracking-tighter">
            By continuing, you agree to our terms <i class="fas fa-shield-alt ml-1"></i>
        </p>`;

const replacement = `        <p class="mt-12 text-[9px] text-gray-400 font-medium leading-relaxed uppercase tracking-tighter">
            By continuing, you agree to our terms <i class="fas fa-shield-alt ml-1"></i>
        </p>`;

content = content.replace(target, replacement);

fs.writeFileSync(loginPath, content);
console.log('Cleaned up login.html');
