const fs = require('fs');

const replacementHtml = `<div id="apk-download-container">
                        <button onclick="installApp()" class="group flex items-center gap-3 bg-white/5 hover:bg-white/10 border border-white/20 p-3 rounded-xl transition-all mt-2 w-full text-left cursor-pointer border-0">
                            <div class="bg-white text-black p-2 rounded-lg group-hover:scale-110 transition-transform">📲</div>
                            <div>
                                <p class="text-[10px] font-bold m-0 leading-tight uppercase text-white">INSTALL APP</p>
                                <p class="text-[8px] opacity-60 m-0 uppercase text-white">For Android & iOS</p>
                            </div>
                        </button>
                        <p class="text-[7px] text-gray-500 mt-2 uppercase tracking-tighter">Fast, Secure & Takes No Space</p>
                    </div>`;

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

['shop.html', 'pents.html'].forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    
    // Replace the container chunk
    const startIdx = content.indexOf('<div id="apk-download-container">');
    const endIdx = content.indexOf('</div>', startIdx) + 6;
    
    if (startIdx !== -1) {
        content = content.substring(0, startIdx) + replacementHtml + content.substring(endIdx);
    }
    
    // Replace script
    if (content.includes('// APK Detection & UI Logic') && !content.includes('let deferredPrompt;')) {
        content = content.replace('// APK Detection & UI Logic', replacementScript);
    }
    
    fs.writeFileSync(file, content);
    console.log('Updated ' + file);
});
