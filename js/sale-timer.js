(function() {
    // 0. Global Discount Helper (reads admin-controlled globalDiscountPercent from settings)
    const originalGetItem = Storage.prototype.getItem;
    const originalJson = Response.prototype.json;
    let activeDiscountPercent = 0;

    function readCachedDiscountPercent() {
        try {
            const raw = originalGetItem.call(localStorage, 'fido_data_cache');
            if (!raw) return 0;
            const parsed = JSON.parse(raw);
            const pct = Number(parsed && parsed.settings ? parsed.settings.globalDiscountPercent : 0);
            return Number.isFinite(pct) && pct > 0 ? Math.min(90, pct) : 0;
        } catch (e) {
            return 0;
        }
    }

    activeDiscountPercent = readCachedDiscountPercent();

    function injectPriceCutStyles() {
        if (document.getElementById('fido-price-cut-styles')) return;
        const style = document.createElement('style');
        style.id = 'fido-price-cut-styles';
        style.textContent = `
            .fido-old-price-cut {
                position: relative;
                display: inline-block;
                color: #6b7280;
                font-weight: 500;
                text-decoration: none !important;
                padding: 0 2px;
                line-height: 1.1;
            }
            .fido-old-price-cut::after {
                content: '';
                position: absolute;
                left: -2px;
                right: -2px;
                top: 50%;
                height: 1.6px;
                background: #ef4444;
                transform: rotate(-14deg);
                transform-origin: center;
                pointer-events: none;
                border-radius: 2px;
            }
            .fido-discount-badge {
                display: inline-block;
                background: #ef4444;
                color: #ffffff;
                font-size: 9px;
                font-weight: 800;
                padding: 1px 6px;
                border-radius: 999px;
                margin-left: 4px;
                letter-spacing: 0.04em;
                text-transform: uppercase;
                vertical-align: middle;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    function applyDiscountToProduct(p, pct) {
        if (!p || typeof p.price !== 'number') return;
        const d = Number(pct) || 0;
        if (d <= 0) return;
        if (p.oldPrice !== undefined) return; // prevent double discounting
        p.oldPrice = p.price;
        p.discountPercent = d;
        p.price = Math.max(1, Math.round(p.price * (1 - d / 100)));
    }

    function updateBannerText(pct) {
        const banner = document.getElementById('sale-timer-banner');
        if (!banner) return;
        if (pct <= 0) {
            banner.style.display = 'none';
            return;
        }
        banner.style.display = '';
        banner.querySelectorAll('.sale-discount-pct').forEach(el => {
            el.innerText = `${pct}%`;
        });
    }

    // 1. Sub-header Running Flash Sale Ticker (never overlaps mobile bottom buttons)
    document.addEventListener('DOMContentLoaded', () => {
        injectPriceCutStyles();

        const page = window.location.pathname.toLowerCase();
        if (page.endsWith('/login.html') || page.endsWith('/admin.html') || document.getElementById('sale-timer-banner')) {
            return;
        }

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
                <span>• FLAT <span class="sale-discount-pct">${activeDiscountPercent || 0}%</span> OFF ON ALL ORDERS • LIMITED TIME OFFER ⚡</span>
            </span>
        `;

        const timerBanner = document.createElement('div');
        timerBanner.id = 'sale-timer-banner';
        timerBanner.setAttribute('role', 'region');
        timerBanner.setAttribute('aria-label', 'Flash Sale Notice');
        timerBanner.innerHTML = `<div class="sale-marquee-track">${itemMarkup}${itemMarkup}${itemMarkup}${itemMarkup}</div>`;

        const header = document.querySelector('header');
        if (header && header.parentNode) {
            header.insertAdjacentElement('afterend', timerBanner);
        } else {
            document.body.insertBefore(timerBanner, document.body.firstChild);
        }

        updateBannerText(activeDiscountPercent);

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

    // 2. Intercept fetch responses to sync globalDiscountPercent & discount products dynamically
    //    (Never alter products on admin.html so admin always edits real base prices!)
    const isAdminPage = window.location.pathname.toLowerCase().endsWith('/admin.html');

    Response.prototype.json = async function() {
        const url = this.url || '';
        const result = await originalJson.call(this);

        if (url.includes('/api/settings') && result && typeof result === 'object') {
            const pct = Number(result.globalDiscountPercent || 0);
            activeDiscountPercent = Number.isFinite(pct) && pct > 0 ? Math.min(90, pct) : 0;
            updateBannerText(activeDiscountPercent);
        }

        if (!isAdminPage && activeDiscountPercent > 0 && url.includes('/api/products')) {
            if (Array.isArray(result)) {
                result.forEach(p => applyDiscountToProduct(p, activeDiscountPercent));
            } else if (result && typeof result === 'object' && 'id' in result) {
                applyDiscountToProduct(result, activeDiscountPercent);
            }
        }
        return result;
    };

    // 3. Intercept cache reads on storefront pages
    Storage.prototype.getItem = function(key) {
        const value = originalGetItem.call(this, key);
        if (!isAdminPage && key === 'fido_data_cache' && value) {
            try {
                const data = JSON.parse(value);
                const pct = Number(data && data.settings ? data.settings.globalDiscountPercent : activeDiscountPercent);
                const d = Number.isFinite(pct) && pct > 0 ? Math.min(90, pct) : 0;
                if (d > 0 && data && Array.isArray(data.products)) {
                    activeDiscountPercent = d;
                    data.products.forEach(p => applyDiscountToProduct(p, d));
                    return JSON.stringify(data);
                }
            } catch (e) {
                console.error("Error modifying cached products:", e);
            }
        }
        return value;
    };
})();
