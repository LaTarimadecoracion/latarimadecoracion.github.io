// js/ui/ui-catalog.js
// --- ORQUESTADOR PRINCIPAL DEL DETALLE DE PRODUCTOS ---
// Modularizado limpiamente:
// - js/ui/catalog/catalog-utils.js: findProductById, openProductLightbox, updateMetaTags, saveProductsToServer, etc.
// - js/ui/catalog/catalog-shipping-calc.js: Cotización de envíos, Flex, correo y fletes particulares.
// - js/ui/catalog/catalog-actions.js: Botones de compra, WhatsApp, descuentos por volumen y precios.
// - js/ui/catalog/catalog-gallery.js: Carrusel de fotos, overlay de acabados, favoritos y compartir.
// - js/modules/cortes-widget.js: Configurador interactivo y despiece de cortes de madera a medida.
// - js/modules/cajones-widget.js: Configurador de cajones crossfit y pliométricos.

(function() {
    'use strict';

    async function showProductDetail(product, categoryName, preselectedAcabado = '', preselectedMedida = '', preselectedOpcion = '', isBack = false) {
        if (window.ensurePostalLookupLoaded && typeof window.lookupPostalCode !== 'function') {
            window.ensurePostalLookupLoaded().then(() => {
                window.dispatchEvent(new CustomEvent('latarima:cp-updated'));
            });
        }
        if (!product) return;
        if ((product.isCajonProduct === true || product.id === '95' || product.primaryCatId === 'cajones-crossfit') && typeof window.initCajonesWidget !== 'function' && window.ensureCajonesModulesLoaded) {
            window.ensureCajonesModulesLoaded().then(() => {
                showProductDetail(product, categoryName, preselectedAcabado, preselectedMedida, preselectedOpcion, isBack);
            });
            return;
        }
        if ((product.isCustomCutting === true || product.id === '69' || product.id === '67' || product.id === '68' || product.primaryCatId === 'cortes-madera') && typeof window.initCortesWidget !== 'function' && window.ensureCortesModulesLoaded) {
            window.ensureCortesModulesLoaded().then(() => {
                showProductDetail(product, categoryName, preselectedAcabado, preselectedMedida, preselectedOpcion, isBack);
            });
            return;
        }
        if (window.PriceOverlay && typeof window.PriceOverlay.applyToProduct === 'function') {
            window.PriceOverlay.applyToProduct(product);
        }

        // Resetear contenedor de configuración inferior de cortes a medida si existiera
        const bottomCuttingContainer = document.getElementById('detail-custom-cutting-bottom-container');
        if (bottomCuttingContainer) {
            bottomCuttingContainer.innerHTML = '';
            bottomCuttingContainer.style.display = 'none';
        }

        // Si el producto viene desde el índice liviano y le faltan acabados_groups, cargar ficha completa bajo demanda
        if ((!product.acabados_groups || product.acabados_groups.length === 0) && window.fetchProductDetailAsync) {
            try {
                const fullP = await window.fetchProductDetailAsync(product.id);
                if (fullP) {
                    product = Object.assign(product, fullP);
                    if (window.PriceOverlay && typeof window.PriceOverlay.applyToProduct === 'function') {
                        window.PriceOverlay.applyToProduct(product);
                    }
                }
            } catch (loadErr) {
                console.warn('[showProductDetail] Error cargando detalle completo:', loadErr);
            }
        }

        const viewDetailEl = document.getElementById('view-product-detail');
        if (viewDetailEl) viewDetailEl.dataset.productId = String(product.id);

        if (window.navigateToView) {
            window.navigateToView('view-product-detail', {
                title: product.title,
                category: categoryName,
                productId: product.id
            }, isBack);
        }

        if (window.ProductReviews && typeof window.ProductReviews.loadSummaryForProduct === 'function') {
            window.ProductReviews.loadSummaryForProduct(product);
            try {
                const curUrl = new URL(window.location.href);
                if (curUrl.searchParams.get('openReviews') === '1') {
                    curUrl.searchParams.delete('openReviews');
                    window.history.replaceState({}, '', curUrl.toString());
                    setTimeout(() => window.ProductReviews.openModal(product), 200);
                }
            } catch (_) {}
        }
        
        // Asignar título y categoría principal en el cuerpo
        if (detailTitle) {
            detailTitle.textContent = product.title;
        }
        if (detailCategory) {
            let displayCategory = categoryName || '';
            let targetCatId = null;
            if (product.primaryCatId && typeof window.sessionProducts !== 'undefined') {
                const primaryCat = window.sessionProducts.find(c => c.id === product.primaryCatId);
                if (primaryCat) {
                    displayCategory = primaryCat.name;
                    targetCatId = primaryCat.id;
                }
            }
            if (!targetCatId && typeof window.sessionProducts !== 'undefined' && displayCategory) {
                const foundCat = window.sessionProducts.find(c => c.name.toLowerCase() === displayCategory.toLowerCase());
                if (foundCat) targetCatId = foundCat.id;
            }
            if (!targetCatId && typeof window.sessionProducts !== 'undefined' && product) {
                const foundCat = window.sessionProducts.find(c => c.products && c.products.some(p => p.id === product.id));
                if (foundCat) {
                    targetCatId = foundCat.id;
                    if (!displayCategory) displayCategory = foundCat.name;
                }
            }

            if (displayCategory) {
                // Punto 12: Migas de pan (Breadcrumb interactivo)
                if (targetCatId) {
                    detailCategory.innerHTML = `<span class="detail-breadcrumb-nav" style="display:inline-flex; align-items:center; gap:4px; font-weight:700;"><span class="material-symbols-outlined" style="font-size:15px; vertical-align:middle; color:#0284c7;">arrow_back</span><span>Volver a ${displayCategory}</span></span>`;
                    detailCategory.dataset.categoryId = targetCatId;
                    detailCategory.style.cursor = 'pointer';
                    detailCategory.style.color = '#0284c7';
                } else {
                    detailCategory.textContent = displayCategory;
                    delete detailCategory.dataset.categoryId;
                    detailCategory.style.cursor = 'default';
                    detailCategory.style.color = '#64748b';
                }
            } else {
                detailCategory.textContent = '';
            }
        }

        // Helper para crear slug amigable del título del producto
        const cleanTitleSlug = (product.title || '')
            .trim()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-zA-Z0-9\s-]/g, "")
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-');
            
        const prodParamVal = cleanTitleSlug ? cleanTitleSlug : product.id;

        // Actualizar URL en el historial si es necesario
        const urlParams = new URLSearchParams(window.location.search);
        const currentProdParam = urlParams.get('prod');
        const hasLegacyParam = urlParams.has('p') || urlParams.has('product') || urlParams.has('s');
        const hasOtherViewParam = urlParams.has('view') || urlParams.has('cat') || urlParams.has('category');
        
        if (currentProdParam !== prodParamVal || hasLegacyParam || hasOtherViewParam) {
            const initialParams = new URLSearchParams();
            initialParams.set('prod', prodParamVal);
            if (preselectedAcabado && preselectedAcabado !== 'Único') initialParams.set(preselectedAcabado, '');
            if (preselectedMedida) initialParams.set(preselectedMedida, '');
            if (preselectedOpcion) initialParams.set(preselectedOpcion, '');
            
            let queryStr = initialParams.toString().replace(/=(?=&|$)/g, '');
            const cleanUrl = window.location.pathname.replace(/\/index\.html$/, '/') + (queryStr ? `?${queryStr}` : '');
            const comesFromLegacy = (urlParams.get('p') === product.id || urlParams.get('product') === product.id);
            if (comesFromLegacy || isBack) {
                window.history.replaceState({ viewId: 'view-product-detail', productId: product.id }, document.title, cleanUrl);
            } else {
                window.history.pushState({ viewId: 'view-product-detail', productId: product.id }, document.title, cleanUrl);
            }
        }

        // Actualizar SEO tags dinámicamente
        let imageUrl = '';
        if (Array.isArray(product.image) && product.image.length > 0) imageUrl = product.image[0];
        else if (typeof product.image === 'string') imageUrl = product.image;
        else if (product.acabados_groups && product.acabados_groups.length > 0) imageUrl = product.acabados_groups[0].cover_image;
        
        const safeDesc = (product.description || '').replace(/<[^>]*>?/gm, '');
        if (typeof window.updateMetaTags === 'function') {
            window.updateMetaTags(product.title, safeDesc, imageUrl, product);
        }

        const detailImgContainer = document.querySelector('.detail-img-container');
        const detailDescription = document.getElementById('detail-description');

        // Botones de administración directa en la publicación: Ojo (ocultar/mostrar) y Lápiz (editar) - solo visibles para Admins
        window._activeDetailProductForEdit = { product, categoryName };
        const updateDetailVisibilityBtnUI = (isVisible) => {
            const visBtn = document.getElementById('btn-detail-admin-visibility');
            if (!visBtn) return;
            if (isVisible) {
                visBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size: 19px;">visibility</span>';
                visBtn.title = 'Publicación visible — Clic para ocultar (Solo Admins)';
                visBtn.setAttribute('aria-label', 'Ocultar publicación');
                visBtn.style.background = '#f8fafc';
                visBtn.style.color = '#334155';
                visBtn.style.borderColor = '#cbd5e1';
            } else {
                visBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size: 19px;">visibility_off</span>';
                visBtn.title = 'Publicación oculta — Clic para volver a mostrar (Solo Admins)';
                visBtn.setAttribute('aria-label', 'Mostrar publicación');
                visBtn.style.background = '#fef2f2';
                visBtn.style.color = '#dc2626';
                visBtn.style.borderColor = '#fca5a5';
            }
        };
        const syncDetailAdminEditBtn = () => {
            const editBtn = document.getElementById('btn-detail-admin-edit');
            const visBtn = document.getElementById('btn-detail-admin-visibility');
            if (!editBtn && !visBtn) return;
            const user = (window.AdminAuth && typeof window.AdminAuth.getCurrentUser === 'function')
                ? window.AdminAuth.getCurrentUser()
                : null;
            const isClientPreview = typeof window.isClientPreviewActive === 'function' && window.isClientPreviewActive();
            const isAdminStaff = !isClientPreview && Boolean(
                window.AdminAuth && (
                    (user && (user.role === 'superadmin' || user.role === 'colaborador')) ||
                    (typeof window.AdminAuth.hasPermission === 'function' && window.AdminAuth.hasPermission('catalog')) ||
                    (typeof window.AdminAuth.isAuthenticated === 'function' && window.AdminAuth.isAuthenticated())
                )
            );
            if (editBtn) editBtn.style.display = isAdminStaff ? 'inline-flex' : 'none';
            if (visBtn) {
                visBtn.style.display = isAdminStaff ? 'inline-flex' : 'none';
                const activeProd = window._activeDetailProductForEdit && window._activeDetailProductForEdit.product;
                updateDetailVisibilityBtnUI(!activeProd || activeProd.visible !== false);
            }
        };
        syncDetailAdminEditBtn();
        if (!window._detailAdminEditAuthBound) {
            window._detailAdminEditAuthBound = true;
            window.addEventListener('latarima:auth-changed', syncDetailAdminEditBtn);
        }
        const detailVisBtn = document.getElementById('btn-detail-admin-visibility');
        if (detailVisBtn) {
            detailVisBtn.onclick = async (e) => {
                e.preventDefault();
                e.stopPropagation();
                const targetInfo = window._activeDetailProductForEdit;
                if (!targetInfo || !targetInfo.product) return;
                const pid = String(targetInfo.product.id || '').trim();
                if (!pid) return;
                const prevVisible = targetInfo.product.visible !== false;
                const newVisibleState = !prevVisible;
                detailVisBtn.disabled = true;
                detailVisBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size: 18px; animation: spin 1s linear infinite;">sync</span>';
                try {
                    if (typeof window.saveProductsToServer !== 'function' && typeof window.ensureAdminAreaLoaded === 'function') {
                        await window.ensureAdminAreaLoaded('catalog');
                    }
                    if (!Array.isArray(window.sessionProducts) || window.sessionProducts.length === 0) {
                        if (Array.isArray(window.productsData)) {
                            window.sessionProducts = JSON.parse(JSON.stringify(window.productsData));
                        }
                    }
                    const now = Date.now();
                    const applyVisibilityToCatalog = (catalogArr, recordAudit) => {
                        if (!Array.isArray(catalogArr)) return;
                        catalogArr.forEach(cat => {
                            if (cat && Array.isArray(cat.products)) {
                                cat.products.forEach(p => {
                                    if (p && String(p.id).trim() === pid) {
                                        p.visible = newVisibleState;
                                        p.last_modified = now;
                                        if (recordAudit && window.ProductAudit && typeof window.ProductAudit.recordModification === 'function') {
                                            window.ProductAudit.recordModification(p, {
                                                source: 'Publicación (Visibilidad)',
                                                summary: [newVisibleState ? 'Publicado / Visible' : 'Ocultado'],
                                                timestamp: now
                                            });
                                        }
                                    }
                                });
                            }
                        });
                    };

                    targetInfo.product.visible = newVisibleState;
                    targetInfo.product.last_modified = now;
                    applyVisibilityToCatalog(window.sessionProducts, true);
                    applyVisibilityToCatalog(window.productsData, false);

                    if (window.PriceOverlay && typeof window.PriceOverlay.pushProductToCloud === 'function') {
                        await window.PriceOverlay.pushProductToCloud(pid);
                    }
                    if (typeof window.saveProductsToServer === 'function') {
                        await window.saveProductsToServer();
                    }
                    if (typeof window.renderAdminProducts === 'function') {
                        window.renderAdminProducts();
                    }

                    updateDetailVisibilityBtnUI(newVisibleState);
                    const msg = newVisibleState ? '👁️ Publicación visible (sincronizado)' : '👁️ Publicación oculta (sincronizado)';
                    if (typeof window.showAdminToast === 'function') {
                        window.showAdminToast(msg);
                    } else if (typeof window.showToast === 'function') {
                        window.showToast(msg);
                    }
                } catch (err) {
                    console.error('[DetailAdminVisibility] Error cambiando visibilidad:', err);
                    targetInfo.product.visible = prevVisible;
                    updateDetailVisibilityBtnUI(prevVisible);
                    alert('No se pudo cambiar la visibilidad de la publicación.');
                } finally {
                    detailVisBtn.disabled = false;
                }
            };
        }
        const detailEditBtn = document.getElementById('btn-detail-admin-edit');
        if (detailEditBtn) {
            detailEditBtn.onclick = async (e) => {
                e.preventDefault();
                e.stopPropagation();
                const targetInfo = window._activeDetailProductForEdit;
                if (!targetInfo || !targetInfo.product) return;
                const origIcon = detailEditBtn.innerHTML;
                detailEditBtn.disabled = true;
                detailEditBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size: 18px; animation: spin 1s linear infinite;">sync</span>';
                try {
                    if (typeof window.openProductForm !== 'function' && typeof window.ensureAdminAreaLoaded === 'function') {
                        await window.ensureAdminAreaLoaded('catalog');
                    }
                    if (!Array.isArray(window.sessionProducts) || window.sessionProducts.length === 0) {
                        if (Array.isArray(window.productsData)) {
                            window.sessionProducts = JSON.parse(JSON.stringify(window.productsData));
                        }
                    }
                    const pid = String(targetInfo.product.id || '').trim();
                    let foundCatIdx = -1;
                    let foundProd = targetInfo.product;
                    const cats = Array.isArray(window.sessionProducts) ? window.sessionProducts : [];
                    // 1. Priorizar categoría principal (que no sea -todos)
                    if (targetInfo.product.primaryCatId) {
                        const pIdx = cats.findIndex(c => c && c.id === targetInfo.product.primaryCatId);
                        if (pIdx >= 0 && Array.isArray(cats[pIdx].products)) {
                            const match = cats[pIdx].products.find(p => p && String(p.id).trim() === pid);
                            if (match) { foundCatIdx = pIdx; foundProd = match; }
                        }
                    }
                    // 2. Fallback: primera categoría real (no -todos) que contenga el producto
                    if (foundCatIdx === -1) {
                        for (let i = 0; i < cats.length; i++) {
                            const c = cats[i];
                            if (!c || !Array.isArray(c.products) || String(c.id || '').endsWith('-todos')) continue;
                            const match = c.products.find(p => p && String(p.id).trim() === pid);
                            if (match) { foundCatIdx = i; foundProd = match; break; }
                        }
                    }
                    // 3. Fallback final: cualquier categoría
                    if (foundCatIdx === -1) {
                        for (let i = 0; i < cats.length; i++) {
                            const c = cats[i];
                            if (!c || !Array.isArray(c.products)) continue;
                            const match = c.products.find(p => p && String(p.id).trim() === pid);
                            if (match) { foundCatIdx = i; foundProd = match; break; }
                        }
                    }
                    if (typeof window.openProductForm === 'function') {
                        window.openProductForm(foundCatIdx >= 0 ? foundCatIdx : null, foundProd);
                    } else {
                        alert('No se pudo cargar el editor de productos. Intentá abrirlo desde el Panel de Administración.');
                    }
                } catch (err) {
                    console.error('[DetailAdminEdit] Error abriendo editor:', err);
                    alert('No se pudo abrir el editor de la publicación.');
                } finally {
                    detailEditBtn.disabled = false;
                    detailEditBtn.innerHTML = origIcon;
                }
            };
        }
        
        function isProductInFavorites(productId, acabado, medida = '', opcion = '') {
            try {
                const data = localStorage.getItem('cartItems');
                if (data) {
                    const arr = JSON.parse(data);
                    return arr.some(item => 
                        String(item.id) === String(productId) && 
                        (item.acabado || '').trim().toLowerCase() === (acabado || '').trim().toLowerCase() &&
                        (item.medida || '').trim().toLowerCase() === (medida || '').trim().toLowerCase() &&
                        (item.opcion || '').trim().toLowerCase() === (opcion || '').trim().toLowerCase()
                    );
                }
            } catch (e) {}
            return false;
        }

        const updateFavState = () => {
            const btnFav = document.getElementById('btn-gallery-fav-dynamic');
            const btnAddCart = document.getElementById('btn-add-cart-product');
            const btnCartText = document.getElementById('btn-add-cart-text');

            const grupo = grupos[currentGroupIndex] || {};
            const acabado = grupo.acabado_name || 'Único';
            
            const selMedida = divMedida ? divMedida.querySelector('select') : null;
            const medidaText = (selMedida && selMedida.selectedIndex !== -1) ? selMedida.options[selMedida.selectedIndex]?.text || '' : '';

            const selOpt = divOpt ? divOpt.querySelector('select') : null;
            const optText = (selOpt && selOpt.selectedIndex !== -1) ? selOpt.options[selOpt.selectedIndex]?.text || '' : '';

            const inFav = isProductInFavorites(product.id, acabado, medidaText, optText);

            if (btnFav) {
                if (inFav) {
                    btnFav.classList.add('is-fav');
                    btnFav.innerHTML = `<span class="material-symbols-outlined">favorite</span>`;
                } else {
                    btnFav.classList.remove('is-fav');
                    btnFav.innerHTML = `<span class="material-symbols-outlined">favorite_border</span>`;
                }
            }

            if (btnAddCart && btnCartText) {
                if (inFav) {
                    btnAddCart.style.background = '#e2e8f0';
                    btnAddCart.style.borderColor = '#cbd5e1';
                    btnAddCart.style.color = '#334155';
                    btnCartText.textContent = 'En tu carrito ✓';
                } else {
                    btnAddCart.style.background = '#f0fdf4';
                    btnAddCart.style.borderColor = '#86efac';
                    btnAddCart.style.color = '#166534';
                    btnCartText.textContent = 'Agregar al Carrito';
                }
            }

            const btnStickyCart = document.getElementById('btn-sticky-add-cart');
            if (btnStickyCart) {
                if (inFav) {
                    btnStickyCart.style.background = '#e2e8f0';
                    btnStickyCart.style.borderColor = '#cbd5e1';
                    btnStickyCart.style.color = '#334155';
                    btnStickyCart.innerHTML = '<span class="material-symbols-outlined" style="font-size: 20px;">check</span>';
                    btnStickyCart.title = 'Ya está en tu carrito';
                } else {
                    btnStickyCart.style.background = '#f0fdf4';
                    btnStickyCart.style.borderColor = '#86efac';
                    btnStickyCart.style.color = '#166534';
                    btnStickyCart.innerHTML = '<span class="material-symbols-outlined" style="font-size: 20px;">add_shopping_cart</span>';
                    btnStickyCart.title = 'Agregar al carrito';
                }
            }
        };

        const updateUrlWithVariants = () => {
            const currentParams = new URLSearchParams(window.location.search);
            const newParams = new URLSearchParams();
            
            // Conservar solo el prod con slug amigable si existe
            const cleanTitleSlug = (product.title || '')
                .trim()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .replace(/[^a-zA-Z0-9\s-]/g, "")
                .replace(/\s+/g, '-')
                .replace(/-+/g, '-');
            newParams.set('prod', cleanTitleSlug || product.id);
            
            // Añadir variantes como claves vacías
            const grupo = grupos[currentGroupIndex];
            if (grupo && grupo.acabado_name && grupo.acabado_name !== 'Único') {
                newParams.set(grupo.acabado_name, '');
            }
            
            const selMedida = divMedida.querySelector('select');
            const medidaText = (selMedida && selMedida.selectedIndex !== -1) ? selMedida.options[selMedida.selectedIndex]?.text || '' : '';
            if (medidaText) {
                newParams.set(medidaText, '');
            }
            
            const selOpt = divOpt.querySelector('select');
            const optText = (selOpt && selOpt.selectedIndex !== -1) ? selOpt.options[selOpt.selectedIndex]?.text || '' : '';
            if (optText) {
                newParams.set(optText, '');
            }
            
            // Limpiar los signos "=" vacíos
            let queryStr = newParams.toString().replace(/=(?=&|$)/g, '');
            const cleanUrl = window.location.pathname.replace(/\/index\.html$/, '/') + (queryStr ? `?${queryStr}` : '');
            window.history.replaceState({ viewId: 'view-product-detail', productId: product.id }, document.title, cleanUrl);
        };

        const attrContainer = document.getElementById('detail-attributes-container');
        const priceDisplay = document.getElementById('detail-price-display');
        const btnShipping = document.getElementById('btn-buy-shipping');
        const btnPickup = document.getElementById('btn-buy-pickup');
        const phone = (() => {
            const waUrl = window.siteConfig?.socialLinks?.whatsapp || 'https://wa.me/5491167007723';
            return waUrl.replace('https://wa.me/', '');
        })();

        // Vincular eventos de conversión de Google Analytics
        if (btnShipping) {
            btnShipping.onclick = () => {
                try {
                    if (typeof gtag === 'function') {
                        gtag('event', 'begin_checkout', {
                            currency: 'ARS',
                            items: [{
                                item_id: product.id,
                                item_name: product.title,
                                item_category: categoryName
                            }]
                        });
                    }
                } catch (e) { /* Ignore adblocker errors */ }
            };
        }

        // 1. Identificar grupos de acabado
        let grupos = (product.acabados_groups || []).filter(g => !g.hidden);
        
        // --- COMPATIBILITY FALLBACK ---
        if (grupos.length === 0) {
            grupos = [{
                acabado_name: product.acabado || 'Único',
                cover_image: typeof product.image === 'string' ? product.image : (product.image?.[0] || ''),
                images_list: product.images_list && product.images_list.length > 0 ? product.images_list : (Array.isArray(product.image) ? product.image : [product.image]),
                medidas_variants: product.medidas_variants || []
            }];
        }
        
        if (detailDescription) {
            detailDescription.textContent = product.description;
        }

        attrContainer.innerHTML = '';

        // Contenedores internos para selectores
        const divAcabado = document.createElement('div');
        const divSelectorsRow = document.createElement('div');
        divSelectorsRow.className = 'selectors-row';
        const divMedida = document.createElement('div');
        const divOpt = document.createElement('div');
        
        attrContainer.appendChild(divAcabado);
        attrContainer.appendChild(divSelectorsRow);
        divSelectorsRow.appendChild(divMedida);
        divSelectorsRow.appendChild(divOpt);

        // Resetear la cantidad a 1
        const qtyValEl = document.getElementById('qty-value');
        if (qtyValEl) {
            qtyValEl.textContent = '1';
        }

        let initialGroupIndex = 0;
        if (preselectedAcabado && grupos.length > 0) {
            const matchedIdx = grupos.findIndex(g => (g.acabado_name || '').trim().toLowerCase() === (preselectedAcabado || '').trim().toLowerCase());
            if (matchedIdx !== -1) {
                initialGroupIndex = matchedIdx;
            }
        }
        let currentGroupIndex = initialGroupIndex;

        // Estado dinámico para Despiece / Múltiples Cortes a Medida
        let customCutsList = [];
        window._activeCustomCutsList = customCutsList;

        // Helper para actualizar compra y precios usando el módulo catalog-actions.js

        // --- 📋 Ficha de Detalles / Características del Producto estilo Mercado Libre con Acordeón ---
        const renderProductSpecs = (activeGrupo, currentMedidaName) => {
            const cardEl = document.getElementById('product-specs-card');
            const primaryEl = document.getElementById('product-specs-primary');
            const extendedEl = document.getElementById('product-specs-extended');
            const toggleBtn = document.getElementById('btn-toggle-product-specs');
            const toggleText = document.getElementById('btn-toggle-specs-text');
            const toggleIcon = document.getElementById('btn-toggle-specs-icon');

            if (!cardEl || !primaryEl || !extendedEl) return;

            const rows = [];

            // Buscar variante activa para extraer sus specs específicas
            let activeVariantObj = null;
            if (activeGrupo && activeGrupo.medidas_variants && currentMedidaName) {
                activeVariantObj = activeGrupo.medidas_variants.find(m => (m.medida || '').trim() === currentMedidaName.trim());
            }
            if (!activeVariantObj && product.medidas_variants && currentMedidaName) {
                activeVariantObj = product.medidas_variants.find(m => (m.medida || '').trim() === currentMedidaName.trim());
            }

            // 1. Madera / Material (específico de variante > general del producto > automático por título)
            const catLower = (categoryName || '').toLowerCase();
            const titleLower = (product.title || '').toLowerCase();
            let materialVal = '';
            if (activeVariantObj && (activeVariantObj.material || activeVariantObj.specs?.material)) {
                materialVal = activeVariantObj.material || activeVariantObj.specs?.material;
            } else if (product.material) {
                materialVal = product.material;
            } else if (titleLower.includes('algarrobo') || catLower.includes('algarrobo')) {
                materialVal = 'Madera Maciza de Algarrobo';
            } else if (titleLower.includes('eucalipto') || catLower.includes('eucalipto')) {
                materialVal = 'Madera Maciza de Eucalipto';
            } else if (titleLower.includes('paraíso') || titleLower.includes('paraiso')) {
                materialVal = 'Madera Maciza de Paraíso';
            } else if (titleLower.includes('melamina') || titleLower.includes('mdf')) {
                materialVal = 'Placa de Madera / MDF';
            } else if (catLower.includes('cajones') || product.isCajonProduct) {
                materialVal = 'Fenólico / Madera Multilaminada';
            } else {
                materialVal = 'Madera Maciza de Pino Seleccionado';
            }
            if (materialVal) {
                rows.push({
                    icon: 'forest',
                    label: 'Material principal',
                    val: materialVal
                });
            }

            // 2. Medidas / Dimensiones (solo si hay medida activa o cotas en el producto)
            let medidaVal = currentMedidaName ? currentMedidaName.trim() : '';
            if (medidaVal && medidaVal.toLowerCase() !== 'estándar' && medidaVal.toLowerCase() !== 'estandar' && medidaVal.toLowerCase() !== 'único' && medidaVal.toLowerCase() !== 'unico') {
                rows.push({
                    icon: 'straighten',
                    label: 'Medidas / Dimensiones',
                    val: medidaVal
                });
            } else if (product.medidas_texto) {
                rows.push({
                    icon: 'straighten',
                    label: 'Medidas / Dimensiones',
                    val: product.medidas_texto
                });
            }

            // 3. Acabado / Terminación (solo si está cargado o definido)
            const acabadoName = activeGrupo ? (activeGrupo.acabado_name || '') : '';
            if (acabadoName && acabadoName !== 'Único' && acabadoName !== 'unico' && acabadoName.toLowerCase() !== 'estándar') {
                rows.push({
                    icon: 'format_paint',
                    label: 'Acabado / Lustre',
                    val: acabadoName
                });
            }

            // 4. Espesor / Grosor (específico de variante > general del producto)
            const vEspesor = activeVariantObj ? (activeVariantObj.espesor || activeVariantObj.specs?.espesor) : '';
            const finalEspesor = vEspesor || product.espesor || product.grosor;
            if (finalEspesor) {
                rows.push({
                    icon: 'line_weight',
                    label: 'Espesor / Grosor',
                    val: finalEspesor
                });
            }

            // 5. Estructura y Armado (específico de variante > general del producto > defecto)
            const vArmado = activeVariantObj ? (activeVariantObj.armado || activeVariantObj.specs?.armado) : '';
            const finalArmado = vArmado || product.armado || 'Listo para usar';
            rows.push({
                icon: 'handyman',
                label: 'Estructura y armado',
                val: finalArmado
            });

            // 6. Característica Extra / Detalle de variante (si existe)
            const vExtra = activeVariantObj ? (activeVariantObj.extra || activeVariantObj.specs?.extra) : '';
            if (vExtra) {
                rows.push({
                    icon: 'info',
                    label: 'Detalle técnico',
                    val: vExtra
                });
            }

            // 7. Fabricación y Origen
            rows.push({
                icon: 'precision_manufacturing',
                label: 'Origen / Fabricación',
                val: 'Fabricación propia artesanal (Hurlingham, Bs. As.)'
            });

            // 8. Características personalizadas adicionales (cargadas dinámicamente o desde Modo Dios)
            if (Array.isArray(product.custom_specs)) {
                product.custom_specs.forEach((cs, csIdx) => {
                    if (cs && (cs.label || cs.val)) {
                        rows.push({
                            icon: cs.icon || 'tune',
                            label: cs.label || 'Característica',
                            val: cs.val || '',
                            isCustom: true,
                            customIndex: csIdx
                        });
                    }
                });
            }

            const isGodMode = Boolean(window.GodMode && window.GodMode.isEnabled());

            // Si hay menos de 1 fila válida no mostrar (salvo en Modo Dios para permitir agregar)
            if (rows.length === 0 && !isGodMode) {
                cardEl.style.display = 'none';
                return;
            }

            // Helper para renderizar cada fila
            const createRowHtml = (r, idx, isExt) => `
                <div class="product-spec-row" data-spec-key="${r.label}" data-spec-custom="${r.isCustom ? '1' : '0'}" data-custom-index="${typeof r.customIndex !== 'undefined' ? r.customIndex : ''}" style="display: flex; align-items: flex-start; justify-content: space-between; padding: 7px 10px; background: #f8fafc; border-radius: 8px; font-size: 0.82rem; gap: 8px; position: relative;">
                    <div class="product-spec-header" style="display: flex; align-items: center; gap: 6px; color: #475569; font-weight: 600; min-width: 140px;">
                        <span class="material-symbols-outlined product-spec-icon" style="font-size: 17px; color: #64748b; flex-shrink: 0;">${r.icon || 'tune'}</span>
                        <span class="product-spec-title" data-god-type="product-spec-title" data-god-id="${product.id}" data-spec-key="${r.label}" style="display: inline-block;">${r.label}</span>
                    </div>
                    <div style="display: flex; align-items: center; gap: 8px; flex: 1; justify-content: flex-end;">
                        <span class="product-spec-val" data-god-type="product-spec-val" data-god-id="${product.id}" data-spec-key="${r.label}" style="font-weight: 700; color: #0f172a; text-align: right; word-break: break-word; display: inline-block;">
                            ${r.val}
                        </span>
                        <button type="button" class="god-delete-spec-btn" data-spec-key="${r.label}" data-custom-index="${typeof r.customIndex !== 'undefined' ? r.customIndex : ''}" title="Eliminar característica" style="display: none; background: transparent; border: none; color: #ef4444; cursor: pointer; padding: 2px;">
                            <span class="material-symbols-outlined" style="font-size: 16px;">delete</span>
                        </button>
                    </div>
                </div>
            `;

            // Primeras 2 filas fijas
            const primaryRows = rows.slice(0, 2);
            primaryEl.innerHTML = primaryRows.map((r, i) => createRowHtml(r, i, false)).join('');

            // Filas extendidas (a partir de la 3era)
            const extendedRows = rows.slice(2);
            if (extendedRows.length > 0) {
                extendedEl.innerHTML = extendedRows.map((r, i) => createRowHtml(r, i, true)).join('');
                extendedEl.style.display = isGodMode ? 'flex' : 'none'; // Desplegado en Modo Dios para edición ágil

                if (toggleBtn) {
                    toggleBtn.style.display = isGodMode ? 'none' : 'inline-flex';
                    if (toggleText) toggleText.textContent = `Ver más detalles (${extendedRows.length})`;
                    if (toggleIcon) toggleIcon.style.transform = isGodMode ? 'rotate(180deg)' : 'rotate(0deg)';

                    toggleBtn.onclick = () => {
                        const isExpanded = extendedEl.style.display === 'flex';
                        if (isExpanded) {
                            extendedEl.style.display = 'none';
                            if (toggleText) toggleText.textContent = `Ver más detalles (${extendedRows.length})`;
                            if (toggleIcon) toggleIcon.style.transform = 'rotate(0deg)';
                        } else {
                            extendedEl.style.display = 'flex';
                            if (toggleText) toggleText.textContent = 'Ver menos detalles';
                            if (toggleIcon) toggleIcon.style.transform = 'rotate(180deg)';
                        }
                    };
                }
            } else {
                extendedEl.innerHTML = '';
                extendedEl.style.display = 'none';
                if (toggleBtn) toggleBtn.style.display = 'none';
            }

            // Inyectar o actualizar contenedor de botón "+ Agregar Característica" para Modo Dios
            let addSpecContainer = cardEl.querySelector('#god-add-spec-container');
            if (!addSpecContainer) {
                addSpecContainer = document.createElement('div');
                addSpecContainer.id = 'god-add-spec-container';
                addSpecContainer.className = 'god-add-spec-container';
                addSpecContainer.style.marginTop = '10px';
                addSpecContainer.innerHTML = `
                    <button type="button" id="btn-god-add-spec" class="btn-god-add-spec" style="display: none;">
                        <span class="material-symbols-outlined" style="font-size: 16px;">add_circle</span>
                        <span>Agregar Característica</span>
                    </button>
                `;
                cardEl.appendChild(addSpecContainer);
            }

            const addSpecBtn = addSpecContainer.querySelector('#btn-god-add-spec');
            if (addSpecBtn) {
                addSpecBtn.style.display = isGodMode ? 'inline-flex' : 'none';
                addSpecBtn.onclick = (e) => {
                    e.preventDefault();
                    if (window.GodMode && window.GodMode.addNewProductSpec) {
                        window.GodMode.addNewProductSpec(product, () => {
                            renderProductSpecs(activeGrupo, currentMedidaName);
                        });
                    }
                };
            }

            // Escuchar clics en botones de eliminar característica en Modo Dios
            cardEl.querySelectorAll('.god-delete-spec-btn').forEach(btn => {
                btn.style.display = isGodMode ? 'inline-flex' : 'none';
                btn.onclick = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const specKey = btn.dataset.specKey;
                    const cIdx = btn.dataset.customIndex;
                    if (window.GodMode && window.GodMode.removeProductSpec) {
                        window.GodMode.removeProductSpec(product, specKey, cIdx, () => {
                            renderProductSpecs(activeGrupo, currentMedidaName);
                        });
                    }
                };
            });

            cardEl.style.display = 'block';

            if (isGodMode && window.GodMode && window.GodMode.scan) {
                window.GodMode.scan();
            }
        };

        const updateBuyButton = (grupoParam, medidaNameParam) => {
            renderProductSpecs(grupoParam, medidaNameParam);
            if (typeof window.updateProductBuyButton === 'function') {
                window.updateProductBuyButton({
                    product,
                    grupo: grupoParam,
                    medidaName: medidaNameParam,
                    categoryName,
                    customCutsList: window._activeCustomCutsList || customCutsList,
                    cajonesList: window._activeCajonesList || [],
                    phone,
                    divMedida,
                    divOpt
                });
            }
        };

        // Configurar los botones de cantidad
        const btnMinus = document.getElementById('btn-qty-minus');
        const btnPlus = document.getElementById('btn-qty-plus');
        if (btnMinus && btnPlus && qtyValEl) {
            const triggerQtyUpdate = (newQty) => {
                qtyValEl.textContent = newQty;
                const curGroup = grupos[currentGroupIndex] || grupos[0];
                let mName = '';
                if (product.isCustomCutting === true || product.id === '69') {
                    mName = curGroup?.medidas_variants?.[0]?.medida || '';
                } else {
                    const selMedida = divMedida.querySelector('select');
                    mName = selMedida ? selMedida.value : '';
                }
                updateBuyButton(curGroup, mName);
            };

            btnMinus.onclick = (e) => {
                e.preventDefault();
                let qty = parseInt(qtyValEl.textContent || '1', 10);
                if (qty > 1) {
                    qty--;
                    triggerQtyUpdate(qty);
                }
            };
            btnPlus.onclick = (e) => {
                e.preventDefault();
                let qty = parseInt(qtyValEl.textContent || '1', 10);
                qty++;
                triggerQtyUpdate(qty);
            };
        }

        // Listener para recalcular si el usuario actualiza su código postal (siempre apunta al producto activo actual)
        window._activeProductCpHandler = () => {
            const detailView = document.getElementById('view-product-detail');
            if (!detailView || !detailView.classList.contains('active')) return;
            const activeGrupo = grupos[currentGroupIndex] || grupos[0];
            let mName = '';
            if (product.isCustomCutting === true || product.id === '69') {
                mName = activeGrupo?.medidas_variants?.[0]?.medida || '';
            } else {
                const selMedida = divMedida ? divMedida.querySelector('select') : null;
                mName = selMedida ? selMedida.value : '';
            }
            updateBuyButton(activeGrupo, mName);
        };
        if (!window._cpUpdateListenerBound) {
            window._cpUpdateListenerBound = true;
            window.addEventListener('latarima:cp-updated', () => {
                if (typeof window._activeProductCpHandler === 'function') {
                    window._activeProductCpHandler();
                }
            });
        }

        function updateGroupView(index) {
            currentGroupIndex = index;
            const grupo = grupos[index] || {};
            const isGodModeVariants = Boolean(window.GodMode && typeof window.GodMode.isEnabled === 'function' && window.GodMode.isEnabled());

            // Actualizar subtítulo en la barra superior con el acabado si aplica
            const sub = document.getElementById('dynamic-subtitle');
            if (sub) {
                if (grupo.acabado_name && grupo.acabado_name !== 'Único') {
                    sub.textContent = `${categoryName}  ·  ${grupo.acabado_name}`;
                } else {
                    sub.textContent = categoryName;
                }
            }

            // Actualizar descripción dinámica
            if (detailDescription) {
                const targetDesc = (grupo.description && grupo.description.trim()) ? grupo.description.trim() : (product.description || '');
                if (detailDescription.textContent !== targetDesc) {
                    detailDescription.style.transition = 'opacity 0.15s ease';
                    detailDescription.style.opacity = '0.3';
                    setTimeout(() => {
                        detailDescription.textContent = targetDesc;
                        detailDescription.style.opacity = '1';
                    }, 150);
                }
            }

            // 1. Re-render Gallery vía catalog-gallery.js
            if (typeof window.renderProductGallery === 'function') {
                window.renderProductGallery({
                    product,
                    grupo,
                    grupos,
                    currentGroupIndex,
                    categoryName,
                    detailImgContainer,
                    divMedida,
                    divOpt,
                    isProductInFavorites,
                    updateFavState,
                    onSelectGroup: (idx) => updateGroupView(idx)
                });
            }

            // 2. Re-render Medidas Select (Cascade)
            divMedida.innerHTML = '';
            let defaultMedidaName = '';
            if (grupo.medidas_variants && grupo.medidas_variants.length > 0) {
                const uniqueMedidas = [];
                grupo.medidas_variants.forEach(m => {
                    if (m.hidden === true) return;
                    const name = (m.medida || '').trim();
                    if (!uniqueMedidas.includes(name)) uniqueMedidas.push(name);
                });

                if (preselectedMedida) {
                    const matchedName = uniqueMedidas.find(n => n.toLowerCase() === (preselectedMedida || '').trim().toLowerCase());
                    if (matchedName) defaultMedidaName = matchedName;
                }
                
                if (!defaultMedidaName) {
                    const defIndex = grupo.medidas_variants.findIndex(m => m.default === true && m.hidden !== true);
                    if (defIndex !== -1) {
                        defaultMedidaName = (grupo.medidas_variants[defIndex].medida || '').trim();
                    } else {
                        defaultMedidaName = uniqueMedidas[0] || '';
                    }
                }

                if ((product.isCajonProduct === true || product.id === '95') && typeof window.initCajonesWidget === 'function') {
                    // MODO CAJÓN CROSSFIT & PLIOMÉTRICO
                    const bottomContainer = document.getElementById('detail-custom-cutting-bottom-container');
                    window.initCajonesWidget(product, grupo, {
                        divMedida,
                        bottomContainer,
                        updateBuyButton,
                        updateFavState,
                        updateUrlWithVariants,
                        getBestDiscountRule: (qty, v) => window.getBestDiscountRule ? window.getBestDiscountRule(product, qty, v) : null
                    });
                } else if ((product.isCustomCutting === true || product.id === '69') && typeof window.initCortesWidget === 'function') {
                    // MODO CORTE INTERACTIVO A MEDIDA
                    const bottomContainer = document.getElementById('detail-custom-cutting-bottom-container');
                    window.initCortesWidget(product, grupo, {
                        divMedida,
                        bottomContainer,
                        updateBuyButton,
                        updateFavState,
                        updateUrlWithVariants,
                        getBestDiscountRule: (qty, v) => window.getBestDiscountRule ? window.getBestDiscountRule(product, qty, v) : null,
                        getProductVolumeDiscounts: (v) => window.getProductVolumeDiscounts ? window.getProductVolumeDiscounts(product, v) : [],
                        preselectedMedida
                    });
                } else if (uniqueMedidas.length > 1 || isGodModeVariants) {
                    divMedida.className = 'variant-selector-wrapper mt-1';
                    divMedida.innerHTML = `
                        <div class="variant-label-row" style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
                            <label class="variant-label" style="margin-bottom: 0;">📏 Medida / Variantes</label>
                            <button type="button" class="btn-god-edit-variants" id="btn-god-edit-variants" style="${isGodModeVariants ? 'display: inline-flex;' : 'display: none;'}" title="Editar y renombrar variantes con Modo Dios">
                                <span class="material-symbols-outlined" style="font-size: 15px;">tune</span>
                                <span>Editar Variantes</span>
                            </button>
                        </div>
                        <select class="variant-select-cascade" ${uniqueMedidas.length <= 1 && isGodModeVariants ? 'style="opacity: 0.8;"' : ''}>
                            ${uniqueMedidas.map(name => `
                                <option value="${name}" ${name === defaultMedidaName ? 'selected' : ''}>${name}</option>
                            `).join('')}
                        </select>
                    `;
                    divMedida.style.display = 'block';
                    divMedida.querySelector('select').addEventListener('change', (e) => {
                        updateBuyButton(grupo, e.target.value);
                        updateFavState();
                        updateUrlWithVariants();
                    });

                    const btnEditVar = divMedida.querySelector('#btn-god-edit-variants');
                    if (btnEditVar) {
                        btnEditVar.addEventListener('click', (e) => {
                            e.preventDefault();
                            if (window.GodMode && window.GodMode.openVariantsModal) {
                                window.GodMode.openVariantsModal({
                                    product,
                                    grupo,
                                    currentGroupIndex,
                                    onApplied: () => {
                                        updateGroupView(currentGroupIndex);
                                    }
                                });
                            }
                        });
                    }
                } else {
                    // Si solo tiene 1 variante única y no está en Modo Dios, ocultamos el selector
                    // ya que está aclarado en la foto/título y solo ocupa espacio innecesario.
                    // Mantenemos el <select> oculto para que la lógica de cálculo y compra siga funcionando 100%.
                    divMedida.className = 'variant-selector-wrapper';
                    divMedida.innerHTML = `
                        <select class="variant-select-cascade" style="display: none;">
                            ${uniqueMedidas.map(name => `
                                <option value="${name}" ${name === defaultMedidaName ? 'selected' : ''}>${name}</option>
                            `).join('')}
                        </select>
                    `;
                    divMedida.style.display = 'none';
                }
            } else {
                if (isGodModeVariants) {
                    divMedida.className = 'variant-selector-wrapper mt-1';
                    divMedida.innerHTML = `
                        <div class="variant-label-row" style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
                            <label class="variant-label" style="margin-bottom: 0;">📏 Medida / Variantes</label>
                            <button type="button" class="btn-god-edit-variants" id="btn-god-edit-variants" style="display: inline-flex;" title="Crear o configurar variantes con Modo Dios">
                                <span class="material-symbols-outlined" style="font-size: 15px;">add_circle</span>
                                <span>Configurar Variantes</span>
                            </button>
                        </div>
                        <div style="font-size: 0.8rem; color: #64748b; font-style: italic; padding: 4px 0;">(Sin variantes adicionales configuradas)</div>
                    `;
                    divMedida.style.display = 'block';
                    const btnEditVar = divMedida.querySelector('#btn-god-edit-variants');
                    if (btnEditVar) {
                        btnEditVar.addEventListener('click', (e) => {
                            e.preventDefault();
                            if (window.GodMode && window.GodMode.openVariantsModal) {
                                window.GodMode.openVariantsModal({
                                    product,
                                    grupo,
                                    currentGroupIndex,
                                    onApplied: () => {
                                        updateGroupView(currentGroupIndex);
                                    }
                                });
                            }
                        });
                    }
                } else {
                    divMedida.style.display = 'none';
                }
            }

            // Actualización inicial de botones y precios para este grupo
            const initialMedida = (product.isCustomCutting === true || product.id === '69' || product.isCajonProduct === true || product.id === '95')
                ? (grupo.medidas_variants && grupo.medidas_variants[0] ? grupo.medidas_variants[0].medida : defaultMedidaName)
                : defaultMedidaName;
            updateBuyButton(grupo, initialMedida);
            updateFavState();
            updateUrlWithVariants();

            // Ocultar attrContainer si no hay ningún selector visible (ni medida ni opcional ni acabado)
            const hasVisibleSelector = (divAcabado && divAcabado.style.display !== 'none' && divAcabado.innerHTML.trim() !== '') ||
                                       (divMedida && divMedida.style.display !== 'none' && divMedida.innerHTML.trim() !== '') ||
                                       (divOpt && divOpt.style.display !== 'none' && divOpt.innerHTML.trim() !== '');
            if (attrContainer) {
                attrContainer.style.display = hasVisibleSelector ? 'block' : 'none';
                attrContainer.style.marginBottom = hasVisibleSelector ? '1.25rem' : '0px';
            }
        }

        // Acabado Selector (Integrado directamente sobre la foto del producto)
        divAcabado.style.display = 'none';

        // Optional Variant Selector (Cascade)
        const optVariant = product.optional_variant;
        if (optVariant && optVariant.options && optVariant.options.length > 0) {
            let defaultOptIdx = 0;
            if (preselectedOpcion) {
                const matchedOptIdx = optVariant.options.findIndex(o => (o || '').trim().toLowerCase() === (preselectedOpcion || '').trim().toLowerCase());
                if (matchedOptIdx !== -1) defaultOptIdx = matchedOptIdx;
            }

            const cleanLabel = (optVariant.label || 'Opción')
                .replace(/\(OPCIONAL\)/gi, '')
                .trim();
            const displayLabel = cleanLabel.charAt(0).toUpperCase() + cleanLabel.slice(1).toLowerCase();

            divOpt.className = 'variant-selector-wrapper mt-1';
            divOpt.innerHTML = `
                <label class="variant-label" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block;">✨ ${displayLabel} <span style="font-size: 0.7rem; color: #94a3b8; font-weight: 500;">(Opcional)</span></label>
                <select class="variant-select-cascade">
                    ${optVariant.options.map((o, i) => `
                        <option value="${i}" ${i === defaultOptIdx ? 'selected' : ''}>${o}</option>
                    `).join('')}
                </select>
            `;
            divOpt.style.display = 'block';
            divOpt.querySelector('select').addEventListener('change', () => {
                const selMedida = divMedida.querySelector('select');
                const sName = selMedida ? selMedida.value : '';
                updateBuyButton(grupos[currentGroupIndex], sName);
                updateFavState();
                updateUrlWithVariants();
            });
        } else {
            divOpt.innerHTML = '';
            divOpt.style.display = 'none';
        }

        // Inicializar la vista con el grupo seleccionado
        updateGroupView(currentGroupIndex);

        if (attrContainer) {
            const hasVisibleSelector = (divAcabado && divAcabado.style.display !== 'none' && divAcabado.innerHTML.trim() !== '') ||
                                       (divMedida && divMedida.style.display !== 'none' && divMedida.innerHTML.trim() !== '') ||
                                       (divOpt && divOpt.style.display !== 'none' && divOpt.innerHTML.trim() !== '');
            attrContainer.style.display = hasVisibleSelector ? 'block' : 'none';
            attrContainer.style.marginBottom = hasVisibleSelector ? '1.25rem' : '0px';
        }

        preselectedAcabado = '';
        preselectedMedida = '';
        preselectedOpcion = '';

        // ── ACCIÓN: COMPRAR YA (Checkout Directo / Wizard) ──
        const executeBuyNow = async (e) => {
            if (e && e.preventDefault) e.preventDefault();
            
            // Garantizar carga del modal de checkout si es bajo demanda
            if (typeof window.ensureCheckoutModalLoaded === 'function') {
                await window.ensureCheckoutModalLoaded();
            }

            const grupo = (grupos && grupos[currentGroupIndex]) ? grupos[currentGroupIndex] : {};
            const selMedida = divMedida ? divMedida.querySelector('select') : null;
            let medidaText = (selMedida && selMedida.selectedIndex !== -1) ? selMedida.options[selMedida.selectedIndex]?.text || '' : '';
            
            const selOpt = divOpt ? divOpt.querySelector('select') : null;
            const optText = (selOpt && selOpt.selectedIndex !== -1) ? selOpt.options[selOpt.selectedIndex]?.text || '' : '';
            const optLabel = product.optional_variant?.label || '';

            const activeVariant = (grupo.medidas_variants || []).find(m => m.hidden !== true && (m.medida || '').trim() === medidaText);
            let variantPrice = (activeVariant && activeVariant.price !== undefined && activeVariant.price !== '') ? activeVariant.price : (parseFloat(product.price) || 0);
            
            const qtyValEl = document.getElementById('qty-value');
            let qtyVal = qtyValEl ? parseInt(qtyValEl.textContent || '1', 10) : 1;

            const activeCuts = window._activeCustomCutsList || customCutsList;
            const activeCajones = window._activeCajonesList || [];
            if ((product.isCajonProduct === true || product.id === '95') && Array.isArray(activeCajones) && activeCajones.length > 0) {
                const totalPieces = activeCajones.reduce((acc, c) => acc + (c.qty || 1), 0);
                const rawSub = activeCajones.reduce((acc, c) => acc + (c.subtotal || 0), 0);
                // Pasar precio de lista bruto al checkout; el descuento por volumen + transferencia se calcula una sola vez en checkout-modal.js
                const boxesSummary = activeCajones.map(c => `${c.qty}x ${c.reglaName || 'Cajón'} ${c.largo}x${c.ancho}x${c.alto}cm`).join(' | ');
                medidaText = `A Medida (${totalPieces} cajones: ${boxesSummary})`;
                variantPrice = Math.round(rawSub / totalPieces);
                qtyVal = totalPieces;
            } else if ((product.isCustomCutting === true || product.id === '69') && Array.isArray(activeCuts) && activeCuts.length > 0) {
                const totalPieces = activeCuts.reduce((acc, c) => acc + (c.qty || 1), 0);
                const rawSub = activeCuts.reduce((acc, c) => acc + (c.subtotal || 0), 0);
                // Pasar precio de lista bruto al checkout; el descuento por volumen + transferencia se calcula una sola vez en checkout-modal.js
                const cutsSummary = activeCuts.map(c => `${c.qty}x ${c.largo}x${c.ancho}cm (${c.material} ${c.espesor})`).join(' | ');
                medidaText = `Despiece (${totalPieces} piezas: ${cutsSummary})`;
                variantPrice = Math.round(rawSub / totalPieces);
                qtyVal = totalPieces;
            } else {
                // Producto estándar: pasar precio de lista bruto al checkout;
                // los descuentos de producto/volumen se suman y aplican exclusivamente al elegir Transferencia Bancaria.
            }

            if (window.showProductPaymentModal) {
                window.showProductPaymentModal(product, grupo, medidaText, variantPrice, qtyVal, optText, optLabel);
            } else if (window.showOfferPaymentModal) {
                window.showOfferPaymentModal(product, qtyVal, { grupo, medida: medidaText, price: variantPrice, opcion: optText, opcionLabel: optLabel });
            }
        };

        // ── ACCIÓN: AGREGAR AL CARRITO ──
        const executeAddToCart = (e) => {
            if (e && e.preventDefault) e.preventDefault();
            if (window.CarritoModule && window.CarritoModule.toggle) {
                const grupo = (grupos && grupos[currentGroupIndex]) ? grupos[currentGroupIndex] : {};
                const acabadoName = grupo.acabado_name || 'Único';
                const selMedida = divMedida ? divMedida.querySelector('select') : null;
                let medidaText = (selMedida && selMedida.selectedIndex !== -1) ? selMedida.options[selMedida.selectedIndex]?.text || '' : '';

                const selOpt = divOpt ? divOpt.querySelector('select') : null;
                const optText = (selOpt && selOpt.selectedIndex !== -1) ? selOpt.options[selOpt.selectedIndex]?.text || '' : '';
                const optLabel = product.optional_variant?.label || '';

                const activeVariant = (grupo.medidas_variants || []).find(m => m.hidden !== true && (m.medida || '').trim() === medidaText);
                let itemPrice = (activeVariant && activeVariant.showPrice === true && activeVariant.price) ? activeVariant.price : null;

                const qtyValEl = document.getElementById('qty-value');
                let qtyVal = qtyValEl ? parseInt(qtyValEl.textContent || '1', 10) : 1;

                const activeCuts = window._activeCustomCutsList || customCutsList;
                const activeCajones = window._activeCajonesList || [];
                if ((product.isCajonProduct === true || product.id === '95') && Array.isArray(activeCajones) && activeCajones.length > 0) {
                    const totalPieces = activeCajones.reduce((acc, c) => acc + (c.qty || 1), 0);
                    const rawSub = activeCajones.reduce((acc, c) => acc + (c.subtotal || 0), 0);
                    const rule = window.getBestDiscountRule ? window.getBestDiscountRule(product, totalPieces, activeVariant) : null;
                    let netSubtotal = rawSub;
                    if (rule && rule.discountPercent > 0) {
                        netSubtotal = rawSub - Math.round(rawSub * (rule.discountPercent / 100));
                    }
                    const boxesSummary = activeCajones.map(c => `${c.qty}x ${c.reglaName || 'Cajón'} ${c.largo}x${c.ancho}x${c.alto}cm`).join(' | ');
                    medidaText = `A Medida (${totalPieces} cajones: ${boxesSummary})`;
                    itemPrice = Math.round(netSubtotal / totalPieces);
                    qtyVal = totalPieces;
                } else if ((product.isCustomCutting === true || product.id === '69') && Array.isArray(activeCuts) && activeCuts.length > 0) {
                    const totalPieces = activeCuts.reduce((acc, c) => acc + (c.qty || 1), 0);
                    let netSubtotal = 0;
                    activeCuts.forEach(c => {
                        let cSub = c.subtotal || 0;
                        const rule = window.getBestDiscountRule ? window.getBestDiscountRule(product, c.qty || 1, activeVariant) : null;
                        if (rule) {
                            if (rule.discountPercent !== undefined && rule.discountPercent > 0) {
                                cSub = cSub * (1 - rule.discountPercent / 100);
                            } else if (rule.discountValue !== undefined && rule.discountValue > 0) {
                                const minU = rule.minQty !== undefined ? rule.minQty : rule.minUnits;
                                cSub = Math.max(0, cSub - (Math.floor((c.qty || 1) / minU) * rule.discountValue));
                            }
                        }
                        netSubtotal += cSub;
                    });
                    const cutsSummary = activeCuts.map(c => `${c.qty}x ${c.largo}x${c.ancho}cm (${c.material} ${c.espesor})`).join(' | ');
                    medidaText = `Despiece (${totalPieces} piezas: ${cutsSummary})`;
                    itemPrice = Math.round(netSubtotal / totalPieces);
                    qtyVal = totalPieces;
                } else if (itemPrice !== null) {
                    // Producto estándar: evaluar descuentos por cantidad/volumen y descuento directo extra (acabado o producto)
                    const directPct = Math.max(
                        Number(grupo?.discountPercent || grupo?.descuento || 0),
                        Number(product.discountPercent || product.descuento || 0)
                    );
                    const rule = window.getBestDiscountRule ? window.getBestDiscountRule(product, qtyVal, activeVariant) : null;
                    let bestPrice = itemPrice;
                    if (rule) {
                        if (rule.discountPercent !== undefined && Number(rule.discountPercent) > 0) {
                            bestPrice = Math.min(bestPrice, Math.round(itemPrice * (1 - Number(rule.discountPercent) / 100)));
                        } else if (rule.discountValue !== undefined && Number(rule.discountValue) > 0) {
                            const minU = rule.minQty !== undefined ? rule.minQty : rule.minUnits;
                            const totalDisc = Math.floor(qtyVal / minU) * rule.discountValue;
                            bestPrice = Math.min(bestPrice, Math.max(0, itemPrice - Math.round(totalDisc / qtyVal)));
                        }
                    }
                    if (directPct > 0) {
                        bestPrice = Math.min(bestPrice, Math.round(itemPrice * (1 - directPct / 100)));
                    }
                    itemPrice = bestPrice;
                }

                window.CarritoModule.toggle(product, acabadoName, categoryName, medidaText, optText, optLabel, itemPrice, qtyVal);
                updateFavState();
            }
        };

        // Conectar botones superiores (Desktop)
        const btnBuyNow = document.getElementById('btn-buy-now-product');
        if (btnBuyNow) btnBuyNow.onclick = executeBuyNow;

        const btnAdminQuickOrder = document.getElementById('btn-admin-quick-order');
        if (btnAdminQuickOrder) {
            const syncAdminQuickOrderBtn = () => {
                const isAdm = !!(window.AdminAuth && typeof window.AdminAuth.isAuthenticated === 'function' && window.AdminAuth.isAuthenticated());
                btnAdminQuickOrder.style.display = isAdm ? 'flex' : 'none';
            };
            syncAdminQuickOrderBtn();
            btnAdminQuickOrder.onclick = (e) => {
                window._checkoutAdminOrderMode = true;
                executeBuyNow(e);
            };
            if (!window._adminQuickOrderAuthBound) {
                window._adminQuickOrderAuthBound = true;
                window.addEventListener('latarima:auth-changed', () => {
                    const el = document.getElementById('btn-admin-quick-order');
                    if (!el) return;
                    const isAdm = !!(window.AdminAuth && typeof window.AdminAuth.isAuthenticated === 'function' && window.AdminAuth.isAuthenticated());
                    el.style.display = isAdm ? 'flex' : 'none';
                });
            }
        }

        const btnAddCart = document.getElementById('btn-add-cart-product');
        if (btnAddCart) btnAddCart.onclick = executeAddToCart;

        // Conectar botones de Barra Inferior Fija (Mobile) con soporte touch & click directo
        const btnStickyBuy = document.getElementById('btn-sticky-buy-now');
        if (btnStickyBuy) {
            btnStickyBuy.onclick = executeBuyNow;
        }

        const btnStickyCart = document.getElementById('btn-sticky-add-cart');
        if (btnStickyCart) {
            btnStickyCart.onclick = executeAddToCart;
        }

        // Conectar botones informativos (Formas de Pago, Envíos y Calidad)
        const btnModalPay = document.getElementById('btn-product-modal-payments');
        if (btnModalPay) {
            btnModalPay.onclick = (e) => {
                e.preventDefault();
                if (window.showItemInfoModal) window.showItemInfoModal('payments', product);
            };
        }

        const btnModalShip = document.getElementById('btn-product-modal-shipping');
        if (btnModalShip) {
            btnModalShip.onclick = (e) => {
                e.preventDefault();
                if (window.showItemInfoModal) window.showItemInfoModal('shipping', product);
            };
        }

        const btnModalWar = document.getElementById('btn-product-modal-warranty');
        if (btnModalWar) {
            btnModalWar.onclick = (e) => {
                e.preventDefault();
                if (window.showItemInfoModal) window.showItemInfoModal('warranty', product);
            };
        }

        // Registrar visita
        if (window.trackProductView) {
            window.trackProductView(product.id);
        }

        // Rellenar carrusel de recomendados ("Los más buscados")
        // Inteligente: prioriza combos activos que incluyan este producto, y luego productos relacionados ordenados DESCENDENTEMENTE por precio (de mayor a menor)
        let carouselProductIds = new Set();
        const relatedList = document.getElementById('detail-related-product-list');
        if (relatedList) {
            relatedList.className = 'carousel-categories';
            relatedList.innerHTML = '';
            
            const sourceData = (typeof window.sessionProducts !== 'undefined' && window.sessionProducts.length > 0) ? window.sessionProducts : productsData;
            if (typeof sourceData !== 'undefined' && sourceData.length > 0) {
                const currentProdId = String(product.id || '').trim();
                const currentPrimaryCat = product.primaryCatId || product.category;
                const currentSubcat = product.subcategoria;
                const currentRubro = (product.rubro || 'carpinteria').toLowerCase();

                // Helper para calcular el precio representativo del producto (mayor precio de variante o base)
                function getProductMaxPrice(p) {
                    if (!p) return 0;
                    let maxP = Number(p.price || 0);
                    if (Array.isArray(p.acabados_groups)) {
                        p.acabados_groups.forEach(g => {
                            if (g.hidden) return;
                            if (Array.isArray(g.medidas_variants)) {
                                g.medidas_variants.forEach(m => {
                                    if (m.hidden) return;
                                    const pr = Number(m.price || 0);
                                    if (pr > maxP) maxP = pr;
                                });
                            }
                        });
                    }
                    return maxP;
                }

                // Helper para precio de combo
                function getComboPrice(combo) {
                    if (combo.price && Number(combo.price) > 0) return Number(combo.price);
                    let sum = 0;
                    if (Array.isArray(combo.product_items)) {
                        combo.product_items.forEach(it => {
                            sum += Number(it.price || it.unitPrice || 0) * Number(it.quantity || 1);
                        });
                    }
                    return sum;
                }

                const combosToRender = [];
                const productsToRender = [];
                const seenIds = new Set();
                seenIds.add(currentProdId);

                // 1. PRIORIDAD MÁXIMA: Ofertas de Combos Activas en el Admin que involucren este producto
                const rawOffers = (window.sessionOffers && window.sessionOffers.length > 0)
                    ? window.sessionOffers
                    : (typeof offersData !== 'undefined' ? offersData : []);

                const activeCombos = rawOffers.filter(o => {
                    if (o.active === false) return false;
                    const isCombo = o.stampStyle === 'combo' || (Array.isArray(o.product_items) && o.product_items.length > 1);
                    if (!isCombo) return false;
                    if (o.hasTimer && o.expirationDate) {
                        const exp = new Date(o.expirationDate).getTime();
                        if (!isNaN(exp) && exp <= Date.now()) return false;
                    }
                    if (Array.isArray(o.product_items)) {
                        return o.product_items.some(it => String(it.productId || it.id).trim() === currentProdId);
                    }
                    return false;
                });

                activeCombos.forEach(combo => {
                    combosToRender.push({
                        type: 'combo',
                        id: combo.id,
                        title: combo.title,
                        price: getComboPrice(combo),
                        image: combo.coverImage || (combo.product_items && combo.product_items[0] && combo.product_items[0].image) || 'img/logo_provisional.png',
                        badge: '🔥 COMBO AHORRO',
                        data: combo
                    });
                });

                // Ordenar combos de mayor a menor precio si hay más de uno
                combosToRender.sort((a, b) => b.price - a.price);

                // 2. Extraer todos los productos pertenecientes a la MISMA CATEGORÍA (sin mezclar subcategorías de afuera ni otros rubros)
                const candidateProds = [];
                const candidateSeenIds = new Set();
                candidateSeenIds.add(currentProdId);

                // Determinar la categoría concreta del producto actual (evitando categorías contenedor como '-todos')
                let directCatId = '';
                if (product.primaryCatId && !String(product.primaryCatId).endsWith('-todos')) {
                    directCatId = String(product.primaryCatId).trim();
                } else if (product.category && !String(product.category).endsWith('-todos')) {
                    directCatId = String(product.category).trim();
                } else if (categoryName) {
                    const foundByCatName = sourceData.find(c => (c.name === categoryName || c.id === categoryName) && !String(c.id).endsWith('-todos'));
                    if (foundByCatName) directCatId = String(foundByCatName.id).trim();
                }
                
                if (!directCatId && Array.isArray(product.categories)) {
                    const validCat = product.categories.find(c => !String(c).endsWith('-todos'));
                    if (validCat) directCatId = String(validCat).trim();
                }

                // 2.A: Primer intento - Productos de la categoría directa
                if (directCatId) {
                    const targetCatIdLower = directCatId.toLowerCase();
                    sourceData.forEach(cat => {
                        if (cat.visible === false || String(cat.id).endsWith('-todos')) return;
                        const catIdStr = String(cat.id || '').trim().toLowerCase();
                        const catNameStr = String(cat.name || '').trim().toLowerCase();
                        if ((catIdStr === targetCatIdLower || catNameStr === targetCatIdLower) && Array.isArray(cat.products)) {
                            cat.products.forEach(p => {
                                if (p.visible === false) return;
                                const pid = String(p.id).trim();
                                if (candidateSeenIds.has(pid)) return;
                                candidateSeenIds.add(pid);
                                carouselProductIds.add(pid);
                                candidateProds.push({
                                    type: 'product',
                                    data: p,
                                    catName: cat.name,
                                    catId: cat.id,
                                    price: getProductMaxPrice(p)
                                });
                            });
                        }
                    });
                }

                // 2.B: Fallback Inteligente - Si la categoría tiene pocos productos (< 6) o está vacía,
                // rellenar con los productos más destacados del MISMO RUBRO para garantizar siempre un carrusel completo
                if (candidateProds.length < 6) {
                    sourceData.forEach(cat => {
                        if (cat.visible === false || String(cat.id).endsWith('-todos')) return;
                        const catRubro = (cat.rubro || 'carpinteria').toLowerCase().trim();
                        if (catRubro === currentRubro && Array.isArray(cat.products)) {
                            cat.products.forEach(p => {
                                if (p.visible === false) return;
                                const pid = String(p.id).trim();
                                if (candidateSeenIds.has(pid)) return;
                                candidateSeenIds.add(pid);
                                carouselProductIds.add(pid);
                                candidateProds.push({
                                    type: 'product',
                                    data: p,
                                    catName: cat.name,
                                    catId: cat.id,
                                    price: getProductMaxPrice(p)
                                });
                            });
                        }
                    });
                }

                // 2.C: Fallback General - Si aún no alcanza, rellenar con cualquier producto disponible de la tienda
                if (candidateProds.length < 6) {
                    sourceData.forEach(cat => {
                        if (cat.visible === false || String(cat.id).endsWith('-todos')) return;
                        if (Array.isArray(cat.products)) {
                            cat.products.forEach(p => {
                                if (p.visible === false) return;
                                const pid = String(p.id).trim();
                                if (candidateSeenIds.has(pid)) return;
                                candidateSeenIds.add(pid);
                                carouselProductIds.add(pid);
                                candidateProds.push({
                                    type: 'product',
                                    data: p,
                                    catName: cat.name,
                                    catId: cat.id,
                                    price: getProductMaxPrice(p)
                                });
                            });
                        }
                    });
                }

                // Ordenar los productos de MAYOR a MENOR PRECIO
                candidateProds.sort((a, b) => b.price - a.price);

                // Unir Combos de oferta primero + productos de la categoría
                const itemsToRender = [...combosToRender, ...candidateProds];

                // Asegurar visibilidad del contenedor de recomendados si hay ítems
                const relatedContainer = relatedList.parentElement;
                if (relatedContainer) {
                    relatedContainer.style.display = itemsToRender.length > 0 ? 'block' : 'none';
                }

                // Renderizar carrusel
                const renderCarousel = (window.setupInfiniteCarousel && typeof window.setupInfiniteCarousel === 'function')
                    ? window.setupInfiniteCarousel
                    : (container, items, renderFn) => {
                        container.innerHTML = '';
                        items.forEach((it, i) => {
                            const node = renderFn(it, i);
                            if (node) container.appendChild(node);
                        });
                    };

                renderCarousel(relatedList, itemsToRender, (item, idx) => {
                    const isEager = idx < 3;

                    try {
                        if (item.type === 'combo') {
                            const pCard = document.createElement('div');
                            pCard.className = 'category-card';
                            pCard.style.cssText = 'cursor: pointer; border: 1px solid rgba(212, 175, 55, 0.35); box-shadow: 0 4px 15px rgba(0, 0, 0, 0.06);';
                            pCard.innerHTML = `
                                <div class="category-card-img-wrapper" style="position:relative;">
                                    <img src="${window.getThumbUrl ? window.getThumbUrl(item.image) : item.image}" class="category-card-img ${isEager ? 'loaded' : 'lazy-img'}" alt="${item.title}" loading="${isEager ? 'eager' : 'lazy'}" ${isEager ? '' : 'onload="this.classList.add(\'loaded\')"'}>
                                    <div style="position: absolute; top: 6px; left: 6px; background: linear-gradient(135deg, #b38728, #fcf6ba); color: #000; font-size: 0.65rem; font-weight: 800; padding: 2px 6px; border-radius: 4px; box-shadow: 0 2px 5px rgba(0,0,0,0.3); z-index: 2;">
                                        ${item.badge}
                                    </div>
                                </div>
                                <div class="category-overlay">
                                    <span>${item.title}</span>
                                </div>
                            `;
                            pCard.addEventListener('click', () => {
                                if (window.openOfferDetailView) {
                                    window.openOfferDetailView(item.data);
                                }
                            });
                            return pCard;
                        } else {
                            const p = item.data;
                            if (typeof window.createFeedProductCard === 'function') {
                                const card = window.createFeedProductCard(p, {
                                    catName: item.catName || '',
                                    extraClass: 'carousel-feed-item',
                                    isCarousel: true
                                });
                                if (card) return card;
                            }

                            // Fallback
                            const pCard = document.createElement('div');
                            pCard.className = 'feed-card carousel-feed-item';
                            pCard.style.cursor = 'pointer';
                            const rawProductCover = Array.isArray(p.image) ? p.image[0] : (p.image || 'img/logo_provisional.png');
                            const productCover = window.getThumbUrl ? window.getThumbUrl(rawProductCover) : rawProductCover;
                            pCard.innerHTML = `
                                <div class="feed-card-photo-container">
                                    <img src="${productCover}" class="feed-card-img ${isEager ? 'loaded' : 'lazy-img'}" alt="${p.title}" loading="${isEager ? 'eager' : 'lazy'}" ${isEager ? '' : 'onload="this.classList.add(\'loaded\')"'}>
                                </div>
                                <div class="feed-card-info">
                                    <div class="feed-card-title-container">
                                        <h3 class="feed-card-title" title="${p.title}">${p.title}</h3>
                                    </div>
                                </div>
                            `;
                            pCard.addEventListener('click', () => {
                                if (window.showProductDetail) window.showProductDetail(p, item.catName);
                            });
                            return pCard;
                        }
                    } catch (err) {
                        console.error('[Related Carousel Item Render Error]', err);
                        const fallbackDiv = document.createElement('div');
                        fallbackDiv.style.display = 'none';
                        return fallbackDiv;
                    }
                });

                if (typeof window.enableDragToScroll === 'function') {
                    window.enableDragToScroll(relatedList);
                }
            } else {
                relatedList.innerHTML = '<p class="text-muted">No hay productos recomendados disponibles.</p>';
            }

            // 14. Grilla "Te puede interesar": Mismo rubro del producto, selección aleatoria variada
            const randomGridSection = document.getElementById('detail-random-product-section');
            const randomGrid = document.getElementById('detail-random-product-grid');
            if (randomGrid && randomGridSection) {
                randomGrid.innerHTML = '';
                const sourceData = (typeof window.sessionProducts !== 'undefined' && window.sessionProducts.length > 0) ? window.sessionProducts : productsData;
                
                if (typeof sourceData !== 'undefined' && sourceData.length > 0) {
                    const currentProdId = String(product.id || '').trim();
                    // Rubro del producto actual (o inferido de la categoría actual o datos)
                    let currentRubro = (product.rubro || '').toLowerCase().trim();
                    if (!currentRubro) {
                        const curCatObj = sourceData.find(c => c.name === categoryName || c.id === product.primaryCatId || c.id === product.category);
                        if (curCatObj && curCatObj.rubro) currentRubro = curCatObj.rubro.toLowerCase().trim();
                    }
                    if (!currentRubro) currentRubro = 'carpinteria';

                    // Identificar IDs que ya se están mostrando en el carrusel de arriba o son el actual
                    const excludedIds = new Set();
                    excludedIds.add(currentProdId);
                    carouselProductIds.forEach(id => excludedIds.add(id));

                    // Recolectar productos del MISMO RUBRO que no estén en la misma categoría directa
                    const rubroPool = [];
                    const poolSeenIds = new Set();

                    sourceData.forEach(cat => {
                        if (cat.visible === false || String(cat.id).endsWith('-todos')) return;
                        if (Array.isArray(cat.products)) {
                            cat.products.forEach(p => {
                                if (p.visible === false) return;
                                const pid = String(p.id).trim();
                                if (excludedIds.has(pid) || poolSeenIds.has(pid)) return;

                                // Validar estricto mismo rubro
                                const pRubro = (p.rubro || cat.rubro || 'carpinteria').toLowerCase().trim();
                                if (pRubro === currentRubro) {
                                    poolSeenIds.add(pid);
                                    rubroPool.push({
                                        product: p,
                                        catName: cat.name
                                    });
                                }
                            });
                        }
                    });

                    // Si el rubro tiene productos disponibles, barajar aleatoriamente (Fisher-Yates)
                    if (rubroPool.length > 0) {
                        for (let i = rubroPool.length - 1; i > 0; i--) {
                            const j = Math.floor(Math.random() * (i + 1));
                            [rubroPool[i], rubroPool[j]] = [rubroPool[j], rubroPool[i]];
                        }

                        // Tomar hasta 12 productos para una grilla equilibrada (2x6 móvil, 3x4 tablet, 4x3 desktop)
                        const selectedItems = rubroPool.slice(0, 12);

                        selectedItems.forEach(item => {
                            const p = item.product;
                            if (typeof window.createFeedProductCard === 'function') {
                                const card = window.createFeedProductCard(p, {
                                    catName: item.catName || ''
                                });
                                randomGrid.appendChild(card);
                            } else {
                                const rawProductCover = Array.isArray(p.image) ? p.image[0] : (p.image || 'img/logo_provisional.png');
                        const productCover = window.getThumbUrl ? window.getThumbUrl(rawProductCover) : rawProductCover;
                                const card = document.createElement('div');
                                card.className = 'feed-card';
                                card.style.cursor = 'pointer';
                                card.innerHTML = `
                                    <div class="feed-card-photo-container">
                                        <img src="${productCover}" class="feed-card-img lazy-img" alt="${p.title}" loading="lazy" onload="this.classList.add('loaded')" onerror="this.classList.add('loaded'); if(window.__imgFallback) window.__imgFallback(this); else { this.onerror=null; this.src='img/logo_provisional.png'; }">
                                    </div>
                                    <div class="feed-card-info">
                                        <div class="feed-card-title-container">
                                            <h3 class="feed-card-title">${p.title}</h3>
                                        </div>
                                    </div>
                                `;
                                card.addEventListener('click', () => {
                                    if (window.showProductDetail) {
                                        window.showProductDetail(p, item.catName);
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                        const appContainer = document.getElementById('app-container');
                                        if (appContainer) appContainer.scrollTop = 0;
                                    }
                                });
                                randomGrid.appendChild(card);
                            }
                        });

                        randomGridSection.style.display = 'block';
                    } else {
                        randomGridSection.style.display = 'none';
                    }
                } else {
                    randomGridSection.style.display = 'none';
                }
            }
        }
    }

    // Exponer públicamente manteniendo compatibilidad total
    window.showProductDetail = window.safeRender ? window.safeRender(showProductDetail, 'showProductDetail') : showProductDetail;
})();