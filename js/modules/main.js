
// js/main.js
// --- ORCHESTRATOR ---

document.addEventListener('DOMContentLoaded', () => {
    // 1. Event-driven Splash Screen logic
    const hideSplashScreen = () => {
        const splash = document.getElementById('splash-screen');
        if (splash && splash.style.display !== 'none' && splash.style.opacity !== '0') {
            splash.style.transition = 'opacity 0.3s ease, visibility 0.3s';
            splash.style.opacity = '0';
            splash.style.visibility = 'hidden';
            setTimeout(() => {
                splash.style.display = 'none';
            }, 300);
        }
    };

    // Safety fallback to hide splash screen if anything stalls
    setTimeout(hideSplashScreen, 1500);

    // 2. Global DOM Cache
    window.navItems = document.querySelectorAll('.nav-item');
    window.views = document.querySelectorAll('.view');
    window.btnBack = document.getElementById('btn-back');
    window.dynamicTitle = document.getElementById('dynamic-main-title');
    window.dynamicSubtitle = document.getElementById('dynamic-subtitle');
    window.btnShareHeader = document.getElementById('btn-share-header');

    // Inicializar renders únicamente de la vista de Inicio para carga ultrarrápida
    if (window.renderBottomNav) window.renderBottomNav();
    
    const initAllDragToScroll = () => {
        if (typeof window.enableDragToScroll === 'function') {
            document.querySelectorAll('.carousel-categories').forEach(el => window.enableDragToScroll(el));
        }
    };

    // Renderizado inmediato de la Home e inicio instantáneo
    if (window.renderHome) window.renderHome();
    initAllDragToScroll();
    hideSplashScreen();

    // Cargar estadísticas de vistas y sincronizaciones secundarias en segundo plano (sin bloquear)
    if (window.loadProductViews) {
        window.loadProductViews().catch(() => {});
    }

    // Módulo Avisos Autónomo
    try {
        if (window.initAvisos) window.initAvisos();
    } catch (e) {
        console.error("Error inicializando AvisosModule:", e);
    }

    // --- Sistema de Notificaciones Reales ---
    if (window.NotificationsCenter && typeof window.NotificationsCenter.scanAll === 'function') {
        setTimeout(() => { window.NotificationsCenter.scanAll(); }, 400);
    }
    // -------------------------------------------------

    const listInit = document.getElementById('admin-section-components-list');
    if (listInit && window.renderAdminViewBuilderList) {
        window.renderAdminViewBuilderList();
    }

    if (window.initAdminShortcut) window.initAdminShortcut();

    // Eventos Globales (Back)
    if (window.btnBack) {
        window.btnBack.addEventListener('click', () => {
            if (window.navigationHistory && window.navigationHistory.length > 0) {
                const prev = window.navigationHistory[window.navigationHistory.length - 1];
                if (window.navigateToView) window.navigateToView(prev.viewId, prev.context, true);
            }
        });
    }

    // Eventos Globales (Share Category)
    if (window.btnShareHeader) {
        window.btnShareHeader.addEventListener('click', (e) => {
            e.stopPropagation();
            const categoryId = window.btnShareHeader.getAttribute('data-category-id');
            const categoryName = window.btnShareHeader.getAttribute('data-category-name') || 'Categoría';
            if (!categoryId) return;

            const shareUrl = `${window.location.origin}${window.location.pathname.replace(/\/index\.html$/, '/')}?cat=${categoryId}`;
            const shareText = `Mirá la categoría *${categoryName}* en La Tarima 😊`;

            const copyTextToClipboard = (textToCopy) => {
                const showToast = () => {
                    const toast = document.getElementById('admin-toast');
                    if (toast) {
                        toast.textContent = "🔗 ¡Enlace de categoría copiado!";
                        toast.classList.add('show');
                        setTimeout(() => toast.classList.remove('show'), 2000);
                    } else {
                        alert("¡Enlace copiado al portapapeles!");
                    }
                };

                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(textToCopy)
                        .then(showToast)
                        .catch(err => {
                            console.warn('Navigator clipboard failed, trying fallback:', err);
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
                            showToast();
                        } else {
                            alert("No se pudo copiar el enlace automáticamente. Por favor copialo manualmente.");
                        }
                    } catch (err) {
                        console.error('Fallback copy failed:', err);
                        alert("No se pudo copiar el enlace.");
                    }
                }
            };

            if (navigator.share) {
                navigator.share({
                    title: categoryName,
                    text: shareText,
                    url: shareUrl
                }).catch(err => {
                    console.log('Error sharing:', err);
                    copyTextToClipboard(`${shareText}\n${shareUrl}`);
                });
            } else {
                copyTextToClipboard(`${shareText}\n${shareUrl}`);
            }
        });
    }

    // (Los clics en .bottom-nav .nav-item se manejan en ui-navigation.js para evitar navegación duplicada)

    // 3. Deep Linking Router para Productos Compartidos (?prod=id-producto) y Vistas (?view=id-vista)
    function getVariantsFromUrl(product, urlParams) {
        let preselectedAcabado = '';
        let preselectedMedida = '';
        let preselectedOpcion = '';
        
        const urlKeys = Array.from(urlParams.keys())
            .filter(k => k !== 'prod' && k !== 'product' && k !== 'p' && k !== 'view' && k !== 'cat' && k !== 'category');
        
        urlKeys.forEach(key => {
            const cleanKey = key.trim().toLowerCase();
            if (!cleanKey) return;
            
            let grupos = (product.acabados_groups || []).filter(g => !g.hidden);
            if (grupos.length === 0) {
                const singleAcabado = (product.acabado || 'Único').trim().toLowerCase();
                if (cleanKey === singleAcabado) {
                    preselectedAcabado = product.acabado || 'Único';
                }
            } else {
                const matchedGrupo = grupos.find(g => (g.acabado_name || '').trim().toLowerCase() === cleanKey);
                if (matchedGrupo) {
                    preselectedAcabado = matchedGrupo.acabado_name;
                }
            }
            
            if (grupos.length > 0) {
                for (const g of grupos) {
                    if (g.medidas_variants) {
                        const matchedMed = g.medidas_variants.find(m => (m.medida || '').trim().toLowerCase() === cleanKey);
                        if (matchedMed) {
                            preselectedMedida = matchedMed.medida;
                            break;
                        }
                    }
                }
            } else if (product.medidas_variants) {
                const matchedMed = product.medidas_variants.find(m => (m.medida || '').trim().toLowerCase() === cleanKey);
                if (matchedMed) {
                    preselectedMedida = matchedMed.medida;
                }
            }

            // Si es un producto de cortes a medida y el parámetro no era el acabado ni una variante exacta,
            // asignarlo a preselectedMedida para que el selector de material reconozca la madera/placa de la URL
            if (!preselectedMedida && (product.isCustomCutting || product.id === '69' || (product.primaryCatId === 'cortes-madera'))) {
                if (cleanKey !== (preselectedAcabado || '').toLowerCase()) {
                    preselectedMedida = key;
                }
            }
            
            const opt = product.optional_variant;
            if (opt && opt.options) {
                const matchedOpt = opt.options.find(o => (o || '').trim().toLowerCase() === cleanKey);
                if (matchedOpt) {
                    preselectedOpcion = matchedOpt;
                }
            }
        });
        
        return { preselectedAcabado, preselectedMedida, preselectedOpcion };
    }

    try {
        const hashSearch = window.location.hash.includes('?') ? window.location.hash.substring(window.location.hash.indexOf('?')) : '';
        const urlParams = new URLSearchParams(window.location.search + (hashSearch ? '&' + hashSearch.substring(1) : ''));
        
        // 1. Detectar parámetro de URL ultra corta (?s=CODE o ruta directa /1.A)
        let shortCode = urlParams.get('s');
        if (shortCode && (shortCode.toLowerCase() === 'calcular' || shortCode.toLowerCase() === 'calculador')) {
            setTimeout(() => {
                if (window.navigateToView) {
                    console.log(`[Router] Acceso directo a calculadora vía s=${shortCode}`);
                    window.navigateToView('view-calculator');
                }
            }, 150);
            shortCode = null;
        } else if (!shortCode) {
            const segments = window.location.pathname.split('/').filter(Boolean);
            const lastSegment = segments.length > 0 ? segments[segments.length - 1].replace('.html', '').trim() : '';
            if (/^([0-9a-z]{1,4}(\.[0-9a-z]{1,4})+|[0-9a-z]{2,12})$/i.test(lastSegment)) {
                shortCode = lastSegment;
            }
        }

        if (shortCode && window.TarimaShortener) {
            // A. Verificar si es un código corto de oferta (ej: O.1, O.2, O.A)
            if (/^O\.[0-9A-Z]+$/i.test(shortCode) && window.TarimaShortener.decodeOfferShortCode) {
                setTimeout(() => {
                    const foundOffer = window.TarimaShortener.decodeOfferShortCode(shortCode);
                    if (foundOffer && window.openOfferDetailView) {
                        console.log(`[Router] Oferta corta detectada (code=${shortCode}): ${foundOffer.id}`);
                        window.openOfferDetailView(foundOffer);
                    }
                }, 150);
            } else if (window.TarimaShortener.decodeShortCode) {
                // B. Código corto de producto (ej: 1.A.2)
                const decoded = window.TarimaShortener.decodeShortCode(shortCode);
                if (decoded && decoded.productId) {
                    setTimeout(() => {
                        if (window.findProductById && window.showProductDetail) {
                            const foundData = window.findProductById(decoded.productId);
                            if (foundData && foundData.product.visible !== false) {
                                console.log(`[Router] Producto corto detectado (code=${shortCode}): ${decoded.productId}`);
                                window.showProductDetail(
                                    foundData.product,
                                    foundData.catName,
                                    decoded.preselectedAcabado,
                                    decoded.preselectedMedida,
                                    decoded.preselectedOpcion
                                );
                            }
                        }
                    }, 150);
                }
            }
        } else {
            // 2. Fallback a parámetros estándar (?prod=, ?p=, ?product=)
            const prodId = urlParams.get('prod') || urlParams.get('product') || urlParams.get('p');
            if (prodId) {
                setTimeout(async () => {
                    let foundData = window.findProductById ? window.findProductById(prodId) : null;
                    if (!foundData && window.fetchProductDetailAsync) {
                        const lazyProd = await window.fetchProductDetailAsync(prodId);
                        if (lazyProd) foundData = { product: lazyProd, catName: lazyProd.primaryCatId || '' };
                    }
                    if (foundData && window.showProductDetail) {
                        if (foundData.product.visible !== false) {
                            console.log(`[Router] Producto compartido detectado: ${prodId}. Abriendo modal.`);
                            const { preselectedAcabado, preselectedMedida, preselectedOpcion } = getVariantsFromUrl(foundData.product, urlParams);
                            window.showProductDetail(foundData.product, foundData.catName, preselectedAcabado, preselectedMedida, preselectedOpcion);
                        }
                    }
                }, 150);
            }
            const offerIdParam = urlParams.get('oferta') || urlParams.get('offer') || urlParams.get('combo') || urlParams.get('o');
            if (offerIdParam) {
                setTimeout(() => {
                    let foundOffer = (window.sessionOffers || []).find(o => o.id === offerIdParam);
                    if (!foundOffer && window.TarimaShortener && window.TarimaShortener.decodeOfferShortCode) {
                        foundOffer = window.TarimaShortener.decodeOfferShortCode(offerIdParam);
                    }
                    if (foundOffer && window.openOfferDetailView) {
                        console.log(`[Router] Oferta/combo compartido detectado: ${offerIdParam}`);
                        window.openOfferDetailView(foundOffer);
                    }
                }, 200);
            }
        }

        let viewParam = urlParams.get('view') || urlParams.get('sec');
        if (!viewParam) {
            const cleanPath = decodeURIComponent(window.location.pathname || '').toLowerCase().replace(/\/index\.html$/, '').split('/').filter(Boolean).pop();
            if (cleanPath && Array.isArray(window.routesConfig)) {
                const matchedRoute = window.routesConfig.find(r => r && Array.isArray(r.aliases) && r.aliases.some(a => String(a || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '') === cleanPath));
                if (matchedRoute) {
                    if (matchedRoute.targetType === 'url' && matchedRoute.target) {
                        window.location.replace(matchedRoute.target);
                        return;
                    }
                    if (matchedRoute.targetType === 'file' && matchedRoute.target) {
                        window.location.replace('/' + String(matchedRoute.target).replace(/^\/+/, ''));
                        return;
                    }
                    viewParam = matchedRoute.target || cleanPath;
                }
            }
            if (!viewParam && cleanPath && ['stock', 'mayorista', 'catalogo', 'musica', 'musica-taller', 'alquileres', 'admin', 'ofertas', 'oferta'].includes(cleanPath)) {
                viewParam = cleanPath;
            }
        }
        if (viewParam) {
            // También permitir resolver cualquier atajo personalizado vía ?view=atajo
            if (Array.isArray(window.routesConfig)) {
                const normView = String(viewParam).trim().toLowerCase().replace(/^\/+|\/+$/g, '');
                const matchedByAlias = window.routesConfig.find(r => r && Array.isArray(r.aliases) && r.aliases.some(a => String(a || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '') === normView));
                if (matchedByAlias && matchedByAlias.targetType === 'view' && matchedByAlias.target) {
                    viewParam = matchedByAlias.target;
                }
            }
            const viewIdMap = {
                'nosotros': 'view-about',
                'buscar': 'view-search',
                'avisos': 'view-notifications',
                'perfil': 'view-user-profile',
                'mi-perfil': 'view-user-profile',
                'mis-direcciones': 'view-addresses',
                'direcciones': 'view-addresses',
                'mis-compras': 'view-my-orders',
                'vender': 'view-vender',
                'carrito': 'view-profile',
                'cart': 'view-profile',
                'admin': 'view-admin',
                'catalogo': 'view-catalogo',
                'calcular': 'view-calculator',
                'mayorista': 'view-mayorista',
                'stock': 'view-stock',
                'musica': 'view-musica',
                'musica-taller': 'view-musica-taller',
                'ayudin': 'view-ayudin',
                'help': 'view-ayudin',
                'herramientas': 'view-ayudin',
                'pedidos': 'view-pedidos',
                'pedidos-admin': 'view-pedidos-admin',
                'admin-pedidos': 'view-pedidos-admin',
                'editor': 'view-editor',
                'edit': 'view-editor',
                'videos': 'view-videos',
                'video': 'view-videos',
                'ofertas': 'view-offers',
                'oferta': 'view-offer-detail'
            };
            const targetViewId = viewIdMap[viewParam] || viewParam;
            const orderIdParam = urlParams.get('id') || urlParams.get('order');

            setTimeout(() => {
                if (window.navigateToView) {
                    console.log(`[Router] Navegación solicitada por URL a: ${targetViewId}`);
                    window.navigateToView(targetViewId, { orderId: orderIdParam });
                }
            }, 150);
        } else {
            const orderIdParam = urlParams.get('id') || urlParams.get('order');
            if (orderIdParam) {
                setTimeout(() => {
                    if (window.navigateToView) {
                        window.navigateToView('view-pedidos', { orderId: orderIdParam });
                    }
                }, 150);
            }
        }

        // Soporte para rutas limpias SPA: /alquileres, /alquiles, /rentas o directas de pedido /500102800
        const pathSegments = window.location.pathname.split('/').filter(Boolean);
        if (pathSegments.length > 0) {
            const lastPathSegment = pathSegments[pathSegments.length - 1].replace('.html', '').trim();
            const pathDigits = lastPathSegment.replace(/[^0-9]/g, '');
            if (pathDigits.length >= 6 && /^\d+$/.test(pathDigits)) {
                setTimeout(() => {
                    if (window.navigateToView) {
                        console.log(`[Router] Ruta directa de orden detectada: ${pathDigits}.`);
                        window.navigateToView('view-pedidos', { orderId: pathDigits });
                    }
                }, 150);
            }
        }

        const cleanPath = window.location.pathname.toLowerCase().replace(/\/$/, '');
        if (cleanPath.endsWith('/edit') || cleanPath.endsWith('/editor') || cleanPath.endsWith('/web/edit') || cleanPath.endsWith('/web/editor')) {
            window.location.replace('apps/editor-fotos.html');
            return;
        }

        if (cleanPath.endsWith('/calcular') || cleanPath.endsWith('/calculador') || cleanPath.endsWith('/web/calcular')) {
            setTimeout(() => {
                if (window.navigateToView) {
                    console.log(`[Router] Ruta limpia detectada: ${cleanPath}. Redirigiendo a Calculador.`);
                    window.navigateToView('view-calculator');
                }
            }, 150);
        }

        const catId = urlParams.get('cat') || urlParams.get('category');
        if (catId) {
            setTimeout(() => {
                if (window.navigateToCategoryFeed) {
                    console.log(`[Router] Categoría compartida detectada: ${catId}. Abriendo feed.`);
                    window.navigateToCategoryFeed(catId);
                }
            }, 150);
        }

        const cartParam = urlParams.get('cart');
        if (cartParam) {
            setTimeout(() => {
                if (window.importCartFromString) {
                    console.log(`[Router] Importación de carrito detectada.`);
                    window.importCartFromString(cartParam);
                }
            }, 200);
        }
    } catch (e) {
        console.error("[Router] Error en deep-linking:", e);
    }

    // 4. Popstate event listener for native back/forward navigation support
    window.addEventListener('popstate', (e) => {
        // Interceptar Cart Drawer si está abierto en mobile
        if (window.CartDrawer && typeof window.CartDrawer.isOpen === 'function' && window.CartDrawer.isOpen()) {
            window.CartDrawer.close(true);
            return;
        }

        // Interceptar Drawer de Perfil
        if (window.UserProfileDrawer && typeof window.UserProfileDrawer.isOpen === 'function' && window.UserProfileDrawer.isOpen()) {
            window.UserProfileDrawer.close();
            return;
        }

        // Interceptar modales abiertos antes de cambiar de vista en navegación móvil
        const openLightbox = document.getElementById('product-lightbox-modal');
        if (openLightbox && openLightbox.style.display !== 'none') {
            openLightbox.style.display = 'none';
            if (typeof window.unlockBodyScroll === 'function') window.unlockBodyScroll(true);
            return;
        }

        const openCheckoutModal = document.getElementById('offer-payment-modal-overlay');
        if (openCheckoutModal) {
            const btnPrev = document.getElementById('btn-checkout-prev');
            const stepTitle = document.getElementById('checkout-step-title')?.textContent || '';
            if ((stepTitle.includes('2.') || stepTitle.includes('3.')) && btnPrev && btnPrev.style.display !== 'none') {
                btnPrev.click();
                return;
            }
            openCheckoutModal.remove();
            if (typeof window.unlockBodyScroll === 'function') window.unlockBodyScroll(true);
            return;
        }

        const openDeliveryModal = document.getElementById('delivery-modal-overlay');
        if (openDeliveryModal) {
            openDeliveryModal.remove();
            if (typeof window.unlockBodyScroll === 'function') window.unlockBodyScroll(true);
            return;
        }

        const openInfoModal = document.querySelector('.delivery-info-overlay');
        if (openInfoModal) {
            openInfoModal.remove();
            if (typeof window.unlockBodyScroll === 'function') window.unlockBodyScroll(true);
            return;
        }
        const urlParams = new URLSearchParams(window.location.search);
        
        let shortCode = urlParams.get('s');
        if (shortCode && (shortCode.toLowerCase() === 'calcular' || shortCode.toLowerCase() === 'calculador')) {
            if (window.navigateToView) {
                return window.navigateToView('view-calculator');
            }
        } else if (!shortCode) {
            const segments = window.location.pathname.split('/').filter(Boolean);
            const lastSegment = segments.length > 0 ? segments[segments.length - 1].replace('.html', '').trim() : '';
            if (/^([0-9a-z]{1,4}(\.[0-9a-z]{1,4})+|[0-9a-z]{2,12})$/i.test(lastSegment) || /^O\.[0-9A-Z]+$/i.test(lastSegment)) {
                shortCode = lastSegment;
            }
        }

        if (shortCode && window.TarimaShortener) {
            if (/^O\.[0-9A-Z]+$/i.test(shortCode) && window.TarimaShortener.decodeOfferShortCode) {
                const foundOffer = window.TarimaShortener.decodeOfferShortCode(shortCode);
                if (foundOffer && window.openOfferDetailView) {
                    return window.openOfferDetailView(foundOffer);
                }
            } else if (window.TarimaShortener.decodeShortCode) {
                const decoded = window.TarimaShortener.decodeShortCode(shortCode);
                if (decoded && decoded.productId && window.findProductById && window.showProductDetail) {
                    const foundData = window.findProductById(decoded.productId);
                    if (foundData && foundData.product.visible !== false) {
                        return window.showProductDetail(
                            foundData.product,
                            foundData.catName,
                            decoded.preselectedAcabado,
                            decoded.preselectedMedida,
                            decoded.preselectedOpcion
                        );
                    }
                }
            }
        }

        const prodId = urlParams.get('prod') || urlParams.get('product') || urlParams.get('p');
        const offerIdParam = urlParams.get('oferta') || urlParams.get('offer') || urlParams.get('combo') || urlParams.get('o');
        const viewParam = urlParams.get('view') || urlParams.get('sec');
        const catId = urlParams.get('cat') || urlParams.get('category');
        const cartParam = urlParams.get('cart');

        if (offerIdParam) {
            let foundOffer = (window.sessionOffers || []).find(o => o.id === offerIdParam);
            if (!foundOffer && window.TarimaShortener && window.TarimaShortener.decodeOfferShortCode) {
                foundOffer = window.TarimaShortener.decodeOfferShortCode(offerIdParam);
            }
            if (foundOffer && window.openOfferDetailView) {
                return window.openOfferDetailView(foundOffer);
            }
        }
        
        if (prodId) {
            let foundData = window.findProductById ? window.findProductById(prodId) : null;
            if (foundData && window.showProductDetail) {
                if (foundData.product.visible !== false) {
                    const { preselectedAcabado, preselectedMedida, preselectedOpcion } = getVariantsFromUrl(foundData.product, urlParams);
                    return window.showProductDetail(foundData.product, foundData.catName, preselectedAcabado, preselectedMedida, preselectedOpcion, true);
                }
            } else if (window.fetchProductDetailAsync && window.showProductDetail) {
                window.fetchProductDetailAsync(prodId).then(lazyProd => {
                    if (lazyProd && lazyProd.visible !== false) {
                        const { preselectedAcabado, preselectedMedida, preselectedOpcion } = getVariantsFromUrl(lazyProd, urlParams);
                        window.showProductDetail(lazyProd, lazyProd.primaryCatId || '', preselectedAcabado, preselectedMedida, preselectedOpcion, true);
                    }
                }).catch(() => {});
                return;
            }
        } else if (catId) {
            if (window.navigateToCategoryFeed) {
                return window.navigateToCategoryFeed(catId, true);
            }
        } else if (cartParam) {
            if (window.importCartFromString) {
                return window.importCartFromString(cartParam);
            }
        } else if (viewParam) {
            const viewIdMap = {
                'nosotros': 'view-about',
                'buscar': 'view-search',
                'avisos': 'view-notifications',
                'perfil': 'view-user-profile',
                'mi-perfil': 'view-user-profile',
                'mis-direcciones': 'view-addresses',
                'direcciones': 'view-addresses',
                'mis-compras': 'view-my-orders',
                'vender': 'view-vender',
                'admin': 'view-admin',
                'catalogo': 'view-catalogo',
                'calcular': 'view-calculator',
                'categorias': 'view-categories',
                'videos': 'view-videos',
                'carrito': 'view-profile',
                'cart': 'view-profile',
                'mayorista': 'view-mayorista',
                'musica': 'view-musica',
                'musica-taller': 'view-musica-taller',
                'ayudin': 'view-ayudin',
                'help': 'view-ayudin',
                'herramientas': 'view-ayudin',
                'pedidos': 'view-pedidos',
                'pedidos-admin': 'view-pedidos-admin',
                'editor': 'view-editor',
                'edit': 'view-editor',
                'ofertas': 'view-offers',
                'oferta': 'view-offer-detail'
            };
            const targetViewId = viewIdMap[viewParam] || viewParam;
            if (window.navigateToView) {
                return window.navigateToView(targetViewId, null, true);
            }
        } else {
            if (window.navigateToView) {
                return window.navigateToView('view-home', null, true);
            }
        }
    });
});

// Efecto de explosión de confeti en clicks/taps para temáticas festivas
document.addEventListener('pointerdown', (e) => {
    const activeTheme = window.activeTheme || 'classic';
    const festiveThemes = ['mundial', 'navidad', 'halloween', 'valentin'];
    if (!festiveThemes.includes(activeTheme)) return;

    // Dos colores específicos por temática (bien de cancha)
    const themeColors = {
        mundial: ['#74ACDF', '#FFFFFF'], // Celeste y blanco
        navidad: ['#C22A2A', '#1A6C37'], // Rojo y verde
        halloween: ['#E65100', '#5E35B1'], // Naranja y violeta
        valentin: ['#E91E63', '#FFFFFF'] // Rosa y blanco
    };

    const colors = themeColors[activeTheme];
    if (!colors) return;

    const particleCount = 28; // Mayor cantidad para simular una lluvia tupida de tribuna
    const container = document.body;

    for (let i = 0; i < particleCount; i++) {
        const p = document.createElement('div');
        p.className = 'confetti-particle';

        const size = Math.random() * 8 + 6; // 6px a 14px
        const color = colors[Math.floor(Math.random() * colors.length)];

        if (activeTheme === 'valentin') {
            // Lluvia de rosas rojas para San Valentín
            p.textContent = '🌹';
            p.style.fontSize = `${Math.random() * 10 + 14}px`; // 14px a 24px (mejor escala para ver los detalles de la rosa)
            p.style.display = 'flex';
            p.style.alignItems = 'center';
            p.style.justifyContent = 'center';
            p.style.backgroundColor = 'transparent';
        } else {
            // Confetis perfectamente cuadrados (estilo papel cortado de tribuna)
            p.style.width = `${size}px`;
            p.style.height = `${size}px`;
            p.style.backgroundColor = color;
            p.style.borderRadius = '0px'; // 100% Cuadrado sin bordes redondeados
        }

        // Posición de origen (donde se hizo click/tap)
        p.style.left = `${e.clientX - size / 2}px`;
        p.style.top = `${e.clientY - size / 2}px`;

        // Explosión radial simétrica en cámara lenta (tipo estrella flotante)
        const angle = Math.random() * Math.PI * 2;
        const velocity = Math.random() * 65 + 35; // Velocidad de explosión reducida para cámara lenta
        const tx = Math.cos(angle) * velocity;
        const ty = Math.sin(angle) * velocity + 75; // Desplazamiento + caída vertical lenta y persistente
        const rot = Math.random() * 900 + 450; // Gran cantidad de giros durante los 3.5 segundos de caída

        p.style.setProperty('--tx', `${tx}px`);
        p.style.setProperty('--ty', `${ty}px`);
        p.style.setProperty('--rot', `${rot}deg`);

        container.appendChild(p);

        // Limpieza tras 3.5s (duración de la fiesta de confeti en cámara lenta)
        setTimeout(() => p.remove(), 3500);
    }
});

// --- Redirección y Sincronización de Scroll en Vistas con Iframe ---
    // Permite hacer scroll desde cualquier lugar de la pantalla (márgenes grises, cabecera, navegación inferior)
    window.addEventListener('wheel', (e) => {
        const activeView = document.querySelector('.view.active');
        if (activeView) {
            if (activeView.id === 'view-mayorista' || activeView.id === 'view-ayudin' || activeView.id === 'view-calculator' || activeView.id === 'view-musica') {
                const iframe = activeView.querySelector('iframe');
                if (iframe && iframe.contentWindow) {
                    iframe.contentWindow.scrollBy(0, e.deltaY);
                }
            } else {
                // Si el mouse está fuera de #app-container, desplazarlo igualmente
                if (!e.target.closest('#app-container')) {
                    const appContainer = document.getElementById('app-container');
                    if (appContainer) {
                        appContainer.scrollTop += e.deltaY;
                    }
                }
            }
        }
    }, { passive: true });

    let touchStartY = 0;
    window.addEventListener('touchstart', (e) => {
        touchStartY = e.touches[0].clientY;
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
        const activeView = document.querySelector('.view.active');
        if (activeView && (activeView.id === 'view-mayorista' || activeView.id === 'view-ayudin' || activeView.id === 'view-calculator' || activeView.id === 'view-musica')) {
            const iframe = activeView.querySelector('iframe');
            if (iframe && iframe.contentWindow) {
                const touchY = e.touches[0].clientY;
                const deltaY = touchStartY - touchY;
                iframe.contentWindow.scrollBy(0, deltaY);
                touchStartY = touchY;
            }
        }
    }, { passive: true });

    // --- Lógica del Modo Vacaciones en el Cliente ---
    window.initClientVacationMode = function() {
        const config = window.vacationConfig || {};
        const banner = document.getElementById('vacation-top-banner');
        const textSpan = document.getElementById('vacation-banner-text');

        if (banner) {
            if (config.active) {
                let msg = config.message || 'Estamos de vacaciones, pero seguimos tomando pedidos con precios congelados.';
                
                if (config.startDate || config.deliveriesDate) {
                    const startText = config.startDate ? ` del ${config.startDate}` : '';
                    const deliveryText = config.deliveriesDate ? ` a partir del ${config.deliveriesDate}` : ' al regreso';
                    msg = `🌴 Estamos de vacaciones${startText}. Seguimos tomando pedidos con entregas${deliveryText}. ¡Precios congelados! 📌`;
                }
                
                if (textSpan) textSpan.textContent = msg;
                banner.style.display = 'flex';
            } else {
                banner.style.display = 'none';
            }
        }
    };

    try {
        window.initClientVacationMode();
    } catch (e) {
        console.error("Error al iniciar Modo Vacaciones en el cliente:", e);
    }
