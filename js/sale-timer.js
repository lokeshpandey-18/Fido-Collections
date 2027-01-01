(function() {
    // 1. Sub-header Running Flash Sale Ticker (never overlaps mobile bottom buttons)
    document.addEventListener('DOMContentLoaded', () => {
        // Avoid duplicate injection or showing on login/admin pages
        const page = window.location.pathname.toLowerCase();
        if (page.endsWith('/login.html') || page.endsWith('/admin.html') || document.getElementById('sale-timer-banner')) return;

        // Inject marquee styles once
        if (!document.getElementById('sale-timer-styles')) {
            const style = document.createElement('style');
            style.id = 'sale-timer-styles';
            style.textContent = `
                #sale-timer-banner {
                    width: 100%;
                    background: linear-gradient(90deg, #ff3b4e 0%, #ff5e6c 50%, #ff3b4e 100%);
                    color: #ffffff;
                    overflow: hidden;
                    white-space: nowrap;
                    position: relative;
                    z-index: 30;
                    box-shadow: 0 2px 10px rgba(255, 59, 78, 0.25);
                    border-bottom: 1px solid rgba(255, 255, 255, 0.18);
                }
                #sale-timer-banner .sale-marquee-track {
                    display: inline-flex;
                    align-items: center;
                    gap: 48px;
                    padding: 8px 0;
                    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
                    font-size: 11px;
                    font-weight: 800;
                    letter-spacing: 0.12em;
                    text-transform: uppercase;
                    will-change: transform;
                    animation: fido-sale-marquee 22s linear infinite;
                }
                #sale-timer-banner:hover .sale-marquee-track {
                    animation-play-state: paused;
                }
                #sale-timer-banner .sale-marquee-item {
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                }
                #sale-timer-banner .sale-timer-pill {
                    background: rgba(0, 0, 0, 0.25);
                    padding: 2px 7px;
                    border-radius: 999px;
                    font-variant-numeric: tabular-nums;
                    font-weight: 900;
                }
                @keyframes fido-sale-marquee {
                    0% { transform: translateX(0); }
                    100% { transform: translateX(-50%); }
                }
                @media (min-width: 768px) {
                    #sale-timer-banner .sale-marquee-track {
                        font-size: 12px;
                        padding: 9px 0;
                    }
                }
                @media (prefers-reduced-motion: reduce) {
                    #sale-timer-banner .sale-marquee-track {
                        animation: none;
                        justify-content: center;
                        width: 100%;
                    }
                }
            `;
            document.head.appendChild(style);
        }

        const itemMarkup = `
            <span class="sale-marquee-item">
                <span>⚡ FLASH SALE LIVE:</span>
                <span class="sale-timer-pill"><span class="sale-timer-mins">59</span>M <span class="sale-timer-secs">59</span>S LEFT</span>
                <span>• FLAT 10% OFF ON ALL ORDERS • LIMITED TIME OFFER ⚡</span>
            </span>
        `;

        const timerBanner = document.createElement('div');
        timerBanner.id = 'sale-timer-banner';
        timerBanner.setAttribute('role', 'region');
        timerBanner.setAttribute('aria-label', 'Flash Sale Notice');
        timerBanner.innerHTML = `<div class="sale-marquee-track">${itemMarkup}${itemMarkup}${itemMarkup}${itemMarkup}</div>`;

        // Place directly as a sub-header right after <header> if present, else at top of <body>
        const header = document.querySelector('header');
        if (header && header.parentNode) {
            header.insertAdjacentElement('afterend', timerBanner);
        } else {
            document.body.insertBefore(timerBanner, document.body.firstChild);
        }

        function updateTimer() {
            const now = Date.now();
            const cycle = 59 * 60 * 1000;
            const timePassed = now % cycle;
            const timeLeft = cycle - timePassed;

            const m = Math.floor(timeLeft / 60000).toString().padStart(2, '0');
            const s = Math.floor((timeLeft % 60000) / 1000).toString().padStart(2, '0');

            document.querySelectorAll('.sale-timer-mins').forEach(el => { el.innerText = m; });
            document.querySelectorAll('.sale-timer-secs').forEach(el => { el.innerText = s; });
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
