(function () {
    const API_URL = '/api';
    let cachedProducts = [];
    let isLoadingProducts = false;
    let activeIndex = -1;
    let currentMatches = [];

    function escapeHtml(str) {
        return String(str ?? '').replace(/[&<>"']/g, m => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[m]));
    }

    function readCachedProducts() {
        try {
            const raw = localStorage.getItem('fido_data_cache');
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed.products) ? parsed.products : [];
        } catch (e) {
            return [];
        }
    }

    async function ensureProductsLoaded() {
        if (cachedProducts.length > 0) return cachedProducts;
        if (typeof window.globalProducts !== 'undefined' && Array.isArray(window.globalProducts) && window.globalProducts.length > 0) {
            cachedProducts = window.globalProducts;
            return cachedProducts;
        }
        cachedProducts = readCachedProducts();
        if (cachedProducts.length > 0) return cachedProducts;
        if (isLoadingProducts) return [];
        isLoadingProducts = true;
        try {
            const res = await fetch(`${API_URL}/products`);
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data)) cachedProducts = data;
            }
        } catch (e) {
            console.warn('Search product load failed:', e);
        } finally {
            isLoadingProducts = false;
        }
        return cachedProducts;
    }

    function filterProducts(products, rawQuery) {
        const q = rawQuery.trim().toLowerCase();
        if (!q) return [];
        const tokens = q.split(/\s+/).filter(Boolean);

        return products.filter(p => {
            const name = String(p.name || '').toLowerCase();
            const desc = String(p.description || '').toLowerCase();
            const cat = String(p.category || '').toLowerCase();
            const price = String(p.price || '');
            const colorsArr = p.colors || (p.color ? [p.color] : []);
            const colorsStr = colorsArr.map(c => (typeof c === 'object' ? (c.name || '') : String(c || ''))).join(' ').toLowerCase();
            const haystack = `${name} ${desc} ${cat} ${colorsStr} ${price}`;
            return tokens.every(tok => haystack.includes(tok));
        });
    }

    function injectStyles() {
        if (document.getElementById('fido-search-styles')) return;
        const style = document.createElement('style');
        style.id = 'fido-search-styles';
        style.textContent = `
            .fido-search-dropdown {
                position: fixed;
                top: 0;
                left: 12px;
                right: 12px;
                max-width: calc(100vw - 24px);
                max-height: 65vh;
                overflow-y: auto;
                overflow-x: hidden;
                background: #ffffff;
                border: 1px solid #e5e7eb;
                border-radius: 16px;
                box-shadow: 0 20px 45px -12px rgba(0, 0, 0, 0.22);
                z-index: 9998;
                display: none;
                font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
            }
            .fido-search-dropdown.open { display: block; }
            .fido-search-item {
                display: flex;
                align-items: center;
                gap: 12px;
                padding: 10px 14px;
                text-decoration: none;
                color: #0f172a;
                border-bottom: 1px solid #f1f5f9;
                transition: background 0.12s ease;
                cursor: pointer;
            }
            .fido-search-item:last-of-type { border-bottom: 0; }
            .fido-search-item:hover, .fido-search-item.active {
                background: #f8fafc;
            }
            .fido-search-thumb {
                width: 42px;
                height: 52px;
                border-radius: 8px;
                object-fit: cover;
                border: 1px solid #e2e8f0;
                flex-shrink: 0;
                background: #f1f5f9;
            }
            .fido-search-meta { flex: 1; min-width: 0; text-align: left; }
            .fido-search-title {
                font-size: 12px;
                font-weight: 800;
                color: #0f172a;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .fido-search-sub {
                font-size: 10px;
                font-weight: 600;
                color: #64748b;
                text-transform: uppercase;
                letter-spacing: 0.04em;
                margin-top: 2px;
                display: flex;
                align-items: center;
                gap: 6px;
                flex-wrap: wrap;
            }
            .fido-search-price {
                font-size: 12px;
                font-weight: 900;
                color: #0f172a;
                flex-shrink: 0;
            }
            .fido-search-footer {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                padding: 11px 14px;
                background: #0f172a;
                color: #ffffff;
                font-size: 11px;
                font-weight: 800;
                text-transform: uppercase;
                letter-spacing: 0.08em;
                text-decoration: none;
                transition: background 0.15s ease;
            }
            .fido-search-footer:hover { background: #1e293b; }
            .fido-search-empty {
                padding: 20px 14px;
                text-align: center;
                color: #64748b;
                font-size: 12px;
                font-weight: 600;
            }
            .fido-search-clear {
                position: absolute;
                right: 10px;
                top: 50%;
                transform: translateY(-50%);
                width: 20px;
                height: 20px;
                border-radius: 50%;
                border: 0;
                background: #e2e8f0;
                color: #475569;
                font-size: 10px;
                display: none;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                padding: 0;
                line-height: 1;
            }
            .fido-search-clear:hover { background: #0f172a; color: #ffffff; }
            .fido-search-clear.show { display: inline-flex; }
        `;
        document.head.appendChild(style);
    }

    function initSearchBar() {
        const input = document.getElementById('global-search-input');
        if (!input || input.dataset.fidoSearchReady === '1') return;
        input.dataset.fidoSearchReady = '1';

        injectStyles();
        input.placeholder = 'Search Kurtis, colors...';
        input.setAttribute('autocomplete', 'off');
        input.style.paddingRight = '2.2rem';

        const wrapper = input.parentElement;
        if (!wrapper) return;
        if (getComputedStyle(wrapper).position === 'static') {
            wrapper.style.position = 'relative';
        }

        // Add Clear (×) button
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'fido-search-clear';
        clearBtn.setAttribute('aria-label', 'Clear search');
        clearBtn.innerHTML = '&#10005;';
        wrapper.appendChild(clearBtn);

        // Add Dropdown container on body so parent overflow/transform never clips it
        const dropdown = document.createElement('div');
        dropdown.className = 'fido-search-dropdown';
        document.body.appendChild(dropdown);

        function positionDropdown() {
            const rect = input.getBoundingClientRect();
            const top = Math.max(8, Math.round(rect.bottom + 8));
            dropdown.style.top = `${top}px`;

            if (window.innerWidth <= 640) {
                dropdown.style.left = '12px';
                dropdown.style.right = '12px';
                dropdown.style.width = 'auto';
                dropdown.style.maxHeight = `${Math.max(180, window.innerHeight - top - 80)}px`;
            } else {
                const desiredWidth = Math.min(Math.max(rect.width, 320), window.innerWidth - 24);
                let left = rect.left;
                if (left + desiredWidth > window.innerWidth - 12) {
                    left = Math.max(12, window.innerWidth - 12 - desiredWidth);
                }
                dropdown.style.left = `${Math.round(left)}px`;
                dropdown.style.right = 'auto';
                dropdown.style.width = `${Math.round(desiredWidth)}px`;
                dropdown.style.maxHeight = `${Math.max(220, window.innerHeight - top - 24)}px`;
            }
        }

        window.addEventListener('resize', () => {
            if (dropdown.classList.contains('open')) positionDropdown();
        });
        window.addEventListener('scroll', () => {
            if (dropdown.classList.contains('open')) positionDropdown();
        }, { passive: true });

        const updateClearBtn = () => {
            clearBtn.classList.toggle('show', input.value.trim().length > 0);
        };
        updateClearBtn();

        function closeDropdown() {
            dropdown.classList.remove('open');
            activeIndex = -1;
        }

        function renderDropdown(query) {
            const trimmed = query.trim();
            if (!trimmed) {
                closeDropdown();
                return;
            }
            const source = (typeof window.globalProducts !== 'undefined' && Array.isArray(window.globalProducts) && window.globalProducts.length > 0)
                ? window.globalProducts
                : cachedProducts;

            currentMatches = filterProducts(source, trimmed);
            activeIndex = -1;

            if (currentMatches.length === 0) {
                dropdown.innerHTML = `<div class="fido-search-empty">No products found for "<strong>${escapeHtml(trimmed)}</strong>"</div>`;
                positionDropdown();
                dropdown.classList.add('open');
                return;
            }

            const top = currentMatches.slice(0, 6);
            const itemsHtml = top.map((p, idx) => {
                const img = p.image || 'assets/app_icon.png';
                const cat = p.category || 'Short Kurtis';
                const colors = (p.colors || (p.color ? [p.color] : []))
                    .slice(0, 3)
                    .map(c => {
                        const code = typeof c === 'object' ? (c.code || '#000') : '';
                        const dot = code ? `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${escapeHtml(code)};border:1px solid rgba(0,0,0,0.15);"></span>` : '';
                        return dot;
                    }).join('');
                const oldPriceHtml = (p.oldPrice && p.oldPrice > p.price)
                    ? `<div class="fido-old-price-cut" style="font-size:10px;">₹${Number(p.oldPrice).toLocaleString('en-IN')}</div>`
                    : '';
                return `
                    <a href="product-view.html?id=${encodeURIComponent(p.id)}" class="fido-search-item" data-idx="${idx}">
                        <img src="${escapeHtml(img)}" class="fido-search-thumb" alt="${escapeHtml(p.name)}">
                        <div class="fido-search-meta">
                            <div class="fido-search-title">${escapeHtml(p.name)}</div>
                            <div class="fido-search-sub">${escapeHtml(cat)} ${colors}</div>
                        </div>
                        <div style="text-align:right;flex-shrink:0;">
                            <div class="fido-search-price">₹${Number(p.price || 0).toLocaleString('en-IN')}</div>
                            ${oldPriceHtml}
                        </div>
                    </a>`;
            }).join('');

            const footerHtml = `
                <a href="shop.html?search=${encodeURIComponent(trimmed)}" class="fido-search-footer">
                    View all ${currentMatches.length} result${currentMatches.length === 1 ? '' : 's'} &rarr;
                </a>`;

            dropdown.innerHTML = itemsHtml + footerHtml;
            positionDropdown();
            dropdown.classList.add('open');
        }

        function highlightActive() {
            dropdown.querySelectorAll('.fido-search-item').forEach((el, idx) => {
                el.classList.toggle('active', idx === activeIndex);
            });
        }

        // Override triggerGlobalSearch so Enter/Button always works cleanly
        window.triggerGlobalSearch = function () {
            const q = input.value.trim();
            if (activeIndex >= 0 && currentMatches[activeIndex]) {
                window.location.href = `product-view.html?id=${encodeURIComponent(currentMatches[activeIndex].id)}`;
                return;
            }
            if (q) {
                window.location.href = `shop.html?search=${encodeURIComponent(q)}`;
            } else {
                window.location.href = 'shop.html';
            }
        };

        let debounceTimer = null;
        input.addEventListener('input', async () => {
            updateClearBtn();
            const q = input.value;
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(async () => {
                await ensureProductsLoaded();
                renderDropdown(q);
                // Live-filter directly on shop.html when typing
                if (window.location.pathname.toLowerCase().endsWith('shop.html') && typeof window.renderShop === 'function') {
                    const url = new URL(window.location.href);
                    if (q.trim()) url.searchParams.set('search', q.trim());
                    else url.searchParams.delete('search');
                    window.history.replaceState({}, '', url);
                    window.renderShop();
                }
            }, 120);
        });

        input.addEventListener('focus', async () => {
            await ensureProductsLoaded();
            if (input.value.trim()) renderDropdown(input.value);
        });

        input.addEventListener('keydown', (e) => {
            const maxIdx = Math.min(currentMatches.length, 6) - 1;
            if (e.key === 'ArrowDown' && dropdown.classList.contains('open')) {
                e.preventDefault();
                activeIndex = activeIndex < maxIdx ? activeIndex + 1 : 0;
                highlightActive();
            } else if (e.key === 'ArrowUp' && dropdown.classList.contains('open')) {
                e.preventDefault();
                activeIndex = activeIndex > 0 ? activeIndex - 1 : maxIdx;
                highlightActive();
            } else if (e.key === 'Escape') {
                closeDropdown();
            } else if (e.key === 'Enter') {
                e.preventDefault();
                window.triggerGlobalSearch();
            }
        });

        clearBtn.addEventListener('click', () => {
            input.value = '';
            updateClearBtn();
            closeDropdown();
            input.focus();
            if (window.location.pathname.toLowerCase().endsWith('shop.html') && typeof window.renderShop === 'function') {
                const url = new URL(window.location.href);
                url.searchParams.delete('search');
                window.history.replaceState({}, '', url);
                window.renderShop();
            }
        });

        document.addEventListener('click', (e) => {
            if (!wrapper.contains(e.target) && !dropdown.contains(e.target)) closeDropdown();
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSearchBar);
    } else {
        initSearchBar();
    }
})();
