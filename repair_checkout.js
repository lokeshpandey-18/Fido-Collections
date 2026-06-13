const fs = require('fs');

const deletedText = `                </div>
            </div>
        </div>
    </main>

    <script>
        const API_URL = '/api';
        let cart = [];
        let globalProducts = [];
        let subtotal = 0;
        let deliveryCost = 0;
        let currentOrderData = null;
        let globalSettings = {};
        let isDataLoaded = false;
        let lastCartUpdate = 0;

        function getUserId() {
            let id = localStorage.getItem('currentUserEmail');
            if (!id) {
                id = localStorage.getItem('guestId');
                if (!id) {
                    id = 'guest_' + Date.now();
                    localStorage.setItem('guestId', id);
                }
            }
            return id;
        }

        async function fetchCart() {
            // 1. Instant Load from Local Cache
            const localCartKey = \`fido_cart_\${getUserId()}\`;
            const cachedCart = localStorage.getItem(localCartKey);
            if (cachedCart) {
                try {
                    cart = JSON.parse(cachedCart);
                    renderSummary();
                } catch(e) { console.error("Local cart error", e); }
            }

            const token = localStorage.getItem('authToken');
            const headers = {};
            if (token) headers['Authorization'] = \`Bearer \${token}\`;
            try {
                const res = await fetch(\`\${API_URL}/carts/\${getUserId()}\`, { headers });
                const serverCart = await res.json();

                // Guard: server may return a 403 error object instead of an array
                if (!Array.isArray(serverCart)) return;
                
                const savedTime = localStorage.getItem(\`fido_cart_time_\${getUserId()}\`);
                if (savedTime) lastCartUpdate = parseInt(savedTime);
                
                if (Date.now() - lastCartUpdate > 3000) {
                    // Only update if server data is different to avoid unnecessary re-renders
                    if (JSON.stringify(serverCart) !== JSON.stringify(cart)) {
                        cart = serverCart;
                        renderSummary();
                        localStorage.setItem(localCartKey, JSON.stringify(cart));
                    }
                }
                
                // 1. Render summary immediately with what we have
                renderSummary();

                // 2. Perform validation if products are already loaded (from cache)
                if (globalProducts.length > 0) {
                    validateCartItems();
                }
            } catch (err) { console.error("Cart load error", err); }
        }

        async function fetchGlobalData() {
            // Load cache first for immediate logo/settings
            const cached = localStorage.getItem('fido_data_cache');
            if (cached) {
                const data = JSON.parse(cached);
                globalProducts = data.products || [];
                globalSettings = data.settings || {};
                if (data.settings) applySettings(data.settings);
            }
            try {
                // Fetch settings first for logo, then products in background
                const sRes = await fetch(\`\${API_URL}/settings\`);
                const settings = await sRes.json();
                globalSettings = settings;
                applySettings(settings);

                const pRes = await fetch(\`\${API_URL}/products\`);
                globalProducts = await pRes.json();
                
                // Trigger cart validation now that we have fresh products
                validateCartItems();
            } catch (err) { console.error("Data fetch error", err); }
        }

        function validateCartItems() {
            if (cart.length === 0 || globalProducts.length === 0) return;
            let updated = false;
            cart = cart.filter(item => {
                const realProduct = globalProducts.find(p => p.id === item.id);
                if (!realProduct || realProduct.qty <= 0) { updated = true; return false; }
                if (item.price !== realProduct.price) { item.price = realProduct.price; updated = true; }
                if (item.qty > realProduct.qty) { item.qty = realProduct.qty; updated = true; }
                return true;
            });
            if (updated) {
                const token = localStorage.getItem('authToken');
                const valHeaders = { 'Content-Type': 'application/json' };
                if (token) valHeaders['Authorization'] = \`Bearer \${token}\`;
                fetch(\`\${API_URL}/carts/\${getUserId()}\`, {
                    method: 'POST',
                    headers: valHeaders,
                    body: JSON.stringify(cart)
                });
                lastCartUpdate = Date.now();
                localStorage.setItem(\`fido_cart_time_\${getUserId()}\`, lastCartUpdate.toString());
                renderSummary();
            }
        }

        function applySettings(s) {
            if (s.logo) {
                const logoImg = document.getElementById('main-logo-img');
                if(logoImg) { logoImg.src = s.logo; logoImg.classList.remove('hidden'); }
            }
        }

        async function validatePincode(val) {
            val = val.replace(/[^0-9]/g, ''); 
            document.getElementById('cust-pincode').value = val;
            const msg = document.getElementById('pincode-msg');
            const btn = document.getElementById('place-order-btn');
            
            if(val.length === 6) {
                msg.innerText = "Checking availability...";
                msg.className = "text-[9px] mt-1 font-bold uppercase text-gray-500 animate-pulse";
                try {
                    const res = await fetch(\`\${API_URL}/pincodes/\${val}\`);
                    if (!res.ok) throw new Error();
                    const pinInfo = await res.json();
                    
                    if(pinInfo.blocked) {
                        msg.innerText = "❌ Not Deliverable.";
                        msg.className = "text-[9px] mt-1 font-bold uppercase text-red-600";
                        btn.disabled = true;
                    } else {
                        deliveryCost = parseInt(pinInfo.charge) || 0;
                        msg.innerText = \`✅ Deliverable! Shipping: Rs. \${deliveryCost}\`;
                        msg.className = "text-[9px] mt-1 font-bold uppercase text-green-600";
                        btn.disabled = false;
                        
                        const codC = document.getElementById('cod-container');
                        const codM = document.getElementById('cod-block-msg');
                        const onC = document.getElementById('online-container');
                        const onM = document.getElementById('online-block-msg');

                        if(pinInfo.codBlocked) { codC.classList.add('hidden'); codM.classList.remove('hidden'); document.getElementById('pay-online').checked = true; }
                        else { codC.classList.remove('hidden'); codM.classList.add('hidden'); }

                        if(pinInfo.onlineBlocked) { onC.classList.add('hidden'); onM.classList.remove('hidden'); document.getElementById('pay-cod').checked = true; }
                        else { onC.classList.remove('hidden'); onM.classList.add('hidden'); }
                    }
                } catch (err) {
                    msg.innerText = "❌ Not Deliverable here.";
                    msg.className = "text-[9px] mt-1 font-bold uppercase text-red-600";
                    btn.disabled = true;
                }
            } else { btn.disabled = true; msg.innerText = ""; }
            updateTotals();
        }

        function renderSummary() {
            const container = document.getElementById('summary-items');
            if(isDataLoaded && (!cart || cart.length === 0)) { window.location.href = 'shop.html'; return; }
            if(!cart || cart.length === 0) { container.innerHTML = '<p class="text-center text-gray-400 py-4 uppercase font-bold text-[9px]">Loading items...</p>'; return; }
            container.innerHTML = cart.map(item => \`
                <div class="flex justify-between items-center text-[10px] mb-4 bg-white/30 p-2 rounded-lg border border-white/50">
                    <div class="flex items-center gap-3">
                        <img src="\${item.image || (typeof globalProducts !== 'undefined' && globalProducts ? globalProducts.find(p => p.id == item.id)?.image : '') || 'assets/app_icon.png'}" loading="lazy" class="w-10 h-12 object-cover rounded shadow-sm">
                        <div class="text-left">
                            <p class="font-black uppercase text-black leading-tight">\${item.name}</p>
                            <div class="flex gap-2 items-center">
                                <p class="text-gray-500 font-bold">QTY: \${item.qty || 1}</p>
                                \${item.color ? \`<span class="text-[8px] bg-black text-white px-2 py-0.5 rounded-full font-black uppercase tracking-widest">\${item.color}</span>\` : ''}
                            </div>
                        </div>
                    </div>
                    <span class="font-black text-black">Rs. \${item.price * (item.qty || 1)}</span>
                </div>
            \`).join('');
            subtotal = cart.reduce((sum, item) => sum + (item.price * (item.qty || 1)), 0);
            updateTotals();
        }

        function updateTotals() {
            document.getElementById('subtotal').innerText = 'Rs. ' + subtotal;
            document.getElementById('delivery-charge').innerText = 'Rs. ' + deliveryCost;
            document.getElementById('grand-total').innerText = 'Rs. ' + (subtotal + deliveryCost);
        }

        async function placeOrder() {
            const name = document.getElementById('cust-name').value;
            const pincode = document.getElementById('cust-pincode').value;
            const phone = document.getElementById('cust-phone').value;
            const address = document.getElementById('cust-address').value;
            const paymentMethod = document.querySelector('input[name="payMethod"]:checked').value;

            if(!name || !pincode || !phone || !address) { showToast("Fill all details!"); return; }
            const btn = document.getElementById('place-order-btn');
            if (btn) { btn.disabled = true; btn.innerText = "Processing..."; }
            currentOrderData = { name, pincode, phone, address, total: subtotal + deliveryCost };

            // Save address if checkbox checked
            await saveAddressIfNew(name, phone, address, pincode);

            if(paymentMethod === "Online") {
                initRazorpayPayment();
            } else { processFinalOrder("COD"); }
        }

        function closeGateway() { document.getElementById('payment-overlay').classList.add('hidden'); }

        async function initRazorpayPayment() {
            if (!globalSettings.razorpayKeyId || globalSettings.razorpayKeyId.includes('placeholder')) {
                showToast("⚠️ Payment system not configured. Please contact admin.");
                const btn = document.getElementById('place-order-btn');
                btn.disabled = false;
                btn.innerText = "Complete Purchase";
                return;
            }
            const overlay = document.getElementById('payment-overlay');
            overlay.classList.remove('hidden');
            
            try {
                // 1. Create Order on Backend
                const orderRes = await fetch(\`\${API_URL}/razorpay/create-order\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        amount: currentOrderData.total,
                        receipt: \`rcpt_\${Date.now()}\`
                    })
                });
                
                const orderData = await orderRes.json();
                if (!orderData.success) throw new Error(orderData.message);

                const options = {
                    "key": globalSettings.razorpayKeyId || "rzp_live_placeholder", // Will be updated by user in .env
                    "amount": orderData.order.amount,
                    "currency": "INR",
                    "name": "FIDO COLLECTIONS",
                    "description": "Secure Fashion Purchase",
                    "image": globalSettings.logo || "",
                    "order_id": orderData.order.id,
                    "handler": async function (response) {
                        // Payment Successful Callback
                        overlay.querySelector('h3').innerText = "Verifying Payment...";
                        
                        try {
                            const verifyRes = await fetch(\`\${API_URL}/razorpay/verify-payment\`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    razorpay_order_id: response.razorpay_order_id,
                                    razorpay_payment_id: response.razorpay_payment_id,
                                    razorpay_signature: response.razorpay_signature
                                })
                            });
                            
                            const verifyData = await verifyRes.json();
                            if (verifyData.success) {
                                showToast("Payment Verified! ✅");
                                await processFinalOrder(\`Online (Razorpay: \${response.razorpay_payment_id})\`);
                            } else {
                                throw new Error("Verification Failed");
                            }
                        } catch (err) {
                            showToast("Verification failed. Contact support.");
                            overlay.classList.add('hidden');
                        }
                    },
                    "prefill": {
                        "name": currentOrderData.name,
                        "contact": currentOrderData.phone
                    },
                    "theme": { "color": "#000000" },
                    "modal": {
                        "ondismiss": function() {
                            overlay.classList.add('hidden');
                            const btn = document.getElementById('place-order-btn');
                            btn.disabled = false;
                            btn.innerText = "Complete Purchase";
                        }
                    }
                };

                const rzp1 = new Razorpay(options);
                rzp1.on('payment.failed', function (response){
                    showToast("Payment Failed: " + response.error.description);
                    overlay.classList.add('hidden');
                });
                
                overlay.classList.add('hidden');
                rzp1.open();

            } catch (err) {
                console.error("Razorpay Error:", err);
                showToast("Payment initialization failed.");
                overlay.classList.add('hidden');
                const btn = document.getElementById('place-order-btn');
                btn.disabled = false;
                btn.innerText = "Complete Purchase";
            }
        }

        async function processFinalOrder(method) {
            const userEmail = localStorage.getItem('currentUserEmail');
            if (!userEmail) { window.location.href = 'login.html'; return; }

            const orderPayload = {
                userEmail: userEmail,
                customerName: currentOrderData.name,
                pincode: currentOrderData.pincode,
                phone: currentOrderData.phone,
                address: currentOrderData.address,
                paymentMethod: method,
                items: cart,
                total: currentOrderData.total,
                totalAmount: currentOrderData.total,
                status: "Pending",
                date: new Date().toISOString()
            };

            try {
                const res = await fetch(\`\${API_URL}/orders\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(orderPayload)
                });

                if (res.ok) {
                    const token = localStorage.getItem('authToken');
                    const clearHeaders = { 'Content-Type': 'application/json' };
                    if (token) clearHeaders['Authorization'] = \`Bearer \${token}\`;
                    await fetch(\`\${API_URL}/carts/\${getUserId()}\`, { method: 'POST', headers: clearHeaders, body: JSON.stringify([]) });
                    // Also clear from localStorage immediately
                    localStorage.setItem(\`fido_cart_\${getUserId()}\`, JSON.stringify([]))
                    showToast("Order Placed! ✅");
                    window.location.href = 'orders.html';
                } else { showToast("Failed to place order."); }
            } catch (err) { showToast("Error placing order."); }
        }`;

let lines = fs.readFileSync('checkout.html', 'utf8');

const startMarker = '<span class="text-[8px] font-black uppercase tracking-widest text-gray-500">Secure 256-bit SSL</span>';
const endMarker = '        window.onload = async () => {';

const startIdx = lines.indexOf(startMarker);
const endIdx = lines.indexOf(endMarker);

if (startIdx !== -1 && endIdx !== -1) {
    const newContent = lines.substring(0, startIdx + startMarker.length) + '\n' + deletedText + '\n' + lines.substring(endIdx);
    fs.writeFileSync('checkout.html', newContent, 'utf8');
    console.log("RESTORED SUCCESSFULLY");
} else {
    console.log("MARKERS NOT FOUND");
}
