// js/carrito.js
// --- DECOUPLED INTEGRATED PERFIL-CARRITO MODULE ---
// Built in absolute isolation, respecting the user's workspace constraints.

(function() {
    // 1. Configuración de Presets de Avatar Temáticos (Carpintería Premium)
    const avatarPresets = [
        { id: 'av-1', gradient: 'linear-gradient(135deg, #e99f57, #c0510a)', icon: 'forest', label: 'Veta Natural' },
        { id: 'av-2', gradient: 'linear-gradient(135deg, #f3c27e, #d6833b)', icon: 'carpenter', label: 'Taller Fresco' },
        { id: 'av-3', gradient: 'linear-gradient(135deg, #8a9a86, #4d604a)', icon: 'architecture', label: 'Diseño Premium' },
        { id: 'av-4', gradient: 'linear-gradient(135deg, #e76f51, #f4a261)', icon: 'handyman', label: 'Artesano Libre' }
    ];

    // Claves de localStorage independientes
    let userData = {
        name: '',
        dni: '',
        phone: '',
        tel: '',
        email: '',
        address: '',
        locality: '',
        province: '',
        zipCode: '',
        avatarId: 'av-1',
        photo: '' // Base64 de la foto de perfil
    };

    const CART_WORKER_URL = 'https://super-shadow-4ad9.latarimadecoracion.workers.dev';
    const CART_OWNER_KEY = 'latarima_cart_owner_email';
    const CART_UPDATED_KEY = 'latarima_cart_updated_at';
    let cartItems = [];
    let _syncingCartCp = false;
    let _cpListenerRegistered = false;
    let _cartSyncTimer = null;

    // 2. Persistencia Aislada
    function loadUserData() {
        try {
            const data = localStorage.getItem('userData');
            const parsed = data ? JSON.parse(data) : {};
            const managed = (window.UserDataManager && typeof window.UserDataManager.get === 'function')
                ? window.UserDataManager.get()
                : {};
            userData = {
                name: managed.name || parsed.name || '',
                dni: parsed.dni || '',
                phone: managed.phone || parsed.phone || '',
                tel: parsed.tel || '',
                email: managed.email || parsed.email || '',
                address: managed.address || parsed.address || '',
                locality: managed.locality || parsed.locality || '',
                province: managed.province || parsed.province || '',
                zipCode: managed.zipCode || parsed.zipCode || '',
                avatarId: parsed.avatarId || 'av-1',
                photo: parsed.photo || ''
            };
        } catch (e) {
            console.error('[Carrito Module] Error cargando userData:', e);
        }
    }

    function saveUserData() {
        try {
            localStorage.setItem('userData', JSON.stringify(userData));
        } catch (e) {
            console.error('[Carrito Module] Error guardando userData:', e);
        }
    }

    // Cargar y guardar favoritos
    function loadCartItems() {
        try {
            const data = localStorage.getItem('cartItems');
            if (data) {
                cartItems = JSON.parse(data);
            }
        } catch (e) {
            console.error('[Carrito Module] Error cargando favoritos:', e);
        }
    }

    function getCartMatchKey(item) {
        if (!item) return '';
        const cutsKey = Array.isArray(item.customCuts) && item.customCuts.length > 0
            ? JSON.stringify(item.customCuts)
            : '';
        return [
            String(item.id || ''),
            (item.acabado || '').trim().toLowerCase(),
            (item.medida || '').trim().toLowerCase(),
            (item.opcion || '').trim().toLowerCase(),
            cutsKey
        ].join('|');
    }

    function mergeCartArrays(localList, cloudList) {
        const merged = [];
        const map = new Map();
        const addOrMerge = (item) => {
            if (!item || !item.id) return;
            const key = getCartMatchKey(item);
            if (!map.has(key)) {
                const clone = { ...item, qty: Math.max(1, parseInt(item.qty, 10) || 1) };
                map.set(key, clone);
                merged.push(clone);
            } else {
                const existing = map.get(key);
                const newQty = Math.max(1, parseInt(item.qty, 10) || 1);
                if (newQty > (existing.qty || 1)) existing.qty = newQty;
                if (!existing.price && item.price) existing.price = item.price;
                if (!existing.image && item.image) existing.image = item.image;
            }
        };
        (Array.isArray(cloudList) ? cloudList : []).forEach(addOrMerge);
        (Array.isArray(localList) ? localList : []).forEach(addOrMerge);
        return merged.slice(0, 80);
    }

    function scheduleCloudCartSync(userEmail) {
        if (!userEmail) return;
        const cleanEmail = String(userEmail).trim().toLowerCase();
        if (!cleanEmail) return;
        if (_cartSyncTimer) clearTimeout(_cartSyncTimer);
        _cartSyncTimer = setTimeout(async () => {
            try {
                localStorage.setItem(CART_OWNER_KEY, cleanEmail);
                const res = await fetch(`${CART_WORKER_URL}/carrito-cliente`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: cleanEmail, items: cartItems })
                });
                if (res.ok) {
                    const data = await res.json().catch(() => null);
                    if (data && data.updatedAt) {
                        localStorage.setItem(CART_UPDATED_KEY, String(data.updatedAt));
                    }
                }
            } catch (e) {
                console.warn('[Carrito Cloud] No se pudo sincronizar carrito:', e);
            }
        }, 500);
    }

    function saveCartItems(options = {}) {
        try {
            localStorage.setItem('cartItems', JSON.stringify(cartItems));
            if (!options.keepTimestamp) {
                localStorage.setItem(CART_UPDATED_KEY, String(Date.now()));
            }
            if (window.updateFavoritesBadge) {
                window.updateFavoritesBadge();
            }
            if (window.DesktopHeader && typeof window.DesktopHeader.syncCartBadge === 'function') {
                window.DesktopHeader.syncCartBadge();
            }
            window.dispatchEvent(new CustomEvent('latarima:cart-updated'));
            if (!options.skipCloudPush) {
                const publicUser = (window.AdminAuth && typeof window.AdminAuth.getPublicUser === 'function')
                    ? window.AdminAuth.getPublicUser()
                    : null;
                if (publicUser && publicUser.email) {
                    scheduleCloudCartSync(publicUser.email);
                }
            }
        } catch (e) {
            console.error('[Carrito Module] Error guardando favoritos:', e);
        }
    }

    async function syncCartFromCloud(userObj = null) {
        const user = userObj || ((window.AdminAuth && typeof window.AdminAuth.getPublicUser === 'function') ? window.AdminAuth.getPublicUser() : null);
        if (!user || !user.email) return null;
        const cleanEmail = user.email.trim().toLowerCase();

        try {
            loadCartItems();
            const res = await fetch(`${CART_WORKER_URL}/carrito-cliente?email=${encodeURIComponent(cleanEmail)}`);
            if (!res.ok) return null;
            const data = await res.json();
            if (!data || !data.success) return null;

            const cloudItems = Array.isArray(data.items) ? data.items : [];
            const cloudUpdated = Number(data.updatedAt) || 0;
            const prevOwner = (localStorage.getItem(CART_OWNER_KEY) || '').trim().toLowerCase();
            const localUpdated = Number(localStorage.getItem(CART_UPDATED_KEY) || 0);

            let finalItems = cartItems;
            let shouldPushBack = false;

            if (prevOwner !== cleanEmail) {
                // Login nuevo o cambio de cuenta: fusionar carrito invitado/local con la nube sin perder nada
                finalItems = mergeCartArrays(cartItems, cloudItems);
                shouldPushBack = finalItems.length > cloudItems.length || cartItems.length > 0;
            } else if (cloudUpdated > localUpdated) {
                // La misma cuenta actualizó el carrito en otro dispositivo más recientemente
                finalItems = cloudItems;
            } else if (localUpdated > cloudUpdated && cartItems.length > 0) {
                // Modificado offline en este dispositivo más recientemente
                finalItems = cartItems;
                shouldPushBack = true;
            } else if (cloudItems.length > 0 && cartItems.length === 0 && !localUpdated) {
                finalItems = cloudItems;
            }

            cartItems = finalItems;
            localStorage.setItem(CART_OWNER_KEY, cleanEmail);
            if (cloudUpdated && !shouldPushBack) {
                localStorage.setItem(CART_UPDATED_KEY, String(cloudUpdated));
            }
            saveCartItems({ skipCloudPush: !shouldPushBack, keepTimestamp: !shouldPushBack });

            const viewProfile = document.getElementById('view-profile');
            if (viewProfile && viewProfile.classList.contains('active')) {
                renderPerfilCarritoView();
            }
            return cartItems;
        } catch (e) {
            console.warn('[Carrito Cloud] Error descargando carrito:', e);
            return null;
        }
    }

    function clearLocalSessionCart() {
        try {
            if (_cartSyncTimer) {
                clearTimeout(_cartSyncTimer);
                _cartSyncTimer = null;
            }
            cartItems = [];
            localStorage.removeItem('cartItems');
            localStorage.removeItem(CART_OWNER_KEY);
            localStorage.removeItem(CART_UPDATED_KEY);
            if (window.updateFavoritesBadge) {
                window.updateFavoritesBadge();
            }
            const viewProfile = document.getElementById('view-profile');
            if (viewProfile && viewProfile.classList.contains('active')) {
                renderPerfilCarritoView();
            }
        } catch (e) {}
    }

    // Funciones Auxiliares
    function isProductInCart(productId, acabado, medida = '', opcion = '') {
        try {
            return cartItems.some(item => 
                String(item.id) === String(productId) && 
                (item.acabado || '').trim().toLowerCase() === (acabado || '').trim().toLowerCase() &&
                (item.medida || '').trim().toLowerCase() === (medida || '').trim().toLowerCase() &&
                (item.opcion || '').trim().toLowerCase() === (opcion || '').trim().toLowerCase()
            );
        } catch (e) {
            console.error('[Carrito Module] Error checking if in cart:', e);
            return false;
        }
    }

    function toggleProductInCart(product, acabado, catName = 'Catálogo', medida = '', opcion = '', opcionLabel = '', price = null, qty = 1, isToggleRemove = false) {
        try {
            const parsedQty = parseInt(qty) > 0 ? parseInt(qty) : 1;
            let wasAdded = false;
            const idx = cartItems.findIndex(item => 
                String(item.id) === String(product.id) && 
                (item.acabado || '').trim().toLowerCase() === (acabado || '').trim().toLowerCase() &&
                (item.medida || '').trim().toLowerCase() === (medida || '').trim().toLowerCase() &&
                (item.opcion || '').trim().toLowerCase() === (opcion || '').trim().toLowerCase()
            );
            
            if (idx !== -1) {
                if (isToggleRemove) {
                    cartItems.splice(idx, 1);
                    console.log(`[Carrito] Quitado de favoritos: ${product.title} (${acabado})`);
                } else {
                    cartItems[idx].qty = (cartItems[idx].qty || 1) + parsedQty;
                    if (price) cartItems[idx].price = price;
                    wasAdded = true;
                    console.log(`[Carrito] Cantidad incrementada: ${product.title} (${acabado}) x${cartItems[idx].qty}`);
                }
            } else {
                if (window.PriceOverlay && typeof window.PriceOverlay.applyToProduct === 'function') {
                    window.PriceOverlay.applyToProduct(product);
                }

                // Resolver imagen de la variante o fallback
                let img = product.image;
                if (product.acabados_groups) {
                    const ac = product.acabados_groups.find(g => (g.acabado_name || '').trim().toLowerCase() === (acabado || '').trim().toLowerCase());
                    if (ac && ac.cover_image) img = ac.cover_image;
                }
                const productCover = Array.isArray(img) ? img[0] : (img || 'img/logo_provisional.png');

                const resolvedBaselinePrice = Number(price) > 0
                    ? Number(price)
                    : ((window.NotificationsCenter && typeof window.NotificationsCenter.resolveProductPrice === 'function')
                        ? window.NotificationsCenter.resolveProductPrice(product, acabado, medida, opcion)
                        : 0);
                cartItems.push({
                    id: product.id,
                    title: product.title,
                    acabado: acabado || 'Único',
                    medida: medida || '',
                    opcion: opcion || '',
                    opcionLabel: opcionLabel || '',
                    image: productCover,
                    catName: catName,
                    qty: parsedQty,
                    price: resolvedBaselinePrice > 0 ? resolvedBaselinePrice : null,
                    addedAt: Date.now()
                });
                wasAdded = true;
                console.log(`[Carrito] Agregado al carrito: ${product.title} (${acabado}) x${parsedQty}`);
                const navCartIcon = document.getElementById('nav-cart-icon');
                if (navCartIcon) {
                    navCartIcon.classList.remove('cart-bounce-anim');
                    // Forzar reflow para reiniciar la animación
                    void navCartIcon.offsetWidth;
                    navCartIcon.classList.add('cart-bounce-anim');
                }
            }
            saveCartItems();
            
            // Disparar redibujado de la vista si es que está activa
            renderPerfilCarritoView();

            // Abrir automáticamente el Mini-Cart Drawer Lateral si se agregó o sumó cantidad
            if (wasAdded && window.CartDrawer && typeof window.CartDrawer.open === 'function') {
                window.CartDrawer.open();
            } else if (window.CartDrawer && typeof window.CartDrawer.render === 'function') {
                window.CartDrawer.render();
            }
        } catch (e) {
            console.error('[Carrito Module] Error toggling product:', e);
        }
    }


    // 3. Estilos Inyectados en Caliente (CSS Limpio y Premium)
    function injectModuleStyles() {
        try {
            if (document.getElementById('carrito-module-styles')) return;
            const style = document.createElement('style');
            style.id = 'carrito-module-styles';
            style.textContent = `
                @keyframes fadeInUp {
                    from { opacity: 0; transform: translateY(10px); }
                    to   { opacity: 1; transform: translateY(0); }
                }
                @keyframes slideDown {
                    from { opacity: 0; transform: translateY(-8px); }
                    to   { opacity: 1; transform: translateY(0); }
                }
                @keyframes scaleIn {
                    from { transform: scale(0.97); opacity: 0; }
                    to   { transform: scale(1);    opacity: 1; }
                }

                #view-profile .view-content {
                    display: block !important;
                    padding: 1rem !important;
                }

                /* ── Encabezado de Perfil ── */
                .profile-card-header {
                    background: white;
                    border-radius: 16px;
                    padding: 1rem 1.25rem;
                    box-shadow: 0 2px 16px rgba(0,0,0,0.04);
                    border: 1px solid #F0EDE8;
                    display: flex;
                    flex-direction: row;
                    align-items: center;
                    justify-content: space-between;
                    gap: 1rem;
                    position: relative;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .profile-card-header:hover {
                    border-color: rgba(192,81,10,0.25);
                    box-shadow: 0 6px 24px rgba(192,81,10,0.07);
                }
                .profile-header-left {
                    display: flex;
                    align-items: center;
                    gap: 0.85rem;
                    text-align: left;
                }
                .profile-settings-btn {
                    background: #f7f5f2;
                    border: none;
                    border-radius: 10px;
                    width: 38px; height: 38px;
                    cursor: pointer;
                    color: #8c857b;
                    display: flex; align-items: center; justify-content: center;
                    transition: all 0.2s ease;
                    flex-shrink: 0;
                }
                .profile-settings-btn:hover {
                    background: var(--primary-color, #c0510a);
                    color: white;
                    transform: rotate(45deg);
                }
                .profile-avatar-circle {
                    width: 48px; height: 48px;
                    border-radius: 12px;
                    display: flex; align-items: center; justify-content: center;
                    color: white; font-size: 22px;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.1);
                    flex-shrink: 0;
                    background-size: cover; background-position: center;
                }
                .profile-info h3 {
                    margin: 0;
                    font-size: 1rem; font-weight: 700; color: #2c2520;
                }
                .profile-info p {
                    margin: 2px 0 0 0;
                    font-size: 0.78rem; color: #8c857b;
                }
                .profile-edit-form {
                    background: white;
                    border-radius: 16px;
                    padding: 1.5rem;
                    box-shadow: 0 8px 32px rgba(0,0,0,0.04);
                    border: 1px solid #F0EDE8;
                    margin-top: 1rem;
                    display: flex; flex-direction: column; gap: 1rem;
                    animation: slideDown 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .profile-form-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 1rem 1.5rem;
                }
                @media (min-width: 900px) {
                    .profile-form-grid { grid-template-columns: 1fr 1fr; }
                }
                .avatar-selector-grid {
                    display: grid;
                    grid-template-columns: repeat(4, 1fr);
                    gap: 0.5rem; margin-top: 4px;
                }
                .avatar-option {
                    height: 40px; border-radius: 8px;
                    display: flex; align-items: center; justify-content: center;
                    cursor: pointer; border: 2.5px solid transparent;
                    transition: all 0.2s ease; color: white;
                }
                .avatar-option.selected {
                    border-color: var(--primary-color, #c0510a);
                    transform: scale(1.06);
                    box-shadow: 0 4px 12px rgba(192,81,10,0.25);
                }
                .cart-section { margin-top: 1.75rem; }
                .cart-section h4 {
                    font-size: 0.78rem;
                    text-transform: uppercase;
                    letter-spacing: 1.2px;
                    color: #8c857b;
                    margin-bottom: 0.85rem;
                    font-weight: 800;
                    display: flex; align-items: center; gap: 8px;
                }

                /* ── Tarjeta de Producto ── */
                .cart-item-row {
                    background: white;
                    border-radius: 16px;
                    padding: 0.9rem 1rem;
                    border: 1px solid #F0EDE8;
                    display: flex;
                    flex-direction: column;
                    gap: 0;
                    margin-bottom: 0.7rem;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.03);
                    transition: all 0.25s ease;
                    animation: fadeInUp 0.3s ease both;
                    overflow: hidden;
                }
                .cart-item-row:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 8px 28px rgba(0,0,0,0.07);
                    border-color: rgba(192,81,10,0.2);
                }
                /* ── Estilos Mercado Libre Style ── */
                .cart-section {
                    margin-top: 0.5rem;
                }
                .cart-section-title {
                    font-size: 0.95rem; font-weight: 800; color: #1e293b;
                    margin-bottom: 0.85rem; display: flex; align-items: center; justify-content: space-between;
                }
                .cart-item-row {
                    background: #ffffff;
                    border: 1px solid #e2e8f0;
                    border-radius: 14px;
                    padding: 0.9rem 1rem;
                    margin-bottom: 0.6rem;
                    box-shadow: 0 2px 6px rgba(15,23,42,0.03);
                    transition: border-color 0.2s ease, box-shadow 0.2s ease;
                }
                .cart-item-row:hover {
                    border-color: #cbd5e1;
                    box-shadow: 0 4px 12px rgba(15,23,42,0.06);
                }
                /* Fila superior: imagen + datos + borrar */
                .cart-item-top {
                    display: flex;
                    align-items: flex-start;
                    gap: 0.85rem;
                }
                .cart-item-clickable-area {
                    display: flex;
                    align-items: flex-start;
                    gap: 0.85rem;
                    flex: 1;
                    cursor: pointer;
                    overflow: hidden;
                }
                .cart-item-thumb {
                    width: 76px; height: 76px;
                    border-radius: 10px;
                    background-size: cover;
                    background-position: center;
                    border: 1px solid #f1f5f9;
                    flex-shrink: 0;
                    transition: transform 0.25s ease;
                    background-color: #f8fafc;
                }
                .cart-item-row:hover .cart-item-thumb {
                    transform: scale(1.03);
                }
                .cart-item-details {
                    flex: 1;
                    overflow: hidden;
                    text-align: left;
                }
                .cart-item-details h5 {
                    margin: 0 0 4px 0;
                    font-size: 0.92rem; font-weight: 700; color: #0f172a;
                    line-height: 1.3;
                }
                .cart-item-details p {
                    margin: 0 0 4px 0;
                    font-size: 0.78rem; color: #64748b; line-height: 1.4;
                }
                .cart-item-details .item-tag {
                    display: inline-block;
                    font-size: 0.68rem; color: #475569;
                    background: #f1f5f9; padding: 2px 8px;
                    border-radius: 6px; margin-top: 4px;
                    font-weight: 700; letter-spacing: 0.3px;
                    border: 1px solid #e2e8f0;
                }
                .cart-item-del-btn {
                    background: #fef2f2; border: none;
                    border-radius: 8px;
                    width: 34px; height: 34px;
                    display: flex; align-items: center; justify-content: center;
                    cursor: pointer; color: #ef4444;
                    transition: all 0.2s ease;
                    flex-shrink: 0;
                }
                .cart-item-del-btn:hover {
                    background: #fee2e2; color: #dc2626;
                    transform: scale(1.05);
                }

                /* Fila inferior: precio unitario + qty + subtotal */
                .cart-item-bottom {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin-top: 0.6rem;
                    padding-top: 0.6rem;
                    border-top: 1px solid #f1f5f9;
                    gap: 0.5rem;
                }
                .cart-item-unit-price {
                    font-size: 0.8rem; color: #64748b; font-weight: 600;
                }
                .cart-item-qty-control {
                    display: flex; align-items: center; gap: 4px;
                    background: #ffffff;
                    border-radius: 8px;
                    padding: 2px 4px;
                    border: 1.5px solid #cbd5e1;
                }
                .qty-btn {
                    background: #f8fafc; border: 1px solid #e2e8f0;
                    width: 26px; height: 26px;
                    display: flex; align-items: center; justify-content: center;
                    cursor: pointer; color: #0f172a;
                    font-weight: 800; font-size: 14px;
                    border-radius: 6px;
                    transition: all 0.2s ease;
                }
                .qty-btn:hover {
                    background: #0f172a; color: white; border-color: #0f172a;
                }
                .qty-val {
                    font-size: 0.88rem; font-weight: 800;
                    min-width: 24px; text-align: center; color: #0f172a;
                }
                .cart-item-subtotal {
                    font-size: 0.98rem; font-weight: 800; color: #0f172a;
                    white-space: nowrap;
                }
                .cart-item-no-price {
                    font-size: 0.75rem; color: #94A3B8; font-style: italic;
                }

                /* Notice & Limit Warnings */
                .cart-unit-warning {
                    background: #fffbe6;
                    border: 1px solid #ffe58f;
                    border-radius: 8px;
                    padding: 6px 10px;
                    font-size: 0.72rem;
                    color: #d46b08;
                    margin-top: 6px;
                    display: flex; align-items: center; gap: 6px;
                    font-weight: 600;
                }

                /* ── Mercado Libre Style Summary Breakdown ── */
                .ml-cart-summary-card {
                    background: #ffffff;
                    border: 1px solid #e2e8f0;
                    border-radius: 16px;
                    padding: 1.1rem 1.2rem;
                    margin-top: 1rem;
                    box-shadow: 0 4px 14px rgba(15,23,42,0.05);
                }
                .ml-summary-header {
                    font-size: 0.9rem; font-weight: 800; color: #0f172a;
                    margin-bottom: 0.85rem; padding-bottom: 0.5rem;
                    border-bottom: 1px solid #f1f5f9;
                    display: flex; align-items: center; justify-content: space-between;
                }
                .ml-summary-row {
                    display: flex; align-items: center; justify-content: space-between;
                    font-size: 0.85rem; color: #475569; margin-bottom: 0.6rem;
                }
                .ml-summary-row.total-row {
                    border-top: 1.5px dashed #cbd5e1;
                    padding-top: 0.75rem;
                    margin-top: 0.75rem;
                    margin-bottom: 0;
                    font-size: 1.15rem; font-weight: 900; color: #0f172a;
                }

                /* Shipping Option Selector Cards */
                .ml-shipping-options-group {
                    display: flex; flex-direction: column; gap: 0.5rem;
                    margin: 0.85rem 0;
                }
                .ml-shipping-card {
                    border: 1.5px solid #e2e8f0;
                    border-radius: 12px;
                    padding: 0.75rem 0.9rem;
                    background: #f8fafc;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    display: flex; align-items: center; justify-content: space-between; gap: 10px;
                }
                .ml-shipping-card:hover {
                    border-color: #cbd5e1;
                    background: #ffffff;
                }
                .ml-shipping-card.selected {
                    border-color: #2563eb;
                    background: #eff6ff;
                    box-shadow: 0 2px 8px rgba(37,99,235,0.12);
                }
                .ml-shipping-card.disabled {
                    opacity: 0.6;
                    cursor: not-allowed;
                    background: #f1f5f9;
                    border-color: #e2e8f0;
                }
                .ml-shipping-left {
                    display: flex; align-items: center; gap: 10px; min-width: 0;
                }
                .ml-shipping-radio {
                    accent-color: #2563eb; width: 16px; height: 16px; flex-shrink: 0;
                }
                .ml-shipping-title {
                    font-size: 0.83rem; font-weight: 700; color: #0f172a; display: flex; align-items: center; gap: 6px;
                }
                .ml-shipping-sub {
                    font-size: 0.72rem; color: #64748b; margin-top: 2px;
                }
                .ml-shipping-badge-free {
                    background: #dcfce7; color: #166534; font-size: 0.68rem; font-weight: 800;
                    padding: 2px 6px; border-radius: 4px; display: inline-block;
                }
                .ml-shipping-price {
                    font-size: 0.9rem; font-weight: 800; color: #0f172a; white-space: nowrap;
                }
                .ml-shipping-price.free {
                    color: #16a34a;
                }

                /* ── Barra de Acciones Mercado Libre ── */
                .cart-actions-bar {
                    display: flex;
                    flex-direction: column;
                    gap: 0.65rem;
                    margin-top: 1rem;
                }
                .cart-btn-buy {
                    display: flex; align-items: center; justify-content: center; gap: 8px;
                    background: #3483fa;
                    color: white; border: none;
                    border-radius: 12px;
                    padding: 0.9rem 1.2rem;
                    font-weight: 800; font-size: 0.98rem;
                    cursor: pointer;
                    box-shadow: 0 4px 14px rgba(52,131,250,0.3);
                    transition: all 0.2s ease;
                    width: 100%;
                }
                .cart-btn-buy:hover {
                    background: #2968c8;
                    transform: translateY(-1px);
                    box-shadow: 0 6px 18px rgba(52,131,250,0.4);
                }
                .cart-btn-consult {
                    display: flex; align-items: center; justify-content: center; gap: 8px;
                    background: #fff8f0;
                    color: #c0510a; border: 1.5px solid rgba(192,81,10,0.3);
                    border-radius: 12px;
                    padding: 0.8rem 1rem;
                    font-weight: 800; font-size: 0.9rem;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    width: 100%;
                }
                .cart-btn-consult:hover {
                    background: #fff1e5;
                    border-color: #c0510a;
                }

                /* Responsive */
                @media (max-width: 599.98px) {
                    .profile-card-header { padding: 0.85rem 1rem; }
                    .cart-item-top { gap: 0.7rem; }
                    .cart-item-thumb { width: 66px; height: 66px; }
                }
            `;
            document.head.appendChild(style);
        } catch (e) {
            console.error('[Carrito Module] Error injecting styles:', e);
        }
    }

    // Helper para buscar producto original en sessionProducts, sessionOffers o globales
    function findCartProductDetails(item) {
        if (!item || !item.id) return null;
        if (window.sessionProducts) {
            for (const cat of window.sessionProducts) {
                if (cat.products) {
                    const found = cat.products.find(p => p && String(p.id) === String(item.id));
                    if (found) return found;
                }
            }
        }
        if (window.sessionOffers) {
            const foundOffer = window.sessionOffers.find(o => o && String(o.id) === String(item.id));
            if (foundOffer) return foundOffer;
        }
        if (window.products) {
            const found = window.products.find(p => p && String(p.id) === String(item.id));
            if (found) return found;
        }
        if (window.offers) {
            const foundOffer = window.offers.find(o => o && String(o.id) === String(item.id));
            if (foundOffer) return foundOffer;
        }
        return item;
    }

    // 4. Renderizado Dinámico de la Vista Integrada Perfil-Carrito
    function renderPerfilCarritoView() {
        try {
            let viewContainer = document.querySelector('#view-profile .view-content');
            if (!viewContainer) {
                viewContainer = document.getElementById('view-profile');
            }
            if (!viewContainer) return;

            loadUserData();
            loadCartItems();

            const curPreset = avatarPresets.find(p => p.id === userData.avatarId) || avatarPresets[0];
            const displayName = userData.name.trim() || 'Viruta Lover';

            let cartListHTML = '';
            if (cartItems.length === 0) {
                cartListHTML = `
                    <div class="cart-empty-motivator" style="padding: 2rem 1.5rem; text-align: center; border-radius: 20px; background: #ffffff; border: 1px solid #e2e8f0; box-shadow: 0 4px 16px rgba(0,0,0,0.04); margin-top: 0.5rem;">
                        <div style="width: 72px; height: 72px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 1rem;">
                            <span class="material-symbols-outlined" style="font-size: 36px; color: var(--primary-color, #A0715B);">shopping_cart</span>
                        </div>
                        <h3 style="font-size: 1.2rem; font-weight: 800; color: #0f172a; margin: 0 0 0.45rem 0;">No hay nada en tu carrito</h3>
                        <p style="font-size: 0.88rem; color: #64748b; margin: 0; line-height: 1.5;">
                            Todavía no agregaste productos. Mirá los más buscados o desplegá el catálogo completo acá abajo.
                        </p>
                    </div>
                `;
            } else {
                const formatter = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0 });

                // Realizar cálculo de costos de envío y promociones de Flete Gratis
                let productsSubtotal = 0;
                let hasAnyPrice = false;
                let cartTotalSavings = 0;

                let logisticaAvailable = true;
                let fleteAvailable = true;

                let totalLogisticaPackages = 0;
                let totalFletePackages = 0;
                let allItemsFlexFree = cartItems.length > 0;
                let allItemsFleteFree = cartItems.length > 0;

                cartItems.forEach(item => {
                    const qty = item.qty || 1;
                    if (item.price) {
                        productsSubtotal += item.price * qty;
                        hasAnyPrice = true;
                    }

                    // Punto 61: Calcular ahorro si es oferta/combo o tiene descuento por volumen
                    try {
                        const checkProd = findCartProductDetails(item);
                        if (checkProd) {
                            if (checkProd.subtotalPrice && checkProd.offerPrice && checkProd.subtotalPrice > checkProd.offerPrice) {
                                cartTotalSavings += (checkProd.subtotalPrice - checkProd.offerPrice) * qty;
                            } else if (typeof window.getBestDiscountRule === 'function') {
                                const discRule = window.getBestDiscountRule(checkProd, qty);
                                if (discRule && discRule.discountPercent > 0 && item.price) {
                                    const baseVal = (item.price / (1 - (discRule.discountPercent / 100)));
                                    cartTotalSavings += (baseVal - item.price) * qty;
                                }
                            }
                        }
                    } catch(e) {}

                    // Verificar promos y bultos del producto original y variante específica
                    const origProd = findCartProductDetails(item);
                    let shipConf = origProd?.shippingConfig || item.shippingConfig || {};

                    // Buscar variante de medida específica si existe
                    let itemVariantObj = null;
                    if (origProd) {
                        const itemAcabadoStr = (item.acabado || '').trim();
                        const itemMedidaStr = (item.medida || '').trim();
                        if (origProd.acabados_groups && Array.isArray(origProd.acabados_groups)) {
                            let matchingGrp = origProd.acabados_groups.find(g => (g.acabado_name || '').trim() === itemAcabadoStr) || origProd.acabados_groups[0];
                            if (matchingGrp && matchingGrp.medidas_variants) {
                                itemVariantObj = matchingGrp.medidas_variants.find(m => (m.medida || '').trim() === itemMedidaStr);
                            }
                        }
                        if (!itemVariantObj && origProd.medidas_variants && Array.isArray(origProd.medidas_variants)) {
                            itemVariantObj = origProd.medidas_variants.find(m => (m.medida || '').trim() === itemMedidaStr);
                        }
                    }

                    // Obtener la configuración efectiva (variante especifica > producto general)
                    if (itemVariantObj) {
                        const vShipConf = itemVariantObj.shippingConfig || {};
                        shipConf = {
                            ...shipConf,
                            ...vShipConf,
                            logisticaEnabled: itemVariantObj.logisticaEnabled !== undefined ? itemVariantObj.logisticaEnabled : (vShipConf.logisticaEnabled !== undefined ? vShipConf.logisticaEnabled : shipConf.logisticaEnabled),
                            fleteEnabled: itemVariantObj.fleteEnabled !== undefined ? itemVariantObj.fleteEnabled : (vShipConf.fleteEnabled !== undefined ? vShipConf.fleteEnabled : shipConf.fleteEnabled),
                            otroEnabled: itemVariantObj.otroEnabled !== undefined ? itemVariantObj.otroEnabled : (vShipConf.otroEnabled !== undefined ? vShipConf.otroEnabled : shipConf.otroEnabled),
                            logisticaMaxUnits: vShipConf.logisticaMaxUnits !== undefined ? vShipConf.logisticaMaxUnits : (itemVariantObj.logisticaMaxUnits !== undefined ? itemVariantObj.logisticaMaxUnits : shipConf.logisticaMaxUnits),
                            logisticaFreeMinUnits: vShipConf.logisticaFreeMinUnits !== undefined ? vShipConf.logisticaFreeMinUnits : (itemVariantObj.logisticaFreeMinUnits !== undefined ? itemVariantObj.logisticaFreeMinUnits : shipConf.logisticaFreeMinUnits),
                            fleteMaxUnits: vShipConf.fleteMaxUnits !== undefined ? vShipConf.fleteMaxUnits : (itemVariantObj.fleteMaxUnits !== undefined ? itemVariantObj.fleteMaxUnits : shipConf.fleteMaxUnits),
                            fleteFreeMinUnits: vShipConf.fleteFreeMinUnits !== undefined ? vShipConf.fleteFreeMinUnits : (itemVariantObj.fleteFreeMinUnits !== undefined ? itemVariantObj.fleteFreeMinUnits : shipConf.fleteFreeMinUnits),
                            noFlex: itemVariantObj.noFlex || itemVariantObj.disableFlex
                        };
                    }

                    if (shipConf.logisticaEnabled === false || shipConf.noFlex === true || shipConf.disableFlex === true) {
                        logisticaAvailable = false;
                    }
                    if (shipConf.fleteEnabled === false) {
                        fleteAvailable = false;
                    }

                    const logMax = parseInt(shipConf.logisticaMaxUnits) || 0;
                    const fleteMax = parseInt(shipConf.fleteMaxUnits) || 0;

                    const isGlobalFree = !!(shipConf.isFreeShipping || shipConf.isFree || origProd?.shippingType === 'free' || item.shippingType === 'free');

                    const logFreeMin = parseInt(shipConf.logisticaFreeMinUnits) || 0;
                    const isFlexFreeItem = isGlobalFree || (logFreeMin > 0 && qty >= logFreeMin);
                    if (!isFlexFreeItem) {
                        allItemsFlexFree = false;
                    }

                    const fleteFreeMin = parseInt(shipConf.fleteFreeMinUnits) || 0;
                    const isFleteFreeItem = isGlobalFree || (fleteFreeMin > 0 && qty >= fleteFreeMin);
                    if (!isFleteFreeItem) {
                        allItemsFleteFree = false;
                    }

                    // Calcular bultos estimados SOLO para los productos que NO tienen envío gratis
                    if (!isFlexFreeItem) {
                        totalLogisticaPackages += logMax > 0 ? Math.ceil(qty / logMax) : 1;
                    }
                    if (!isFleteFreeItem) {
                        totalFletePackages += fleteMax > 0 ? Math.ceil(qty / fleteMax) : 1;
                    }
                });

                let isFlexFreeByQty = allItemsFlexFree;
                let isFleteFreeByQty = allItemsFleteFree;

                // Cotizar envío según CP guardado
                const userZip = (userData.zipCode || '').trim();
                let cpLookupRes = null;
                if (userZip && window.lookupPostalCode) {
                    cpLookupRes = window.lookupPostalCode(userZip);
                }

                const hasValidCp = !!(cpLookupRes && cpLookupRes.hasLocalMatch !== false);

                let flexRate = hasValidCp ? (cpLookupRes?.logistica?.cost !== undefined ? cpLookupRes.logistica.cost : null) : null;
                let fleteRate = hasValidCp ? (cpLookupRes?.flete?.cost !== undefined ? cpLookupRes.flete.cost : null) : null;

                if (cpLookupRes && hasValidCp) {
                    if (cpLookupRes.logistica?.active === false || flexRate === null || flexRate <= 0 || cpLookupRes.logistica?.zoneKey === 'resto_provincias') logisticaAvailable = false;
                    if (cpLookupRes.flete?.active === false || fleteRate === null || fleteRate <= 0 || cpLookupRes.flete?.zoneKey === 'flete_fuera_rango') fleteAvailable = false;
                } else {
                    logisticaAvailable = false;
                    fleteAvailable = false;
                }

                isFlexFreeByQty = !!(hasValidCp && logisticaAvailable && allItemsFlexFree);
                isFleteFreeByQty = !!(hasValidCp && fleteAvailable && allItemsFleteFree);

                const totalFlexCost = isFlexFreeByQty ? 0 : ((hasValidCp && logisticaAvailable) ? flexRate * Math.max(1, totalLogisticaPackages) : null);
                const totalFleteCost = isFleteFreeByQty ? 0 : ((hasValidCp && fleteAvailable) ? fleteRate * Math.max(1, totalFletePackages) : null);

                // Determinar opción seleccionada por defecto
                let defaultSelMode = 'externa';
                if (hasValidCp) {
                    if (isFlexFreeByQty && logisticaAvailable) {
                        defaultSelMode = 'flex';
                    } else if (isFleteFreeByQty && fleteAvailable) {
                        defaultSelMode = 'flete';
                    } else if (logisticaAvailable) {
                        defaultSelMode = 'flex';
                    } else if (fleteAvailable) {
                        defaultSelMode = 'flete';
                    }
                }

                const totalItemsQty = cartItems.reduce((acc, item) => acc + (item.qty || 1), 0);

                cartListHTML = `
                    <div style="display:flex; flex-direction:column; gap:0; margin-top:0.5rem;">
                        <div class="cart-section-title">
                            <span>Productos en tu carrito (${cartItems.length})</span>
                            <span style="font-size:0.78rem; color:#64748b; font-weight:600;">${totalItemsQty} ${totalItemsQty === 1 ? 'unidad' : 'unidades'}</span>
                        </div>

                        ${cartItems.map((item, idx) => {
                            const unitPrice = item.price || null;
                            const subtotal  = unitPrice ? unitPrice * (item.qty || 1) : null;
                            const variantDetails = [
                                item.acabado && item.acabado !== 'Único' ? `Acabado: <strong>${item.acabado}</strong>` : '',
                                item.medida ? `Medida: <strong>${item.medida}</strong>` : '',
                                item.opcion ? `${item.opcionLabel || 'Opción'}: <strong>${item.opcion}</strong>` : ''
                            ].filter(Boolean).join(' · ');

                            return `
                            <div class="cart-item-row">
                                <!-- Fila superior: thumb + datos + borrar -->
                                <div class="cart-item-top">
                                    <div class="cart-item-clickable-area" data-id="${item.id}" data-acabado="${item.acabado}" data-medida="${item.medida || ''}" data-opcion="${item.opcion || ''}" title="Ver producto">
                                        <div class="cart-item-thumb" style="background-image: url('${window.getThumbUrl ? window.getThumbUrl(item.image) : item.image}');"></div>
                                        <div class="cart-item-details">
                                            <h5>${item.title}</h5>
                                            ${variantDetails ? `<p>${variantDetails}</p>` : ''}
                                            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                                                <span class="item-tag">${item.catName}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <button type="button" class="cart-item-del-btn" data-index="${idx}" title="Quitar del carrito">
                                        <span class="material-symbols-outlined" style="font-size: 18px;">delete</span>
                                    </button>
                                </div>
                                <!-- Fila inferior: precio + qty + subtotal -->
                                <div class="cart-item-bottom">
                                    ${unitPrice
                                        ? `<span class="cart-item-unit-price">${formatter.format(unitPrice)} c/u</span>`
                                        : `<span class="cart-item-no-price">Precio a consultar</span>`
                                    }
                                    <div class="cart-item-qty-control">
                                        <button type="button" class="qty-btn qty-minus" data-index="${idx}">−</button>
                                        <span class="qty-val">${item.qty || 1}</span>
                                        <button type="button" class="qty-btn qty-plus" data-index="${idx}">+</button>
                                    </div>
                                    ${subtotal
                                        ? `<span class="cart-item-subtotal">${formatter.format(subtotal)}</span>`
                                        : `<span class="cart-item-no-price">${item.qty || 1} ${(item.qty || 1) === 1 ? 'unidad' : 'unidades'}</span>`
                                    }
                                </div>
                            </div>
                            `;
                        }).join('')}

                        <!-- Resumen Estilo Mercado Libre -->
                        <div class="ml-cart-summary-card">
                            <div class="ml-summary-header">
                                <span>Resumen de compra</span>
                                <button type="button" id="btn-edit-cart-shipping" style="background:none; border:none; color:#2563eb; font-weight:700; font-size:0.78rem; cursor:pointer; padding:0; display:flex; align-items:center; gap:3px;">
                                    <span class="material-symbols-outlined" style="font-size:16px;">edit_location</span>
                                    ${hasValidCp ? `${cpLookupRes.localidad || ('CP ' + cpLookupRes.cp)}` : '📍 Ingresar CP para cotizar envío'}
                                </button>
                            </div>

                            <div class="ml-summary-row">
                                <span>Productos (${totalItemsQty})</span>
                                <span style="font-weight:700;">${hasAnyPrice ? formatter.format(productsSubtotal) : 'A consultar'}</span>
                            </div>

                            <div style="margin: 0.75rem 0 0.5rem 0;">
                                <div style="font-size: 0.78rem; font-weight: 800; color: #475569; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 6px;">
                                    Seleccionar forma de envío:
                                </div>
                                <div class="ml-shipping-options-group">
                                    <!-- Opción Flex -->
                                    <label class="ml-shipping-card ${defaultSelMode === 'flex' ? 'selected' : ''} ${hasValidCp && logisticaAvailable ? '' : 'disabled'}" id="lbl-ship-flex">
                                        <div class="ml-shipping-left">
                                            <input type="radio" name="cart-selected-shipping" value="flex" class="ml-shipping-radio" ${defaultSelMode === 'flex' ? 'checked' : ''} ${hasValidCp && logisticaAvailable ? '' : 'disabled'}>
                                            <div>
                                                <div class="ml-shipping-title">
                                                    📦 Logística Flex / Express
                                                    ${isFlexFreeByQty ? '<span class="ml-shipping-badge-free" style="background:#dcfce7; color:#166534;">¡Envío GRATIS!</span>' : '<span class="ml-shipping-badge-free">Rápido</span>'}
                                                </div>
                                                <div class="ml-shipping-sub">
                                                    ${hasValidCp ? (logisticaAvailable ? (isFlexFreeByQty ? '¡Entrega bonificada por cantidad!' : `Entrega a domicilio (${totalLogisticaPackages > 1 ? totalLogisticaPackages + ' bultos' : 'bulto estándar'})`) : 'Cotizamos a medida por WhatsApp (Interior / Expreso)') : 'Ingresá tu CP para cotizar'}
                                                </div>
                                            </div>
                                        </div>
                                        <div class="ml-shipping-price ${isFlexFreeByQty ? 'free' : ''}">
                                            ${hasValidCp ? (logisticaAvailable ? (isFlexFreeByQty ? 'Gratis' : formatter.format(totalFlexCost)) : 'N/D') : 'Ingresar CP'}
                                        </div>
                                    </label>

                                    <!-- Opción Flete Propio -->
                                    <label class="ml-shipping-card ${defaultSelMode === 'flete' ? 'selected' : ''} ${hasValidCp && fleteAvailable ? '' : 'disabled'}" id="lbl-ship-flete">
                                        <div class="ml-shipping-left">
                                            <input type="radio" name="cart-selected-shipping" value="flete" class="ml-shipping-radio" ${defaultSelMode === 'flete' ? 'checked' : ''} ${hasValidCp && fleteAvailable ? '' : 'disabled'}>
                                            <div>
                                                <div class="ml-shipping-title">
                                                    🚛 Flete Propio
                                                    ${isFleteFreeByQty ? '<span class="ml-shipping-badge-free" style="background:#dcfce7; color:#166534;">¡Envío GRATIS por volumen!</span>' : ''}
                                                </div>
                                                <div class="ml-shipping-sub">
                                                    ${hasValidCp ? (fleteAvailable ? (isFleteFreeByQty ? '¡Flete bonificado por cantidad!' : `Transporte directo (${totalFletePackages > 1 ? totalFletePackages + ' bultos/fletes' : 'flete directo'})`) : 'Cotizamos a medida por WhatsApp (Interior / Expreso)') : 'Ingresá tu CP para cotizar'}
                                                </div>
                                            </div>
                                        </div>
                                        <div class="ml-shipping-price ${isFleteFreeByQty ? 'free' : ''}">
                                            ${hasValidCp ? (fleteAvailable ? (isFleteFreeByQty ? 'Gratis' : formatter.format(totalFleteCost)) : 'N/D') : 'Ingresar CP'}
                                        </div>
                                    </label>

                                    <!-- Opción Logística Externa / Consultar -->
                                    <label class="ml-shipping-card ${defaultSelMode === 'externa' ? 'selected' : ''}" id="lbl-ship-externa">
                                        <div class="ml-shipping-left">
                                            <input type="radio" name="cart-selected-shipping" value="externa" class="ml-shipping-radio" ${defaultSelMode === 'externa' ? 'checked' : ''}>
                                            <div>
                                                <div class="ml-shipping-title">
                                                    🚚 Logística Externa / Expreso (Interior)
                                                </div>
                                                <div class="ml-shipping-sub">
                                                    Vía Cargo, Andreani o Expreso a convenir por WhatsApp
                                                </div>
                                            </div>
                                        </div>
                                        <div class="ml-shipping-price free">
                                            A consultar
                                        </div>
                                    </label>

                                    <!-- Opción Retiro en Taller -->
                                    <label class="ml-shipping-card" id="lbl-ship-pickup">
                                        <div class="ml-shipping-left">
                                            <input type="radio" name="cart-selected-shipping" value="pickup" class="ml-shipping-radio">
                                            <div>
                                                <div class="ml-shipping-title">
                                                    🏪 Retiro Gratis en Taller (Hurlingham)
                                                </div>
                                                <div class="ml-shipping-sub">
                                                    Coordinamos horario de retiro sin costo adicional
                                                </div>
                                            </div>
                                        </div>
                                        <div class="ml-shipping-price free">
                                            Gratis
                                        </div>
                                    </label>
                                </div>
                            </div>

                            <div style="margin-top: 0.75rem; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 0.5rem 0.75rem; display: flex; align-items: center; gap: 8px;">
                                <span class="material-symbols-outlined" style="font-size: 18px; color: #0284c7;">schedule</span>
                                <div style="font-size: 0.75rem; color: #334155; font-weight: 600;">
                                    Elaboración estimada en taller: <strong>7 a 10 días hábiles</strong>
                                </div>
                            </div>

                            ${cartTotalSavings > 0 ? `
                            <div class="cart-savings-banner" style="background: linear-gradient(135deg, #f0fdf4, #dcfce7); border: 1.5px solid #86efac; border-radius: 10px; padding: 0.6rem 0.85rem; margin-top: 0.75rem; display: flex; align-items: center; gap: 8px; font-size: 0.82rem; color: #166534; font-weight: 700;">
                                <span class="material-symbols-outlined" style="font-size: 19px; color: #15803d; flex-shrink: 0;">savings</span>
                                <span>¡Estás ahorrando <strong>${formatter.format(cartTotalSavings)}</strong> en este pedido!</span>
                            </div>
                            ` : ''}

                            <div class="ml-summary-row total-row">
                                <span>Total a pagar</span>
                                <span id="cart-grand-total-val" style="color:#0f172a;">
                                    ${hasAnyPrice ? formatter.format(productsSubtotal + (defaultSelMode === 'flex' ? totalFlexCost : (defaultSelMode === 'flete' ? totalFleteCost : 0))) : 'A consultar'}
                                </span>
                            </div>
                        </div>

                        <!-- Acciones Principales -->
                        <div class="cart-actions-bar">
                            <button type="button" id="btn-cart-buy-now" class="cart-btn-buy">
                                <span class="material-symbols-outlined" style="font-size:22px;">shopping_cart_checkout</span>
                                COMPRAR YA
                            </button>
                            <button type="button" id="btn-cart-consult-wa" class="cart-btn-consult">
                                <span class="material-symbols-outlined" style="font-size:20px; color:#c0510a;">chat</span>
                                Consultar por WhatsApp
                            </button>
                            <!-- Punto 68: Botón Compartir Carrito / Presupuesto -->
                            <button type="button" id="btn-cart-share-quote" style="display: flex; align-items: center; justify-content: center; gap: 8px; background: #f8fafc; color: #1e293b; border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 0.75rem 1rem; font-size: 0.9rem; font-weight: 700; cursor: pointer; transition: all 0.2s ease; width: 100%;" onmouseenter="this.style.background='#f1f5f9'; this.style.borderColor='#94a3b8';" onmouseleave="this.style.background='#f8fafc'; this.style.borderColor='#cbd5e1';">
                                <span class="material-symbols-outlined" style="font-size: 20px; color: #0284c7;">share</span>
                                <span>Compartir presupuesto / carrito</span>
                            </button>
                            <!-- Punto 63: Botón Seguir Comprando -->
                            <button type="button" id="btn-cart-continue-shopping" style="display: flex; align-items: center; justify-content: center; gap: 6px; background: none; border: 1.5px dashed #cbd5e1; color: #475569; border-radius: 12px; padding: 0.65rem 1rem; font-size: 0.85rem; font-weight: 700; cursor: pointer; transition: all 0.2s;" onmouseenter="this.style.borderColor='#0284c7'; this.style.color='#0284c7'; this.style.background='#f0f9ff';" onmouseleave="this.style.borderColor='#cbd5e1'; this.style.color='#475569'; this.style.background='none';">
                                <span class="material-symbols-outlined" style="font-size: 18px;">storefront</span>
                                <span>Seguir explorando productos</span>
                            </button>
                        </div>

                        <!-- Sellos de Confianza y Compra Protegida -->
                        <div class="cart-trust-badges" style="display: flex; align-items: center; justify-content: space-around; gap: 8px; margin-top: 0.85rem; padding: 0.6rem 0.5rem; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;">
                            <div style="display: flex; align-items: center; gap: 5px; font-size: 0.72rem; color: #475569; font-weight: 600;">
                                <span class="material-symbols-outlined" style="font-size: 16px; color: #0284c7;">lock</span>
                                <span>SSL Seguro</span>
                            </div>
                            <div style="display: flex; align-items: center; gap: 5px; font-size: 0.72rem; color: #475569; font-weight: 600;">
                                <span class="material-symbols-outlined" style="font-size: 16px; color: #16a34a;">verified_user</span>
                                <span>Garantía Taller</span>
                            </div>
                            <div style="display: flex; align-items: center; gap: 5px; font-size: 0.72rem; color: #475569; font-weight: 600;">
                                <span class="material-symbols-outlined" style="font-size: 16px; color: #d97706;">carpenter</span>
                                <span>Fabricantes</span>
                            </div>
                        </div>
                    </div>
                `;
            }



            let wholesaleBannerHTML = '';
            try {
                const savedWholesaleStr = localStorage.getItem('savedMayoristaCart');
                if (savedWholesaleStr) {
                    const savedWholesale = JSON.parse(savedWholesaleStr);
                    const wholesaleKeys = Object.keys(savedWholesale);
                    if (wholesaleKeys.length > 0) {
                        wholesaleBannerHTML = `
                            <div style="background: linear-gradient(135deg, #0F172A, #1E293B); padding: 1rem; border-radius: 12px; margin-bottom: 1rem; display: flex; align-items: center; justify-content: space-between; box-shadow: 0 4px 6px -1px rgba(15, 23, 42, 0.1);">
                                <div style="display: flex; align-items: center; gap: 0.75rem;">
                                    <div style="width: 36px; height: 36px; border-radius: 50%; background: rgba(16, 185, 129, 0.15); display: flex; align-items: center; justify-content: center; border: 1px solid rgba(16, 185, 129, 0.3);">
                                        <span class="material-symbols-outlined" style="color: #10B981; font-size: 20px;">local_mall</span>
                                    </div>
                                    <div>
                                        <h4 style="margin: 0; color: #F8FAFC; font-size: 0.85rem; font-weight: 600;">Pedido Mayorista Guardado</h4>
                                        <p style="margin: 2px 0 0 0; color: #94A3B8; font-size: 0.75rem;">${wholesaleKeys.length} items listos.</p>
                                    </div>
                                </div>
                                <button type="button" onclick="window.location.href='mayorista.html'" style="background: #10B981; color: #ffffff; border: none; padding: 0.4rem 0.75rem; border-radius: 6px; cursor: pointer; font-size: 0.75rem; font-weight: 700; font-family: var(--font-main);">
                                    Retomar
                                </button>
                            </div>
                        `;
                    }
                }
            } catch(e) {}

            // Cabecera limpia exclusiva de Carrito (separada de Mi Perfil) + estado de sync en la nube
            const cartPublicUser = (window.AdminAuth && typeof window.AdminAuth.getPublicUser === 'function')
                ? window.AdminAuth.getPublicUser()
                : null;

            const cartCloudBadgeHTML = cartPublicUser
                ? `<span style="display: inline-flex; align-items: center; gap: 4px; background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; border-radius: 999px; padding: 2px 9px; font-size: 0.7rem; font-weight: 800;">
                        <span class="material-symbols-outlined" style="font-size: 14px;">cloud_done</span>
                        <span>Guardado en tu cuenta</span>
                   </span>`
                : '';

            const localOrdersCount = (typeof window.getMyLocalOrders === 'function') ? window.getMyLocalOrders().length : 0;
            const cartGuestSyncBannerHTML = !cartPublicUser
                ? `<div style="background: ${localOrdersCount > 0 ? 'linear-gradient(135deg, #f0fdf4 0%, #eff6ff 100%)' : 'linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)'}; border: 1.5px solid ${localOrdersCount > 0 ? '#86efac' : '#bfdbfe'}; border-radius: 14px; padding: 0.75rem 1rem; margin-bottom: 0.95rem; display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap;">
                        <div style="display: flex; align-items: center; gap: 10px; min-width: 220px; flex: 1;">
                            <span class="material-symbols-outlined" style="color: ${localOrdersCount > 0 ? '#16a34a' : '#2563eb'}; font-size: 22px; flex-shrink: 0;">${localOrdersCount > 0 ? 'local_shipping' : 'cloud_sync'}</span>
                            <div style="font-size: 0.8rem; color: #1e293b; line-height: 1.35;">
                                ${localOrdersCount > 0
                                    ? `<strong>Tenés ${localOrdersCount} ${localOrdersCount === 1 ? 'pedido guardado' : 'pedidos guardados'} en este celular:</strong> vinculá tu cuenta de Google en 1 clic para seguir su fabricación y entrega en vivo.`
                                    : `<strong>No pierdas lo que buscás:</strong> iniciá sesión gratis con Google para guardar tu carrito entre PC y celular.`
                                }
                            </div>
                        </div>
                        <button type="button" id="btn-cart-google-sync" style="background: #ffffff; color: #0f172a; border: 1.5px solid #cbd5e1; border-radius: 999px; padding: 0.45rem 0.95rem; font-size: 0.78rem; font-weight: 800; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05); flex-shrink: 0;">
                            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"/><path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"/></svg>
                            <span>${localOrdersCount > 0 ? 'Vincular con Google' : 'Guardar con Google'}</span>
                        </button>
                   </div>`
                : '';

            const cartHeaderStripHTML = `
                <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 0.75rem;">
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <div style="width: 40px; height: 40px; border-radius: 12px; background: rgba(160, 113, 91, 0.12); color: var(--primary-color, #A0715B); display: flex; align-items: center; justify-content: center;">
                            <span class="material-symbols-outlined" style="font-size: 22px;">shopping_cart</span>
                        </div>
                        <div>
                            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                <h2 style="margin: 0; font-size: 1.25rem; font-weight: 900; color: #0f172a;">Mi Carrito</h2>
                                ${cartCloudBadgeHTML}
                            </div>
                            <p style="margin: 0; font-size: 0.78rem; color: #64748b;">Calculá envíos y finalizá tu compra</p>
                        </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                        <button type="button" id="btn-go-user-profile-from-cart" style="background: #f8fafc; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 999px; padding: 0.42rem 0.9rem; font-size: 0.78rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;">
                            <span class="material-symbols-outlined" style="font-size: 16px;">account_circle</span>
                            <span>Mi Perfil</span>
                        </button>
                        <button type="button" id="btn-go-my-orders-from-cart" style="background: #f8fafc; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 999px; padding: 0.42rem 0.9rem; font-size: 0.78rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;">
                            <span class="material-symbols-outlined" style="font-size: 16px;">shopping_bag</span>
                            <span>Mis Compras</span>
                        </button>
                    </div>
                </div>
            `;

            viewContainer.innerHTML = `
                ${wholesaleBannerHTML}
                ${cartHeaderStripHTML}
                ${cartGuestSyncBannerHTML}

                <!-- Sección de Favoritos (Carrito Integrado) -->
                <div class="cart-section" style="margin-top: 1rem;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.85rem;">
                        <h4 style="margin: 0; display: flex; align-items: center; gap: 6px;">
                            <span class="material-symbols-outlined" style="font-size:16px; color:var(--primary-color, #c0510a);">favorite</span>
                            <span>MI LISTA DE DESEOS (${cartItems.length})</span>
                        </h4>
                        ${cartItems.length > 0 ? `
                        <button type="button" id="btn-clear-cart-all" style="background: none; border: none; color: #94a3b8; font-size: 0.75rem; font-weight: 700; cursor: pointer; display: flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 6px; transition: all 0.2s;" onmouseenter="this.style.color='#ef4444'; this.style.background='#fef2f2';" onmouseleave="this.style.color='#94a3b8'; this.style.background='none';" title="Vaciar todo el carrito">
                            <span class="material-symbols-outlined" style="font-size: 15px;">delete_sweep</span>
                            <span>Vaciar carrito</span>
                        </button>
                        ` : ''}
                    </div>
                    ${cartListHTML}
                </div>

                ${cartItems.length === 0 ? '<div id="cart-empty-discovery-host"></div>' : ''}
            `;

            if (cartItems.length === 0 && typeof window.renderProductDiscoverySections === 'function') {
                const discoveryHost = document.getElementById('cart-empty-discovery-host');
                if (discoveryHost) {
                    window.renderProductDiscoverySections(discoveryHost, { idSuffix: 'cart' });
                }
            }

            // --- Accesos a secciones separadas (Mi Perfil / Mis Compras / Sync Google) ---
            document.getElementById('btn-go-user-profile-from-cart')?.addEventListener('click', () => {
                if (window.UserProfileDrawer && typeof window.UserProfileDrawer.open === 'function') { window.UserProfileDrawer.open(); } else if (typeof window.openUserProfileModal === 'function') { window.openUserProfileModal(); } else if (typeof window.ensureUserProfileModalLoaded === 'function') { window.ensureUserProfileModalLoaded().then(() => { if (window.UserProfileDrawer) window.UserProfileDrawer.open(); else if (typeof window.openUserProfileModal === 'function') window.openUserProfileModal(); }); } else if (window.navigateToView) { window.navigateToView('view-user-profile'); }
            });
            const btnCartSync = document.getElementById('btn-cart-google-sync');
            if (btnCartSync) {
                btnCartSync.addEventListener('click', async () => {
                    if (!window.AdminAuth || typeof window.AdminAuth.loginPublicStoreWithGoogle !== 'function') return;
                    btnCartSync.disabled = true;
                    btnCartSync.style.opacity = '0.7';
                    try {
                        await window.AdminAuth.loginPublicStoreWithGoogle();
                        renderPerfilCarritoView();
                    } catch (err) {
                        btnCartSync.disabled = false;
                        btnCartSync.style.opacity = '1';
                    }
                });
            }
            document.getElementById('btn-go-my-orders-from-cart')?.addEventListener('click', () => {
                if (window.navigateToView) window.navigateToView('view-my-orders');
            });

            // --- Registrar Eventos del Carrito ---
            
            // Navegación al hacer clic en el área del producto (Variants Aware)
            viewContainer.querySelectorAll('.cart-item-clickable-area').forEach(el => {
                el.addEventListener('click', () => {
                    try {
                        const prodId = el.dataset.id;
                        const acabado = el.dataset.acabado;
                        const medida = el.dataset.medida || '';
                        const opcion = el.dataset.opcion || '';
                        if (window.findProductById && window.showProductDetail) {
                            const found = window.findProductById(prodId);
                            if (found) {
                                window.showProductDetail(found.product, found.catName, acabado, medida, opcion);
                            }
                        }
                    } catch (err) {
                        console.error('[Carrito Module] Error navigating to product:', err);
                    }
                });
            });

            // Controles de cantidad (Mínimo 1, Máximo 50)
            viewContainer.querySelectorAll('.qty-minus').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    try {
                        e.stopPropagation();
                        const index = parseInt(btn.dataset.index);
                        if (index >= 0 && index < cartItems.length) {
                            let currentQty = cartItems[index].qty || 1;
                            if (currentQty > 1) {
                                cartItems[index].qty = currentQty - 1;
                                saveCartItems();
                                renderPerfilCarritoView();
                            }
                        }
                    } catch (err) {
                        console.error('[Carrito Module] Error decrementing quantity:', err);
                    }
                });
            });

            viewContainer.querySelectorAll('.qty-plus').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    try {
                        e.stopPropagation();
                        const index = parseInt(btn.dataset.index);
                        if (index >= 0 && index < cartItems.length) {
                            let currentQty = cartItems[index].qty || 1;
                            if (currentQty < 50) {
                                cartItems[index].qty = currentQty + 1;
                                saveCartItems();
                                renderPerfilCarritoView();
                            }
                        }
                    } catch (err) {
                        console.error('[Carrito Module] Error incrementing quantity:', err);
                    }
                });
            });

            // Punto 56: Botón Vaciar Todo el Carrito
            const btnClearAll = viewContainer.querySelector('#btn-clear-cart-all');
            if (btnClearAll) {
                btnClearAll.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const confirmClear = window.confirm('¿Seguro que querés vaciar todos los productos del carrito?');
                    if (confirmClear) {
                        cartItems = [];
                        saveCartItems();
                        renderPerfilCarritoView();
                        const toast = document.getElementById('admin-toast');
                        if (toast) {
                            toast.textContent = "🗑️ Carrito vaciado";
                            toast.classList.add('show');
                            setTimeout(() => toast.classList.remove('show'), 2000);
                        }
                    }
                });
            }

            // Quitar de la lista de deseos
            viewContainer.querySelectorAll('.cart-item-del-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    try {
                        e.stopPropagation();
                        const index = parseInt(btn.dataset.index);
                        if (index >= 0 && index < cartItems.length) {
                            cartItems.splice(index, 1);
                            saveCartItems();
                            renderPerfilCarritoView();
                        }
                    } catch (err) {
                        console.error('[Carrito Module] Error removing item:', err);
                    }
                });
            });

            // --- MEJORAS UX/UI (Propuesta 14) ---
            // Formulario de Envío rápido en Carrito
            const btnEditShipping = document.getElementById('btn-edit-cart-shipping');
            if (btnEditShipping) {
                btnEditShipping.addEventListener('click', () => {
                    let formOverlay = document.getElementById('cart-shipping-modal');
                    if (!formOverlay) {
                        formOverlay = document.createElement('div');
                        formOverlay.id = 'cart-shipping-modal';
                        formOverlay.style.cssText = `
                            position: fixed;
                            top: 0;
                            left: 0;
                            width: 100vw;
                            height: 100vh;
                            background: rgba(15, 23, 42, 0.6);
                            z-index: 99999;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            backdrop-filter: blur(4px);
                        `;
                        formOverlay.innerHTML = `
                            <div style="background: white; width: 90%; max-width: 400px; padding: 1.5rem; border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.15); display: flex; flex-direction: column; gap: 1rem; box-sizing: border-box; font-family: var(--font-main);">
                                <h3 style="margin: 0; font-size: 1.1rem; font-weight: 700; color: #1e293b; display: flex; align-items: center; gap: 6px;">
                                    <span class="material-symbols-outlined" style="color: var(--primary-color, #c0510a);">local_shipping</span>
                                    Datos de Envío
                                </h3>
                                <div style="display:flex; flex-direction:column; gap:4px;">
                                    <label style="font-size:0.75rem; font-weight:600; color:#475569;">Nombre y Apellido</label>
                                    <input type="text" id="cart-ship-name" placeholder="ej: Juan Pérez" style="padding:0.5rem 0.7rem; font-size:0.85rem; border:1.5px solid #cbd5e1; border-radius:8px; width:100%; box-sizing:border-box;">
                                </div>
                                <div style="display:flex; flex-direction:column; gap:4px;">
                                    <label style="font-size:0.75rem; font-weight:600; color:#475569;">Domicilio Particular Completo</label>
                                    <input type="text" id="cart-ship-address" placeholder="ej: Av. Vergara 1234, e/ Paso y Arenales" style="padding:0.5rem 0.7rem; font-size:0.85rem; border:1.5px solid #cbd5e1; border-radius:8px; width:100%; box-sizing:border-box;">
                                </div>
                                <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                                    <div style="display:flex; flex-direction:column; gap:4px;">
                                        <label style="font-size:0.75rem; font-weight:600; color:#475569;">Código Postal</label>
                                        <input type="text" id="cart-ship-cp" placeholder="ej: 1712" value="${userData.zipCode || ''}" style="padding:0.5rem 0.7rem; font-size:0.85rem; border:1.5px solid #cbd5e1; border-radius:8px; width:100%; box-sizing:border-box;">
                                    </div>
                                    <div style="display:flex; flex-direction:column; gap:4px;">
                                        <label style="font-size:0.75rem; font-weight:600; color:#475569;">Localidad</label>
                                        <input type="text" id="cart-ship-locality" placeholder="ej: Hurlingham" style="padding:0.5rem 0.7rem; font-size:0.85rem; border:1.5px solid #cbd5e1; border-radius:8px; width:100%; box-sizing:border-box;">
                                    </div>
                                </div>
                                <div style="display:flex; flex-direction:column; gap:4px;">
                                    <label style="font-size:0.75rem; font-weight:600; color:#475569;">Provincia</label>
                                    <input type="text" id="cart-ship-province" placeholder="ej: Buenos Aires" style="padding:0.5rem 0.7rem; font-size:0.85rem; border:1.5px solid #cbd5e1; border-radius:8px; width:100%; box-sizing:border-box;">
                                </div>
                                <div style="display:flex; flex-direction:column; gap:4px;">
                                    <label style="font-size:0.75rem; font-weight:600; color:#475569;">Correo Electrónico (para seguimiento)</label>
                                    <input type="email" id="cart-ship-email" placeholder="ej: tunombre@gmail.com" style="padding:0.5rem 0.7rem; font-size:0.85rem; border:1.5px solid #cbd5e1; border-radius:8px; width:100%; box-sizing:border-box;">
                                </div>
                                <div style="display:flex; gap: 8px; justify-content: flex-end; margin-top: 0.5rem;">
                                    <button type="button" id="btn-cancel-cart-ship" style="padding: 0.5rem 1rem; font-size: 0.85rem; background: #e2e8f0; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; color: #475569; font-family: var(--font-main);">Cancelar</button>
                                    <button type="button" id="btn-save-cart-ship" style="padding: 0.5rem 1rem; font-size: 0.85rem; background: var(--primary-color, #c0510a); border: none; border-radius: 8px; font-weight: 600; cursor: pointer; color: white; font-family: var(--font-main);">Guardar</button>
                                </div>
                            </div>
                        `;
                        document.body.appendChild(formOverlay);

                        const cpInput = formOverlay.querySelector('#cart-ship-cp');
                        const locInput = formOverlay.querySelector('#cart-ship-locality');
                        const provInput = formOverlay.querySelector('#cart-ship-province');

                        let timer = null;
                        cpInput?.addEventListener('input', () => {
                            clearTimeout(timer);
                            timer = setTimeout(() => {
                                const val = cpInput.value.trim();
                                if (val.length >= 3 && window.lookupPostalCode) {
                                    const res = window.lookupPostalCode(val);
                                    if (res) {
                                        if (res.localidad) locInput.value = res.localidad;
                                        if (res.provincia) provInput.value = res.provincia;
                                    }
                                }
                            }, 300);
                        });
                        
                        formOverlay.querySelector('#btn-cancel-cart-ship').addEventListener('click', () => {
                            formOverlay.style.display = 'none';
                        });
                        
                        formOverlay.querySelector('#btn-save-cart-ship').addEventListener('click', () => {
                            const nameVal = formOverlay.querySelector('#cart-ship-name').value.trim();
                            const addrVal = formOverlay.querySelector('#cart-ship-address').value.trim();
                            const cpVal = formOverlay.querySelector('#cart-ship-cp').value.trim();
                            const locVal = formOverlay.querySelector('#cart-ship-locality').value.trim();
                            const provVal = formOverlay.querySelector('#cart-ship-province').value.trim();
                            const emailVal = formOverlay.querySelector('#cart-ship-email')?.value.trim() || '';
                            
                            // Guardar datos
                            userData.name = nameVal;
                            userData.address = addrVal;
                            userData.zipCode = cpVal;
                            userData.locality = locVal;
                            userData.province = provVal;
                            userData.email = emailVal;
                            saveUserData();

                            if (window.UserDataManager && typeof window.UserDataManager.save === 'function') {
                                _syncingCartCp = true;
                                try {
                                    window.UserDataManager.save({
                                        name: nameVal,
                                        address: addrVal,
                                        zipCode: cpVal,
                                        locality: locVal,
                                        province: provVal,
                                        email: emailVal
                                    });
                                } finally {
                                    _syncingCartCp = false;
                                }
                            }
                            
                            formOverlay.style.display = 'none';
                            renderPerfilCarritoView();
                        });
                    }
                    
                    formOverlay.querySelector('#cart-ship-name').value = userData.name || '';
                    formOverlay.querySelector('#cart-ship-address').value = userData.address || '';
                    formOverlay.querySelector('#cart-ship-cp').value = userData.zipCode || '';
                    formOverlay.querySelector('#cart-ship-locality').value = userData.locality || '';
                    formOverlay.querySelector('#cart-ship-province').value = userData.province || '';
                    if (formOverlay.querySelector('#cart-ship-email')) formOverlay.querySelector('#cart-ship-email').value = userData.email || '';
                    formOverlay.style.display = 'flex';
                });
            }

            // --- Manejo de la Selección de Envío en Resumen ML ---
            const shipCards = viewContainer.querySelectorAll('.ml-shipping-card');
            const totalValEl = viewContainer.querySelector('#cart-grand-total-val');
            const formatter = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0 });

            function recalculateMLTotal() {
                if (!totalValEl) return;
                let productsSubtotal = 0;
                let hasAnyPrice = false;
                cartItems.forEach(item => {
                    if (item.price) {
                        productsSubtotal += item.price * (item.qty || 1);
                        hasAnyPrice = true;
                    }
                });

                const checkedRadio = viewContainer.querySelector('input[name="cart-selected-shipping"]:checked');
                const shipMode = checkedRadio ? checkedRadio.value : 'flex';

                let shipCost = 0;
                const userZip = (userData.zipCode || '').trim();
                let cpLookupRes = null;
                if (userZip && window.lookupPostalCode) {
                    cpLookupRes = window.lookupPostalCode(userZip);
                }

                const hasValidCp = !!(cpLookupRes && cpLookupRes.hasLocalMatch !== false);

                let flexRate = hasValidCp ? (cpLookupRes?.logistica?.cost || 0) : 0;
                let fleteRate = hasValidCp ? (cpLookupRes?.flete?.cost || 0) : 0;

                let totalLogisticaPackages = 0;
                let totalFletePackages = 0;
                let allItemsFlexFree = cartItems.length > 0;
                let allItemsFleteFree = cartItems.length > 0;

                cartItems.forEach(item => {
                    const qty = item.qty || 1;
                    const origProd = findCartProductDetails(item);
                    let shipConf = origProd?.shippingConfig || item.shippingConfig || {};

                    let itemVariantObj = null;
                    if (origProd) {
                        const itemAcabadoStr = (item.acabado || '').trim();
                        const itemMedidaStr = (item.medida || '').trim();
                        if (origProd.acabados_groups && Array.isArray(origProd.acabados_groups)) {
                            let matchingGrp = origProd.acabados_groups.find(g => (g.acabado_name || '').trim() === itemAcabadoStr) || origProd.acabados_groups[0];
                            if (matchingGrp && matchingGrp.medidas_variants) {
                                itemVariantObj = matchingGrp.medidas_variants.find(m => (m.medida || '').trim() === itemMedidaStr);
                            }
                        }
                        if (!itemVariantObj && origProd.medidas_variants && Array.isArray(origProd.medidas_variants)) {
                            itemVariantObj = origProd.medidas_variants.find(m => (m.medida || '').trim() === itemMedidaStr);
                        }
                    }

                    if (itemVariantObj) {
                        const vShipConf = itemVariantObj.shippingConfig || {};
                        shipConf = {
                            ...shipConf,
                            ...vShipConf,
                            logisticaMaxUnits: vShipConf.logisticaMaxUnits !== undefined ? vShipConf.logisticaMaxUnits : (itemVariantObj.logisticaMaxUnits !== undefined ? itemVariantObj.logisticaMaxUnits : shipConf.logisticaMaxUnits),
                            logisticaFreeMinUnits: vShipConf.logisticaFreeMinUnits !== undefined ? vShipConf.logisticaFreeMinUnits : (itemVariantObj.logisticaFreeMinUnits !== undefined ? itemVariantObj.logisticaFreeMinUnits : shipConf.logisticaFreeMinUnits),
                            fleteMaxUnits: vShipConf.fleteMaxUnits !== undefined ? vShipConf.fleteMaxUnits : (itemVariantObj.fleteMaxUnits !== undefined ? itemVariantObj.fleteMaxUnits : shipConf.fleteMaxUnits),
                            fleteFreeMinUnits: vShipConf.fleteFreeMinUnits !== undefined ? vShipConf.fleteFreeMinUnits : (itemVariantObj.fleteFreeMinUnits !== undefined ? itemVariantObj.fleteFreeMinUnits : shipConf.fleteFreeMinUnits)
                        };
                    }
                    const logMax = parseInt(shipConf.logisticaMaxUnits) || 0;
                    const fleteMax = parseInt(shipConf.fleteMaxUnits) || 0;
                    const isGlobalFree = !!(shipConf.isFreeShipping || shipConf.isFree || origProd?.shippingType === 'free' || item.shippingType === 'free');

                    const logFreeMin = parseInt(shipConf.logisticaFreeMinUnits) || 0;
                    const isFlexFreeItem = isGlobalFree || (logFreeMin > 0 && qty >= logFreeMin);
                    if (!isFlexFreeItem) allItemsFlexFree = false;

                    const fleteFreeMin = parseInt(shipConf.fleteFreeMinUnits) || 0;
                    const isFleteFreeItem = isGlobalFree || (fleteFreeMin > 0 && qty >= fleteFreeMin);
                    if (!isFleteFreeItem) allItemsFleteFree = false;

                    if (!isFlexFreeItem) {
                        totalLogisticaPackages += logMax > 0 ? Math.ceil(qty / logMax) : 1;
                    }
                    if (!isFleteFreeItem) {
                        totalFletePackages += fleteMax > 0 ? Math.ceil(qty / fleteMax) : 1;
                    }
                });

                const isFlexFreeByQty = !!(hasValidCp && flexRate > 0 && allItemsFlexFree);
                const isFleteFreeByQty = !!(hasValidCp && fleteRate > 0 && allItemsFleteFree);

                if (hasValidCp && shipMode === 'flex') {
                    shipCost = isFlexFreeByQty ? 0 : (flexRate * Math.max(1, totalLogisticaPackages));
                } else if (hasValidCp && shipMode === 'flete') {
                    shipCost = isFleteFreeByQty ? 0 : (fleteRate * Math.max(1, totalFletePackages));
                } else {
                    shipCost = 0;
                }

                if (hasAnyPrice) {
                    totalValEl.textContent = formatter.format(productsSubtotal + shipCost);
                } else {
                    totalValEl.textContent = 'A consultar';
                }
            }

            shipCards.forEach(card => {
                card.addEventListener('click', (e) => {
                    if (card.classList.contains('disabled')) return;
                    const radio = card.querySelector('input[type="radio"]');
                    if (radio && !radio.disabled) {
                        radio.checked = true;
                        shipCards.forEach(c => c.classList.remove('selected'));
                        card.classList.add('selected');
                        recalculateMLTotal();
                    }
                });
            });

            // --- Botón COMPRAR YA (Dispara Wizard showProductPaymentModal) ---
            const btnCartBuyNow = document.getElementById('btn-cart-buy-now');
            if (btnCartBuyNow) {
                btnCartBuyNow.addEventListener('click', () => {
                    triggerCartCheckout();
                });
            }

            // --- Botón Consultar por WhatsApp ---
            const btnCartConsultWa = document.getElementById('btn-cart-consult-wa');
            if (btnCartConsultWa) {
                btnCartConsultWa.addEventListener('click', () => {
                    loadUserData();
                    if (cartItems.length === 0) return;

                    const phone = '5491167007723';
                    const formatter = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0 });

                    let lines = [];
                    lines.push("*CONSULTA Y PRESUPUESTO DE CARRITO*");
                    lines.push("--------------------------------------");

                    // 1. Detalle de productos
                    let productsSubtotal = 0;
                    let hasAnyPrice = false;

                    lines.push("*Productos:*");
                    cartItems.forEach(item => {
                        const qty = item.qty || 1;
                        const unitPrice = item.price || null;
                        let subtotalText = "";

                        if (unitPrice) {
                            const subtotal = unitPrice * qty;
                            productsSubtotal += subtotal;
                            hasAnyPrice = true;
                            subtotalText = ` -> *${formatter.format(subtotal)}*`;
                        } else {
                            subtotalText = " _(Precio a consultar)_";
                        }

                        let variantDetails = [];
                        if (item.acabado && item.acabado !== 'Único') variantDetails.push(`Acabado: ${item.acabado}`);
                        if (item.medida) variantDetails.push(`Medida: ${item.medida}`);
                        if (item.opcion) variantDetails.push(`${item.opcionLabel || 'Opción'}: ${item.opcion}`);

                        const variantStr = variantDetails.length > 0 ? `\n   └ _${variantDetails.join(' · ')}_` : '';

                        let itemUrlStr = '';
                        try {
                            if (window.TarimaShortener && typeof window.TarimaShortener.encodeShortCode === 'function') {
                                const shortCode = window.TarimaShortener.encodeShortCode(item.id, item.acabado, item.medida, item.opcion, true);
                                if (shortCode) {
                                    const publicOrigin = (/^https:\/\//i.test(window.location.origin) && !/localhost|127\.0\.0\.1|192\.168\./i.test(window.location.origin))
                                        ? (window.location.origin + window.location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, ''))
                                        : 'https://latarimadecoracion.github.io';
                                    itemUrlStr = `\n   Link: ${publicOrigin}/p/${shortCode}.html`;
                                }
                            }
                        } catch(e) {}

                        lines.push(`• *${qty}x* ${item.title}${subtotalText}${variantStr}${itemUrlStr}`);
                    });

                    lines.push("--------------------------------------");

                    // 2. Subtotal productos
                    if (hasAnyPrice) {
                        lines.push(`*Subtotal Productos:* ${formatter.format(productsSubtotal)}`);
                    }

                    // 3. Envío seleccionado
                    const checkedRadio = viewContainer.querySelector('input[name="cart-selected-shipping"]:checked');
                    const selectedShipVal = checkedRadio ? checkedRadio.value : 'flex';

                    const userZip = (userData.zipCode || '').trim();
                    let cpLookupRes = null;
                    if (userZip && window.lookupPostalCode) {
                        cpLookupRes = window.lookupPostalCode(userZip);
                    }
                    const hasValidCp = !!(cpLookupRes && cpLookupRes.hasLocalMatch !== false);

                    let totalLogisticaPackages = 0;
                    let totalFletePackages = 0;
                    let isFleteFreeByQty = false;
                    let isFlexFreeByQty = false;

                    cartItems.forEach(item => {
                        const qty = item.qty || 1;
                        const origProd = findCartProductDetails(item);
                        const shipConf = origProd?.shippingConfig || item.shippingConfig || {};
                        const logMax = parseInt(shipConf.logisticaMaxUnits) || 0;
                        const fleteMax = parseInt(shipConf.fleteMaxUnits) || 0;

                        const isGlobalFree = !!(shipConf.isFreeShipping || shipConf.isFree || origProd?.shippingType === 'free' || item.shippingType === 'free');
                        const logFreeMin = parseInt(shipConf.logisticaFreeMinUnits) || 0;
                        if (isGlobalFree || (logFreeMin > 0 && qty >= logFreeMin)) isFlexFreeByQty = true;

                        const fleteFreeMin = parseInt(shipConf.fleteFreeMinUnits) || 0;
                        if (isGlobalFree || (fleteFreeMin > 0 && qty >= fleteFreeMin)) isFleteFreeByQty = true;

                        totalLogisticaPackages += logMax > 0 ? Math.ceil(qty / logMax) : 1;
                        totalFletePackages += fleteMax > 0 ? Math.ceil(qty / fleteMax) : 1;
                    });

                    let flexRate = hasValidCp ? (cpLookupRes?.logistica?.cost || 0) : 0;
                    let fleteRate = hasValidCp ? (cpLookupRes?.flete?.cost || 0) : 0;

                    let shipText = "";
                    let shipCost = 0;

                    if (selectedShipVal === 'flex') {
                        if (isFlexFreeByQty) {
                            shipText = "Logística Flex / Express: *¡GRATIS!*";
                            shipCost = 0;
                        } else if (hasValidCp) {
                            shipCost = flexRate * Math.max(1, totalLogisticaPackages);
                            shipText = `Logística Flex / Express: *${formatter.format(shipCost)}*`;
                        } else {
                            shipText = "Logística Flex / Express _(A cotizar por CP)_";
                        }
                    } else if (selectedShipVal === 'flete') {
                        if (isFleteFreeByQty) {
                            shipText = "Flete Propio: *¡GRATIS!*";
                            shipCost = 0;
                        } else if (hasValidCp) {
                            shipCost = fleteRate * Math.max(1, totalFletePackages);
                            shipText = `Flete Propio: *${formatter.format(shipCost)}*`;
                        } else {
                            shipText = "Flete Propio _(A cotizar por CP)_";
                        }
                    } else if (selectedShipVal === 'externa') {
                        shipText = "Logística Externa / Expreso _(A convenir por WhatsApp)_";
                    } else if (selectedShipVal === 'pickup') {
                        shipText = "Retiro Gratis en Taller (Hurlingham)";
                        shipCost = 0;
                    }

                    lines.push(`*Opción de Envío:* ${shipText}`);

                    // 4. Total Estimado
                    if (hasAnyPrice) {
                        const grandTotal = productsSubtotal + shipCost;
                        lines.push(`*TOTAL ESTIMADO:* *${formatter.format(grandTotal)}*`);
                    } else {
                        lines.push(`*TOTAL ESTIMADO:* A consultar`);
                    }

                    // 5. Datos del cliente (si existen)
                    let clientData = [];
                    if (userData.name) clientData.push(`• Nombre: ${userData.name}`);
                    if (userData.dni) clientData.push(`• DNI/CUIT: ${userData.dni}`);
                    if (userData.phone) clientData.push(`• Teléfono: ${userData.phone}`);
                    if (userData.zipCode) clientData.push(`• CP: ${userData.zipCode}`);
                    if (userData.locality) clientData.push(`• Localidad: ${userData.locality}`);
                    if (userData.address) clientData.push(`• Dirección: ${userData.address}`);

                    if (clientData.length > 0) {
                        lines.push("--------------------------------------");
                        lines.push("*Datos del Cliente:*");
                        lines.push(clientData.join('\n'));
                    }

                    // 6. Vacaciones si aplica
                    if (window.vacationConfig && window.vacationConfig.active) {
                        const start = window.vacationConfig.startDate || "receso";
                        const deliv = window.vacationConfig.deliveriesDate || "el regreso";
                        lines.push(`\n_(Nota: Entendido receso del ${start}, entregas desde el ${deliv})_`);
                    }

                    lines.push(`*Plazo Estimado de Elaboración:* 7 a 10 días hábiles`);

                    lines.push("\n¡Hola! Les comparto mi presupuesto del carrito. ¿Me confirman disponibilidad y los pasos a seguir?");

                    const waMsg = lines.join('\n');
                    // Punto 72: Feedback visual al abrir WhatsApp en carrito
                    const btnConsult = document.getElementById('btn-cart-consult-wa');
                    if (btnConsult) {
                        btnConsult.disabled = true;
                        btnConsult.style.opacity = '0.85';
                        btnConsult.innerHTML = '<span class="material-symbols-outlined" style="font-size:20px; animation:spin 1s linear infinite;">sync</span> Abriendo WhatsApp...';
                    }
                    setTimeout(() => {
                        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(waMsg)}`, '_blank');
                        if (btnConsult) {
                            setTimeout(() => {
                                btnConsult.disabled = false;
                                btnConsult.style.opacity = '1';
                                btnConsult.innerHTML = '<span class="material-symbols-outlined" style="font-size:20px; color:#c0510a;">chat</span> Consultar por WhatsApp';
                            }, 2000);
                        }
                    }, 350);
                });
            }

            // Punto 63: Evento Seguir Comprando
            const btnContinueShopping = document.getElementById('btn-cart-continue-shopping');
            if (btnContinueShopping) {
                btnContinueShopping.addEventListener('click', () => {
                    if (window.navigateToView) {
                        window.navigateToView('view-home');
                    }
                });
            }

            // C. Punto 68: Botón "Compartir Presupuesto / Carrito"
            const btnShareCart = document.getElementById('btn-cart-share-quote') || document.getElementById('btn-cart-share');
            if (btnShareCart) {
                btnShareCart.addEventListener('click', () => {
                    if (cartItems.length === 0) return;

                    loadUserData();
                    const formatter = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0 });

                    // Enlace directo recargable con deep-linking
                    const encodedCart = cartItems.map(item => {
                        return [
                            item.id,
                            item.qty || 1,
                            encodeURIComponent(item.acabado || 'Único'),
                            encodeURIComponent(item.medida || ''),
                            encodeURIComponent(item.opcion || '')
                        ].join(':');
                    }).join(';');

                    const publicOrigin = (/^https:\/\//i.test(window.location.origin) && !/localhost|127\.0\.0\.1|192\.168\./i.test(window.location.origin))
                        ? (window.location.origin + window.location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, ''))
                        : 'https://latarimadecoracion.github.io';
                    const shareUrl = `${publicOrigin}/?cart=${encodedCart}`;

                    // Armar texto de presupuesto completo
                    let lines = [];
                    lines.push("📋 *PRESUPUESTO LA TARIMA* 🪵");
                    lines.push("--------------------------------------");
                    lines.push("*Productos seleccionados:*");

                    let productsSubtotal = 0;
                    let hasAnyPrice = false;

                    cartItems.forEach(item => {
                        const qty = item.qty || 1;
                        const unitPrice = item.price || null;
                        let subtotalText = "";

                        if (unitPrice) {
                            const subtotal = unitPrice * qty;
                            productsSubtotal += subtotal;
                            hasAnyPrice = true;
                            subtotalText = ` -> *${formatter.format(subtotal)}*`;
                        } else {
                            subtotalText = " _(Precio a consultar)_";
                        }

                        let variantDetails = [];
                        if (item.acabado && item.acabado !== 'Único') variantDetails.push(`Acabado: ${item.acabado}`);
                        if (item.medida) variantDetails.push(`Medida: ${item.medida}`);
                        if (item.opcion) variantDetails.push(`${item.opcionLabel || 'Opción'}: ${item.opcion}`);

                        const variantStr = variantDetails.length > 0 ? `\n   └ _${variantDetails.join(' · ')}_` : '';

                        let itemUrlStr = '';
                        try {
                            if (window.TarimaShortener && typeof window.TarimaShortener.encodeShortCode === 'function') {
                                const shortCode = window.TarimaShortener.encodeShortCode(item.id, item.acabado, item.medida, item.opcion, false);
                                if (shortCode) {
                                    itemUrlStr = `\n   Link: ${publicOrigin}/p/${shortCode}.html`;
                                }
                            }
                        } catch(e) {}

                        lines.push(`• *${qty}x* ${item.title}${subtotalText}${variantStr}${itemUrlStr}`);
                    });

                    lines.push("--------------------------------------");
                    if (hasAnyPrice) {
                        lines.push(`*Total Estimado:* *${formatter.format(productsSubtotal)}*`);
                    } else {
                        lines.push("*Total Estimado:* A consultar");
                    }

                    lines.push("*Plazo Estimado de Elaboración:* 7 a 10 días hábiles");
                    lines.push("\n🛒 *Ver y abrir este carrito directamente en la web:*");
                    lines.push(shareUrl);

                    const fullBudgetMsg = lines.join('\n');

                    const showToast = (msg) => {
                        const toast = document.getElementById('admin-toast');
                        if (toast) {
                            toast.textContent = msg;
                            toast.classList.add('show');
                            setTimeout(() => toast.classList.remove('show'), 2500);
                        } else {
                            alert(msg);
                        }
                    };

                    const copyTextToClipboard = (textToCopy) => {
                        if (navigator.clipboard && navigator.clipboard.writeText) {
                            navigator.clipboard.writeText(textToCopy)
                                .then(() => showToast("📋 ¡Presupuesto copiado al portapapeles!"))
                                .catch(err => {
                                    console.warn('Clipboard fallback:', err);
                                    fallbackCopy(textToCopy);
                                });
                        } else {
                            fallbackCopy(textToCopy);
                        }

                        function fallbackCopy(text) {
                            try {
                                const textArea = document.createElement("textarea");
                                textArea.value = text;
                                textArea.style.position = "fixed";
                                textArea.style.top = "0";
                                textArea.style.left = "0";
                                textArea.style.width = "2em";
                                textArea.style.height = "2em";
                                textArea.style.padding = "0";
                                textArea.style.border = "none";
                                textArea.style.outline = "none";
                                textArea.style.boxShadow = "none";
                                textArea.style.background = "transparent";
                                document.body.appendChild(textArea);
                                textArea.focus();
                                textArea.select();
                                const successful = document.execCommand('copy');
                                document.body.removeChild(textArea);
                                if (successful) {
                                    showToast("📋 ¡Presupuesto copiado al portapapeles!");
                                } else {
                                    alert("No se pudo copiar automáticamente.");
                                }
                            } catch (err) {
                                console.error('Fallback copy failed:', err);
                            }
                        }
                    };

                    // Si soporta Share nativo (móviles y navegadores modernos)
                    if (navigator.share) {
                        navigator.share({
                            title: 'Presupuesto La Tarima',
                            text: fullBudgetMsg
                        }).catch(err => {
                            if (err && err.name !== 'AbortError') {
                                copyTextToClipboard(fullBudgetMsg);
                            }
                        });
                    } else {
                        // En desktop: copiar al portapapeles
                        copyTextToClipboard(fullBudgetMsg);
                    }
                });
            }

            } catch (e) {
            console.error('[Carrito Module] Error rendering Perfil-Carrito view:', e);
        }
    }

    function importCartFromString(cartParam) {
        if (!cartParam) return;
        try {
            const items = cartParam.split(';').map(itemStr => {
                const parts = itemStr.split(':');
                if (!parts[0]) return null;
                return {
                    id: parts[0],
                    qty: parseInt(parts[1]) || 1,
                    acabado: parts[2] ? decodeURIComponent(parts[2]) : 'Único',
                    medida: parts[3] ? decodeURIComponent(parts[3]) : '',
                    opcion: parts[4] ? decodeURIComponent(parts[4]) : ''
                };
            }).filter(Boolean);

            if (items.length === 0) return;

            // Cargar favoritos actuales
            loadCartItems();

            items.forEach(item => {
                const existingIdx = cartItems.findIndex(localItem => 
                    localItem.id === item.id && 
                    (localItem.acabado || '').trim().toLowerCase() === (item.acabado || '').trim().toLowerCase() &&
                    (localItem.medida || '').trim().toLowerCase() === (item.medida || '').trim().toLowerCase() &&
                    (localItem.opcion || '').trim().toLowerCase() === (item.opcion || '').trim().toLowerCase()
                );

                if (existingIdx !== -1) {
                    cartItems[existingIdx].qty = item.qty;
                } else {
                    if (window.findProductById) {
                        const found = window.findProductById(item.id);
                        if (found) {
                            const product = found.product;
                            let img = product.image;
                            if (product.acabados_groups) {
                                const ac = product.acabados_groups.find(g => (g.acabado_name || '').trim().toLowerCase() === (item.acabado || '').trim().toLowerCase());
                                if (ac && ac.cover_image) img = ac.cover_image;
                            }
                            const productCover = Array.isArray(img) ? img[0] : (img || 'img/logo_provisional.png');

                            cartItems.push({
                                id: item.id,
                                title: product.title,
                                acabado: item.acabado,
                                medida: item.medida,
                                opcion: item.opcion,
                                opcionLabel: product.optional_variant?.label || 'Opción',
                                image: productCover,
                                catName: found.catName,
                                qty: item.qty
                            });
                        }
                    }
                }
            });

            saveCartItems();
            
            const toast = document.getElementById('admin-toast');
            if (toast) {
                toast.textContent = `🛒 ¡Se cargaron ${items.length} productos en tu lista!`;
                toast.classList.add('show');
                setTimeout(() => toast.classList.remove('show'), 3000);
            }
            
            if (window.navigateToView) {
                window.navigateToView('view-profile');
            }

            // Limpiar parámetro de la URL
            const urlParams = new URLSearchParams(window.location.search);
            urlParams.delete('cart');
            const newQuery = urlParams.toString();
            const cleanUrl = window.location.pathname.replace(/\/index\.html$/, '/') + (newQuery ? `?${newQuery}` : '');
            window.history.replaceState({ viewId: 'view-profile' }, document.title, cleanUrl);

            // Redibujar vista
            renderPerfilCarritoView();
        } catch (e) {
            console.error('[Carrito Module] Error importing cart:', e);
        }
    }
    window.importCartFromString = importCartFromString;
    window.renderPerfilCarritoView = renderPerfilCarritoView;

    // 7. Mapeado de Inicialización y Namespace Global
    
    function updateCartItemQty(index, newQty) {
        loadCartItems();
        if (index >= 0 && index < cartItems.length) {
            const parsed = parseInt(newQty, 10);
            if (parsed > 0) {
                cartItems[index].qty = parsed;
                saveCartItems();
                renderPerfilCarritoView();
                if (window.CartDrawer && typeof window.CartDrawer.render === 'function') {
                    window.CartDrawer.render();
                }
            }
        }
    }

    function removeCartItem(index) {
        loadCartItems();
        if (index >= 0 && index < cartItems.length) {
            cartItems.splice(index, 1);
            saveCartItems();
            renderPerfilCarritoView();
            if (window.CartDrawer && typeof window.CartDrawer.render === 'function') {
                window.CartDrawer.render();
            }
        }
    }

    function triggerCartCheckout() {
        loadUserData();
        loadCartItems();
        if (!cartItems || cartItems.length === 0) {
            if (window.CartDrawer && typeof window.CartDrawer.open === 'function') {
                window.CartDrawer.open();
            }
            return;
        }
        
        const firstItem = cartItems[0];
        const origProd = findCartProductDetails(firstItem);
        const prodToUse = origProd || {
            id: firstItem.id,
            title: firstItem.title,
            price: firstItem.price,
            image: firstItem.image
        };

        const totalCartQty = cartItems.reduce((acc, i) => acc + (i.qty || 1), 0);
        let cartPriceSum = 0;
        cartItems.forEach(i => { if (i.price) cartPriceSum += i.price * (i.qty || 1); });

        const comboTitles = cartItems.map(i => {
            let titleLine = (i.qty || 1) + 'x ' + i.title + (i.acabado && i.acabado !== 'Único' ? ' - ' + i.acabado : '');
            let subDetails = [];
            if (i.medida) subDetails.push(i.medida);
            if (i.opcion) subDetails.push(i.opcion);
            const subLine = subDetails.length > 0 ? '\n   ' + subDetails.join(' - ') : '';
            return titleLine + subLine;
        }).join('\n');

        const syntheticGrupo = {
            acabado_name: 'Carrito (' + cartItems.length + ' ítems)',
            cover_image: firstItem.image
        };

        let selectedShipVal = 'flex';
        const checkedRadio = document.querySelector('input[name="cart-selected-shipping"]:checked');
        if (checkedRadio) selectedShipVal = checkedRadio.value;
        const isPickup = selectedShipVal === 'pickup';

        try {
            const currentCheckoutData = JSON.parse(localStorage.getItem('latarima_checkout_user_data') || '{}');
            currentCheckoutData.name = userData.name || currentCheckoutData.name || '';
            currentCheckoutData.phone = userData.phone || currentCheckoutData.phone || '';
            currentCheckoutData.dir = userData.address || currentCheckoutData.dir || '';
            currentCheckoutData.cp = userData.zipCode || currentCheckoutData.cp || '';
            currentCheckoutData.ciudad = userData.locality || currentCheckoutData.ciudad || '';
            currentCheckoutData.provincia = userData.province || currentCheckoutData.provincia || '';
            currentCheckoutData.email = userData.email || currentCheckoutData.email || '';
            if (!currentCheckoutData.deliveryMode) currentCheckoutData.deliveryMode = isPickup ? 'pickup' : 'shipping';
            localStorage.setItem('latarima_checkout_user_data', JSON.stringify(currentCheckoutData));
        } catch(e) {}

        let calcLogisticaAvailable = true;
        let calcFleteAvailable = true;
        let calcTotalLogisticaPackages = 0;
        let calcTotalFletePackages = 0;
        let calcAllItemsFlexFree = cartItems.length > 0;
        let calcAllItemsFleteFree = cartItems.length > 0;

        cartItems.forEach(item => {
            const qty = item.qty || 1;
            const origProd = findCartProductDetails(item);
            let shipConf = origProd?.shippingConfig || item.shippingConfig || {};

            let itemVariantObj = null;
            if (origProd) {
                const itemAcabadoStr = (item.acabado || '').trim();
                const itemMedidaStr = (item.medida || '').trim();
                if (origProd.acabados_groups && Array.isArray(origProd.acabados_groups)) {
                    let matchingGrp = origProd.acabados_groups.find(g => (g.acabado_name || '').trim() === itemAcabadoStr) || origProd.acabados_groups[0];
                    if (matchingGrp && matchingGrp.medidas_variants) {
                        itemVariantObj = matchingGrp.medidas_variants.find(m => (m.medida || '').trim() === itemMedidaStr);
                    }
                }
                if (!itemVariantObj && origProd.medidas_variants && Array.isArray(origProd.medidas_variants)) {
                    itemVariantObj = origProd.medidas_variants.find(m => (m.medida || '').trim() === itemMedidaStr);
                }
            }

            if (itemVariantObj) {
                const vShipConf = itemVariantObj.shippingConfig || {};
                shipConf = {
                    ...shipConf,
                    ...vShipConf,
                    logisticaEnabled: itemVariantObj.logisticaEnabled !== undefined ? itemVariantObj.logisticaEnabled : (vShipConf.logisticaEnabled !== undefined ? vShipConf.logisticaEnabled : shipConf.logisticaEnabled),
                    fleteEnabled: itemVariantObj.fleteEnabled !== undefined ? itemVariantObj.fleteEnabled : (vShipConf.fleteEnabled !== undefined ? vShipConf.fleteEnabled : shipConf.fleteEnabled),
                    otroEnabled: itemVariantObj.otroEnabled !== undefined ? itemVariantObj.otroEnabled : (vShipConf.otroEnabled !== undefined ? vShipConf.otroEnabled : shipConf.otroEnabled),
                    logisticaMaxUnits: vShipConf.logisticaMaxUnits !== undefined ? vShipConf.logisticaMaxUnits : (itemVariantObj.logisticaMaxUnits !== undefined ? itemVariantObj.logisticaMaxUnits : shipConf.logisticaMaxUnits),
                    logisticaFreeMinUnits: vShipConf.logisticaFreeMinUnits !== undefined ? vShipConf.logisticaFreeMinUnits : (itemVariantObj.logisticaFreeMinUnits !== undefined ? itemVariantObj.logisticaFreeMinUnits : shipConf.logisticaFreeMinUnits),
                    fleteMaxUnits: vShipConf.fleteMaxUnits !== undefined ? vShipConf.fleteMaxUnits : (itemVariantObj.fleteMaxUnits !== undefined ? itemVariantObj.fleteMaxUnits : shipConf.fleteMaxUnits),
                    fleteFreeMinUnits: vShipConf.fleteFreeMinUnits !== undefined ? vShipConf.fleteFreeMinUnits : (itemVariantObj.fleteFreeMinUnits !== undefined ? itemVariantObj.fleteFreeMinUnits : shipConf.fleteFreeMinUnits),
                    noFlex: itemVariantObj.noFlex || itemVariantObj.disableFlex
                };
            }

            if (shipConf.logisticaEnabled === false || shipConf.noFlex === true || shipConf.disableFlex === true) {
                calcLogisticaAvailable = false;
            }
            if (shipConf.fleteEnabled === false) {
                calcFleteAvailable = false;
            }

            const logMax = parseInt(shipConf.logisticaMaxUnits) || 0;
            const fleteMax = parseInt(shipConf.fleteMaxUnits) || 0;
            const isGlobalFree = !!(shipConf.isFreeShipping || shipConf.isFree || origProd?.shippingType === 'free' || item.shippingType === 'free');

            const logFreeMin = parseInt(shipConf.logisticaFreeMinUnits) || 0;
            const isFlexFreeItem = isGlobalFree || (logFreeMin > 0 && qty >= logFreeMin);
            if (!isFlexFreeItem) calcAllItemsFlexFree = false;

            const fleteFreeMin = parseInt(shipConf.fleteFreeMinUnits) || 0;
            const isFleteFreeItem = isGlobalFree || (fleteFreeMin > 0 && qty >= fleteFreeMin);
            if (!isFleteFreeItem) calcAllItemsFleteFree = false;

            if (!isFlexFreeItem) calcTotalLogisticaPackages += logMax > 0 ? Math.ceil(qty / logMax) : 1;
            if (!isFleteFreeItem) calcTotalFletePackages += fleteMax > 0 ? Math.ceil(qty / fleteMax) : 1;
        });

        const userZip = (userData.zipCode || '').trim();
        let cpLookupRes = null;
        if (userZip && window.lookupPostalCode) cpLookupRes = window.lookupPostalCode(userZip);
        const hasValidCp = !!(cpLookupRes && cpLookupRes.hasLocalMatch !== false);

        let flexRate = hasValidCp ? (cpLookupRes?.logistica?.cost !== undefined ? cpLookupRes.logistica.cost : null) : null;
        let fleteRate = hasValidCp ? (cpLookupRes?.flete?.cost !== undefined ? cpLookupRes.flete.cost : null) : null;

        if (cpLookupRes && hasValidCp) {
            if (cpLookupRes.logistica?.active === false || flexRate === null || flexRate <= 0 || cpLookupRes.logistica?.zoneKey === 'resto_provincias') calcLogisticaAvailable = false;
            if (cpLookupRes.flete?.active === false || fleteRate === null || fleteRate <= 0 || cpLookupRes.flete?.zoneKey === 'flete_fuera_rango') calcFleteAvailable = false;
        } else {
            calcLogisticaAvailable = false;
            calcFleteAvailable = false;
        }

        const isCalcFlexFree = !!(hasValidCp && calcLogisticaAvailable && calcAllItemsFlexFree);
        const isCalcFleteFree = !!(hasValidCp && calcFleteAvailable && calcAllItemsFleteFree);

        const calcTotalFlexCost = isCalcFlexFree ? 0 : ((hasValidCp && calcLogisticaAvailable) ? flexRate * Math.max(1, calcTotalLogisticaPackages) : null);
        const calcTotalFleteCost = isCalcFleteFree ? 0 : ((hasValidCp && calcFleteAvailable) ? fleteRate * Math.max(1, calcTotalFletePackages) : null);

        const cartShippingContext = {
            isCartSummary: true,
            cartItems: cartItems,
            selectedShipVal: selectedShipVal,
            totalLogisticaPackages: calcTotalLogisticaPackages,
            totalFletePackages: calcTotalFletePackages,
            logisticaAvailable: calcLogisticaAvailable,
            fleteAvailable: calcFleteAvailable,
            totalFlexCost: calcTotalFlexCost,
            totalFleteCost: calcTotalFleteCost,
            isFlexFreeByQty: isCalcFlexFree,
            isFleteFreeByQty: isCalcFleteFree
        };

        if (window.CartDrawer && typeof window.CartDrawer.close === 'function') {
            window.CartDrawer.close();
        }

        if (window.showProductPaymentModal) {
            window.showProductPaymentModal(prodToUse, syntheticGrupo, comboTitles, cartPriceSum, 1, '', '', cartShippingContext);
        } else if (window.showOfferPaymentModal) {
            window.showOfferPaymentModal(prodToUse, 1, { grupo: syntheticGrupo, medida: comboTitles, price: cartPriceSum, cartShippingContext });
        }
    }
    window.triggerCartCheckout = triggerCartCheckout;

window.CarritoModule = {
        init: function() {
            try {
                injectModuleStyles();
                loadUserData();
                loadCartItems();

                // Reemplazar comportamiento de click en la barra de navegación del Perfil
                const profileNavBtn = document.querySelector('.nav-item[data-target="view-profile"]');
                if (profileNavBtn) {
                    profileNavBtn.addEventListener('click', () => {
                        renderPerfilCarritoView();
                    });
                }

                // Escuchar carga de main.js/delegados en caso de que se navegue dinámicamente
                const origNavigate = window.navigateToView;
                if (origNavigate) {
                    window.navigateToView = function(viewId, context, isBack) {
                        try {
                            origNavigate(viewId, context, isBack);
                            if (viewId === 'view-profile') {
                                renderPerfilCarritoView();
                            }
                        } catch (err) {
                            console.error('[Carrito Module] Error in navigated view override:', err);
                        }
                    };
                }

                if (!_cpListenerRegistered) {
                    _cpListenerRegistered = true;
                    window.addEventListener('latarima:cp-updated', () => {
                        if (_syncingCartCp) return;
                        if (window.UserDataManager && typeof window.UserDataManager.get === 'function') {
                            const latest = window.UserDataManager.get();
                            if (latest && typeof latest === 'object') {
                                userData.name = latest.name || '';
                                userData.phone = latest.phone || '';
                                userData.email = latest.email || '';
                                userData.address = latest.address || '';
                                userData.locality = latest.locality || '';
                                userData.province = latest.province || '';
                                userData.zipCode = latest.zipCode || '';
                            }
                        } else {
                            loadUserData();
                        }
                        const viewProfile = document.getElementById('view-profile');
                        if (viewProfile && viewProfile.classList.contains('active')) {
                            renderPerfilCarritoView();
                        }
                    });

                    // Sincronización reactiva de precios en caliente (Cloud Delta)
                    window.addEventListener('latarima:prices-updated', (e) => {
                        const delta = (e && e.detail && e.detail.products) ? e.detail.products : null;
                        if (!delta || !Array.isArray(cartItems)) return;
                        let hasChanges = false;
                        cartItems.forEach(item => {
                            const pDelta = delta[String(item.id)];
                            if (pDelta) {
                                if (item.medida && pDelta.variants && pDelta.variants[item.medida]) {
                                    const newP = Number(pDelta.variants[item.medida].price);
                                    if (newP > 0 && newP !== item.price) {
                                        item.price = newP;
                                        hasChanges = true;
                                    }
                                } else if (pDelta.price !== undefined && pDelta.price !== null) {
                                    const newP = Number(pDelta.price);
                                    if (newP > 0 && newP !== item.price) {
                                        item.price = newP;
                                        hasChanges = true;
                                    }
                                }
                            }
                        });
                        if (hasChanges) {
                            saveCartItems();
                            renderPerfilCarritoView();
                            if (window.CartDrawer && typeof window.CartDrawer.render === 'function') window.CartDrawer.render();
                            console.log('[Carrito] ⚡ Precios del carrito sincronizados en vivo desde la nube');
                        }
                    });
                }

                // Dibujar si ya estamos cargados en la pestaña de perfil
                renderPerfilCarritoView();
                console.log('[CarritoModule] Inicializado e inyectado con éxito en completo aislamiento.');
            } catch (e) {
                console.error('[Carrito Module] Error durante la inicialización:', e);
            }
        },
        render: renderPerfilCarritoView,
        toggle: toggleProductInCart,
        getItems: function() { return cartItems; },
        updateQty: updateCartItemQty,
        removeItem: removeCartItem,
        triggerCheckout: triggerCartCheckout,
        syncFromCloud: syncCartFromCloud,
        clearLocalSessionCart: clearLocalSessionCart
    };

    // Inicializador global independiente
    window.initCarritoModule = function() {
        try {
            if (window.CarritoModule && window.CarritoModule.init) {
                window.CarritoModule.init();
            }


        } catch (e) {
            console.error('[Carrito Module] Error en initCarritoModule:', e);
        }
    };

    // Autoinicialización cuando el DOM esté listo
    try {
        if (document.readyState === 'complete' || document.readyState === 'interactive') {
            setTimeout(window.initCarritoModule, 50);
        } else {
            document.addEventListener('DOMContentLoaded', () => {
                setTimeout(window.initCarritoModule, 50);
            });
        }
    } catch (e) {
        console.error('[Carrito Module] Error configurando auto-inicialización:', e);
    }
})();
