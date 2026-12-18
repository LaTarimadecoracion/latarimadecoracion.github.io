/**
 * =============================================================================
 * js/modules/price-overlay.js
 * Motor Híbrido de Precios y Catálogo en Vivo (Cloudflare KV <-> PC Local)
 * La Tarima 2.0
 *
 * Fuente de verdad en vivo: Cloudflare Worker KV (`WORKER_URL`).
 * - Online (GitHub Pages / celular): Lee y escribe directo en Cloudflare KV.
 * - PC Local (localhost:7000): TAMBIÉN lee y escribe directo en Cloudflare KV
 *   y sincroniza automáticamente los cambios de la nube hacia los archivos
 *   físicos locales (/api/sync-from-cloud) y viceversa.
 * - Offline: Si no hay internet, encola en Outbox y sube al reconectar.
 * =============================================================================
 */

(function (window) {
    'use strict';

    const WORKER_URL = 'https://super-shadow-4ad9.latarimadecoracion.workers.dev';
    const isLocal = (typeof window !== 'undefined' && (
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname.startsWith('192.168.')
    ));
    const STORAGE_KEY = 'latarima_prices_cache';
    const OUTBOX_KEY = 'latarima_pending_cloud_sync';
    const CACHE_TTL_MS = 15 * 1000; // 15s para re-validar con Edge

    let state = {
        updatedAt: 0,
        products: {},
        deletedProducts: {},
        workshop: null,
        isLoaded: false,
        lastFetch: 0
    };

    function isAdminContext() {
        try {
            const url = new URL(window.location.href);
            if ((url.searchParams.get('view') || '').toLowerCase() === 'admin') return true;
            if (window.AdminAuth && typeof window.AdminAuth.isAuthenticated === 'function' && window.AdminAuth.isAuthenticated()) {
                return true;
            }
        } catch (_) {}
        return false;
    }

    function getAdminEmail(explicitEmail) {
        if (explicitEmail && typeof explicitEmail === 'string' && explicitEmail.trim()) {
            return explicitEmail.trim();
        }
        try {
            if (window.AdminAuth) {
                if (typeof window.AdminAuth.getUser === 'function') {
                    const u = window.AdminAuth.getUser();
                    if (u && u.email) return u.email;
                }
                if (typeof window.AdminAuth.getAdminSession === 'function') {
                    const s = window.AdminAuth.getAdminSession();
                    if (s && (s.email || s.user?.email)) return s.email || s.user.email;
                }
            }
        } catch (_) {}
        return 'admin';
    }

    /**
     * Carga inicial desde caché local (0ms de latencia)
     */
    function loadFromLocalCache() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    state.updatedAt = Number(parsed.updatedAt) || 0;
                    state.products = (parsed.products && typeof parsed.products === 'object') ? parsed.products : {};
                    state.deletedProducts = (parsed.deletedProducts && typeof parsed.deletedProducts === 'object') ? parsed.deletedProducts : {};
                    state.workshop = parsed.workshop || null;
                    state.isLoaded = true;
                    applyWorkshopCosts(state.workshop);
                    applyAllToSessionProducts();
                }
            }
        } catch (e) {
            console.warn('[PriceOverlay] Error leyendo caché local:', e);
        }
    }

    /**
     * Guarda en caché local
     */
    function saveToLocalCache() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                updatedAt: state.updatedAt,
                products: state.products,
                deletedProducts: state.deletedProducts,
                workshop: state.workshop,
                cachedAt: Date.now()
            }));
        } catch (e) {
            console.warn('[PriceOverlay] Error guardando caché local:', e);
        }
    }

    /**
     * Obtiene la cola de cambios pendientes hechos sin conexión
     */
    function getPendingOutbox() {
        try {
            const raw = localStorage.getItem(OUTBOX_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (_) {
            return null;
        }
    }

    /**
     * Guarda cambios en la cola de salida para subir cuando haya internet
     */
    function savePendingOutbox(productsDelta, workshopDelta, adminEmail, deletedProductsMap, restoreIds) {
        try {
            const current = getPendingOutbox() || {
                products: {},
                deletedProducts: {},
                restoreProductIds: [],
                workshop: null,
                adminEmail: 'admin',
                localModifiedAt: 0
            };
            const mergedProducts = { ...(current.products || {}), ...(productsDelta || {}) };
            const mergedDeleted = { ...(current.deletedProducts || {}), ...(deletedProductsMap || {}) };
            const restoreSet = new Set([...(current.restoreProductIds || []), ...(restoreIds || [])]);

            // Mantener coherencia entre productos actualizados y eliminados en cola
            Object.keys(productsDelta || {}).forEach(pid => {
                delete mergedDeleted[pid];
            });
            Object.keys(deletedProductsMap || {}).forEach(pid => {
                delete mergedProducts[pid];
                restoreSet.delete(pid);
            });

            const mergedWorkshop = workshopDelta ? { ...(current.workshop || {}), ...workshopDelta } : current.workshop;

            localStorage.setItem(OUTBOX_KEY, JSON.stringify({
                products: mergedProducts,
                deletedProducts: mergedDeleted,
                restoreProductIds: Array.from(restoreSet),
                workshop: mergedWorkshop,
                adminEmail: adminEmail || current.adminEmail || 'admin',
                localModifiedAt: Date.now()
            }));
            console.log('[PriceOverlay] 📦 Cambios guardados en cola offline. Se sincronizarán al volver la conexión.');
        } catch (e) {
            console.warn('[PriceOverlay] Error guardando cola offline:', e);
        }
    }

    function clearPendingOutbox() {
        try {
            localStorage.removeItem(OUTBOX_KEY);
        } catch (_) {}
    }

    /**
     * Aplica costos de taller dinámicos a las configuraciones globales
     */
    function applyWorkshopCosts(workshopData) {
        if (!workshopData || typeof workshopData !== 'object') return;

        if (window.cortesConfig && workshopData.cortes) {
            if (workshopData.cortes.precio_m2_venta) {
                window.cortesConfig.precios = window.cortesConfig.precios || {};
                window.cortesConfig.precios.precio_m2_venta = Number(workshopData.cortes.precio_m2_venta);
            }
            if (workshopData.cortes.minimo_corte_taller) {
                window.cortesConfig.precios = window.cortesConfig.precios || {};
                window.cortesConfig.precios.minimo_corte_taller = Number(workshopData.cortes.minimo_corte_taller);
            }
        }

        if (window.cajonesConfig && workshopData.cajones) {
            if (workshopData.cajones.minimo_cajon) {
                window.cajonesConfig.taller = window.cajonesConfig.taller || {};
                window.cajonesConfig.taller.minimo_cajon = Number(workshopData.cajones.minimo_cajon);
            }
        }
    }

    /**
     * Determina si un producto fue eliminado en la nube (tombstone más nuevo o igual al producto)
     */
    function isProductDeleted(productOrId, lastModifiedOverride) {
        const pid = (typeof productOrId === 'object' && productOrId !== null)
            ? String(productOrId.id || '').trim()
            : String(productOrId || '').trim();
        if (!pid || !state.deletedProducts) return false;
        const delTs = Number(state.deletedProducts[pid] || 0);
        if (!delTs) return false;
        const prodTs = lastModifiedOverride !== undefined
            ? Number(lastModifiedOverride || 0)
            : Number((typeof productOrId === 'object' && productOrId !== null) ? (productOrId.last_modified || 0) : 0);
        return delTs >= prodTs;
    }

    /**
     * Construye un objeto delta estandarizado para sincronizar un producto completo a la nube
     * (Soporta múltiples acabados, precios borrados/en 0, visibilidad showPrice y estado visible)
     */
    function buildProductDelta(product) {
        if (!product || !product.id) return null;
        const now = Number(product.last_modified) || Date.now();
        const hasGroups = Array.isArray(product.acabados_groups) && product.acabados_groups.length > 0;
        const rootPriceNum = (product.price !== undefined && product.price !== null && product.price !== '') ? Number(product.price) : 0;
        const rootCostNum = (product.cost_price !== undefined && product.cost_price !== null && product.cost_price !== '') ? Number(product.cost_price) : 0;

        const delta = {
            updatedAt: now,
            visible: product.visible !== false,
            discountPercent: Math.max(0, Math.min(90, Number(product.discountPercent || product.descuento || 0) || 0)),
            hasRootPrice: !hasGroups,
            price: isNaN(rootPriceNum) ? 0 : rootPriceNum,
            cost_price: isNaN(rootCostNum) ? 0 : rootCostNum,
            showPrice: !hasGroups ? (product.showPrice !== false && rootPriceNum > 0) : true,
            replaceVariants: true,
            variants: {},
            acabadosDiscounts: {}
        };

        if (hasGroups) {
            const singleGroup = product.acabados_groups.length === 1;
            let defaultPriceFound = null;
            let firstValidPrice = null;
            product.acabados_groups.forEach((g, gIdx) => {
                if (!g) return;
                const acabName = String(g.acabado_name || 'Único').trim();
                delta.acabadosDiscounts[acabName] = Math.max(0, Math.min(90, Number(g.discountPercent || g.descuento || 0) || 0));
                (g.medidas_variants || []).forEach((v, vIdx) => {
                    if (!v) return;
                    const medName = String(v.medida || '').trim() || `var_${vIdx}`;
                    const pNum = (v.price !== undefined && v.price !== null && v.price !== '') ? Number(v.price) : 0;
                    const cNum = (v.cost_price !== undefined && v.cost_price !== null && v.cost_price !== '') ? Number(v.cost_price) : 0;
                    const isDef = v.default === true;
                    const vEntry = {
                        price: isNaN(pNum) ? 0 : pNum,
                        cost_price: isNaN(cNum) ? 0 : cNum,
                        showPrice: v.showPrice !== false && !isNaN(pNum) && pNum > 0,
                        hidden: Boolean(v.hidden),
                        isDefault: isDef
                    };
                    if (!g.hidden && !v.hidden && vEntry.showPrice && vEntry.price > 0) {
                        if (isDef && defaultPriceFound === null) defaultPriceFound = vEntry.price;
                        if (firstValidPrice === null) firstValidPrice = vEntry.price;
                    }
                    delta.variants[`${acabName}::${medName}`] = vEntry;
                    // Retrocompatibilidad para productos de un solo acabado
                    if (singleGroup || gIdx === 0) {
                        if (!delta.variants[medName]) {
                            delta.variants[medName] = vEntry;
                        }
                    }
                });
            });
            const canonicalPrice = defaultPriceFound !== null ? defaultPriceFound : firstValidPrice;
            if (canonicalPrice !== null) {
                delta.price = canonicalPrice;
            }
        }

        return delta;
    }

    /**
     * Aplica la delta de precios y visibilidad a un objeto de producto individual
     */
    function applyToProduct(product) {
        if (!product || !product.id) return product;
        const pid = String(product.id).trim();

        if (isProductDeleted(product)) {
            product._deleted = true;
            product.visible = false;
            return product;
        }

        const live = state.products[pid];
        if (!live) return product;

        // Respetar timestamp: no pisar un producto más nuevo con un delta viejo de la nube
        const perProductTs = Number(live.updatedAt || 0);
        const liveTs = Number(live.updatedAt || state.updatedAt || 0);
        const prodTs = Number(product.last_modified || 0);
        if (liveTs > 0 && prodTs > 0 && liveTs < prodTs) {
            return product;
        }

        if (live.visible !== undefined) {
            product.visible = Boolean(live.visible);
        }
        if (live.discountPercent !== undefined) {
            const dPct = Number(live.discountPercent) || 0;
            if (dPct > 0) product.discountPercent = dPct;
            else delete product.discountPercent;
        }

        const hasGroups = Array.isArray(product.acabados_groups) && product.acabados_groups.length > 0;

        // Actualizar precio raíz únicamente si corresponde (evita contaminar con price: 0 productos con variantes)
        if (!hasGroups || live.hasRootPrice === true) {
            if (live.price !== undefined && live.price !== null) {
                const pNum = Number(live.price);
                product.price = (!isNaN(pNum) && pNum > 0) ? pNum : '';
            }
            if (live.showPrice !== undefined) {
                product.showPrice = Boolean(live.showPrice);
            } else if (live.price !== undefined && Number(live.price) <= 0) {
                product.showPrice = false;
            }
            if (live.cost_price !== undefined) {
                product.cost_price = Number(live.cost_price);
            }
        }

        // Actualizar variantes de acabados y medidas
        if (hasGroups && live.acabadosDiscounts && typeof live.acabadosDiscounts === 'object') {
            product.acabados_groups.forEach((g) => {
                if (!g) return;
                const acabName = String(g.acabado_name || 'Único').trim();
                if (live.acabadosDiscounts[acabName] !== undefined) {
                    const gDisc = Number(live.acabadosDiscounts[acabName]) || 0;
                    if (gDisc > 0) g.discountPercent = gDisc;
                    else delete g.discountPercent;
                }
            });
        }
        if (live.variants && typeof live.variants === 'object' && hasGroups) {
            product.acabados_groups.forEach((g) => {
                if (!g || !Array.isArray(g.medidas_variants)) return;
                const acabName = String(g.acabado_name || 'Único').trim();
                g.medidas_variants.forEach((v, vIdx) => {
                    if (!v) return;
                    const vMedida = String(v.medida || '').trim() || `var_${vIdx}`;
                    const vLive = live.variants[`${acabName}::${vMedida}`] || live.variants[vMedida];
                    if (vLive) {
                        if (vLive.price !== undefined && vLive.price !== null) {
                            const pNum = Number(vLive.price);
                            v.price = (!isNaN(pNum) && pNum > 0) ? pNum : '';
                        }
                        if (vLive.showPrice !== undefined) {
                            v.showPrice = Boolean(vLive.showPrice);
                        } else if (vLive.price !== undefined && Number(vLive.price) <= 0) {
                            v.showPrice = false;
                        }
                        if (vLive.cost_price !== undefined) {
                            v.cost_price = Number(vLive.cost_price);
                        }
                        if (vLive.hidden !== undefined) {
                            v.hidden = Boolean(vLive.hidden);
                        }
                    }
                });
            });
        }

        // Solo actualizar last_modified si el producto tiene su propio updatedAt en la nube
        // (evita contaminar productos viejos con el updatedAt global del KV).
        if (perProductTs > prodTs) {
            product.last_modified = perProductTs;
        }

        return product;
    }

    /**
     * Aplica deltas y purga productos eliminados en un array plano del catálogo (catalogIndex)
     */
    function applyToCatalogList(catalogArray) {
        if (!Array.isArray(catalogArray)) return catalogArray;
        for (let i = catalogArray.length - 1; i >= 0; i--) {
            const p = catalogArray[i];
            if (!p || !p.id) continue;
            if (isProductDeleted(p)) {
                catalogArray.splice(i, 1);
                continue;
            }
            const live = state.products[String(p.id).trim()];
            if (!live) continue;
            const liveTs = Number(live.updatedAt || state.updatedAt || 0);
            const prodTs = Number(p.last_modified || 0);
            if (liveTs > 0 && prodTs > 0 && liveTs < prodTs) continue;
            if (live.visible !== undefined) p.visible = Boolean(live.visible);
            if (live.discountPercent !== undefined) {
                const dPct = Number(live.discountPercent) || 0;
                if (dPct > 0) p.discountPercent = dPct;
                else delete p.discountPercent;
            }
            if (live.variants && typeof live.variants === 'object' && Object.keys(live.variants).length > 0) {
                const visibleEntries = Object.values(live.variants)
                    .filter(v => v && v.showPrice !== false && !v.hidden && Number(v.price) > 0);
                const defEntry = visibleEntries.find(v => v.isDefault === true);
                if (defEntry) {
                    p.price = Number(defEntry.price);
                } else if (live.price !== undefined && Number(live.price) > 0 && live.showPrice !== false) {
                    p.price = Number(live.price);
                } else if (visibleEntries.length > 0) {
                    p.price = Number(visibleEntries[0].price);
                } else {
                    p.price = 0;
                }
            } else if (live.price !== undefined) {
                p.price = (live.showPrice !== false && Number(live.price) > 0) ? Number(live.price) : 0;
            }
        }
        return catalogArray;
    }

    /**
     * Purga productos eliminados y aplica precios/visibilidad en vivo sobre sessionProducts y caches en memoria
     */
    function applyAllToSessionProducts() {
        const applyToCategoryArray = (arr) => {
            if (!Array.isArray(arr)) return false;
            let changed = false;
            arr.forEach(cat => {
                if (!cat || !Array.isArray(cat.products)) return;
                const beforeLen = cat.products.length;
                cat.products = cat.products.filter(p => {
                    if (!p || !p.id) return false;
                    if (isProductDeleted(p)) return false;
                    applyToProduct(p);
                    return true;
                });
                if (cat.products.length !== beforeLen) changed = true;
            });
            return changed;
        };

        if (typeof window !== 'undefined') {
            if (Array.isArray(window.sessionProducts)) {
                applyToCategoryArray(window.sessionProducts);
            }
            if (typeof productsData !== 'undefined' && Array.isArray(productsData) && productsData !== window.sessionProducts) {
                applyToCategoryArray(productsData);
            }
            if (Array.isArray(window.catalogIndex)) {
                applyToCatalogList(window.catalogIndex);
            }
            if (window.productDetailCache instanceof Map) {
                for (const [k, v] of window.productDetailCache.entries()) {
                    if (isProductDeleted(v || k)) {
                        window.productDetailCache.delete(k);
                    } else if (v) {
                        applyToProduct(v);
                    }
                }
            }
        }
    }

    /**
     * Sincroniza cambios recibidos de la nube hacia el servidor local Node (solo si estamos en localhost)
     */
    async function mirrorCloudToLocalServer(data) {
        if (!isLocal || !data) return;
        const hasProds = data.products && Object.keys(data.products).length > 0;
        const hasDeleted = data.deletedProducts && Object.keys(data.deletedProducts).length > 0;
        if (!hasProds && !hasDeleted && !data.workshop) return;

        try {
            await fetch('/api/sync-from-cloud', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    updatedAt: data.updatedAt || Date.now(),
                    updatedBy: data.updatedBy || 'cloud',
                    products: data.products || {},
                    deletedProducts: data.deletedProducts || {},
                    workshop: data.workshop || null
                })
            });
        } catch (_) {}
    }

    /**
     * Vacía la cola de cambios pendientes hacia Cloudflare KV en cuanto hay conexión
     */
    async function flushPendingOutbox() {
        const pending = getPendingOutbox();
        if (!pending) return false;
        const hasWork = (pending.products && Object.keys(pending.products).length > 0)
            || (pending.deletedProducts && Object.keys(pending.deletedProducts).length > 0)
            || (pending.restoreProductIds && pending.restoreProductIds.length > 0)
            || Boolean(pending.workshop);
        if (!hasWork) {
            clearPendingOutbox();
            return false;
        }

        console.log('[PriceOverlay] 🔄 Vaciando cola de salida offline hacia Cloudflare KV...');
        const res = await pushToCloudRaw({
            products: pending.products || {},
            deletedProducts: pending.deletedProducts || {},
            restoreProductIds: pending.restoreProductIds || [],
            workshop: pending.workshop || null,
            updatedBy: pending.adminEmail || 'admin'
        }, true);

        if (res && res.ok && !res.offlineQueued) {
            clearPendingOutbox();
            console.log('[PriceOverlay] ✅ Sincronización offline completada con éxito.');
            try {
                if (window.showAdminToast) {
                    window.showAdminToast('⚡ Conexión recuperada: Cambios offline sincronizados con la nube');
                }
            } catch (_) {}
            return true;
        }
        return false;
    }

    /**
     * Consulta DIRECTAMENTE al Worker de Cloudflare por actualizaciones en vivo (tanto en PC como online)
     */
    async function syncFromCloud(force = false) {
        const pending = getPendingOutbox();
        if (pending) {
            const flushed = await flushPendingOutbox();
            if (flushed && !force) return state;
        }

        const now = Date.now();
        if (!force && (now - state.lastFetch) < CACHE_TTL_MS) {
            return state;
        }

        try {
            state.lastFetch = now;
            const adminFlag = isAdminContext() ? '&admin=true' : '';
            const cacheBust = (force || isAdminContext() || isLocal) ? `&t=${now}` : '';
            const url = `${WORKER_URL}/precios-nube?v=${state.updatedAt || 0}${adminFlag}${cacheBust}`;

            const res = await fetch(url, {
                method: 'GET',
                mode: 'cors',
                cache: (force || isAdminContext() || isLocal) ? 'no-store' : 'default'
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const data = await res.json();
            if (data && data.success) {
                const cloudTs = Number(data.updatedAt) || 0;
                const isNewer = cloudTs > Number(state.updatedAt);
                const cloudDeletedCount = Object.keys(data.deletedProducts || {}).length;
                const localDeletedCount = Object.keys(state.deletedProducts || {}).length;

                if (isNewer || force || !state.isLoaded || cloudDeletedCount !== localDeletedCount) {
                    state.updatedAt = cloudTs || state.updatedAt;
                    state.products = (data.products && typeof data.products === 'object') ? data.products : {};
                    state.deletedProducts = (data.deletedProducts && typeof data.deletedProducts === 'object') ? data.deletedProducts : {};
                    state.workshop = data.workshop || null;
                    state.isLoaded = true;

                    saveToLocalCache();
                    applyWorkshopCosts(state.workshop);
                    applyAllToSessionProducts();

                    // Si estamos en PC local, reflejar cambios/borrados hechos online en los archivos locales
                    if (isLocal && (isNewer || cloudDeletedCount > 0)) {
                        mirrorCloudToLocalServer(data).catch(() => {});
                    }

                    try {
                        window.dispatchEvent(new CustomEvent('latarima:prices-updated', {
                            detail: {
                                updatedAt: state.updatedAt,
                                products: state.products,
                                deletedProducts: state.deletedProducts,
                                workshop: state.workshop
                            }
                        }));
                    } catch (_) {}

                    console.log(`[PriceOverlay] ⚡ Sincronizado desde Cloudflare KV (${Object.keys(state.products).length} precios, ${Object.keys(state.deletedProducts).length} borrados)`);
                }
            }
        } catch (err) {
            console.warn('[PriceOverlay] Sincronización con Cloudflare diferida:', err.message);
            // Respaldo: si estamos en localhost sin internet, leer el espejo local
            if (isLocal) {
                try {
                    const localRes = await fetch('/api/precios-nube');
                    if (localRes.ok) {
                        const localData = await localRes.json();
                        if (localData && localData.success && Number(localData.updatedAt) > Number(state.updatedAt)) {
                            state.updatedAt = localData.updatedAt;
                            state.products = localData.products || {};
                            state.deletedProducts = localData.deletedProducts || {};
                            state.workshop = localData.workshop || null;
                            state.isLoaded = true;
                            saveToLocalCache();
                            applyAllToSessionProducts();
                        }
                    }
                } catch (_) {}
            }
        }

        return state;
    }

    /**
     * Envío interno unificado hacia Cloudflare KV (+ espejo local si estamos en PC)
     */
    async function pushToCloudRaw(bodyPayload, isFlushing = false) {
        const now = Date.now();
        const productsDelta = bodyPayload.products || {};
        const deletedProductsMap = bodyPayload.deletedProducts || {};
        const restoreProductIds = Array.isArray(bodyPayload.restoreProductIds) ? bodyPayload.restoreProductIds : [];
        const workshopDelta = bodyPayload.workshop || null;
        const adminEmail = getAdminEmail(bodyPayload.updatedBy);

        // 1. Actualizar estado en memoria y caché local de inmediato (0ms)
        state.updatedAt = now;
        for (const [pid, pVal] of Object.entries(productsDelta)) {
            const cleanId = String(pid).trim();
            if (!cleanId || !pVal) continue;
            state.products[cleanId] = { ...pVal, updatedAt: Number(pVal.updatedAt) || now };
            delete state.deletedProducts[cleanId];
        }
        for (const [pid, ts] of Object.entries(deletedProductsMap)) {
            const cleanId = String(pid).trim();
            if (!cleanId) continue;
            state.deletedProducts[cleanId] = Number(ts) || now;
            delete state.products[cleanId];
        }
        restoreProductIds.forEach(id => {
            const cleanId = String(id || '').trim();
            if (cleanId) delete state.deletedProducts[cleanId];
        });
        if (workshopDelta) {
            state.workshop = { ...(state.workshop || {}), ...workshopDelta };
        }

        saveToLocalCache();
        applyWorkshopCosts(state.workshop);
        applyAllToSessionProducts();

        try {
            window.dispatchEvent(new CustomEvent('latarima:prices-updated', {
                detail: {
                    updatedAt: state.updatedAt,
                    products: state.products,
                    deletedProducts: state.deletedProducts,
                    workshop: state.workshop
                }
            }));
        } catch (_) {}

        const wirePayload = {
            updatedBy: adminEmail,
            products: productsDelta,
            deletedProducts: deletedProductsMap,
            restoreProductIds: restoreProductIds,
            workshop: workshopDelta,
            timestamp: now
        };

        // Espejo en servidor local (no bloqueante)
        if (isLocal) {
            fetch('/api/admin/precios-nube', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(wirePayload)
            }).catch(() => {});
        }

        // 2. Enviar SIEMPRE directo a Cloudflare Worker KV
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 8000);

            const res = await fetch(`${WORKER_URL}/admin/precios-nube`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(wirePayload),
                signal: controller.signal
            });
            clearTimeout(timeoutId);

            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();

            if (data && data.success) {
                if (data.updatedAt) {
                    state.updatedAt = Number(data.updatedAt);
                    saveToLocalCache();
                }
                if (!isFlushing) clearPendingOutbox();
                return { ok: true, count: data.count, deletedCount: data.deletedCount, updatedAt: state.updatedAt };
            }
            throw new Error((data && data.message) || 'Error en respuesta del Worker');
        } catch (err) {
            console.warn('[PriceOverlay] ⚠️ No se pudo conectar a Cloudflare KV en este momento:', err.message);
            if (!isFlushing) {
                savePendingOutbox(productsDelta, workshopDelta, adminEmail, deletedProductsMap, restoreProductIds);
            }
            return {
                ok: true,
                offlineQueued: true,
                message: 'Cambios guardados localmente. Se sincronizarán a la nube automáticamente al detectar conexión.'
            };
        }
    }

    /**
     * Envía nuevos precios a Cloudflare KV (PC y Online)
     */
    async function pushPricesToCloud(productsDelta, workshopDelta, adminEmail, isFlushing = false, extraOpts = {}) {
        return pushToCloudRaw({
            products: productsDelta || {},
            workshop: workshopDelta || null,
            updatedBy: adminEmail,
            deletedProducts: extraOpts.deletedProducts || {},
            restoreProductIds: extraOpts.restoreProductIds || []
        }, isFlushing);
    }

    /**
     * Helper directo para subir un producto (buscando su objeto vivo en sessionProducts o pasándolo)
     */
    async function pushProductToCloud(productOrId, adminEmail) {
        let product = (typeof productOrId === 'object' && productOrId !== null) ? productOrId : null;
        if (!product && productOrId && Array.isArray(window.sessionProducts)) {
            const cleanId = String(productOrId).trim();
            for (const cat of window.sessionProducts) {
                if (cat && Array.isArray(cat.products)) {
                    const found = cat.products.find(p => p && String(p.id).trim() === cleanId);
                    if (found) { product = found; break; }
                }
            }
        }
        if (!product || !product.id) return { ok: false };
        const pid = String(product.id).trim();
        const delta = { [pid]: buildProductDelta(product) };
        return pushPricesToCloud(delta, null, adminEmail, false, { restoreProductIds: [pid] });
    }

    /**
     * Registra la eliminación de uno o más productos en Cloudflare KV + memoria local (cero fantasmas)
     */
    async function deleteProductInCloud(productIds, adminEmail) {
        const ids = Array.isArray(productIds) ? productIds : [productIds];
        const now = Date.now();
        const deletedMap = {};
        ids.forEach(id => {
            const cleanId = String(id || '').trim();
            if (cleanId) deletedMap[cleanId] = now;
        });
        if (Object.keys(deletedMap).length === 0) return { ok: false };

        return pushToCloudRaw({
            products: {},
            deletedProducts: deletedMap,
            restoreProductIds: [],
            workshop: null,
            updatedBy: adminEmail
        }, false);
    }

    /**
     * Fuente única de verdad: porcentaje de descuento por transferencia vigente para un producto
     */
    function getTransferDiscountPct(product) {
        const base = (product && product.product) ? product.product : product;
        if (base && base.paymentConfig && base.paymentConfig.transferEnabled === false) return 0;
        try {
            const raw = localStorage.getItem('sessionPaymentConfig');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.transfer) {
                    if (parsed.transfer.enabled === false) return 0;
                    const p = parseFloat(parsed.transfer.discountPercent);
                    if (!isNaN(p) && p > 0) return p;
                }
            }
        } catch (_) {}
        if (typeof window !== 'undefined' && window.sessionPaymentConfig && window.sessionPaymentConfig.transfer) {
            if (window.sessionPaymentConfig.transfer.enabled === false) return 0;
            const p = parseFloat(window.sessionPaymentConfig.transfer.discountPercent);
            if (!isNaN(p) && p > 0) return p;
        }
        return 0;
    }

    /**
     * Fuente única de verdad: variante principal (default === true, o primera visible) de un producto
     */
    function getProductPrimaryVariant(product, specificAcabadoName = null) {
        if (!product) return null;
        const baseProd = product.product || product;
        applyToProduct(product);
        if (baseProd !== product) applyToProduct(baseProd);

        const collectVisible = (groups, medidasFallback) => {
            const list = [];
            if (Array.isArray(groups) && groups.length > 0) {
                groups.forEach(g => {
                    if (!g || g.hidden === true || !Array.isArray(g.medidas_variants)) return;
                    const acab = g.acabado_name || 'Único';
                    const acabDiscPct = Math.max(0, Math.min(90, Number(g.discountPercent || g.descuento || 0) || 0));
                    g.medidas_variants.forEach(v => {
                        if (!v || v.hidden === true) return;
                        const numP = (v.showPrice !== false && v.price !== undefined && v.price !== '') ? parseFloat(v.price) : NaN;
                        const cp = parseFloat(v.comparePrice || v.originalPrice || v.precioAnterior || 0);
                        list.push({
                            raw: v,
                            acabado: acab,
                            acabadoDiscountPercent: acabDiscPct,
                            medida: v.medida || '',
                            isDefault: v.default === true,
                            price: (!isNaN(numP) && numP > 0) ? numP : null,
                            comparePrice: (!isNaN(cp) && cp > 0) ? cp : null
                        });
                    });
                });
            } else if (Array.isArray(medidasFallback) && medidasFallback.length > 0) {
                medidasFallback.forEach(v => {
                    if (!v || v.hidden === true) return;
                    const numP = (v.showPrice !== false && v.price !== undefined && v.price !== '') ? parseFloat(v.price) : NaN;
                    const cp = parseFloat(v.comparePrice || v.originalPrice || v.precioAnterior || 0);
                    list.push({
                        raw: v,
                        acabado: 'Único',
                        medida: v.medida || '',
                        isDefault: v.default === true,
                        price: (!isNaN(numP) && numP > 0) ? numP : null,
                        comparePrice: (!isNaN(cp) && cp > 0) ? cp : null
                    });
                });
            }
            return list;
        };

        const groups = Array.isArray(product.acabados_groups) && product.acabados_groups.length > 0
            ? product.acabados_groups
            : (Array.isArray(baseProd.acabados_groups) ? baseProd.acabados_groups : []);
        const fallbackMedidas = Array.isArray(product.medidas_variants) ? product.medidas_variants : baseProd.medidas_variants;

        let candidates = [];
        if (specificAcabadoName && groups.length > 0) {
            const target = String(specificAcabadoName).trim().toLowerCase();
            const matchingGroups = groups.filter(g => g && g.hidden !== true && String(g.acabado_name || '').trim().toLowerCase() === target);
            candidates = collectVisible(matchingGroups, null);
        }
        if (candidates.length === 0) {
            candidates = collectVisible(groups, fallbackMedidas);
        }
        if (candidates.length === 0) return null;

        // Misma regla que Catálogo, Ficha de Producto y Ofertas: variante marcada como default, si no la primera visible
        const defVar = candidates.find(v => v.isDefault);
        if (defVar && defVar.price !== null) return defVar;
        if (defVar) {
            const firstPriced = candidates.find(v => v.price !== null);
            return firstPriced || defVar;
        }
        return candidates.find(v => v.price !== null) || candidates[0];
    }

    /**
     * Fuente única de verdad para el cálculo de precio mostrado en TODO el sitio
     * (Inicio, Catálogo, Carruseles, Búsqueda, Categorías y Ficha).
     */
    function resolveProductPrice(product, options = {}) {
        const consultResult = {
            isConsult: true,
            rawPrice: null,
            finalPrice: 0,
            oldPrice: null,
            hasDiscount: false,
            discountLabel: '',
            combinedPct: 0,
            variant: null
        };
        if (!product) return consultResult;

        const baseProd = product.product || product;
        applyToProduct(product);
        if (baseProd !== product) applyToProduct(baseProd);

        const explicitVariant = options && options.variant ? options.variant : null;
        const specificAcabadoName = options && options.specificAcabadoName ? options.specificAcabadoName : null;

        let rawPrice = null;
        let comparePrice = null;
        let chosenVariant = null;

        if (explicitVariant) {
            chosenVariant = explicitVariant;
            const vp = (explicitVariant.showPrice !== false && explicitVariant.price !== undefined && explicitVariant.price !== null && explicitVariant.price !== '')
                ? parseFloat(explicitVariant.price)
                : NaN;
            if (!isNaN(vp) && vp > 0) rawPrice = vp;
            const vcp = parseFloat(explicitVariant.comparePrice || explicitVariant.originalPrice || explicitVariant.precioAnterior || 0);
            if (!isNaN(vcp) && vcp > 0) comparePrice = vcp;
        } else {
            const primary = getProductPrimaryVariant(product, specificAcabadoName);
            if (primary) {
                chosenVariant = primary;
                rawPrice = primary.price;
                comparePrice = primary.comparePrice;
            }
            // Fallback para ítems livianos o sin variantes que solo tienen precio raíz
            if (rawPrice === null && product.showPrice !== false && product.price !== undefined && product.price !== null && product.price !== '') {
                const pRoot = parseFloat(product.price);
                if (!isNaN(pRoot) && pRoot > 0) rawPrice = pRoot;
            }
        }

        if (comparePrice === null) {
            const rootCp = parseFloat(
                product.comparePrice || product.originalPrice || product.precioAnterior ||
                baseProd.comparePrice || baseProd.originalPrice || baseProd.precioAnterior || 0
            );
            if (!isNaN(rootCp) && rootCp > 0) comparePrice = rootCp;
        }

        if (rawPrice === null || isNaN(rawPrice) || rawPrice <= 0) {
            return consultResult;
        }

        let acabadoDiscountPct = Number(options?.acabadoGroup?.discountPercent || options?.acabadoGroup?.descuento || chosenVariant?.acabadoDiscountPercent || 0);
        if (!acabadoDiscountPct && specificAcabadoName) {
            const groups = Array.isArray(product.acabados_groups) ? product.acabados_groups : (Array.isArray(baseProd.acabados_groups) ? baseProd.acabados_groups : []);
            const targetAcab = String(specificAcabadoName).trim().toLowerCase();
            const matchedGrp = groups.find(g => g && g.hidden !== true && String(g.acabado_name || '').trim().toLowerCase() === targetAcab);
            if (matchedGrp) {
                acabadoDiscountPct = Number(matchedGrp.discountPercent || matchedGrp.descuento || 0);
            }
        }
        const directPercent = Math.max(
            acabadoDiscountPct,
            Number(product.discountPercent || product.descuento || baseProd.discountPercent || baseProd.descuento || 0)
        );
        const qDisc = product.quantityDiscounts || baseProd.quantityDiscounts;
        const tier1 = Array.isArray(qDisc) ? qDisc.find(d => Number(d.minUnits) <= 1 && Number(d.discountPercent) > 0) : null;
        const volTier = Array.isArray(qDisc) ? qDisc.find(d => Number(d.discountPercent) > 0) : null;
        const activePct = directPercent > 0 ? directPercent : (tier1 ? Number(tier1.discountPercent) : 0);
        const transferPct = getTransferDiscountPct(baseProd);
        const combinedPct = transferPct > 0 ? Math.min(95, Math.round(activePct + transferPct)) : activePct;

        // 1. Precio tachado (comparePrice) mayor al precio base
        if (comparePrice && comparePrice > rawPrice) {
            const finalP = transferPct > 0 ? Math.round(rawPrice * (1 - transferPct / 100)) : rawPrice;
            const basePct = Math.round(((comparePrice - rawPrice) / comparePrice) * 100);
            const pct = Math.min(95, Math.round(basePct + transferPct));
            return {
                isConsult: false,
                rawPrice,
                finalPrice: finalP,
                oldPrice: comparePrice,
                hasDiscount: true,
                discountLabel: `${pct}% OFF`,
                combinedPct: pct,
                variant: chosenVariant
            };
        }

        // 2. Descuento porcentual directo, desde 1 unidad o transferencia
        if (combinedPct > 0) {
            const discounted = Math.round(rawPrice * (1 - combinedPct / 100));
            return {
                isConsult: false,
                rawPrice,
                finalPrice: discounted,
                oldPrice: rawPrice,
                hasDiscount: true,
                discountLabel: `${combinedPct}% OFF`,
                combinedPct,
                variant: chosenVariant
            };
        }

        // 3. Descuento por volumen para más de 1 unidad
        if (volTier && Number(volTier.minUnits) > 1) {
            return {
                isConsult: false,
                rawPrice,
                finalPrice: rawPrice,
                oldPrice: null,
                hasDiscount: false,
                discountLabel: `${volTier.discountPercent}% OFF desde ${volTier.minUnits} u.`,
                combinedPct: 0,
                variant: chosenVariant
            };
        }

        // 4. Precio estándar
        return {
            isConsult: false,
            rawPrice,
            finalPrice: rawPrice,
            oldPrice: null,
            hasDiscount: false,
            discountLabel: '',
            combinedPct: 0,
            variant: chosenVariant
        };
    }

    function init() {
        loadFromLocalCache();

        if (typeof window !== 'undefined' && window.addEventListener) {
            window.addEventListener('online', () => {
                console.log('[PriceOverlay] 🌐 Conexión detectada: Sincronizando cambios locales con la nube...');
                flushPendingOutbox().catch(() => {});
            });
        }

        // Sincronizar de inmediato en segundo plano sin bloquear el primer pintado
        setTimeout(() => {
            syncFromCloud(isAdminContext()).catch(() => {});
        }, 80);
    }

    init();

    window.PriceOverlay = {
        WORKER_URL,
        getState: () => state,
        isProductDeleted,
        buildProductDelta,
        applyToProduct,
        applyToCatalogList,
        applyAllToSessionProducts,
        getTransferDiscountPct,
        getProductPrimaryVariant,
        resolveProductPrice,
        syncFromCloud,
        pushPricesToCloud,
        pushProductToCloud,
        deleteProductInCloud,
        flushPendingOutbox,
        hasPendingOutbox: () => Boolean(getPendingOutbox())
    };
    window.resolveProductPrice = resolveProductPrice;

})(typeof window !== 'undefined' ? window : globalThis);
