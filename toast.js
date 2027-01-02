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
