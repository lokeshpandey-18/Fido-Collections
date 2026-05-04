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
