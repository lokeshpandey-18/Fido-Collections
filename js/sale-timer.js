(function() {
    // 1. Timer UI Injection
    document.addEventListener('DOMContentLoaded', () => {
        // Adjust body padding to avoid overlapping the footer with the fixed banner
        document.body.style.paddingBottom = '40px';

        const timerBanner = document.createElement('div');
        timerBanner.id = 'sale-timer-banner';
        timerBanner.innerHTML = `
            <div style="background: #ff4757; color: white; text-align: center; padding: 10px; font-size: 13px; font-weight: 900; text-transform: uppercase; z-index: 9999; position: fixed; bottom: 0; left: 0; right: 0; box-shadow: 0 -4px 20px rgba(255, 71, 87, 0.4); letter-spacing: 1px;">
                ⚡ FLASH SALE: <span id="sale-timer-mins">59</span>M <span id="sale-timer-secs">59</span>S REMAINING! FLAT 10% OFF ⚡
            </div>
        `;
        document.body.appendChild(timerBanner);

        function updateTimer() {
            const now = Date.now();
            const cycle = 59 * 60 * 1000;
            const timePassed = now % cycle;
            const timeLeft = cycle - timePassed;
            
            const m = Math.floor(timeLeft / 60000);
            const s = Math.floor((timeLeft % 60000) / 1000);
            
            const mEl = document.getElementById('sale-timer-mins');
            const sEl = document.getElementById('sale-timer-secs');
            if (mEl && sEl) {
                mEl.innerText = m.toString().padStart(2, '0');
                sEl.innerText = s.toString().padStart(2, '0');
            }
        }
        
        setInterval(updateTimer, 1000);
        updateTimer();
    });

    // 2. Global Discount Applier (Only intercepts specific sources to avoid cart bugs)
    function applyDiscountToProduct(p) {
        // Only apply if oldPrice is not set (prevents double discounting)
        if (!p || typeof p.price !== 'number') return;
        if (p.oldPrice !== undefined) return;
        p.oldPrice = p.price;
        p.price = Math.floor(p.price * 0.90);
    }

    // Intercept fetch responses for products
    const originalJson = Response.prototype.json;
    Response.prototype.json = async function() {
        const url = this.url;
        const result = await originalJson.call(this);
        
        if (url && url.includes('/api/products')) {
            if (Array.isArray(result)) {
                result.forEach(applyDiscountToProduct);
            } else if (result && typeof result === 'object' && 'id' in result) {
                applyDiscountToProduct(result);
            }
        }
        return result;
    };

    // Intercept cache reads
    const originalGetItem = Storage.prototype.getItem;
    Storage.prototype.getItem = function(key) {
        const value = originalGetItem.call(this, key);
        if (key === 'fido_data_cache' && value) {
            try {
                const data = JSON.parse(value);
                if (data && data.products && Array.isArray(data.products)) {
                    data.products.forEach(applyDiscountToProduct);
                    return JSON.stringify(data);
                }
            } catch (e) {
                console.error("Error modifying cached products:", e);
            }
        }
        return value;
    };

})();
