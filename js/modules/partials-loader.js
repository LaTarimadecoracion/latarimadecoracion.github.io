// =============================================================================
// partials-loader.js — Cargador modular bajo demanda (HTML Partials, CSS y JS)
// =============================================================================

const _loadedScripts = new Map();
const _loadedStyles = new Set();

function loadStyleOnDemand(href) {
    if (_loadedStyles.has(href) || document.querySelector(`link[href="${href}"]`)) {
        _loadedStyles.add(href);
        return Promise.resolve();
    }
    _loadedStyles.add(href);
    return new Promise((resolve) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.onload = () => resolve();
        link.onerror = () => resolve();
        document.head.appendChild(link);
    });
}

function loadScriptOnDemand(src) {
    const cleanKey = src.split('?')[0];
    if (_loadedScripts.has(cleanKey)) {
        return _loadedScripts.get(cleanKey);
    }
    const existing = document.querySelector(`script[src^="${cleanKey}"]`);
    if (existing) {
        const p = Promise.resolve();
        _loadedScripts.set(cleanKey, p);
        return p;
    }
    const promise = new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = false;
        s.onload = () => resolve();
        s.onerror = (err) => {
            console.warn('[Modular Loader] No se pudo cargar script:', src, err);
            resolve();
        };
        document.body.appendChild(s);
    });
    _loadedScripts.set(cleanKey, promise);
    return promise;
}

async function loadScriptsSequential(srcList) {
    for (const src of srcList) {
        await loadScriptOnDemand(src);
    }
}

async function loadPartial(url, targetSelector, position = 'beforeend') {
    try {
        const finalUrl = url.includes('?') ? url : `${url}?v=21`;
        const response = await fetch(finalUrl, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status} cargando ${url}`);
        const html = await response.text();
        const target = document.querySelector(targetSelector);
        if (target) {
            if (position === 'innerHTML') {
                target.innerHTML = html;
            } else {
                target.insertAdjacentHTML(position, html);
            }
        }
    } catch (err) {
        console.error('Error cargando partial:', err);
    }
}

// --- MÓDULOS DE CLIENTE BAJO DEMANDA ---

let _aboutPartialPromise = null;
window.loadAboutPartialOnDemand = function() {
    if (_aboutPartialPromise) return _aboutPartialPromise;
    const aboutEl = document.getElementById('view-about');
    if (aboutEl && aboutEl.children.length > 0) {
        return Promise.resolve();
    }
    _aboutPartialPromise = Promise.all([
        loadPartial('partials/view-about.html', '#view-about', 'innerHTML'),
        loadScriptOnDemand('js/data/locations-config.js?v=1')
    ]).then(() => {
        if (typeof window.renderNosotrosLocations === 'function') {
            window.renderNosotrosLocations();
        }
        if (typeof window.renderNosotrosBlocksCliente === 'function') {
            window.renderNosotrosBlocksCliente();
        }
        if (typeof window.renderGlobalSocialLinks === 'function') {
            window.renderGlobalSocialLinks();
        }
    });
    return _aboutPartialPromise;
};

let _videosModulePromise = null;
window.ensureVideosModuleLoaded = function() {
    if (typeof window.renderVideosView === 'function') return Promise.resolve();
    if (_videosModulePromise) return _videosModulePromise;
    _videosModulePromise = (async () => {
        if (typeof window.ensureRentalsMediaLoaded === 'function') {
            await window.ensureRentalsMediaLoaded();
        }
        await loadScriptOnDemand('js/modules/videos.js?v=3');
    })();
    return _videosModulePromise;
};

let _tallerMusicPromise = null;
window.ensureTallerMusicLoaded = function() {
    const viewEl = document.getElementById('view-musica-taller');
    const hasHtml = Boolean(viewEl && viewEl.children.length > 0);
    if (hasHtml && window.TallerMusic) return Promise.resolve();
    if (_tallerMusicPromise) return _tallerMusicPromise;
    _tallerMusicPromise = (async () => {
        await Promise.all([
            loadStyleOnDemand('css/taller-music.css?v=1'),
            hasHtml ? Promise.resolve() : loadPartial('partials/view-musica-taller.html', '#view-musica-taller', 'innerHTML'),
            loadScriptOnDemand('js/modules/taller-music.js?v=1')
        ]);
        if (typeof window.renderGlobalSocialLinks === 'function') {
            window.renderGlobalSocialLinks();
        }
    })();
    return _tallerMusicPromise;
};

let _postalModulePromise = null;
window.ensurePostalLookupLoaded = function() {
    if (typeof window.lookupPostalCode === 'function') return Promise.resolve();
    if (_postalModulePromise) return _postalModulePromise;
    _postalModulePromise = loadScriptOnDemand('js/modules/postal-lookup.js?v=2');
    return _postalModulePromise;
};

let _cortesModulePromise = null;
window.ensureCortesModulesLoaded = function() {
    if (typeof window.initCortesWidget === 'function' && window.cortesConfig) return Promise.resolve();
    if (_cortesModulePromise) return _cortesModulePromise;
    _cortesModulePromise = loadScriptsSequential([
        'js/data/cortes-config.js?v=1',
        'js/modules/cortes-widget.js?v=1'
    ]);
    return _cortesModulePromise;
};

let _cajonesModulePromise = null;
window.ensureCajonesModulesLoaded = function() {
    if (typeof window.initCajonesWidget === 'function' && window.cajonesConfig) return Promise.resolve();
    if (_cajonesModulePromise) return _cajonesModulePromise;
    _cajonesModulePromise = loadScriptsSequential([
        'js/data/cajones-config.js?t=' + Date.now(),
        'js/modules/cajones/cajones-calc.js?v=2',
        'js/modules/cajones/cajones-ui.js?v=3',
        'js/modules/cajones-widget.js?v=5'
    ]);
    return _cajonesModulePromise;
};

let _assistantModulePromise = null;
window.ensureAssistantLoaded = function() {
    if (_assistantModulePromise) return _assistantModulePromise;
    _assistantModulePromise = Promise.all([
        loadStyleOnDemand('css/assistant.css?v=2'),
        loadScriptOnDemand('js/apps/assistant.js?v=7')
    ]);
    return _assistantModulePromise;
};

let _userProfileModalPromise = null;
window.ensureUserProfileModalLoaded = function() {
    if (typeof window.openUserProfileModal === 'function' && !window.openUserProfileModal._isStub) {
        return Promise.resolve();
    }
    if (_userProfileModalPromise) return _userProfileModalPromise;
    _userProfileModalPromise = loadScriptOnDemand('js/ui/user-profile-modal.js?v=9');
    return _userProfileModalPromise;
};

let _checkoutModalPromise = null;
window.ensureCheckoutModalLoaded = function() {
    if (typeof window.showOfferPaymentModal === 'function' && !window.showOfferPaymentModal._isStub) {
        return Promise.resolve();
    }
    if (_checkoutModalPromise) return _checkoutModalPromise;
    _checkoutModalPromise = (async () => {
        if (typeof window.ensurePostalLookupLoaded === 'function') {
            await window.ensurePostalLookupLoaded();
        }
        await loadScriptOnDemand('js/ui/checkout-modal.js?v=13');
    })();
    return _checkoutModalPromise;
};

let _myOrdersModulePromise = null;
window.ensureMyOrdersLoaded = function() {
    if (window.MyOrders) return Promise.resolve();
    if (_myOrdersModulePromise) return _myOrdersModulePromise;
    _myOrdersModulePromise = (async () => {
        if (typeof window.ensurePostalLookupLoaded === 'function') {
            await window.ensurePostalLookupLoaded();
        }
        await loadScriptOnDemand('js/ui/my-orders.js?v=8');
    })();
    return _myOrdersModulePromise;
};

let _trackingModulePromise = null;
window.ensureTrackingLoaded = function() {
    if (typeof window.openTrackingSheet === 'function' && typeof window.handleNativeTrackingSearch === 'function') {
        return Promise.resolve();
    }
    if (_trackingModulePromise) return _trackingModulePromise;
    _trackingModulePromise = (async () => {
        await Promise.all([
            loadScriptOnDemand('js/data/orders-config.js?v=26'),
            loadScriptOnDemand('js/data/orders-data.js?v=27')
        ]);
        await loadScriptOnDemand('js/modules/tracking-sheet.js?v=3');
    })();
    return _trackingModulePromise;
};

let _catalogModulePromise = null;
window.ensureCatalogModuleLoaded = function() {
    if (window.CatalogNative) return Promise.resolve();
    if (_catalogModulePromise) return _catalogModulePromise;
    _catalogModulePromise = Promise.all([
        loadStyleOnDemand('css/catalogo.css?v=16'),
        loadScriptOnDemand('js/modules/catalog-view.js?v=10')
    ]);
    return _catalogModulePromise;
};

// --- PANEL DE ADMINISTRACIÓN 100% MODULAR Y BAJO DEMANDA V3.1 ---

window.adminPartialsLoaded = false;
let _adminCorePromise = null;
const _adminAreasLoaded = {};

function ensureAdminCore() {
    if (_adminCorePromise) return _adminCorePromise;

    _adminCorePromise = (async () => {
        // 1. Estilos del Admin y CropperJS
        loadStyleOnDemand('css/admin-styles.css?v=10');
        loadStyleOnDemand('https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.5.13/cropper.min.css');

        // 2. Librerías externas CDN del Admin (en paralelo, sin bloquear)
        const cdnPromises = [
            loadScriptOnDemand('https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js'),
            loadScriptOnDemand('https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js'),
            loadScriptOnDemand('https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js'),
            loadScriptOnDemand('https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.5.13/cropper.min.js')
        ];

        // 3. Cargar estructura HTML base del Admin (Sidebar con 5 Áreas Maestras + Subtabs bar)
        await loadPartial('partials/view-admin.html', '#view-admin', 'innerHTML');

        // 4. Scripts del Núcleo del Admin
        await loadScriptsSequential([
            'js/admin/admin-utils.js?v=4',
            'js/admin/admin-settings.js?v=4',
            'js/admin/admin-core.js?v=10'
        ]);

        // Cargar librerías CDN en segundo plano sin bloquear el renderizado visual
        Promise.all(cdnPromises).catch(() => {});
    })();

    return _adminCorePromise;
}

// Cargador modular bajo demanda para cada una de las 5 Áreas Maestras
window.ensureAdminAreaLoaded = function(masterKey) {
    if (!masterKey) masterKey = 'sales';
    if (_adminAreasLoaded[masterKey]) return _adminAreasLoaded[masterKey];

    _adminAreasLoaded[masterKey] = (async () => {
        // Asegurar que el núcleo esté listo antes de inyectar submódulos (sin circularidad)
        await ensureAdminCore();

        if (masterKey === 'sales') {
            await Promise.all([
                loadPartial('partials/admin/view-orders.html', '#admin-main-container', 'beforeend'),
                loadPartial('partials/admin/modal-label-print.html', '#admin-main-container', 'beforeend')
            ]);
            await loadScriptOnDemand('js/admin/admin-quotes.js?v=2');
        } else if (masterKey === 'catalog') {
            const catalogViews = [
                'partials/admin/view-catalog.html',
                'partials/admin/view-bulk-edit.html',
                'partials/admin/view-offers.html',
                'partials/admin/view-ml-importer.html?v=3',
                'partials/admin/view-ml-matcher.html?v=2',
                'partials/admin/view-id-registry.html?v=2',
                'partials/admin/view-tnube.html'
            ];
            await Promise.all([
                ...catalogViews.map(url => loadPartial(url, '#admin-main-container', 'beforeend')),
                loadPartial('partials/admin/modal-offer.html', '#view-admin', 'beforeend'),
                loadPartial('partials/admin/modals-forms.html?v=2', 'body', 'beforeend')
            ]);
            await loadScriptsSequential([
                'js/modules/id-registry.js?v=1',
                'js/admin/admin-categories.js?v=3',
                'js/admin/admin-categories-form.js?v=3',
                'js/admin/admin-products.js?v=8',
                'js/admin/admin-products-form.js?v=11',
                'js/admin/importer/admin-ml-importer.js?v=7',
                'js/admin/admin-id-registry.js?v=2',
                'js/admin/admin-tnube.js?v=2',
                'js/admin/admin-bulk-edit.js?v=3',
                'js/admin/admin-offers.js?v=2',
                'js/admin/admin-reviews.js?v=1'
            ]);
            if (typeof window.initCategoriesFormAdmin === 'function') window.initCategoriesFormAdmin();
            if (typeof window.initProductsAdmin === 'function') window.initProductsAdmin();
            if (typeof window.initAdminOffers === 'function') window.initAdminOffers();
        } else if (masterKey === 'workshop') {
            await Promise.all([
                window.ensureCortesModulesLoaded(),
                window.ensureCajonesModulesLoaded()
            ]);
            await Promise.all([
                loadPartial('partials/admin/view-cortes.html', '#admin-main-container', 'beforeend'),
                loadPartial('partials/admin/view-cajones.html', '#admin-main-container', 'beforeend')
            ]);
            const cortesPanels = [
                'partials/admin/cortes/panel-materiales.html',
                'partials/admin/cortes/panel-usos.html',
                'partials/admin/cortes/panel-logistica.html',
                'partials/admin/cortes/panel-descuentos.html',
                'partials/admin/cortes/panel-simulador.html'
            ];
            const cajonesPanels = [
                'partials/admin/cajones/panel-materiales.html',
                'partials/admin/cajones/panel-usos.html',
                'partials/admin/cajones/panel-logistica.html',
                'partials/admin/cajones/panel-descuentos.html',
                'partials/admin/cajones/panel-simulador.html'
            ];
            await Promise.all([
                ...cortesPanels.map(url => loadPartial(url, '#cortes-subpanels-container', 'beforeend')),
                ...cajonesPanels.map(url => loadPartial(url, '#cajones-subpanels-container', 'beforeend'))
            ]);
            await loadScriptsSequential([
                'js/admin/admin-cortes.js?v=2',
                'js/admin/cajones/cajones-drag.js?v=2',
                'js/admin/cajones/cajones-materials.js?v=3',
                'js/admin/cajones/cajones-rules.js?v=2',
                'js/admin/cajones/cajones-discounts.js?v=2',
                'js/admin/cajones/cajones-simulator.js?v=2',
                'js/admin/admin-cajones.js?v=5'
            ]);
        } else if (masterKey === 'design') {
            await Promise.all([
                loadPartial('partials/admin/view-pages.html', '#admin-main-container', 'beforeend'),
                loadPartial('partials/admin/view-routes.html?v=1', '#admin-main-container', 'beforeend'),
                loadPartial('partials/admin/view-notifications.html', '#admin-main-container', 'beforeend')
            ]);
            await loadScriptsSequential([
                'js/admin/admin-pages.js?v=5',
                'js/admin/admin-routes.js?v=2',
                'js/admin/admin-notifications.js?v=2'
            ]);
            if (typeof window.initPagesGroupingAdmin === 'function') window.initPagesGroupingAdmin();
            if (typeof window.initPagesAdmin === 'function') window.initPagesAdmin();
            if (typeof window.initRoutesAdmin === 'function') window.initRoutesAdmin();
            if (typeof window.initSocialLinksAdmin === 'function') window.initSocialLinksAdmin();
            if (typeof window.initThemeAdmin === 'function') window.initThemeAdmin();
            if (typeof window.initMayoristaAdmin === 'function') window.initMayoristaAdmin();
            if (typeof window.initVacationAdmin === 'function') window.initVacationAdmin();
            if (typeof window.initNotificationsAdmin === 'function') window.initNotificationsAdmin();
        } else if (masterKey === 'settings') {
            await window.ensurePostalLookupLoaded();
            await Promise.all([
                loadPartial('partials/admin/view-settings.html?v=2', '#admin-main-container', 'beforeend'),
                loadPartial('partials/admin/view-shipping.html', '#admin-main-container', 'beforeend'),
                loadPartial('partials/admin/view-audit-log.html', '#admin-main-container', 'beforeend')
            ]);
            await loadScriptsSequential([
                'js/admin/admin-payments.js?v=6',
                'js/admin/admin-shipping.js?v=3',
                'js/admin/admin-users.js?v=3',
                'js/admin/admin-audit-log.js?v=1'
            ]);
            if (typeof window.initSettingsAdmin === 'function') window.initSettingsAdmin();
        }
    })();

    return _adminAreasLoaded[masterKey];
};

window.loadAdminPartialsOnDemand = async function(initialTab) {
    window.adminPartialsLoaded = true;

    const targetTab = initialTab || window.currentAdminTab || new URLSearchParams(window.location.search).get('tab') || 'orders';
    const targetMaster = (window.ADMIN_TAB_TO_MASTER && window.ADMIN_TAB_TO_MASTER[targetTab]) || 'sales';

    // 1. Cargar el área requerida (garantiza que el Core ya está listo)
    await window.ensureAdminAreaLoaded(targetMaster);

    // 2. Inicializar Panel Admin
    if (typeof window.initAdminUX20 === 'function') {
        window.adminUX20Initialized = false;
        window.initAdminUX20();
    }
    if (typeof window.renderAdminUX === 'function') {
        window.renderAdminUX();
    }
    if (typeof window.initGithubPublishAdmin === 'function') {
        window.initGithubPublishAdmin();
    }
    if (typeof window.renderAdminViewBuilderList === 'function') {
        window.renderAdminViewBuilderList();
    }
};

// Carga asíncrona al iniciar la aplicación (Ultra liviana para clientes)
document.addEventListener('DOMContentLoaded', async () => {
    // 1. Si la URL inicial pide directamente Admin o Nosotros, priorizar su carga
    const params = new URLSearchParams(window.location.search);
    const view = (params.get('view') || params.get('sec') || '').toLowerCase();
    if (view === 'admin' || window.location.pathname.endsWith('/admin')) {
        window.loadAdminPartialsOnDemand();
    } else if (view === 'nosotros' || view === 'view-about') {
        window.loadAboutPartialOnDemand();
    } else if (view === 'videos' || view === 'video' || view === 'view-videos') {
        window.ensureVideosModuleLoaded().then(() => {
            if (typeof window.renderVideosView === 'function') window.renderVideosView();
        });
    } else if (view === 'catalogo' || view === 'buscar' || params.get('cat') || params.get('category')) {
        if (window.innerWidth >= 900 || view === 'catalogo') {
            window.ensureCatalogModuleLoaded();
        }
    } else if (view === 'perfil' || view === 'mi-perfil' || view === 'mis-direcciones' || view === 'direcciones') {
        window.ensurePostalLookupLoaded();
        window.ensureUserProfileModalLoaded();
    } else if (view === 'mis-compras' || view === 'pedidos' || params.get('id') || params.get('order')) {
        window.ensureMyOrdersLoaded();
    }

    // Ofertas detalladas y rentals bajo demanda
    let _offerModalsPromise = null;
    window.ensureOfferModalsLoaded = function() {
        if (_offerModalsPromise) return _offerModalsPromise;
        _offerModalsPromise = Promise.all([
            loadPartial('partials/view-offer-detail.html', '#view-offer-detail', 'innerHTML'),
            loadPartial('partials/modal-offer-detail.html', 'body')
        ]);
        return _offerModalsPromise;
    };

    let _rentalsMediaPromise = null;
    window.ensureRentalsMediaLoaded = function() {
        if (_rentalsMediaPromise) return _rentalsMediaPromise;
        _rentalsMediaPromise = loadPartial('partials/modal-media-rentals.html', 'body');
        return _rentalsMediaPromise;
    };

    // 2. Cargar modales globales indispensables de interacción inmediata
    await loadPartial('partials/modal-globals.html', 'body');

    // 3. Post-carga diferida en reposo (cuando la Home ya está 100% pintada sin competir con imágenes)
    setTimeout(() => {
        window.ensureOfferModalsLoaded();
        window.ensurePostalLookupLoaded();
        window.ensureAssistantLoaded();
    }, 1500);
});
