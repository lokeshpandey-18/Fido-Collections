const fs = require('fs');
const path = require('path');

const targetStrHtml = /<a href="assets\/fidocollection.apk" download="fidocollection.apk" class="group flex items-center gap-3 bg-white\/5 hover:bg-white\/10 border border-white\/20 p-3 rounded-xl transition-all no-underline mt-[24]">/g;

const replacementHtml = `<button onclick="installApp()" class="group flex items-center gap-3 bg-white/5 hover:bg-white/10 border border-white/20 p-3 rounded-xl transition-all mt-2 w-full text-left cursor-pointer border-0">`;

const targetStrContent = /<div>\s*<p class="text-\[10px\] font-bold m-0 leading-tight">DOWNLOAD APP<\/p>\s*<p class="text-\[8px\] opacity-60 m-0 uppercase">Official Fido APK<\/p>\s*<\/div>\s*<\/a>\s*<p class="text-\[7px\] text-gray-500 mt-2 uppercase tracking-tighter">Safe Direct Download • Standard security warning may appear<\/p>/g;

const replacementContent = `<div>
                            <p class="text-[10px] font-bold m-0 leading-tight uppercase text-white">INSTALL APP</p>
                            <p class="text-[8px] opacity-60 m-0 uppercase text-white">For Android & iOS</p>
                        </div>
                    </button>
                    <p class="text-[7px] text-gray-500 mt-2 uppercase tracking-tighter">Fast, Secure & Takes No Space</p>`;

const targetScript = /\/\/ APK Detection & UI Logic/g;

const replacementScript = `let deferredPrompt;
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPrompt = e;
        });
        function installApp() {
            if (deferredPrompt) {
                deferredPrompt.prompt();
                deferredPrompt.userChoice.then(() => { deferredPrompt = null; });
            } else {
                alert("To install on iOS: Tap the 'Share' button at the bottom of Safari and select 'Add to Home Screen'.\\n\\nOn Android: Tap the menu (⋮) and select 'Install App' or 'Add to Home screen'.");
            }
        }

        // APK Detection & UI Logic`;

fs.readdirSync('.').forEach(file => {
    if (file.endsWith('.html')) {
        let content = fs.readFileSync(file, 'utf8');
        let original = content;
        
        content = content.replace(targetStrHtml, replacementHtml);
        content = content.replace(targetStrContent, replacementContent);
        if(content !== original && content.includes('// APK Detection & UI Logic') && !content.includes('let deferredPrompt;')) {
             content = content.replace(targetScript, replacementScript);
        }
        
        if (content !== original) {
            fs.writeFileSync(file, content);
            console.log('Updated ' + file);
        }
    }
});
