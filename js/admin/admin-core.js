// js/admin-core.js
// --- ADMIN CORE MODULE ---

// Admin State
    window.editingCategoryIndex = null;
    window.oldCategoryName = null;
    let lastDragTime = 0; // Evita conflictos entre clic y arrastre en las miniaturas de fotos



    // ── Nosotros State & Defaults ──
    // SessionNosotros and defaultNosotros are managed in data.js
    
    let editingNosotrosIndex = null;
    
    // Category Creation / Edition

    // Admin UX 2.0 - Lógica de Fases, Buscador, Filtros y Paginación
    let currentAdminPhase = 'categories'; // 'categories' o 'products'
    let currentAdminTab = 'orders'; // 'dashboard', 'catalog', 'pages', 'maintenance'
    let editingConfigKey = null;
    let selectedCategoryIdForProducts = null; // id de la categoría elegida (ej: 'Barandas')
    let adminCurrentPage = 1;
    const adminItemsPerPage = 20;
    let adminSearchQuery = '';

    const adminCategoryTree = document.getElementById('admin-category-tree');
    let targetCategoryIdForProduct = null;
    let editingProductId = null;
    let selectedProductImage = "img/logo_provisional.png";
    let editingRentalId = null;

    let adminUX20Initialized = false;

function updateAdminUrlTab(tabKey) {
    if (!tabKey) return;
    try {
        const url = new URL(window.location.href);
        const viewParam = url.searchParams.get('view');
        const adminViewEl = document.getElementById('view-admin');
        const isAdminActive = (viewParam === 'admin') || (adminViewEl && adminViewEl.classList.contains('active'));
        
        if (isAdminActive) {
            url.searchParams.set('tab', tabKey);
            window.history.replaceState({ tab: tabKey }, '', url.toString());
        }
    } catch(e) {}
}

// --- ÁREAS MAESTRAS Y NAVEGACIÓN MODULAR V3.1 ---
const ADMIN_MASTER_AREAS = {
    sales: {
        id: 'sales',
        btnId: 'tab-btn-orders',
        name: 'Ventas',
        icon: 'receipt_long',
        defaultTab: 'orders',
        tabs: [
            { key: 'orders', label: 'Pedidos en Vivo', icon: 'description' },
            { key: 'quotes', label: 'Crear Presupuesto', icon: 'request_quote' }
        ]
    },
    catalog: {
        id: 'catalog',
        btnId: 'tab-btn-catalog',
        name: 'Productos',
        icon: 'inventory_2',
        defaultTab: 'catalog',
        tabs: [
            { key: 'catalog', label: 'Catálogo', icon: 'inventory_2' },
            { key: 'bulk-edit', label: 'Editor Masivo', icon: 'table_chart' },
            { key: 'offers', label: 'Ofertas & Combos', icon: 'local_offer' },
            { key: 'reviews', label: 'Opiniones', icon: 'reviews' },
            { key: 'ml-importer', label: 'Importar ML', icon: 'storefront' },
            { key: 'ml-matcher', label: 'Vincular ML', icon: 'link' },
            { key: 'id-registry', label: 'Base de IDs', icon: 'fingerprint' },
            { key: 'tnube', label: 'Tiendanube', icon: 'cloud_upload' }
        ]
    },
    workshop: {
        id: 'workshop',
        btnId: 'tab-btn-cortes',
        name: 'Taller',
        icon: 'carpenter',
        defaultTab: 'cortes',
        tabs: [
            { key: 'cortes', label: 'Cortes de Madera', icon: 'carpenter' },
            { key: 'cajones', label: 'Cajones CrossFit', icon: 'sports_gymnastics' }
        ]
    },
    design: {
        id: 'design',
        btnId: 'tab-btn-pages',
        name: 'Diseño',
        icon: 'view_quilt',
        defaultTab: 'pages',
        tabs: [
            { key: 'pages', label: 'Páginas & Banners', icon: 'view_quilt' },
            { key: 'routes', label: 'Glosario & Atajos URL', icon: 'alt_route' },
            { key: 'notifications', label: 'Notificaciones', icon: 'notifications_active' }
        ]
    },
    settings: {
        id: 'settings',
        btnId: 'tab-btn-settings',
        name: 'Ajustes',
        icon: 'tune',
        defaultTab: 'settings',
        tabs: [
            { key: 'settings', label: 'General & Taller', icon: 'tune' },
            { key: 'payments', label: 'Métodos de Pago', icon: 'payments' },
            { key: 'shipping', label: 'Envíos & Zonas', icon: 'local_shipping' },
            { key: 'users', label: 'Usuarios & Permisos', icon: 'group' },
            { key: 'audit-log', label: 'Historial & Log', icon: 'history' }
        ]
    }
};

const ADMIN_TAB_TO_MASTER = {
    orders: 'sales',
    quotes: 'sales',
    catalog: 'catalog',
    'bulk-edit': 'catalog',
    offers: 'catalog',
    reviews: 'catalog',
    'ml-importer': 'catalog',
    'ml-matcher': 'catalog',
    'id-registry': 'catalog',
    tnube: 'catalog',
    cortes: 'workshop',
    cajones: 'workshop',
    pages: 'design',
    routes: 'design',
    notifications: 'design',
    settings: 'settings',
    payments: 'settings',
    shipping: 'settings',
    users: 'settings',
    'audit-log': 'settings',
    dashboard: 'sales',
    maintenance: 'settings',
    'inventory-v3': 'catalog'
};

window.ADMIN_MASTER_AREAS = ADMIN_MASTER_AREAS;
window.ADMIN_TAB_TO_MASTER = ADMIN_TAB_TO_MASTER;

window.switchAdminTab = async function(targetTab) {
    if (!targetTab) return;
    let tabKey = targetTab.startsWith('tab-btn-') ? targetTab.replace('tab-btn-', '') : targetTab;

    let masterKey = ADMIN_TAB_TO_MASTER[tabKey];
    if (!masterKey) {
        if (ADMIN_MASTER_AREAS[tabKey]) {
            masterKey = tabKey;
            tabKey = ADMIN_MASTER_AREAS[tabKey].defaultTab;
        } else {
            masterKey = 'sales';
            tabKey = 'orders';
        }
    }

    // Control RBAC: si el rol actual no tiene permiso para esa pestaña, redirigir a la primera pestaña permitida
    if (window.AdminAuth && typeof window.AdminAuth.canAccessAdminTab === 'function') {
        if (!window.AdminAuth.canAccessAdminTab(tabKey)) {
            const areaTabs = (ADMIN_MASTER_AREAS[masterKey] && ADMIN_MASTER_AREAS[masterKey].tabs) || [];
            const firstInArea = areaTabs.find(t => window.AdminAuth.canAccessAdminTab(t.key));
            const fallbackTab = firstInArea
                ? firstInArea.key
                : (typeof window.AdminAuth.getFirstAllowedAdminTab === 'function' ? window.AdminAuth.getFirstAllowedAdminTab() : null);

            if (!fallbackTab) {
                if (typeof window.showToast === 'function') window.showToast('No tenés permisos activos para el Panel Admin.');
                if (typeof window.navigateToView === 'function') window.navigateToView('view-home');
                return;
            }
            tabKey = fallbackTab;
            masterKey = ADMIN_TAB_TO_MASTER[tabKey] || 'sales';
        }
    }

    const prevAdminTab = currentAdminTab;
    if (prevAdminTab === 'ml-importer' && tabKey !== 'ml-importer' && typeof window.resetMlWorkingCategories === 'function') {
        window.resetMlWorkingCategories();
    }

    if (typeof window.ensureAdminAreaLoaded === 'function') {
        await window.ensureAdminAreaLoaded(masterKey);
    }

    currentAdminTab = tabKey;
    updateAdminUrlTab(tabKey);

    if (tabKey === 'pages' && typeof switchAdminSubtab === 'function') {
        switchAdminSubtab('page-home');
    }
    if (tabKey === 'ml-importer' && typeof window.populateMlTargetCategories === 'function') {
        window.populateMlTargetCategories();
    }
    if (tabKey === 'tnube' && window.AdminTnubeModule && typeof window.AdminTnubeModule.init === 'function') {
        window.AdminTnubeModule.init();
    }

    renderAdminUX();

    // Si vino un ?editProd=ID en la URL (ej: desde el botón "Editar publicación" del Vinculador ML)
    try {
        const params = new URLSearchParams(window.location.search);
        const editProdId = params.get('editProd');
        if (editProdId && typeof window.openProductEditorById === 'function') {
            params.delete('editProd');
            const newQs = params.toString();
            window.history.replaceState({}, '', window.location.pathname + (newQs ? '?' + newQs : ''));
            setTimeout(() => window.openProductEditorById(editProdId), 250);
        }
    } catch (_) {}
};


let isGithubPublishing = false;
function initGithubPublishAdmin() {
    if (window._githubPublishBound) return;
    window._githubPublishBound = true;

    document.addEventListener('click', async (e) => {
        const publishBtn = e.target.closest('.btn-publish-trigger, #admin-github-publish-btn, #dashboard-github-publish-btn, #maintenance-publish-btn');
        if (!publishBtn) return;
        e.preventDefault();

        if (isGithubPublishing) return;
        isGithubPublishing = true;

        const publishButtons = document.querySelectorAll('.btn-publish-trigger, #admin-github-publish-btn, #dashboard-github-publish-btn, #maintenance-publish-btn');
        const statusIndicators = document.querySelectorAll('.publish-status-indicator, #publish-status-msg, #dashboard-publish-status-msg, #maintenance-publish-status');

        const originalHtmls = [];
        publishButtons.forEach((btn, index) => {
            originalHtmls[index] = btn.innerHTML;
            btn.disabled = true;
            btn.style.pointerEvents = 'none';
            btn.innerHTML = '<span class="material-symbols-outlined" style="animation: spin-saw 1.5s linear infinite;">sync</span> <span>Subiendo cambios...</span>';
        });

        statusIndicators.forEach((statusMsg) => {
            statusMsg.style.display = 'block';
            statusMsg.style.background = '#EFF6FF';
            statusMsg.style.color = '#1E40AF';
            statusMsg.textContent = '⏳ Compilando archivos locales y subiendo a GitHub Pages...';
        });

        try {
            const res = await fetch('/api/publish-github', { method: 'POST' });
            let data = {};
            try {
                data = await res.json();
            } catch (jsonErr) {
                data = { success: false, message: 'Respuesta del servidor no válida (' + res.status + ')' };
            }

            if (res.ok && data.success) {
                statusIndicators.forEach((statusMsg) => {
                    statusMsg.style.background = '#DCFCE7';
                    statusMsg.style.color = '#15803D';
                    statusMsg.textContent = '✅ ¡Web publicada con éxito! En unos minutos estará disponible en línea.';
                });
                if (typeof showAdminToast === 'function') showAdminToast('✅ Publicado exitosamente en GitHub Pages');
                alert('✅ ¡Web compilada y publicada exitosamente en GitHub Pages!');
            } else {
                const failReason = data.message || data.error || data.details || 'Error en el servidor al compilar o subir a GitHub.';
                throw new Error(failReason);
            }
        } catch (err) {
            console.error('Error publicando a GitHub:', err);
            let errMessage = '⚠️ Error al subir cambios a GitHub.';
            if (window.location.hostname.includes('github.io')) {
                errMessage = '⚠️ Para subir cambios a Internet, debés abrir el Panel de Administración local desde tu PC ejecutando "iniciar.bat". (Esta web en línea es solo lectura).';
            } else if (err.message) {
                errMessage = '⚠️ Error al publicar: ' + err.message;
            }

            statusIndicators.forEach((statusMsg) => {
                statusMsg.style.display = 'block';
                statusMsg.style.background = '#FEE2E2';
                statusMsg.style.color = '#B91C1C';
                statusMsg.textContent = errMessage;
            });
            if (typeof showAdminToast === 'function') showAdminToast('❌ Error al publicar cambios');
            alert(errMessage);
        } finally {
            isGithubPublishing = false;
            publishButtons.forEach((btn, index) => {
                btn.disabled = false;
                btn.style.pointerEvents = 'auto';
                btn.innerHTML = originalHtmls[index] || btn.innerHTML;
            });
        }
    });
}
window.initGithubPublishAdmin = initGithubPublishAdmin;

function initAdminUX20() {
    const mainTabBtn = document.getElementById('tab-btn-orders');
    if (!mainTabBtn) {
        adminUX20Initialized = false;
        return;
    }
    if (adminUX20Initialized) return;
    adminUX20Initialized = true;

    // Listener del botón para desplegar/contraer el sidebar lateral (estilo Mercado Libre)
    const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
    const adminSidebar = document.getElementById('admin-sidebar');
    if (btnToggleSidebar && adminSidebar) {
        btnToggleSidebar.addEventListener('click', () => {
            adminSidebar.classList.toggle('expanded');
            const isExpanded = adminSidebar.classList.contains('expanded');
            localStorage.setItem('adminSidebarExpanded', isExpanded ? 'true' : 'false');
        });
        if (localStorage.getItem('adminSidebarExpanded') === 'true') {
            adminSidebar.classList.add('expanded');
        }
    }

    // Leer la pestaña activa inicial desde la URL (?tab=...) o HASH (#tab)
    const urlParams = new URLSearchParams(window.location.search);
    const tabFromUrl = urlParams.get('tab') || window.location.hash.replace('#', '');
    if (tabFromUrl && ADMIN_TAB_TO_MASTER[tabFromUrl]) {
        currentAdminTab = tabFromUrl;
    }

    // Asegurar que la URL mantenga el parámetro de la pestaña actual
    updateAdminUrlTab(currentAdminTab);

    // Listeners directos en botones de sidebar para compatibilidad
    Object.values(ADMIN_MASTER_AREAS).forEach(area => {
        const btn = document.getElementById(area.btnId);
        if (btn) {
            btn.addEventListener('click', () => {
                window.switchAdminTab(area.defaultTab);
            });
        }
    });

    // Delegación global de clics para pestañas maestras, subpestañas y ancho del panel
    if (!window._adminNavigationDelegated) {
        window._adminNavigationDelegated = true;
        document.addEventListener('click', (e) => {
            // 1. Clic en botón del Sidebar
            const navBtn = e.target.closest('.admin-sidebar-btn, .admin-nav-btn');
            if (navBtn && navBtn.id && navBtn.id.startsWith('tab-btn-')) {
                const tabKey = navBtn.id.replace('tab-btn-', '');
                window.switchAdminTab(tabKey);
                return;
            }

            // 2. Clic en píldora de subpestaña maestra
            const subtabPill = e.target.closest('.admin-subtab-pill');
            if (subtabPill) {
                const targetTab = subtabPill.getAttribute('data-admin-subtab');
                if (targetTab) {
                    window.switchAdminTab(targetTab);
                }
                return;
            }

            // 3. Subpestañas internas de páginas
            const subtabBtn = e.target.closest('.admin-pill-tab');
            if (subtabBtn) {
                const targetSubtab = subtabBtn.getAttribute('data-subtab');
                if (targetSubtab && typeof switchAdminSubtab === 'function') switchAdminSubtab(targetSubtab);
                return;
            }

            // 4. Selector de ancho normal/completo
            const widthTab = e.target.closest('.admin-width-tab');
            if (widthTab) {
                const widthMode = widthTab.getAttribute('data-width') || 'normal';
                const container = document.getElementById('admin-layout-container') || document.querySelector('.admin-body-wrapper') || document.getElementById('view-admin');
                if (container) {
                    container.classList.toggle('width-full', widthMode === 'full');
                }
                if (container) {
                    container.className = `admin-layout width-${widthMode}`;
                }
                document.querySelectorAll('.admin-width-tab').forEach(b => {
                    if (b === widthTab) b.classList.add('active');
                    else b.classList.remove('active');
                });
                return;
            }
        });
    }

    // Botón de retroceso de productos a categorías (delegación global para soportar carga diferida de view-catalog.html)
    if (!window._backToCategoriesBound) {
        window._backToCategoriesBound = true;
        document.addEventListener('click', (e) => {
            const btnBack = e.target.closest('#btn-back-to-categories');
            if (!btnBack) return;
            currentAdminPhase = 'categories';
            if (typeof renderAdminUX === 'function') renderAdminUX();
        });
    }

    // Inicializar sub-módulos si ya están presentes
    if (typeof window.initSettingsAdmin === 'function') window.initSettingsAdmin();
    if (typeof window.initPagesGroupingAdmin === 'function') window.initPagesGroupingAdmin();
    if (typeof window.initMaintenanceAdmin === 'function') window.initMaintenanceAdmin();
    if (typeof window.initCategoriesFormAdmin === 'function') window.initCategoriesFormAdmin();
    if (typeof window.initProductsAdmin === 'function') window.initProductsAdmin();
    if (typeof window.initAdminOffers === 'function') window.initAdminOffers();
    if (typeof window.initPagesAdmin === 'function') window.initPagesAdmin();
    if (typeof window.initSocialLinksAdmin === 'function') window.initSocialLinksAdmin();
    if (typeof window.initThemeAdmin === 'function') window.initThemeAdmin();
    if (typeof window.initGithubPublishAdmin === 'function') window.initGithubPublishAdmin();
    if (typeof window.initMayoristaAdmin === 'function') window.initMayoristaAdmin();
    if (typeof window.initVacationAdmin === 'function') window.initVacationAdmin();
    if (typeof window.initNotificationsAdmin === 'function') window.initNotificationsAdmin();
}

    async function renderAdminDashboard() {
        // Calcular totales
        const totalCategories = sessionProducts.length;
        let totalProducts = 0;
        sessionProducts.forEach(cat => {
            totalProducts += (cat.products || []).length;
        });

        const activeThemeName = window.activeTheme || 'classic';
        const themeLabels = {
            classic: "🌲 Madera Clásica",
            sobrio: "⚫ Sobrio V1",
            mundial: "⚽ Mes Mundialista",
            navidad: "🎅 Navidad",
            halloween: "🎃 Halloween",
            valentin: "💖 San Valentín",
            imperial: "✨ Elegancia Imperial"
        };
        const themeLabel = themeLabels[activeThemeName] || activeThemeName;

        // Renderizar estadísticas estáticas
        const catStat = document.getElementById('stat-total-categories');
        const prodStat = document.getElementById('stat-total-products');
        const themeStat = document.getElementById('stat-active-theme');
        const viewsStat = document.getElementById('stat-total-views');

        if (catStat) catStat.textContent = totalCategories;
        if (prodStat) prodStat.textContent = totalProducts;
        if (themeStat) themeStat.textContent = themeLabel;

        // Buscar visitas acumuladas del servidor
        let viewsMap = {};
        let totalViews = 0;
        try {
            const res = await fetch('/api/views');
            if (res.ok) {
                viewsMap = await res.json();
                Object.values(viewsMap).forEach(v => {
                    totalViews += (v || 0);
                });
            }
        } catch (e) {
            console.error('Error al obtener estadísticas de visitas:', e);
        }
        if (viewsStat) viewsStat.textContent = totalViews;

        // Renderizar lista de productos más populares
        const topProductsList = document.getElementById('dashboard-top-products-list');
        if (!topProductsList) return;

        // Armar array con las visitas de cada producto
        let productsWithViews = [];
        sessionProducts.forEach(cat => {
            (cat.products || []).forEach(prod => {
                const viewsCount = viewsMap[prod.id] || 0;
                productsWithViews.push({
                    id: prod.id,
                    title: prod.title,
                    categoryName: cat.name,
                    image: prod.image,
                    views: viewsCount
                });
            });
        });

        // Ordenar descendentemente por visitas y tomar los top 5
        productsWithViews.sort((a, b) => b.views - a.views);
        const topProducts = productsWithViews.filter(p => p.views > 0).slice(0, 5);

        if (topProducts.length === 0) {
            topProductsList.innerHTML = `
                <div class="dashboard-empty-state">
                    <span class="material-symbols-outlined">monitoring</span>
                    <p>No hay visitas registradas todavía.</p>
                </div>
            `;
        } else {
            topProductsList.innerHTML = '';
            const maxViews = topProducts[0]?.views || 1;
            topProducts.forEach(p => {
                const item = document.createElement('div');
                item.className = 'popular-item';
                
                const imgUrl = Array.isArray(p.image) ? p.image[0] : (p.image || 'img/logo_provisional.png');
                const percent = (p.views / maxViews) * 100;

                item.innerHTML = `
                    <div class="popular-thumb" style="background-image: url('${imgUrl}');"></div>
                    <div class="popular-meta">
                        <h4 class="popular-title" title="${p.title}">${p.title}</h4>
                        <span class="popular-category">${p.categoryName}</span>
                        <div class="popularity-bar-container">
                            <div class="popularity-bar-fill" style="width: 0%;" data-width="${percent}"></div>
                        </div>
                    </div>
                    <div class="popular-views">
                        <span class="material-symbols-outlined">visibility</span>
                        <strong>${p.views}</strong>
                    </div>
                `;
                topProductsList.appendChild(item);
            });
        }

        // Renderizar lista de visitas por categoría
        const categoriesViewsList = document.getElementById('dashboard-categories-views-list');
        if (categoriesViewsList) {
            // Calcular visitas por categoría
            let categoryViewsMap = {};
            let maxCategoryViews = 0;
            let totalCatViewsSum = 0;

            sessionProducts.forEach(cat => {
                let catViewsSum = 0;
                (cat.products || []).forEach(prod => {
                    catViewsSum += (viewsMap[prod.id] || 0);
                });
                if (catViewsSum > 0) {
                    categoryViewsMap[cat.name] = {
                        name: cat.name,
                        image: cat.image,
                        views: catViewsSum
                    };
                    totalCatViewsSum += catViewsSum;
                    if (catViewsSum > maxCategoryViews) {
                        maxCategoryViews = catViewsSum;
                    }
                }
            });

            const sortedCategories = Object.values(categoryViewsMap).sort((a, b) => b.views - a.views);

            if (sortedCategories.length === 0) {
                categoriesViewsList.innerHTML = `
                    <div class="dashboard-empty-state">
                        <span class="material-symbols-outlined">pie_chart</span>
                        <p>No hay visitas registradas todavía.</p>
                    </div>
                `;
            } else {
                categoriesViewsList.innerHTML = '';
                sortedCategories.forEach(c => {
                    const item = document.createElement('div');
                    item.className = 'popular-item';
                    const imgUrl = Array.isArray(c.image) ? c.image[0] : (c.image || 'img/logo_provisional.png');
                    const percent = maxCategoryViews > 0 ? (c.views / maxCategoryViews) * 100 : 0;
                    const totalPercent = totalCatViewsSum > 0 ? Math.round((c.views / totalCatViewsSum) * 100) : 0;

                    item.innerHTML = `
                        <div class="popular-thumb" style="background-image: url('${imgUrl}');"></div>
                        <div class="popular-meta">
                            <div style="display:flex; justify-content:space-between; align-items:center;">
                                <h4 class="popular-title" title="${c.name}">${c.name}</h4>
                                <span style="font-size:0.72rem; font-weight:700; color:var(--text-muted);">${totalPercent}% del total</span>
                            </div>
                            <div class="popularity-bar-container">
                                <div class="popularity-bar-fill" style="width: 0%;" data-width="${percent}"></div>
                            </div>
                        </div>
                        <div class="popular-views" style="background: rgba(49, 130, 206, 0.1); color: #3182CE;">
                            <span class="material-symbols-outlined">folder</span>
                            <strong>${c.views}</strong>
                        </div>
                    `;
                    categoriesViewsList.appendChild(item);
                });
            }
        }

        // Gatillar la animación de barras de progreso después de inyectar en el DOM
        setTimeout(() => {
            document.querySelectorAll('.popularity-bar-fill').forEach(bar => {
                const targetWidth = bar.getAttribute('data-width');
                if (targetWidth) {
                    bar.style.width = targetWidth + '%';
                }
            });
        }, 100);
    }


    function switchAdminSubtab(subtabId) {
        const subtabBtns = document.querySelectorAll('.admin-pill-tab');
        subtabBtns.forEach(btn => {
            if (btn.getAttribute('data-subtab') === subtabId) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });

        const subviews = ['page-home', 'page-categories', 'page-avisos', 'page-nosotros', 'page-cart', 'page-videos', 'page-catalogo', 'page-search', 'page-mayorista'];
        subviews.forEach(key => {
            const el = document.getElementById(`subview-${key}`);
            if (el) {
                el.style.display = (key === subtabId) ? 'block' : 'none';
            }
        });
    }


function renderAdminUX() {
    initAdminUX20();

    // Verificación RBAC en vivo al renderizar el Panel Admin
    if (window.AdminAuth && typeof window.AdminAuth.isAuthenticated === 'function' && !window.AdminAuth.isAuthenticated()) {
        if (typeof window.navigateToView === 'function') window.navigateToView('view-home');
        return;
    }

    // Asegurar lectura de URL en cada renderizado
    const urlParams = new URLSearchParams(window.location.search);
    const tabFromUrl = urlParams.get('tab') || window.location.hash.replace('#', '');
    if (tabFromUrl && ADMIN_TAB_TO_MASTER[tabFromUrl]) {
        currentAdminTab = tabFromUrl;
    }

    const canTab = (key) => {
        if (!window.AdminAuth || typeof window.AdminAuth.canAccessAdminTab !== 'function') return true;
        return window.AdminAuth.canAccessAdminTab(key);
    };

    if (!canTab(currentAdminTab)) {
        const fallback = (window.AdminAuth && typeof window.AdminAuth.getFirstAllowedAdminTab === 'function')
            ? window.AdminAuth.getFirstAllowedAdminTab()
            : null;
        if (!fallback) {
            if (typeof window.navigateToView === 'function') window.navigateToView('view-home');
            return;
        }
        currentAdminTab = fallback;
        updateAdminUrlTab(currentAdminTab);
    }

    const currentMasterKey = ADMIN_TAB_TO_MASTER[currentAdminTab] || 'sales';
    const masterArea = ADMIN_MASTER_AREAS[currentMasterKey] || ADMIN_MASTER_AREAS.sales;

    // 1. Control visual y RBAC de los 5 botones maestros en el Sidebar
    Object.values(ADMIN_MASTER_AREAS).forEach(area => {
        const btn = document.getElementById(area.btnId);
        if (btn) {
            const hasAnyAllowedTab = area.tabs.some(t => canTab(t.key));
            btn.style.display = hasAnyAllowedTab ? '' : 'none';
            if (area.id === currentMasterKey) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        }
    });

    // Ocultar botones de Publicar Web si el rol no tiene permiso de 'settings'
    const canPublish = !window.AdminAuth || typeof window.AdminAuth.hasPermission !== 'function' || window.AdminAuth.hasPermission('settings');
    document.querySelectorAll('.btn-publish-trigger, #admin-github-publish-btn, #dashboard-github-publish-btn, #maintenance-publish-btn').forEach(btn => {
        btn.style.display = canPublish ? '' : 'none';
    });

    // 2. Renderizar barra superior de subpestañas (#admin-subtabs-bar) filtrada por permisos RBAC
    const subtabsBar = document.getElementById('admin-subtabs-bar');
    const pillsContainer = document.getElementById('admin-subtab-pills');
    if (subtabsBar && pillsContainer) {
        const allowedTabs = masterArea.tabs.filter(tab => canTab(tab.key));
        subtabsBar.style.display = allowedTabs.length > 0 ? 'block' : 'none';
        pillsContainer.innerHTML = allowedTabs.map(tab => {
            const isActive = (tab.key === currentAdminTab);
            return `<button type="button" class="admin-subtab-pill ${isActive ? 'active' : ''}" data-admin-subtab="${tab.key}">
                <span class="material-symbols-outlined">${tab.icon}</span>
                <span>${tab.label}</span>
            </button>`;
        }).join('');
    }

    // 3. Título dinámico del Topbar e ícono
    const tabNames = {
        orders: { title: 'Gestión de Pedidos', icon: 'description' },
        quotes: { title: 'Generador de Presupuestos', icon: 'request_quote' },
        catalog: { title: 'Catálogo de Productos', icon: 'inventory_2' },
        'bulk-edit': { title: 'Editor Masivo de Precios & Productos', icon: 'table_chart' },
        offers: { title: 'Ofertas & Combos', icon: 'local_offer' },
        'ml-importer': { title: 'Importador de Mercado Libre', icon: 'storefront' },
        'ml-matcher': { title: 'Vinculador Visual ML & Variantes', icon: 'link' },
        'id-registry': { title: 'Base de IDs Multi-Plataforma', icon: 'fingerprint' },
        tnube: { title: 'Exportador Tiendanube', icon: 'cloud_upload' },
        cortes: { title: 'Cortes de Madera & Precios', icon: 'carpenter' },
        cajones: { title: 'Cajones CrossFit & Pliométricos', icon: 'sports_gymnastics' },
        payments: { title: 'Métodos & Pasarelas de Pago', icon: 'payments' },
        pages: { title: 'Diseño de Páginas', icon: 'view_quilt' },
        routes: { title: 'Glosario de Páginas & Atajos URL', icon: 'alt_route' },
        notifications: { title: 'Centro de Notificaciones', icon: 'notifications_active' },
        settings: { title: 'Configuración General', icon: 'tune' },
        shipping: { title: 'Envíos & Zonas Tarifarias', icon: 'local_shipping' },
        users: { title: 'Usuarios & Permisos', icon: 'group' },
        dashboard: { title: 'Panel de Control', icon: 'dashboard' }
    };

    const currentTabInfo = tabNames[currentAdminTab] || { title: masterArea.name, icon: masterArea.icon };
    const topbarTitleEl = document.getElementById('admin-topbar-title');
    const topbarIconEl = document.getElementById('admin-topbar-icon');
    if (topbarTitleEl) topbarTitleEl.textContent = currentTabInfo.title;
    if (topbarIconEl) topbarIconEl.textContent = currentTabInfo.icon;

        const viewIds = {
            dashboard: 'admin-dashboard-view',
            settings: 'admin-settings-view',
            catalog: 'admin-catalog-view',
            'ml-importer': 'admin-ml-importer-view',
            'ml-matcher': 'admin-ml-matcher-view',
            'id-registry': 'admin-id-registry-view',
            'tnube': 'admin-tnube-view',
            'bulk-edit': 'admin-bulk-edit-view',
            offers: 'admin-offers-view',
            reviews: 'admin-reviews-view',
            shipping: 'admin-shipping-view',
            cortes: 'admin-cortes-view',
            cajones: 'admin-cajones-view',
            payments: 'admin-payments-view',
            pages: 'admin-pages-view',
            routes: 'admin-routes-view',
            notifications: 'admin-notifications-view',
            orders: 'admin-orders-view',
            quotes: 'admin-quotes-view',
            users: 'admin-users-view',
            'audit-log': 'admin-audit-log-view',
            'inventory-v3': 'admin-inventory-v3-view'
        };

        Object.entries(viewIds).forEach(([key, id]) => {
            const container = document.getElementById(id);
            if (container) {
                container.style.display = (currentAdminTab === key) ? 'block' : 'none';
            }
        });

        // Renderizado dinámico y lógica de cada sección activa
        if (currentAdminTab === 'dashboard') {
            renderAdminDashboard();
            populateAdminTheme();
            if (typeof window.populateAdminVacation === 'function') window.populateAdminVacation();
        } else if (currentAdminTab === 'bulk-edit') {
            if (typeof window.initBulkEditAdmin === 'function') {
                window.initBulkEditAdmin();
            }
        } else if (currentAdminTab === 'offers') {
            if (typeof window.renderAdminOffers === 'function') {
                window.renderAdminOffers();
            }
        } else if (currentAdminTab === 'reviews') {
            if (typeof window.renderAdminReviews === 'function') {
                window.renderAdminReviews();
            }
        } else if (currentAdminTab === 'shipping') {
            if (typeof window.renderAdminShipping === 'function') {
                window.renderAdminShipping();
            }
        } else if (currentAdminTab === 'cortes') {
            if (typeof window.loadCortesConfigToUI === 'function') {
                window.loadCortesConfigToUI();
            }
        } else if (currentAdminTab === 'cajones') {
            if (typeof window.loadCajonesConfigToUI === 'function') {
                window.loadCajonesConfigToUI();
            }
        } else if (currentAdminTab === 'payments') {
            if (typeof window.renderAdminPayments === 'function') {
                window.renderAdminPayments();
            }
        } else if (currentAdminTab === 'orders') {
            try {
                const ordIframe = document.getElementById('admin-orders-iframe');
                if (ordIframe && ordIframe.contentWindow && typeof ordIframe.contentWindow.refreshOrdersFromCloud === 'function') {
                    ordIframe.contentWindow.refreshOrdersFromCloud();
                }
            } catch (_) {}
            if (typeof window.initOrdersIframeAutoHeight === 'function') {
                setTimeout(window.initOrdersIframeAutoHeight, 100);
                setTimeout(window.initOrdersIframeAutoHeight, 500);
            }

        } else if (currentAdminTab === 'quotes') {
            if (typeof window.renderAdminQuotes === 'function') {
                window.renderAdminQuotes();
            }
        } else if (currentAdminTab === 'users') {
            if (typeof window.renderAdminUsers === 'function') {
                window.renderAdminUsers();
            }
        } else if (currentAdminTab === 'audit-log') {
            if (typeof window.renderAdminAuditLog === 'function') {
                window.renderAdminAuditLog();
            }
        } else if (currentAdminTab === 'inventory-v3') {
            if (typeof window.renderAdminInventoryV3 === 'function') {
                window.renderAdminInventoryV3();
            }
        } else if (currentAdminTab === 'id-registry') {
            if (typeof window.initIdRegistryAdmin === 'function') {
                window.initIdRegistryAdmin();
            }
        } else if (currentAdminTab === 'ml-matcher') {
            if (typeof window.initMlMatcherAdmin === 'function') {
                window.initMlMatcherAdmin();
            }
        } else if (currentAdminTab === 'tnube' && window.AdminTnubeModule) {
            window.AdminTnubeModule.init();
        } else if (currentAdminTab === 'notifications') {
            if (typeof window.renderNotificationsAdminTab === 'function') {
                window.renderNotificationsAdminTab();
            }
        } else if (currentAdminTab === 'routes') {
            if (typeof window.renderRoutesAdminTab === 'function') {
                window.renderRoutesAdminTab();
            }
        }

        if (currentAdminTab === 'catalog') {
            const categoriesView = document.getElementById('admin-categories-view');
            const productsView = document.getElementById('admin-products-view');

            if (currentAdminPhase === 'categories') {
                if (categoriesView) categoriesView.style.display = 'block';
                if (productsView) productsView.style.display = 'none';
                if (typeof renderAdminTree === 'function') renderAdminTree();
            } else if (currentAdminPhase === 'products') {
                if (categoriesView) categoriesView.style.display = 'none';
                if (productsView) productsView.style.display = 'block';

                // Sincronizar selector de categorías
                const filterSelect = document.getElementById('admin-category-filter');
                if (filterSelect && Array.isArray(sessionProducts)) {
                    filterSelect.innerHTML = '<option value="all">Todas las categorías</option>';
                    sessionProducts.forEach(cat => {
                        const opt = document.createElement('option');
                        opt.value = cat.id;
                        opt.textContent = cat.name;
                        if (cat.id === selectedCategoryIdForProducts) opt.selected = true;
                        filterSelect.appendChild(opt);
                    });
                }

                if (typeof renderAdminProducts === 'function') renderAdminProducts();
            }
        } else if (currentAdminTab === 'pages') {
            renderAdminConfig();
            if (window.renderAdminHomeSectionsList) window.renderAdminHomeSectionsList();
            if (window.renderAdminViewBuilderList) window.renderAdminViewBuilderList();
            renderAdminNosotrosList();
            populateAdminSocialLinks();

            // Sincronizar subvista activa
            const activeBtn = document.querySelector('.admin-pill-tab.active');
            const activeSubtab = activeBtn ? activeBtn.getAttribute('data-subtab') : 'page-home';
            switchAdminSubtab(activeSubtab);
        }
    }

    window.initOrdersIframeAutoHeight = function() {
        const iframe = document.getElementById('admin-orders-iframe');
        if (!iframe) return;
        try {
            if (iframe.contentWindow && iframe.contentWindow.document && iframe.contentWindow.document.body) {
                const doc = iframe.contentWindow.document;
                const h = Math.max(doc.body.scrollHeight, doc.body.offsetHeight, doc.documentElement.scrollHeight);
                if (h > 200) {
                    iframe.style.height = (h + 40) + 'px';
                }
            }
        } catch(e) {}
    };

    window.addEventListener('message', (e) => {
        if (e.data && e.data.action === 'adminAccessRevoked') {
            if (window.AdminAuth && typeof window.AdminAuth.syncUsersFromCloud === 'function') {
                window.AdminAuth.syncUsersFromCloud(true).catch(() => {});
            }
            if (typeof window.navigateToView === 'function') {
                window.navigateToView('view-home');
            }
            return;
        }
        if (e.data && e.data.action === 'openProductEditor' && e.data.productId) {
            if (typeof window.openProductEditorById === 'function') {
                window.openProductEditorById(e.data.productId);
            }
            return;
        }
        if (e.data && e.data.action === 'scrollOrdersToTop') {
            const adminMain = document.querySelector('.admin-main');
            const ordersSection = document.getElementById('admin-orders-view');
            if (ordersSection) {
                ordersSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } else if (adminMain) {
                adminMain.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        }
    });

    window.initMlMatcherAdmin = function(forceReload) {
        let viewEl = document.getElementById('admin-ml-matcher-view');
        if (!viewEl) {
            const mainContainer = document.getElementById('admin-main-container');
            if (mainContainer) {
                const tpl = document.createElement('div');
                tpl.innerHTML = `
                    <div id="admin-ml-matcher-view" class="admin-section-view" style="display: block; padding: 0;">
                        <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin-bottom: 8px;">
                            <button type="button" class="btn-outline" style="width: auto; max-width: none; white-space: nowrap; padding: 0.35rem 0.75rem; font-size: 0.76rem; display: inline-flex; align-items: center; gap: 4px;" onclick="window.reloadMlMatcherIframe && window.reloadMlMatcherIframe()">
                                <span class="material-symbols-outlined" style="font-size: 16px;">refresh</span>
                                <span>Recargar datos</span>
                            </button>
                            <a href="/apps/ml-matcher.html" target="_blank" class="btn-outline" style="width: auto; max-width: none; white-space: nowrap; padding: 0.35rem 0.75rem; font-size: 0.76rem; display: inline-flex; align-items: center; gap: 4px; text-decoration: none;">
                                <span class="material-symbols-outlined" style="font-size: 16px;">open_in_new</span>
                                <span>Pantalla completa</span>
                            </a>
                        </div>
                        <div id="admin-ml-matcher-local-warning" style="display: none; padding: 1.4rem; background: #fffbeb; border: 1.5px solid #f59e0b; border-radius: 12px; color: #92400e; font-size: 0.9rem; line-height: 1.5;">
                            <strong>⚠️ Herramienta de uso local:</strong> el Vinculador Visual ML lee el Excel local y guarda directo en <code>products-data.js</code> a través de <code>iniciar.bat</code>. Abrí el panel desde <code>http://localhost:7000</code> para usarlo.
                        </div>
                        <div id="admin-ml-matcher-frame-wrap" style="border: 1px solid #cbd5e1; border-radius: 12px; overflow: hidden; background: #f1f5f9;">
                            <iframe id="admin-ml-matcher-iframe"
                                    title="Vinculador Visual La Tarima - Mercado Libre"
                                    style="width: 100%; height: calc(100vh - 115px); min-height: 820px; border: none; display: block; background: #f1f5f9;"></iframe>
                        </div>
                    </div>
                `;
                viewEl = tpl.firstElementChild;
                mainContainer.appendChild(viewEl);
            }
        }
        if (viewEl) viewEl.style.display = 'block';

        const iframe = document.getElementById('admin-ml-matcher-iframe');
        const wrap = document.getElementById('admin-ml-matcher-frame-wrap');
        const warn = document.getElementById('admin-ml-matcher-local-warning');
        if (!iframe || !wrap) return;

        const host = window.location.hostname || '';
        const isLocal = host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.') || host.startsWith('10.');
        if (!isLocal) {
            wrap.style.display = 'none';
            if (warn) warn.style.display = 'block';
            return;
        }
        if (warn) warn.style.display = 'none';
        wrap.style.display = 'block';
        if (forceReload || !iframe.getAttribute('src')) {
            iframe.setAttribute('src', '/apps/ml-matcher.html?embed=1&t=' + Date.now());
        }
    };

    window.reloadMlMatcherIframe = function() {
        window.initMlMatcherAdmin(true);
    };

    window.openProductEditorById = async function(productId) {
        if (!productId) return;
        if (typeof window.ensureAdminAreaLoaded === 'function') {
            await window.ensureAdminAreaLoaded('catalog');
        }
        const cats = window.sessionProducts || (typeof productsData !== 'undefined' ? productsData : []);
        const targetId = String(productId).trim();
        let foundCatIdx = -1;
        let foundProd = null;
        for (let i = 0; i < cats.length; i++) {
            const prods = cats[i] && Array.isArray(cats[i].products) ? cats[i].products : [];
            const match = prods.find(p => p && String(p.id).trim() === targetId);
            if (match) {
                foundCatIdx = i;
                foundProd = match;
                break;
            }
        }
        if (foundProd && typeof window.openProductForm === 'function') {
            window.openProductForm(foundCatIdx, foundProd);
        } else if (typeof window.showToast === 'function') {
            window.showToast('No se encontró el producto para editar (ID: ' + targetId + ')');
        }
    };


