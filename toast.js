window.showToast = function(message) {
    let popup = document.getElementById('custom-toast');
    if (!popup) {
        popup = document.createElement('div');
        popup.id = 'custom-toast';
        
        // Base styling that looks good and works anywhere (Tailwind or Bootstrap)
        Object.assign(popup.style, {
            position: 'fixed',
            top: '20px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#111827', // dark gray/black
            color: '#ffffff',
            padding: '12px 24px',
            borderRadius: '8px',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
            zIndex: '9999',
            fontFamily: 'system-ui, -apple-system, sans-serif',
            fontSize: '14px',
            fontWeight: '600',
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            textAlign: 'center',
            minWidth: '250px',
            maxWidth: '90%',
            transition: 'opacity 0.3s ease-in-out, transform 0.3s ease-in-out',
            opacity: '0',
            pointerEvents: 'none'
        });
        
        document.body.appendChild(popup);
    }
    
    // Set message
    popup.innerText = message;
    
    // Trigger reflow to restart animation if multiple toasts are shown quickly
    void popup.offsetWidth; 
    
    // Animate in
    popup.style.opacity = '1';
    popup.style.transform = 'translate(-50%, 10px)'; // slight drop effect
    
    // Clear any existing timeout
    if (popup.hideTimeout) {
        clearTimeout(popup.hideTimeout);
    }
    
    // Animate out after 3 seconds
    popup.hideTimeout = setTimeout(() => {
        popup.style.opacity = '0';
        popup.style.transform = 'translate(-50%, 0px)';
    }, 3000);
};

// Global App Install & GitHub Releases APK Download Handler
const FIDO_APK_URL = 'https://github.com/lokeshpandey-18/Fido-Collections/releases/latest/download/fido-collection.apk';

window._fidoDeferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window._fidoDeferredPrompt = e;
});

function showFidoInstallModal() {
    let modal = document.getElementById('fido-install-modal');
    if (modal) {
        modal.style.display = 'flex';
        return;
    }
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    modal = document.createElement('div');
    modal.id = 'fido-install-modal';
    Object.assign(modal.style, {
        position: 'fixed', inset: '0', zIndex: '10000',
        background: 'rgba(11,15,25,0.65)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '16px', fontFamily: 'Inter, system-ui, sans-serif'
    });
    modal.innerHTML = `
        <div style="background:#fff;border-radius:24px;padding:28px 24px;max-width:360px;width:100%;text-align:center;box-shadow:0 25px 50px -12px rgba(0,0,0,0.28);position:relative;">
            <button type="button" aria-label="Close" onclick="document.getElementById('fido-install-modal').style.display='none'"
                style="position:absolute;top:14px;right:14px;width:30px;height:30px;border-radius:50%;border:0;background:#f1f5f9;color:#475569;font-size:14px;cursor:pointer;">&times;</button>
            <img src="assets/app_icon.png" alt="Fido Collection" style="width:60px;height:60px;border-radius:16px;object-fit:cover;margin:0 auto 14px;box-shadow:0 6px 18px rgba(0,0,0,0.12);">
            <h3 style="margin:0 0 6px;font-size:18px;font-weight:900;color:#0f172a;text-transform:uppercase;letter-spacing:-0.01em;">Install Fido Collection</h3>
            <p style="margin:0 0 18px;font-size:12px;color:#64748b;line-height:1.5;">
                ${isIOS
                    ? 'Add <strong>Fido Collection</strong> to your iPhone Home Screen in 3 quick taps:'
                    : 'Get fast shopping, order tracking, and exclusive alerts right on your phone.'}
            </p>
            ${!isIOS ? `
                <a href="${FIDO_APK_URL}" download="fido-collection.apk"
                    style="display:flex;align-items:center;justify-content:center;gap:8px;width:100%;background:#0b0f19;color:#fff;padding:13px 18px;border-radius:14px;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;text-decoration:none;margin-bottom:10px;">
                    <i class="fab fa-android" style="font-size:15px;"></i> Download Android APK
                </a>
                <p style="margin:8px 0 0;font-size:10px;color:#94a3b8;">Or open browser menu (&#8942;) &rarr; Install App</p>
            ` : `
                <div style="text-align:left;background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:14px;margin-bottom:16px;font-size:12px;color:#0f172a;display:flex;flex-direction:column;gap:10px;">
                    <div style="display:flex;align-items:center;gap:10px;"><span style="width:22px;height:22px;border-radius:50%;background:#0b0f19;color:#fff;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">1</span><span>Open this site in <strong>Safari</strong>.</span></div>
                    <div style="display:flex;align-items:center;gap:10px;"><span style="width:22px;height:22px;border-radius:50%;background:#0b0f19;color:#fff;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">2</span><span>Tap the <strong>Share</strong> icon (square with arrow &uarr;).</span></div>
                    <div style="display:flex;align-items:center;gap:10px;"><span style="width:22px;height:22px;border-radius:50%;background:#0b0f19;color:#fff;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">3</span><span>Tap <strong>Add to Home Screen</strong> &rarr; <strong>Add</strong>.</span></div>
                </div>
                <button type="button" onclick="document.getElementById('fido-install-modal').style.display='none'"
                    style="width:100%;background:#0b0f19;color:#fff;padding:13px 18px;border-radius:14px;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;border:0;cursor:pointer;">
                    Got It
                </button>
            `}
        </div>`;
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });
    document.body.appendChild(modal);
}

// Override page-level installApp() after DOM loads so every page uses the real download/modal
window.addEventListener('DOMContentLoaded', () => {
    window.installApp = function() {
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
        const promptEvent = window._fidoDeferredPrompt || (typeof deferredPrompt !== 'undefined' ? deferredPrompt : null);
        if (promptEvent) {
            promptEvent.prompt();
            promptEvent.userChoice.then(() => { window._fidoDeferredPrompt = null; });
            return;
        }
        if (isIOS) {
            showFidoInstallModal();
            return;
        }
        // Trigger direct APK download on Android and show sleek modal
        showFidoInstallModal();
        const isAndroid = /Android/i.test(navigator.userAgent);
        if (isAndroid) {
            const a = document.createElement('a');
            a.href = FIDO_APK_URL;
            a.download = 'fido-collection.apk';
            document.body.appendChild(a);
            a.click();
            a.remove();
        }
    };
});

// Auto-load global live search bar on pages that contain #global-search-input
window.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('global-search-input') && !document.getElementById('fido-search-script')) {
        const s = document.createElement('script');
        s.id = 'fido-search-script';
        s.src = 'js/search.js';
        document.body.appendChild(s);
    }
});

// PWA Service Worker Registration
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').then(registration => {
            console.log('ServiceWorker registration successful with scope: ', registration.scope);
        }).catch(err => {
            console.error('ServiceWorker registration failed: ', err);
        });
    });
}

// Global fetch interceptor to append JWT token in Authorization header
const originalFetch = window.fetch;
window.fetch = function(url, options) {
    options = options || {};
    const token = localStorage.getItem('authToken');
    
    // Check if the URL targets our API endpoints
    const isApiCall = (typeof url === 'string') && (url.includes('/api/') || url.startsWith('api/'));
    
    if (token && isApiCall) {
        options.headers = options.headers || {};
        if (options.headers instanceof Headers) {
            if (!options.headers.has('Authorization')) {
                options.headers.set('Authorization', 'Bearer ' + token);
            }
        } else if (Array.isArray(options.headers)) {
            const hasAuth = options.headers.some(([key]) => key.toLowerCase() === 'authorization');
            if (!hasAuth) {
                options.headers.push(['Authorization', 'Bearer ' + token]);
            }
        } else {
            // It's a plain object
            const hasAuth = Object.keys(options.headers).some(key => key.toLowerCase() === 'authorization');
            if (!hasAuth) {
                options.headers['Authorization'] = 'Bearer ' + token;
            }
        }
    }
    
    return originalFetch.call(this, url, options).then((response) => {
        // Only auto-logout on 403 from core authenticated session endpoints
        // (avoids accidental logout from unrelated/cached cart requests)
        const isSessionEndpoint = (typeof url === 'string') && (
            url.includes('/api/auth/profile') ||
            url.includes('/api/auth/update-profile') ||
            url.includes('/api/data')
        );
        if (response.status === 403 && isSessionEndpoint) {
            if (localStorage.getItem('isLoggedIn') === 'true') {
                localStorage.removeItem('isLoggedIn');
                localStorage.removeItem('userRole');
                localStorage.removeItem('currentUserEmail');
                localStorage.removeItem('authToken');
                window.showToast("Session expired. Please login again.");
                setTimeout(() => {
                    window.location.href = 'login.html';
                }, 1500);
            }
        }
        return response;
    });
};
