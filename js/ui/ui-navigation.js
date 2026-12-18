
    window.updateFavoritesBadge = function() {
        const badgeEl = document.getElementById('fav-badge');
        if (!badgeEl) return;
        
        try {
            const data = localStorage.getItem('cartItems');
            const count = data ? JSON.parse(data).length : 0;
            
            if (count > 0) {
                badgeEl.textContent = count;
                badgeEl.style.display = 'flex';
                
                // Disparar micro-animación pulsante de corazón
                badgeEl.classList.remove('pulse-heart');
                void badgeEl.offsetWidth; // forzar reflow
                badgeEl.classList.add('pulse-heart');
            } else {
                badgeEl.style.display = 'none';
            }
        } catch (e) {
            console.error('[UI Module] Error actualizando badge de favoritos:', e);
        }
        if (window.DesktopHeader && typeof window.DesktopHeader.syncCartBadge === 'function') { window.DesktopHeader.syncCartBadge(); }
    };



    function renderBottomNav() {
        const bottomNav = document.querySelector('.bottom-nav');
        if (!bottomNav) return;

        bottomNav.innerHTML = '';

        const sectionsMapping = [
            { key: 'home', target: 'view-home', id: null, defaultIcon: 'home', label: 'INICIO' },
            { key: 'categories', target: 'view-categories', id: null, defaultIcon: 'category', label: 'CATEGORÍAS' },
            { key: 'cart', target: 'view-profile', id: null, defaultIcon: 'shopping_cart', label: 'CARRITO' },
            { key: 'videos', target: 'view-videos', id: null, defaultIcon: 'play_circle', label: 'VIDEOS' },
            { key: 'musica-taller', target: 'view-musica-taller', id: null, defaultIcon: 'music_note', label: 'MÚSICA' },
            { key: 'nosotros', target: 'view-about', id: null, defaultIcon: 'info', label: 'NOSOTROS' }
        ];

        sectionsMapping.forEach(sec => {
            const config = window.appConfig[sec.key];
            // Si el admin configuró ocultar una sección existente, se oculta. Si es nueva (categories/videos), se muestra.
            if (config && config.visible === false) return;
            
            const iconToUse = (config && config.icon) ? config.icon : sec.defaultIcon;

            const a = document.createElement('a');
            a.href = '#';
            a.className = 'nav-item';
            a.setAttribute('data-target', sec.target);
            if (sec.id) a.id = sec.id;

            // Check if current active view corresponds to this target
            const activeView = Array.from(window.views).find(v => v.classList.contains('active'));
            if (activeView && activeView.id === sec.target) {
                a.classList.add('active');
            }

            if (sec.key === 'cart') {
                a.innerHTML = `
                    <div class="cart-icon-wrapper" style="position: relative; display: inline-flex;"><span class="material-symbols-outlined">${iconToUse}</span>
                        <span class="cart-fav-badge" id="fav-badge" style="display: none;">0</span>
                    </div>
                    <span class="nav-label">${sec.label}</span>
                `;
            } else {
                a.innerHTML = `
                    <span class="material-symbols-outlined">${iconToUse}</span>
                    <span class="nav-label">${sec.label}</span>
                `;
            }

            a.addEventListener('click', (e) => {
                e.preventDefault();
                window.navigationHistory = [];
                navigateToView(sec.target);
            });

            bottomNav.appendChild(a);
        });

        // Actualizar el estado inicial del badge de favoritos
        if (window.updateFavoritesBadge) window.updateFavoritesBadge();
    }



    function hideAllViews() {
        window.views.forEach(view => view.classList.remove('active'));
        const currentNavItems = document.querySelectorAll('.nav-item');
        currentNavItems.forEach(nav => nav.classList.remove('active'));
    }



    function navigateToView(viewId, context = null, isBack = false) {
        const currentActiveView = Array.from(window.views).find(v => v.classList.contains('active'));
        const currentActiveViewId = currentActiveView ? currentActiveView.id : null;

        // Unificar alias de catálogo -> Catálogo Unificado
        if (viewId === 'view-catalog' || viewId === 'catalog' || viewId === 'catalogo') {
            viewId = 'view-catalogo';
        }

        // Protección de seguridad RBAC para el Panel Admin
        if (viewId === 'view-admin') {
            if (window.AdminAuth && typeof window.AdminAuth.isAuthenticated === 'function') {
                if (!window.AdminAuth.isAuthenticated()) {
                    window.AdminAuth.showLoginModal(
                        (user) => {
                            navigateToView('view-admin', context, isBack);
                        },
                        () => {
                            const fallbackView = (currentActiveViewId && currentActiveViewId !== 'view-admin') ? currentActiveViewId : 'view-home';
                            navigateToView(fallbackView);
                        }
                    );
                    return;
                }
                // Revalidar roles en vivo contra Cloudflare KV al entrar al Panel Admin (expulsa si fueron revocados)
                if (typeof window.AdminAuth.syncUsersFromCloud === 'function') {
                    window.AdminAuth.syncUsersFromCloud(true).catch(() => {});
                }
            }
            if (typeof window.loadAdminPartialsOnDemand === 'function') {
                window.loadAdminPartialsOnDemand();
            }
        }

        // Interceptar navegación hacia atrás para recargar el producto o categoría correspondiente si ha cambiado
        if (isBack) {
            if (viewId === 'view-product-detail' && context && context.productId) {
                const currentProductId = document.getElementById('view-product-detail')?.dataset.productId;
                if (currentProductId !== context.productId) {
                    if (window.findProductById && window.showProductDetail) {
                        const foundData = window.findProductById(context.productId);
                        if (foundData) {
                            window.showProductDetail(foundData.product, foundData.catName, '', '', '', true);
                            return;
                        }
                    }
                    if (window.fetchProductDetailAsync && window.showProductDetail) {
                        window.fetchProductDetailAsync(context.productId).then(lazyProd => {
                            if (lazyProd) {
                                window.showProductDetail(lazyProd, lazyProd.primaryCatId || '', '', '', '', true);
                            }
                        }).catch(() => {});
                        return;
                    }
                }
            } else if (viewId === 'view-category-feed' && context && context.categoryId) {
                const currentCategoryId = document.getElementById('view-category-feed')?.dataset.categoryId;
                if (currentCategoryId !== context.categoryId) {
                    if (window.navigateToCategoryFeed) {
                        window.navigateToCategoryFeed(context.categoryId, true);
                        return;
                    }
                }
            }
        }

        // Detectar si estamos navegando al mismo tipo de vista pero con diferente contenido (producto o categoría)
        let isDifferentContent = false;
        if (currentActiveViewId === viewId) {
            if (viewId === 'view-product-detail') {
                const currentProductId = document.getElementById('view-product-detail')?.dataset.productId;
                const targetProductId = context?.productId;
                if (currentProductId && targetProductId && currentProductId !== targetProductId) {
                    isDifferentContent = true;
                }
            } else if (viewId === 'view-category-feed') {
                const currentCategoryId = document.getElementById('view-category-feed')?.dataset.categoryId;
                const targetCategoryId = context?.categoryId;
                if (currentCategoryId && targetCategoryId && currentCategoryId !== targetCategoryId) {
                    isDifferentContent = true;
                }
            } else if (viewId === 'view-catalogo') {
                const currentCat = document.getElementById('view-catalogo')?.dataset.categoryId || '';
                const targetCat = context?.categoryId || '';
                if (currentCat !== targetCat) {
                    isDifferentContent = true;
                }
            }
        }

        if (!isBack && currentActiveViewId && (currentActiveViewId !== viewId || isDifferentContent)) {
            // Guardar en el historial la vista previa con su contexto anterior
            let previousContext = null;
            if (currentActiveViewId === 'view-product-detail') {
                previousContext = {
                    title: document.getElementById('detail-title')?.textContent,
                    category: document.getElementById('detail-category')?.textContent,
                    productId: document.getElementById('view-product-detail')?.dataset.productId
                };
            } else if (currentActiveViewId === 'view-category-feed') {
                previousContext = {
                    name: window.dynamicTitle.textContent,
                    categoryId: document.getElementById('view-category-feed')?.dataset.categoryId
                };
            } else if (currentActiveViewId === 'view-catalogo') {
                previousContext = {
                    categoryId: document.getElementById('view-catalogo')?.dataset.categoryId || null
                };
            }
            window.navigationHistory.push({ viewId: currentActiveViewId, context: previousContext });
        } else if (isBack) {
            // Si es atrás, sacamos el último del historial
            window.navigationHistory.pop();
        }

        if (currentActiveViewId === 'view-admin' && viewId !== 'view-admin' && typeof window.resetMlWorkingCategories === 'function') {
            window.resetMlWorkingCategories();
        }

        hideAllViews();

        const targetView = document.getElementById(viewId);

        if (targetView) {
            targetView.classList.add('active');
            
            // Asignar datasets para identificar el contenido cargado actualmente
            if (viewId === 'view-product-detail' && context && context.productId) {
                targetView.dataset.productId = context.productId;
            }
            if (viewId === 'view-category-feed' && context && context.categoryId) {
                targetView.dataset.categoryId = context.categoryId;
            }
            if (viewId === 'view-catalogo') {
                targetView.dataset.categoryId = (context && context.categoryId) ? String(context.categoryId) : '';
            }
            
            // Actualizar título de la pestaña del navegador (document.title)
        const viewTitles = {
            'view-home': 'LA TARIMA - Decoración',
            'view-categories': 'Categorías | LA TARIMA - Decoración',
            'view-category-feed': (context && context.name) ? `${context.name} | LA TARIMA - Decoración` : 'Categorías | LA TARIMA - Decoración',
            'view-profile': 'Tu Carrito | LA TARIMA - Decoración',
            'view-user-profile': 'Mi Perfil | LA TARIMA - Decoración',
            'view-addresses': 'Mis Direcciones | LA TARIMA - Decoración',
            'view-my-orders': 'Mis Compras | LA TARIMA - Decoración',
            'view-vender': 'Vender | LA TARIMA - Decoración',
            'view-about': 'Sobre Nosotros | LA TARIMA - Decoración',
            'view-search': 'Buscar Productos | LA TARIMA - Decoración',
            'view-videos': 'Videos | LA TARIMA - Decoración',
            'view-musica-taller': 'Música del taller | LA TARIMA - Decoración',
            'view-notifications': 'Notificaciones | LA TARIMA - Decoración',
            'view-catalogo': 'Catálogo | LA TARIMA - Decoración',
            'view-offers': 'Ofertas & Combos | LA TARIMA - Decoración',
            'view-calculator': 'Calculadora | LA TARIMA - Decoración',
            'view-mayorista': 'Mayorista | LA TARIMA - Decoración',
            'view-stock': 'Control de Stock | LA TARIMA - Decoración',
            'view-musica': 'Música | LA TARIMA - Decoración',
            'view-pedidos': 'Pedidos | LA TARIMA - Decoración',
            'view-admin': 'Panel de Administración | LA TARIMA - Decoración',
            'view-product-detail': (context && context.title) ? `${context.title} | LA TARIMA - Decoración` : 'LA TARIMA - Decoración'
        };
        if (viewTitles[viewId]) {
            document.title = viewTitles[viewId];
        }

        // Ocultar cabecera y barra de navegación inferior si entramos al panel de administración
            const headerBar = document.querySelector('.main-header-bar');
            const bottomNav = document.querySelector('.bottom-nav');
            if (viewId === 'view-admin') {
                if (headerBar) headerBar.style.setProperty('display', 'none', 'important');
                if (bottomNav) bottomNav.style.setProperty('display', 'none', 'important');
            } else {
                if (headerBar) headerBar.style.display = 'flex';
                if (bottomNav) bottomNav.style.display = 'flex';
            }

            const appContainer = document.getElementById('app-container');
            const isFullscreenToolView = (viewId === 'view-admin' || viewId === 'view-calculator' || viewId === 'view-mayorista' || viewId === 'view-stock' || viewId === 'view-musica' || viewId === 'view-ayudin' || viewId === 'view-pedidos' || viewId === 'view-pedidos-admin' || viewId === 'view-editor');
            if (appContainer) {
                appContainer.scrollTop = 0;
                // Desactivar scroll y padding inferior del parent si estamos en el iframe o admin
                if (isFullscreenToolView) {
                    appContainer.style.setProperty('overflow-y', viewId === 'view-admin' ? 'auto' : 'hidden', 'important');
                    appContainer.style.setProperty('padding-bottom', '0px', 'important');
                } else {
                    appContainer.style.setProperty('overflow-y', 'auto', 'important');
                    const isDesktop = window.innerWidth >= 900;
                    const hasDesktopGlobalFooter = isDesktop && Boolean(document.getElementById('global-site-footer') && (!window.footerConfig || window.footerConfig.enabled !== false));
                    const bottomPad = hasDesktopGlobalFooter ? '0px' : (isDesktop ? '2rem' : '95px');
                    appContainer.style.setProperty('padding-bottom', bottomPad, 'important');
                }
            }
            
            // Renderizar links de redes sociales y Pie de Página global en la vista activa
            if (window.TallerMusic && typeof window.TallerMusic.onLeaveView === 'function' && viewId !== 'view-musica-taller') {
                window.TallerMusic.onLeaveView();
            }
            if (window.renderGlobalSocialLinks) {
                window.renderGlobalSocialLinks();
            }
            if (window.updateGlobalFooterVisibility) {
                window.updateGlobalFooterVisibility(viewId);
            }
            
            // Renderizado dinámico condicional al navegar
            const lazyIframe = targetView.querySelector('iframe[data-src]');
            let iframeJustInitialized = false;
            if (lazyIframe && (!lazyIframe.getAttribute('src') || lazyIframe.getAttribute('src') === 'about:blank')) {
                if (viewId !== 'view-pedidos') {
                    lazyIframe.src = lazyIframe.getAttribute('data-src');
                    iframeJustInitialized = true;
                }
            }

            if (viewId === 'view-offers') {
                if (window.ensurePostalLookupLoaded) window.ensurePostalLookupLoaded();
                if (window.ensureCortesModulesLoaded) {
                    window.ensureCortesModulesLoaded().then(() => {
                        if (window.renderOffersFrontend) window.renderOffersFrontend();
                    });
                } else if (window.renderOffersFrontend) {
                    window.renderOffersFrontend();
                }
            } else if (viewId === 'view-home') {
                if (window.renderHome) window.renderHome();
            } else if (viewId === 'view-categories') {
                if (window.renderCategoriesMenu) window.renderCategoriesMenu();
            } else if (viewId === 'view-videos') {
                if (window.ensureVideosModuleLoaded) {
                    window.ensureVideosModuleLoaded().then(() => {
                        if (window.renderVideosView) window.renderVideosView();
                    });
                } else if (window.renderVideosView) {
                    window.renderVideosView();
                }
            } else if (viewId === 'view-musica-taller') {
                if (typeof window.ensureTallerMusicLoaded === 'function') {
                    window.ensureTallerMusicLoaded().then(() => {
                        if (window.TallerMusic && typeof window.TallerMusic.onEnterView === 'function') {
                            window.TallerMusic.onEnterView();
                        }
                    });
                } else if (window.TallerMusic && typeof window.TallerMusic.onEnterView === 'function') {
                    window.TallerMusic.onEnterView();
                }
            } else if (viewId === 'view-catalogo') {
                const targetCat = (context && context.categoryId) ? String(context.categoryId) : 'all';
                const searchEl = document.getElementById('search-input');
                const btnClearEl = document.getElementById('btn-clear-search');

                // Si se navega explícitamente a una categoría específica, limpiamos el buscador para no bloquear la categoría
                if (context && context.categoryId && context.categoryId !== 'all') {
                    if (searchEl) searchEl.value = '';
                    if (btnClearEl) btnClearEl.style.display = 'none';
                }

                const currentQuery = (searchEl && searchEl.value) ? searchEl.value.trim() : '';
                const syncCatalog = () => {
                    if (window.CatalogNative && typeof window.CatalogNative.refresh === 'function') {
                        window.CatalogNative.refresh({
                            categoryId: targetCat,
                            query: currentQuery,
                            skipUrlUpdate: true
                        });
                    }
                };
                if (typeof window.ensureCatalogModuleLoaded === 'function') {
                    window.ensureCatalogModuleLoaded().then(syncCatalog);
                } else {
                    syncCatalog();
                }
            } else if (viewId === 'view-mayorista') {
                const iframe = document.querySelector('#view-mayorista iframe');
                if (iframe && iframe.contentWindow && !iframeJustInitialized) {
                    iframe.contentWindow.location.reload();
                }
            } else if (viewId === 'view-musica') {
                const iframe = document.querySelector('#view-musica iframe');
                if (iframe && iframe.contentWindow && !iframeJustInitialized) {
                    if (typeof iframe.contentWindow.refreshTrackList === 'function') {
                        iframe.contentWindow.refreshTrackList();
                    } else {
                        iframe.contentWindow.location.reload();
                    }
                }
            } else if (viewId === 'view-ayudin') {
                const iframe = document.querySelector('#view-ayudin iframe');
                if (iframe && iframe.contentWindow && !iframeJustInitialized) {
                    iframe.contentWindow.location.reload();
                }
            } else if (viewId === 'view-pedidos') {
                const urlParams = new URLSearchParams(window.location.search);
                const orderId = (context && context.orderId) || urlParams.get('id');
                const iframe = document.querySelector('#view-pedidos iframe');
                if (iframe) {
                    iframe.src = orderId ? `pedidos/index.html?id=${encodeURIComponent(orderId)}` : `pedidos/index.html`;
                }
            } else if (viewId === 'view-pedidos-admin') {
                const iframe = document.querySelector('#view-pedidos-admin iframe');
                if (iframe) {
                    iframe.src = `pedidos/admin.html`;
                }
            } else if (viewId === 'view-editor') {
                const iframe = document.querySelector('#view-editor iframe');
                if (iframe && iframe.contentWindow && !iframeJustInitialized) {
                    iframe.contentWindow.location.reload();
                }
            } else if (viewId === 'view-about') {
                if (window.loadAboutPartialOnDemand) {
                    window.loadAboutPartialOnDemand().then(() => {
                        if (typeof renderNosotrosBlocksCliente === 'function') renderNosotrosBlocksCliente();
                    });
                } else if (typeof renderNosotrosBlocksCliente === 'function') {
                    renderNosotrosBlocksCliente();
                }
            } else if (viewId === 'view-notifications') {
                if (window.NotificationsCenter) {
                    window.NotificationsCenter.renderFullView();
                    window.NotificationsCenter.scanAll();
                }
            } else if (viewId === 'view-search') {
                if (window.runSearch) window.runSearch();
            } else if (viewId === 'view-my-orders') {
                const ordId = (context && context.orderId) || new URLSearchParams(window.location.search).get('id') || '';
                const orderOpts = ordId ? { orderId: ordId } : {};
                if (window.MyOrders && typeof window.MyOrders.render === 'function') {
                    window.MyOrders.render(orderOpts);
                } else if (typeof window.ensureMyOrdersLoaded === 'function') {
                    window.ensureMyOrdersLoaded().then(() => {
                        if (window.MyOrders && typeof window.MyOrders.render === 'function') {
                            window.MyOrders.render(orderOpts);
                        }
                    });
                }
            } else if (viewId === 'view-user-profile') {
                if (window.renderUserProfileView && !window.renderUserProfileView._isStub) {
                    window.renderUserProfileView();
                } else if (typeof window.ensureUserProfileModalLoaded === 'function') {
                    window.ensureUserProfileModalLoaded().then(() => {
                        if (typeof window.renderUserProfileView === 'function') window.renderUserProfileView();
                    });
                }
            } else if (viewId === 'view-addresses') {
                if (window.ensurePostalLookupLoaded) window.ensurePostalLookupLoaded();
                if (window.renderUserAddressesView && !window.renderUserAddressesView._isStub) {
                    window.renderUserAddressesView();
                } else if (typeof window.ensureUserProfileModalLoaded === 'function') {
                    window.ensureUserProfileModalLoaded().then(() => {
                        if (typeof window.renderUserAddressesView === 'function') window.renderUserAddressesView();
                    });
                }
            } else if (viewId === 'view-profile') {
                if (window.ensurePostalLookupLoaded) window.ensurePostalLookupLoaded();
                if (typeof window.renderPerfilCarritoView === 'function') {
                    window.renderPerfilCarritoView();
                } else if (window.CarritoModule && window.CarritoModule.render) {
                    window.CarritoModule.render();
                }
            } else if (viewId === 'view-admin') {
                const urlParams = new URLSearchParams(window.location.search);
                const tabFromUrl = (context && context.tab) || urlParams.get('tab') || window.location.hash.replace('#', '');
                const validTabs = ['orders', 'quotes', 'catalog', 'bulk-edit', 'offers', 'ml-importer', 'id-registry', 'tnube', 'cortes', 'cajones', 'pages', 'notifications', 'settings', 'payments', 'shipping', 'users', 'dashboard', 'maintenance'];
                if (tabFromUrl && validTabs.includes(tabFromUrl)) {
                    window.currentAdminTab = tabFromUrl;
                } else if (!window.currentAdminTab) {
                    window.currentAdminTab = 'orders';
                }
                if (window.loadAdminPartialsOnDemand) {
                    window.loadAdminPartialsOnDemand(window.currentAdminTab).then(() => {
                        if (window.renderAdminUX) window.renderAdminUX();
                        if (window.AdminAuth && typeof window.AdminAuth.renderHeaderUserBadge === 'function') {
                            window.AdminAuth.renderHeaderUserBadge();
                        }
                    });
                } else if (window.renderAdminUX) {
                    window.renderAdminUX();
                    if (window.AdminAuth && typeof window.AdminAuth.renderHeaderUserBadge === 'function') {
                        window.AdminAuth.renderHeaderUserBadge();
                    }
                }
            }
        }

        // Limpiar el input del buscador automáticamente al salir de la vista de catálogo
        if (viewId !== 'view-catalogo' && viewId !== 'view-mayorista') {
            const globalSearchInput = document.getElementById('search-input');
            const globalBtnClear = document.getElementById('btn-clear-search');
            if (globalSearchInput && globalSearchInput.value) {
                globalSearchInput.value = '';
                globalSearchInput.blur();
            }
            if (globalBtnClear) {
                globalBtnClear.style.display = 'none';
            }
            if (window.CatalogNative && typeof window.CatalogNative.filter === 'function') {
                window.CatalogNative.filter('');
            }
        }

        // Activar el item del nav correspondiente si aplica
        const matchingNavItem = document.querySelector(`.nav-item[data-target="${viewId}"]`);
        if (matchingNavItem) {
            matchingNavItem.classList.add('active');
        }
        if (window.DesktopHeader && typeof window.DesktopHeader.syncActive === 'function') { window.DesktopHeader.syncActive(viewId); }

        updateHeader(viewId, context);

        // Actualizar URL en el historial (si no es navegación hacia atrás o disparada por popstate/detalles)
        const isProductOrCategoryView = viewId === 'view-product-detail' || viewId === 'view-offer-detail';
        
        const activeCatForUrl = (viewId === 'view-category-feed')
            ? (context?.categoryId || document.getElementById('view-category-feed')?.dataset.categoryId)
            : (viewId === 'view-catalogo' && context && context.categoryId && context.categoryId !== 'all' ? context.categoryId : null);

        if (activeCatForUrl) {
            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.get('cat') !== activeCatForUrl) {
                const cleanUrl = window.location.pathname.replace(/\/index\.html$/, '/') + `?cat=${encodeURIComponent(activeCatForUrl)}`;
                const statePayload = { viewId, categoryId: activeCatForUrl };
                if (isBack) {
                    window.history.replaceState(statePayload, document.title, cleanUrl);
                } else {
                    window.history.pushState(statePayload, document.title, cleanUrl);
                }
            }
        } else if (!isProductOrCategoryView) {
            const prettyNames = {
                'view-about': 'nosotros',
                'view-search': 'buscar',
                'view-notifications': 'avisos',
                'view-profile': 'carrito',
                'view-user-profile': 'perfil',
                'view-addresses': 'mis-direcciones',
                'view-my-orders': 'mis-compras',
                'view-vender': 'vender',
                'view-admin': 'admin',
                'view-catalogo': 'catalogo',
                'view-offers': 'ofertas',
                'view-categories': 'categorias',
                'view-videos': 'videos',
                'view-musica-taller': 'musica-taller',
                'view-cart': 'carrito',
                'view-calculator': 'calcular',
                'view-mayorista': 'mayorista',
                'view-stock': 'stock',
                'view-musica': 'musica',
                'view-ayudin': 'ayudin',
                'view-pedidos': 'pedidos',
                'view-pedidos-admin': 'pedidos-admin',
                'view-editor': 'editor',
                'view-offer-detail': 'oferta'
            };
            
            let basePath = window.location.pathname.replace(/\/index\.html$/, '/');
            basePath = basePath.replace(/\/(stock|mayorista|catalogo|musica|musica-taller|admin|ofertas)\/?$/, '/');
            
            let query = '';
            if (prettyNames[viewId]) {
                query = '?view=' + prettyNames[viewId];
                if ((viewId === 'view-pedidos' || viewId === 'view-my-orders') && context && context.orderId) {
                    query += '&id=' + encodeURIComponent(context.orderId);
                } else if (viewId === 'view-admin') {
                    const currentTab = (context && context.tab) || window.currentAdminTab || new URLSearchParams(window.location.search).get('tab') || 'dashboard';
                    query += '&tab=' + encodeURIComponent(currentTab);
                }
            } else if (viewId === 'view-home') {
                query = '';
            }
            
            const cleanUrl = basePath + query;
            if (!isBack) {
                window.history.pushState({ viewId }, document.title, cleanUrl);
            } else {
                window.history.replaceState({ viewId }, document.title, cleanUrl);
            }
        }

        // Tracking virtual de Google Analytics para la SPA
        if (typeof gtag === 'function') {
            gtag('event', 'page_view', {
                page_title: (context && context.title) ? context.title : (document.title + ' - ' + viewId.replace('view-', '').toUpperCase()),
                page_location: window.location.href.split('?')[0] + '#' + viewId,
                page_path: '/' + viewId
            });
        }
    }



    
window.renderBottomNav = safeRender(renderBottomNav, 'renderBottomNav');


window.updateHeader = safeRender(updateHeader, 'updateHeader');


window.navigateToView = safeRender(navigateToView, 'navigateToView');


window.hideAllViews = hideAllViews;

document.addEventListener('click', (e) => {
    const btnClose = e.target.closest('#btn-close-admin, #btn-close-admin-header');
    if (btnClose) {
        e.preventDefault();
        window.navigationHistory = [];
        if (window.navigateToView) window.navigateToView('view-home');
        if (window.renderHome) window.renderHome();
    }
});

    // Reenvío de gestos de scroll/touch al iframe activo cuando se arrastra por fuera
    let lastTouchY = 0;
    window.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches.length > 0) {
            lastTouchY = e.touches[0].clientY;
        }
    }, { passive: true });

    const getTargetVisibleIframe = (e) => {
        const activeView = document.querySelector('.view.active');
        if (!activeView) return null;

        const iframe = e.target.closest('iframe') || (e.target.closest('.app-iframe-container')?.querySelector('iframe'));
        if (!iframe || !iframe.contentWindow) return null;

        if (iframe.offsetWidth === 0 || iframe.offsetHeight === 0) return null;
        const style = window.getComputedStyle(iframe);
        if (style.display === 'none' || style.visibility === 'hidden') return null;

        const parentSection = iframe.closest('.admin-section-view');
        if (parentSection && window.getComputedStyle(parentSection).display === 'none') return null;

        return iframe;
    };

    const forwardScrollToIframe = (deltaY, iframe) => {
        if (!iframe || !iframe.contentWindow) return;
        try {
            iframe.contentWindow.scrollBy({ top: deltaY, behavior: 'auto' });
            const doc = iframe.contentDocument;
            if (doc) {
                const innerApp = doc.getElementById('app-container');
                if (innerApp) innerApp.scrollTop += deltaY;
                if (doc.documentElement) doc.documentElement.scrollTop += deltaY;
                if (doc.body) doc.body.scrollTop += deltaY;
            }
        } catch (err) {}
    };

    window.addEventListener('wheel', (e) => {
        const iframe = getTargetVisibleIframe(e);
        if (iframe) {
            forwardScrollToIframe(e.deltaY, iframe);
        }
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
        const iframe = getTargetVisibleIframe(e);
        if (iframe && e.touches && e.touches.length > 0) {
            const currentY = e.touches[0].clientY;
            const deltaY = lastTouchY - currentY;
            lastTouchY = currentY;
            if (Math.abs(deltaY) > 0) {
                forwardScrollToIframe(deltaY, iframe);
            }
        }
    }, { passive: true });