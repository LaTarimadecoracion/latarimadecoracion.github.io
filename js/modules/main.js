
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

    // --- Lógica del Modo Vacaciones en el Cliente (Banner Superior + Cartel Emergente) ---
    function getVacationModalKey(config) {
        return [
            config.modalImage || '',
            config.startDate || '',
            config.deliveriesDate || '',
            config.message || ''
        ].join('|');
    }

    function getVacationWhatsappUrl() {
        const raw = (window.socialLinks && window.socialLinks.whatsapp) ? String(window.socialLinks.whatsapp) : '';
        const digits = raw.replace(/[^0-9]/g, '');
        const phone = digits.length >= 10 ? digits : '5491167007723';
        const txt = encodeURIComponent('¡Hola La Tarima! Te escribo con una consulta por el aviso de vacaciones.');
        return `https://wa.me/${phone}?text=${txt}`;
    }

    function isCurrentlyInAdminView() {
        try {
            const params = new URLSearchParams(window.location.search);
            if ((params.get('view') || '').toLowerCase() === 'admin') return true;
        } catch (_) {}
        const adminView = document.getElementById('view-admin');
        return !!(adminView && adminView.classList.contains('active'));
    }

    function ensureVacationModalStyles() {
        if (document.getElementById('lt-vacation-modal-styles')) return;
        const style = document.createElement('style');
        style.id = 'lt-vacation-modal-styles';
        style.textContent = `
            #vacation-welcome-modal {
                position: fixed;
                inset: 0;
                z-index: 120000;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 16px;
                background: rgba(15, 23, 42, 0.72);
                backdrop-filter: blur(5px);
                -webkit-backdrop-filter: blur(5px);
                animation: ltVacFadeIn 0.22s ease-out;
            }
            #vacation-welcome-modal.open {
                display: flex;
            }
            @keyframes ltVacFadeIn {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            @keyframes ltVacPopIn {
                from { opacity: 0; transform: translateY(10px) scale(0.96); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }
            .lt-vac-dialog {
                position: relative;
                display: flex;
                flex-direction: column;
                align-items: center;
                max-width: min(440px, 94vw);
                max-height: 94vh;
                animation: ltVacPopIn 0.24s cubic-bezier(0.22, 1, 0.36, 1);
            }
            .lt-vac-close-btn {
                position: absolute;
                top: 10px;
                right: 10px;
                z-index: 3;
                width: 38px;
                height: 38px;
                border-radius: 999px;
                border: 2px solid rgba(255, 255, 255, 0.9);
                background: rgba(24, 24, 27, 0.82);
                color: #ffffff;
                font-size: 20px;
                font-weight: 800;
                line-height: 1;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
                transition: transform 0.15s ease, background 0.15s ease;
            }
            .lt-vac-close-btn:hover {
                background: #0f172a;
                transform: scale(1.07);
            }
            .lt-vac-flyer-wrap {
                position: relative;
                border-radius: 18px;
                overflow: hidden;
                box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
                background: #f5efe6;
                line-height: 0;
            }
            .lt-vac-flyer-img {
                display: block;
                max-width: min(420px, 92vw);
                max-height: 78vh;
                width: auto;
                height: auto;
                object-fit: contain;
            }
            .lt-vac-wa-hotspot {
                position: absolute;
                left: 8%;
                right: 8%;
                bottom: 3%;
                height: 8.5%;
                border-radius: 10px;
                cursor: pointer;
                z-index: 2;
            }
            .lt-vac-text-card {
                position: relative;
                background: #fdfaf5;
                border: 1.5px solid #e6d8c3;
                border-radius: 22px;
                padding: 30px 26px 24px;
                width: min(460px, 92vw);
                max-height: 90vh;
                overflow-y: auto;
                color: #2c241e;
                text-align: left;
                box-shadow: 0 24px 60px rgba(0, 0, 0, 0.38);
                font-family: var(--font-main, inherit);
            }
            .lt-vac-text-card .lt-vac-close-btn {
                top: 12px;
                right: 12px;
                width: 34px !important;
                height: 34px !important;
                min-width: 34px !important;
                max-width: 34px !important;
                padding: 0 !important;
                margin: 0 !important;
                border-radius: 50% !important;
                font-size: 18px;
                background: #f1e7d8;
                color: #4a3728;
                border: 1px solid #dfd0ba;
                box-shadow: none;
            }
            .lt-vac-text-card .lt-vac-close-btn:hover {
                background: #e6d6bf;
            }
            .lt-vac-btn-stack {
                display: flex;
                flex-direction: column;
                gap: 10px;
                width: 100%;
            }
            .lt-vac-wa-btn,
            .lt-vac-text-card .lt-vac-enter-btn {
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                gap: 8px;
                width: 100% !important;
                max-width: 100% !important;
                min-width: 0 !important;
                margin: 0 !important;
                padding: 12px 18px !important;
                border-radius: 12px !important;
                box-sizing: border-box !important;
                font-size: 0.9rem !important;
                font-weight: 800 !important;
                line-height: 1.2 !important;
                text-align: center !important;
                text-decoration: none !important;
                box-shadow: none !important;
            }
            .lt-vac-wa-btn {
                background: #1f4d36;
                color: #ffffff !important;
                border: none;
            }
            .lt-vac-wa-btn:hover {
                background: #183d2b;
            }
            .lt-vac-text-card .lt-vac-enter-btn {
                background: #2c241e !important;
                color: #ffffff !important;
                border: none !important;
            }
            .lt-vac-text-card .lt-vac-enter-btn:hover {
                background: #1e1814 !important;
            }
            .lt-vac-body-p {
                margin: 0 0 11px;
                font-size: 0.94rem;
                line-height: 1.5;
                color: #2c241e;
                font-weight: 600;
            }
            .lt-vac-body-list {
                margin: 0 0 14px;
                padding: 12px 14px 12px 26px;
                background: #f6efe4;
                border: 1px solid #e7dac6;
                border-radius: 12px;
                color: #2c241e;
                font-size: 0.92rem;
                line-height: 1.5;
            }
            .lt-vac-body-list li {
                margin-bottom: 6px;
            }
            .lt-vac-body-list li:last-child {
                margin-bottom: 0;
            }
            .lt-vac-actions {
                margin-top: 12px;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 10px;
                width: 100%;
                flex-wrap: wrap;
            }
            .lt-vac-enter-btn {
                border: none;
                border-radius: 999px;
                padding: 11px 24px;
                background: #ffffff;
                color: #1e293b;
                font-size: 0.92rem;
                font-weight: 800;
                cursor: pointer;
                box-shadow: 0 8px 22px rgba(0, 0, 0, 0.25);
                transition: transform 0.15s ease, background 0.15s ease;
                font-family: var(--font-main, inherit);
            }
            .lt-vac-enter-btn:hover {
                background: #f8fafc;
                transform: translateY(-1px);
            }
            .vacation-top-banner.clickable {
                cursor: pointer;
            }
            .vacation-top-banner .vacation-open-pill {
                margin-left: 8px;
                padding: 2px 9px;
                border-radius: 999px;
                background: rgba(255, 255, 255, 0.24);
                border: 1px solid rgba(255, 255, 255, 0.4);
                font-size: 0.74rem;
                font-weight: 800;
                white-space: nowrap;
            }
        `;
        document.head.appendChild(style);
    }

    function escapeVacHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    window.closeVacationModal = function(remember = true) {
        const modal = document.getElementById('vacation-welcome-modal');
        if (modal) {
            modal.classList.remove('open');
        }
        if (remember) {
            try {
                const config = window.vacationConfig || {};
                sessionStorage.setItem('lt_vacation_modal_closed', getVacationModalKey(config));
            } catch (_) {}
        }
    };

    window.openVacationModal = function(force = false) {
        const config = window.vacationConfig || {};
        if (!force && (!config.active || config.showModal === false)) return;
        ensureVacationModalStyles();

        let modal = document.getElementById('vacation-welcome-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'vacation-welcome-modal';
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            modal.setAttribute('aria-label', 'Aviso de Modo Vacaciones');
            modal.addEventListener('click', (e) => {
                if (e.target === modal) window.closeVacationModal(true);
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal.classList.contains('open')) {
                    window.closeVacationModal(true);
                }
            });
            document.body.appendChild(modal);
        }

        const waUrl = getVacationWhatsappUrl();
        const modalImage = (config.modalImage || '').trim();

        if (modalImage) {
            modal.innerHTML = `
                <div class="lt-vac-dialog">
                    <div class="lt-vac-flyer-wrap">
                        <button type="button" class="lt-vac-close-btn" aria-label="Cerrar aviso" onclick="window.closeVacationModal(true)">&times;</button>
                        <img src="${escapeVacHtml(modalImage)}" alt="Aviso de Modo Vacaciones - La Tarima Decoración" class="lt-vac-flyer-img">
                        <a href="${escapeVacHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="lt-vac-wa-hotspot" aria-label="Consultas por WhatsApp" title="Consultas por WhatsApp"></a>
                    </div>
                    <div class="lt-vac-actions">
                        <button type="button" class="lt-vac-enter-btn" onclick="window.closeVacationModal(true)">
                            Entendido, entrar a la tienda
                        </button>
                    </div>
                </div>
            `;
        } else {
            const rawLines = String(config.message || 'Estamos de vacaciones, pero seguimos tomando pedidos.').split(/\r?\n/);
            let bodyHtml = '';
            let inList = false;
            const flushList = () => {
                if (inList) {
                    bodyHtml += '</ul>';
                    inList = false;
                }
            };
            for (const rawLine of rawLines) {
                const line = rawLine.trim();
                if (!line) {
                    flushList();
                    continue;
                }
                if (/^[•\-*]\s+/.test(line)) {
                    if (!inList) {
                        bodyHtml += '<ul class="lt-vac-body-list">';
                        inList = true;
                    }
                    const itemText = line.replace(/^[•\-*]\s+/, '');
                    const colonIdx = itemText.indexOf(':');
                    if (colonIdx > 0 && colonIdx < 32) {
                        const label = escapeVacHtml(itemText.slice(0, colonIdx + 1));
                        const rest = escapeVacHtml(itemText.slice(colonIdx + 1));
                        bodyHtml += `<li><strong>${label}</strong>${rest}</li>`;
                    } else {
                        bodyHtml += `<li>${escapeVacHtml(itemText)}</li>`;
                    }
                } else {
                    flushList();
                    const isThanks = /muchas gracias/i.test(line);
                    bodyHtml += `<p class="lt-vac-body-p" style="${isThanks ? 'text-align:center; font-weight:800; font-size:1.05rem; margin-top:14px; margin-bottom:0;' : ''}">${escapeVacHtml(line)}</p>`;
                }
            }
            flushList();

            modal.innerHTML = `
                <div class="lt-vac-dialog">
                    <div class="lt-vac-text-card">
                        <button type="button" class="lt-vac-close-btn" aria-label="Cerrar aviso" onclick="window.closeVacationModal(true)">&times;</button>
                        <div style="text-align: center; margin-bottom: 16px;">
                            <div style="font-size: 0.8rem; font-weight: 900; letter-spacing: 1.2px; text-transform: uppercase; color: #3d2c1e;">LA TARIMA</div>
                            <div style="font-size: 0.72rem; font-weight: 700; letter-spacing: 1.6px; text-transform: uppercase; color: #8c6a4a; margin-bottom: 10px;">DECORACIÓN</div>
                            <h2 style="margin: 0; font-size: 1.45rem; font-weight: 900; line-height: 1.18; color: #241b14;">ENTRAMOS EN MODO<br>“VACACIONES”</h2>
                        </div>
                        <div style="margin-bottom: 18px;">${bodyHtml}</div>
                        <div class="lt-vac-btn-stack">
                            <a href="${escapeVacHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="lt-vac-wa-btn">
                                <span class="material-symbols-outlined" style="font-size: 19px;">chat</span>
                                <span>CONSULTAS POR WHATSAPP</span>
                            </a>
                            <button type="button" class="lt-vac-enter-btn" onclick="window.closeVacationModal(true)">
                                Entendido, entrar a la tienda
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }

        modal.classList.add('open');
    };

    window.initClientVacationMode = function() {
        const config = window.vacationConfig || {};
        const banner = document.getElementById('vacation-top-banner');
        const textSpan = document.getElementById('vacation-banner-text');

        if (banner) {
            if (config.active) {
                let bannerMsg = '';
                if (config.startDate || config.deliveriesDate) {
                    const startText = config.startDate ? ` del ${config.startDate}` : '';
                    const deliveryText = config.deliveriesDate ? ` · Entregas a partir del ${config.deliveriesDate}` : '';
                    bannerMsg = `Modo Vacaciones${startText}${deliveryText}`;
                } else {
                    const firstLine = String(config.message || '').split(/\r?\n/).map(s => s.trim()).find(Boolean);
                    bannerMsg = firstLine || 'Estamos de vacaciones, pero seguimos tomando pedidos.';
                }
                if (textSpan) {
                    textSpan.innerHTML = `${escapeVacHtml(bannerMsg)} <span class="vacation-open-pill">Ver aviso</span>`;
                }
                banner.classList.add('clickable');
                banner.title = 'Tocá para ver el aviso completo';
                banner.onclick = () => window.openVacationModal(true);
                banner.style.display = 'flex';
            } else {
                banner.classList.remove('clickable');
                banner.onclick = null;
                banner.style.display = 'none';
            }
        }

        // Mostrar modal emergente al entrar (una vez por sesión, nunca sobre el Panel Admin)
        if (config.active && config.showModal !== false && !isCurrentlyInAdminView()) {
            let alreadyClosed = false;
            try {
                alreadyClosed = sessionStorage.getItem('lt_vacation_modal_closed') === getVacationModalKey(config);
            } catch (_) {}
            if (!alreadyClosed) {
                window.openVacationModal(false);
            }
        } else {
            window.closeVacationModal(false);
        }
    };

    try {
        window.initClientVacationMode();
    } catch (e) {
        console.error("Error al iniciar Modo Vacaciones en el cliente:", e);
    }
