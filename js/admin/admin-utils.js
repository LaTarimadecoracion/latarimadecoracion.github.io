// js/admin-utils.js
// --- ADMIN UTILS MODULE ---

window.safeAdminRun = function(fn) {
    return function(...args) {
        try {
            return fn.apply(this, args);
        } catch (error) {
            console.error('[Admin Fault Tolerance] Excepción capturada en la administración:', error);
            alert('Ocurrió un error en el panel de administración. Revisa la consola.');
        }
    };
};

    function showAdminToast(msg) {
        let toast = document.getElementById('admin-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'admin-toast';
            toast.className = 'admin-toast';
            document.body.appendChild(toast);
        }
        toast.textContent = msg;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 2500);
    }

    // ═════════════════════════════════════════════════
    //  ADMIN — Link Icon Modal (Nuevo)
    // ═════════════════════════════════════════════════
    let currentRowEditingLink = null;

    // Lógica para cambiar el tamaño/resolución del modal del producto
    function applyModalSize(size) {
        const modalContent = document.getElementById('admin-product-modal-content');
        if (!modalContent) return;
        modalContent.classList.remove('size-sm', 'size-md', 'size-lg');
        modalContent.classList.add(`size-${size}`);

        const sizeTabs = document.querySelectorAll('.modal-size-tab');
        sizeTabs.forEach(tab => {
            if (tab.getAttribute('data-size') === size) {
                tab.classList.add('active');
                tab.style.background = '#FFF';
                tab.style.fontWeight = '600';
                tab.style.color = 'var(--text-main)';
            } else {
                tab.classList.remove('active');
                tab.style.background = 'transparent';
                tab.style.fontWeight = '500';
                tab.style.color = '#64748B';
            }
        });
    }

    // Cargar la preferencia de resolución guardada cuando el DOM está listo
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            const savedSize = localStorage.getItem('adminProductModalSize') || 'sm';
            applyModalSize(savedSize);
        });
    } else {
        const savedSize = localStorage.getItem('adminProductModalSize') || 'sm';
        applyModalSize(savedSize);
    }

    // Delegación global de eventos para modales y elementos dinámicos
    document.addEventListener('click', (e) => {
        // Cancelar edición de producto
        if (e.target && e.target.closest('#btn-cancel-product')) {
            const modal = document.getElementById('admin-product-modal');
            if (modal) modal.style.display = 'none';
        }

        // Pestañas de tamaño de modal de producto
        const sizeTab = e.target && e.target.closest('.modal-size-tab');
        if (sizeTab) {
            const size = sizeTab.getAttribute('data-size');
            applyModalSize(size);
            localStorage.setItem('adminProductModalSize', size);
        }

        // Modal de edición de links - Cancelar
        if (e.target && e.target.closest('#btn-cancel-link-modal')) {
            const linkModal = document.getElementById('admin-link-modal');
            if (linkModal) linkModal.style.display = 'none';
            currentRowEditingLink = null;
        }

        // Modal de edición de links - Guardar
        if (e.target && e.target.closest('#btn-save-link-modal')) {
            if (currentRowEditingLink) {
                const linkLabelInput = document.getElementById('admin-link-label');
                const newLabel = linkLabelInput ? linkLabelInput.value.trim() : '';
                const selectedIconEl = document.querySelector('input[name="admin_link_icon"]:checked');
                const selectedIcon = selectedIconEl ? selectedIconEl.value : 'local_shipping';
                const highlightEl = document.getElementById('admin-link-highlight');
                const isHighlight = highlightEl ? highlightEl.checked : false;

                currentRowEditingLink.dataset.linkLabel = newLabel;
                currentRowEditingLink.dataset.iconType = selectedIcon;
                currentRowEditingLink.dataset.highlight = isHighlight ? 'true' : 'false';
            }
            const linkModal = document.getElementById('admin-link-modal');
            if (linkModal) linkModal.style.display = 'none';
            currentRowEditingLink = null;
        }
    });

    // Helper: Encontrar el elemento más cercano para arrastrar y soltar (Drag and Drop)

// Helper global: Encontrar el elemento más cercano para arrastrar y soltar (Drag and Drop)
window.getDragAfterElement = function(container, y, selector = '.product-admin-row') {
    const draggableElements = [...container.querySelectorAll(`${selector}:not(.dragging)`)];
    return draggableElements.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        if (offset < 0 && offset > closest.offset) {
            return { offset: offset, element: child };
        } else {
            return closest;
        }
    }, { offset: Number.NEGATIVE_INFINITY }).element;
};

// =========================================================================
// AUDITORÍA DINÁMICA DE PUBLICACIONES (Creación y Modificaciones)
// =========================================================================
(function () {
    const MAX_AUDIT_MODIFICATIONS = 50;

    function pad2(n) {
        return String(n).padStart(2, '0');
    }

    function buildTimestampParts(ts) {
        const ms = (typeof ts === 'number' && !isNaN(ts) && ts > 0) ? ts : Date.now();
        const d = new Date(ms);
        const day = d.getDate();
        const month = d.getMonth() + 1;
        const year = d.getFullYear();
        const hours = d.getHours();
        const minutes = d.getMinutes();
        const seconds = d.getSeconds();
        return {
            timestamp: ms,
            day,
            month,
            year,
            hours,
            minutes,
            seconds,
            date: `${pad2(day)}/${pad2(month)}/${year}`,
            time: `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`
        };
    }

    function getActor() {
        try {
            const u = (window.AdminAuth && typeof window.AdminAuth.getCurrentUser === 'function')
                ? window.AdminAuth.getCurrentUser()
                : null;
            if (u && (u.nombre || u.email)) {
                return {
                    nombre: String(u.nombre || u.email || 'Admin').trim(),
                    email: String(u.email || '').trim(),
                    role: String(u.role || 'admin').trim()
                };
            }
        } catch (_) {}
        return { nombre: 'Admin Local', email: '', role: 'admin' };
    }

    function escHtml(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function normalizeAudit(product) {
        if (!product || typeof product !== 'object') return { created: null, modifications: [] };
        const existing = (product.audit && typeof product.audit === 'object') ? product.audit : {};
        let created = (existing.created && typeof existing.created === 'object') ? existing.created : null;
        if (!created) {
            const legacyTs = product.createdAt || product.created_at ||
                (typeof window.getProductCreationTimestamp === 'function' ? window.getProductCreationTimestamp(product) : null);
            if (legacyTs && legacyTs > 0) {
                created = Object.assign(buildTimestampParts(legacyTs), {
                    user: { nombre: 'Registro previo', email: '', role: '' },
                    source: 'Histórico'
                });
            }
        }
        const modifications = Array.isArray(existing.modifications)
            ? existing.modifications.filter(m => m && typeof m === 'object').slice(0, MAX_AUDIT_MODIFICATIONS)
            : [];
        return { created, modifications };
    }

    function stampCreated(product, source = 'Editor de Producto', explicitTs = null) {
        if (!product || typeof product !== 'object') return product;
        const ts = explicitTs || product.createdAt || Date.now();
        product.createdAt = ts;
        product.lastPublicChangeAt = ts;
        product.lastPublicChangeType = 'nuevo';
        const parts = buildTimestampParts(ts);
        const existingMods = (product.audit && Array.isArray(product.audit.modifications))
            ? product.audit.modifications.slice(0, MAX_AUDIT_MODIFICATIONS)
            : [];
        product.audit = {
            created: Object.assign(parts, {
                user: getActor(),
                source: String(source || 'Editor de Producto')
            }),
            modifications: existingMods
        };
        return product;
    }

    function detectCarouselRelevantChangeType(changes = []) {
        if (!Array.isArray(changes) || changes.length === 0) return null;
        const joined = changes.join(' | ').toLowerCase();
        if (/descuento|oferta/.test(joined)) return 'oferta';
        if (/foto|im[aá]gen/.test(joined)) return 'fotos';
        if (/env[ií]o/.test(joined)) return 'envio';
        if (/precio|variantes/.test(joined)) return 'precio';
        return null;
    }

    function safeJson(v) {
        try { return JSON.stringify(v ?? null); } catch (_) { return ''; }
    }

    function computeDiffSummary(oldProd, newProd) {
        if (!oldProd || !newProd) return ['Edición de publicación'];
        const changes = [];
        if ((oldProd.title || '').trim() !== (newProd.title || '').trim()) changes.push('Título');
        if ((oldProd.description || '').trim() !== (newProd.description || '').trim()) changes.push('Descripción');
        if ((oldProd.visible !== false) !== (newProd.visible !== false)) {
            changes.push(newProd.visible === false ? 'Ocultado' : 'Publicado / Visible');
        }
        if ((oldProd.primaryCatId || '') !== (newProd.primaryCatId || '') || safeJson(oldProd.categories || []) !== safeJson(newProd.categories || [])) {
            changes.push('Categorías');
        }
        if (safeJson(oldProd.acabados_groups || []) !== safeJson(newProd.acabados_groups || [])) {
            // Distinguir si cambiaron precios/variantes o fotos/acabados
            const oldGroups = Array.isArray(oldProd.acabados_groups) ? oldProd.acabados_groups : [];
            const newGroups = Array.isArray(newProd.acabados_groups) ? newProd.acabados_groups : [];
            const stripImgs = (gs) => gs.map(g => ({
                n: g.acabado_name,
                v: (g.medidas_variants || []).map(m => ({ m: m.medida, p: m.price, c: m.cost_price, h: m.hidden, sp: m.showPrice, l: m.link }))
            }));
            const onlyImgs = (gs) => gs.map(g => ({ cov: g.cover_image, list: g.images_list }));
            if (safeJson(stripImgs(oldGroups)) !== safeJson(stripImgs(newGroups))) changes.push('Variantes / Precios');
            if (safeJson(onlyImgs(oldGroups)) !== safeJson(onlyImgs(newGroups))) changes.push('Fotos / Imágenes');
            if (!changes.includes('Variantes / Precios') && !changes.includes('Fotos / Imágenes')) changes.push('Acabados');
        }
        if (safeJson(oldProd.shippingConfig || {}) !== safeJson(newProd.shippingConfig || {})) changes.push('Envío');
        if (safeJson(oldProd.paymentConfig || {}) !== safeJson(newProd.paymentConfig || {})) changes.push('Medios de pago');
        if (safeJson(oldProd.quantityDiscounts || []) !== safeJson(newProd.quantityDiscounts || [])) changes.push('Descuentos por cantidad');
        if (safeJson(oldProd.tags || []) !== safeJson(newProd.tags || [])) changes.push('Etiquetas');
        if ((oldProd.video || '') !== (newProd.video || '')) changes.push('Video');
        if ((oldProd.material || '') !== (newProd.material || '') ||
            (oldProd.espesor || '') !== (newProd.espesor || '') ||
            (oldProd.armado || '') !== (newProd.armado || '') ||
            (oldProd.specs_extra || '') !== (newProd.specs_extra || '')) {
            changes.push('Especificaciones técnicas');
        }
        if (safeJson(oldProd.optional_variant || null) !== safeJson(newProd.optional_variant || null)) changes.push('Variante opcional');
        return changes.length > 0 ? changes : ['Edición general'];
    }

    function recordModification(product, opts = {}) {
        if (!product || typeof product !== 'object') return product;
        const audit = normalizeAudit(product);
        const parts = buildTimestampParts(opts.timestamp || Date.now());
        let changes = [];
        if (Array.isArray(opts.summary) && opts.summary.length > 0) {
            changes = opts.summary.map(s => String(s)).filter(Boolean);
        } else if (typeof opts.summary === 'string' && opts.summary.trim()) {
            changes = [opts.summary.trim()];
        } else if (opts.oldProd) {
            changes = computeDiffSummary(opts.oldProd, product);
        } else {
            changes = ['Edición general'];
        }

        const entry = Object.assign(parts, {
            user: getActor(),
            source: String(opts.source || 'Editor de Producto'),
            changes
        });

        audit.modifications.unshift(entry);
        if (audit.modifications.length > MAX_AUDIT_MODIFICATIONS) {
            audit.modifications = audit.modifications.slice(0, MAX_AUDIT_MODIFICATIONS);
        }
        product.audit = audit;
        product.last_modified = parts.timestamp;
        const relevantType = detectCarouselRelevantChangeType(changes);
        if (relevantType) {
            product.lastPublicChangeAt = parts.timestamp;
            product.lastPublicChangeType = relevantType;
        }
        return product;
    }

    function renderAuditPanelHtml(product) {
        if (!product) {
            return `
                <div style="font-size: 0.8rem; color: #64748b; padding: 0.4rem 0.2rem;">
                    Al guardar esta publicación nueva se registrará automáticamente la fecha exacta (día, mes, año, hora, minutos y segundos) y tu usuario como creador.
                </div>
            `;
        }
        const audit = normalizeAudit(product);
        const c = audit.created;
        const mods = audit.modifications || [];

        const createdHtml = c ? `
            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 0.65rem 0.8rem; margin-bottom: 0.75rem;">
                <div style="font-size: 0.72rem; font-weight: 800; color: #0f766e; text-transform: uppercase; letter-spacing: 0.3px; margin-bottom: 4px;">
                    Creación de la publicación
                </div>
                <div style="display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 0.8rem; color: #1e293b;">
                    <span><strong>Fecha:</strong> ${escHtml(c.date || '—')}</span>
                    <span><strong>Hora:</strong> ${escHtml(c.time || '—')}</span>
                    <span><strong>Usuario:</strong> ${escHtml(c.user?.nombre || 'Sin dato')}${c.user?.role ? ` <span style="color:#64748b;font-size:0.74rem;">(${escHtml(c.user.role)})</span>` : ''}</span>
                    ${c.source ? `<span><strong>Origen:</strong> ${escHtml(c.source)}</span>` : ''}
                </div>
            </div>
        ` : `
            <div style="background: #ffffff; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 0.6rem 0.8rem; margin-bottom: 0.75rem; font-size: 0.79rem; color: #64748b;">
                Publicación creada antes del sistema de auditoría (sin registro de usuario creador).
            </div>
        `;

        const modsHtml = mods.length === 0 ? `
            <div style="font-size: 0.79rem; color: #64748b; padding: 0.35rem 0.2rem;">
                Todavía no se registraron modificaciones en esta publicación.
            </div>
        ` : `
            <div style="font-size: 0.72rem; font-weight: 800; color: #334155; text-transform: uppercase; letter-spacing: 0.3px; margin-bottom: 6px;">
                Historial de modificaciones (${mods.length})
            </div>
            <div style="max-height: 210px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; padding-right: 4px;">
                ${mods.map(m => `
                    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 0.55rem 0.75rem; font-size: 0.78rem;">
                        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; margin-bottom: 4px;">
                            <span style="font-weight: 700; color: #0f172a;">
                                ${escHtml(m.user?.nombre || 'Admin')}${m.user?.role ? ` <span style="font-weight:500;color:#64748b;">(${escHtml(m.user.role)})</span>` : ''}
                            </span>
                            <span style="font-family: ui-monospace, SFMono-Regular, monospace; font-size: 0.74rem; color: #475569;">
                                ${escHtml(m.date || '')} · ${escHtml(m.time || '')}
                            </span>
                        </div>
                        <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 5px;">
                            ${m.source ? `<span style="background: #f1f5f9; color: #475569; font-size: 0.7rem; font-weight: 700; padding: 2px 7px; border-radius: 999px;">${escHtml(m.source)}</span>` : ''}
                            ${(Array.isArray(m.changes) ? m.changes : []).map(ch => `<span style="background: #eff6ff; color: #1d4ed8; font-size: 0.7rem; font-weight: 600; padding: 2px 7px; border-radius: 999px;">${escHtml(ch)}</span>`).join('')}
                        </div>
                    </div>
                `).join('')}
            </div>
        `;

        return createdHtml + modsHtml;
    }

    window.ProductAudit = {
        MAX_MODIFICATIONS: MAX_AUDIT_MODIFICATIONS,
        buildTimestampParts,
        getActor,
        normalizeAudit,
        stampCreated: function(product, source = 'Editor de Producto', explicitTs = null) {
            const res = stampCreated(product, source, explicitTs);
            if (window.AdminAuditLog && typeof window.AdminAuditLog.log === 'function' && product) {
                window.AdminAuditLog.log({
                    module: 'Productos',
                    action: 'Creación',
                    target: product.title || product.id || 'Nueva publicación',
                    details: [source || 'Editor de Producto'],
                    timestamp: product.createdAt
                });
            }
            return res;
        },
        computeDiffSummary,
        recordModification: function(product, opts = {}) {
            const res = recordModification(product, opts);
            if (window.AdminAuditLog && typeof window.AdminAuditLog.log === 'function' && product && product.audit?.modifications?.[0]) {
                const latest = product.audit.modifications[0];
                window.AdminAuditLog.log({
                    module: 'Productos',
                    action: opts.source || 'Modificación',
                    target: product.title || product.id || 'Publicación',
                    details: latest.changes || ['Edición general'],
                    timestamp: latest.timestamp
                });
            }
            return res;
        },
        renderAuditPanelHtml
    };

    // =========================================================================
    // LOG GLOBAL DE ACTIVIDAD DEL ADMIN (Configuraciones, Productos y Publicaciones)
    // =========================================================================
    const LOCAL_LOG_KEY = 'lt_admin_audit_log';
    const MAX_LOCAL_LOG = 300;
    let lastLogKey = '';
    let lastLogAt = 0;

    function isLocalServerHost() {
        try {
            const h = window.location.hostname || '';
            return h === 'localhost' || h === '127.0.0.1' || h.startsWith('192.168.') || h.startsWith('10.');
        } catch (_) { return false; }
    }

    function readLocalLog() {
        try {
            const raw = localStorage.getItem(LOCAL_LOG_KEY);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch (_) { return []; }
    }

    function writeLocalLog(entries) {
        try {
            localStorage.setItem(LOCAL_LOG_KEY, JSON.stringify(entries.slice(0, MAX_LOCAL_LOG)));
        } catch (_) {}
    }

    function logActivity(opts = {}) {
        try {
            const parts = buildTimestampParts(opts.timestamp || Date.now());
            const actor = getActor();
            const mod = String(opts.module || 'General');
            const act = String(opts.action || 'Modificación');
            const target = String(opts.target || '');
            const details = Array.isArray(opts.details)
                ? opts.details.map(String).filter(Boolean)
                : (opts.details ? [String(opts.details)] : []);

            // Deduplicación de eventos idénticos en menos de 1.5s
            const dedupKey = `${mod}|${act}|${target}|${details.join(',')}`;
            const now = Date.now();
            if (dedupKey === lastLogKey && (now - lastLogAt) < 1500) {
                return null;
            }
            lastLogKey = dedupKey;
            lastLogAt = now;

            const entry = {
                id: 'log_' + parts.timestamp + '_' + Math.random().toString(36).slice(2, 6),
                timestamp: parts.timestamp,
                date: parts.date,
                time: parts.time,
                module: mod,
                action: act,
                target: target,
                details: details,
                user: actor
            };

            const localEntries = readLocalLog();
            localEntries.unshift(entry);
            writeLocalLog(localEntries);

            if (isLocalServerHost() && typeof window.fetch === 'function') {
                const rawFetch = window._ltNativeFetch || window.fetch;
                rawFetch('/api/audit-log', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(entry)
                }).catch(() => {});
            }

            window.dispatchEvent(new CustomEvent('latarima:audit-log-updated', { detail: entry }));
            return entry;
        } catch (_) {
            return null;
        }
    }

    async function fetchAllEntries() {
        const localEntries = readLocalLog();
        if (!isLocalServerHost() || typeof window.fetch !== 'function') {
            return localEntries;
        }
        try {
            const rawFetch = window._ltNativeFetch || window.fetch;
            const res = await rawFetch('/api/audit-log?t=' + Date.now(), { cache: 'no-store' });
            if (res.ok) {
                const data = await res.json();
                if (data && Array.isArray(data.entries)) {
                    // Combinar sin duplicados por ID y ordenar más reciente arriba
                    const map = new Map();
                    data.entries.forEach(e => { if (e && e.id) map.set(e.id, e); });
                    localEntries.forEach(e => { if (e && e.id && !map.has(e.id)) map.set(e.id, e); });
                    const merged = Array.from(map.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
                    writeLocalLog(merged);
                    return merged;
                }
            }
        } catch (_) {}
        return localEntries;
    }

    async function clearAllEntries() {
        writeLocalLog([]);
        if (isLocalServerHost() && typeof window.fetch === 'function') {
            try {
                const rawFetch = window._ltNativeFetch || window.fetch;
                await rawFetch('/api/audit-log', { method: 'DELETE' });
            } catch (_) {}
        }
    }

    // Interceptor automático de endpoints de guardado del Admin para capturar TODAS las configuraciones
    const AUTO_AUDIT_ENDPOINTS = [
        { match: '/api/save-payment-config', module: 'Pagos', action: 'Configuración de pagos guardada', target: 'Métodos de Pago' },
        { match: '/api/save-shipping-config', module: 'Envíos', action: 'Configuración de envíos guardada', target: 'Envíos & Zonas' },
        { match: '/api/save-cajones-config', module: 'Taller', action: 'Configuración de Cajones guardada', target: 'Cajones CrossFit' },
        { match: '/api/save-cortes-config', module: 'Taller', action: 'Configuración de Cortes guardada', target: 'Cortes de Madera' },
        { match: '/api/save-site-config', module: 'Diseño & Sitio', action: 'Configuración general / diseño guardada', target: 'Sitio Web' },
        { match: '/api/save-offers', module: 'Ofertas', action: 'Ofertas y combos actualizados', target: 'Ofertas & Combos' },
        { match: '/api/save-orders-config', module: 'Pedidos', action: 'Configuración de pedidos guardada', target: 'Pedidos' },
        { match: '/api/publish-github', module: 'Publicación', action: 'Web compilada y subida a GitHub', target: 'GitHub Pages' }
    ];

    if (!window._ltAuditFetchHookInstalled && typeof window.fetch === 'function') {
        window._ltAuditFetchHookInstalled = true;
        const nativeFetch = window.fetch.bind(window);
        window._ltNativeFetch = nativeFetch;
        window.fetch = async function(input, init) {
            const url = (typeof input === 'string') ? input : (input && input.url ? input.url : '');
            const method = ((init && init.method) || 'GET').toUpperCase();
            const response = await nativeFetch(input, init);
            if (method === 'POST' && response && response.ok && url && !url.includes('/api/audit-log')) {
                const matched = AUTO_AUDIT_ENDPOINTS.find(ep => url.includes(ep.match));
                if (matched) {
                    logActivity({
                        module: matched.module,
                        action: matched.action,
                        target: matched.target,
                        details: ['Guardado en servidor']
                    });
                }
            }
            return response;
        };
    }

    window.AdminAuditLog = {
        log: logActivity,
        getAll: fetchAllEntries,
        clear: clearAllEntries
    };
})();
