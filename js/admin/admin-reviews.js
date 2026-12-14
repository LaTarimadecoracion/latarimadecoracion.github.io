/* =============================================================================
   js/admin/admin-reviews.js
   Panel de Moderación de Opiniones + Carga Ilimitada para Admins
   - Muestra cuenta de Google real del autor (solo visible para admins).
   - Permite Aprobar, Rechazar/Ocultar, Eliminar y Responder como "La Tarima".
   - Permite cargar opiniones ilimitadas (ej. traídas de otras plataformas) sin
     exponer nunca el origen ni el autor en la web pública.
   ============================================================================= */

(function () {
    'use strict';

    const WORKER_URL = 'https://super-shadow-4ad9.latarimadecoracion.workers.dev';

    let allReviews = [];
    let counts = { total: 0, pending: 0, approved: 0, rejected: 0 };
    let activeFilter = 'pending'; // 'pending' | 'approved' | 'rejected' | 'all'
    let searchQuery = '';
    let showCreateForm = false;
    let createRating = 5;
    let createServiceRating = 0;
    let createStoreRating = 0;
    let stylesInjected = false;
    let isLoading = false;

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatDateAR(ts) {
        if (!ts) return '';
        try {
            const d = new Date(Number(ts));
            if (Number.isNaN(d.getTime())) return '';
            return d.toLocaleDateString('es-AR', {
                day: '2-digit',
                month: 'short',
                year: 'numeric'
            });
        } catch (_) {
            return '';
        }
    }

    function getAdminEmail() {
        if (!window.AdminAuth || typeof window.AdminAuth.getCurrentUser !== 'function') return '';
        const u = window.AdminAuth.getCurrentUser();
        return (u && u.email) ? String(u.email).trim().toLowerCase() : '';
    }

    function getAllCatalogProducts() {
        const list = [];
        const seen = new Set();
        const cats = Array.isArray(window.sessionProducts) ? window.sessionProducts : [];
        for (const cat of cats) {
            const prods = Array.isArray(cat && cat.products) ? cat.products : [];
            for (const p of prods) {
                if (!p || !p.id) continue;
                const pid = String(p.id);
                if (seen.has(pid)) continue;
                seen.add(pid);
                list.push({
                    id: pid,
                    title: p.title || `Producto #${pid}`,
                    category: cat.name || ''
                });
            }
        }
        list.sort((a, b) => a.title.localeCompare(b.title, 'es'));
        return list;
    }

    function injectAdminReviewsStyles() {
        if (stylesInjected) return;
        stylesInjected = true;
        const style = document.createElement('style');
        style.id = 'lt-admin-reviews-styles';
        style.textContent = `
            .adm-rev-wrap {
                padding: 16px;
                max-width: 1120px;
                margin: 0 auto;
                font-family: var(--font-main, 'Outfit', sans-serif);
            }
            .adm-rev-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                flex-wrap: wrap;
                margin-bottom: 16px;
            }
            .adm-rev-header h2 {
                margin: 0;
                font-size: 1.35rem;
                font-weight: 800;
                color: #0f172a;
                display: flex;
                align-items: center;
                gap: 8px;
            }
            .adm-rev-header-actions {
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
            }
            .adm-rev-btn {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                padding: 9px 14px;
                border-radius: 10px;
                border: 1.5px solid #cbd5e1;
                background: #ffffff;
                color: #1e293b;
                font-size: 0.84rem;
                font-weight: 700;
                cursor: pointer;
                transition: all 0.15s ease;
            }
            .adm-rev-btn:hover { background: #f8fafc; border-color: #94a3b8; }
            .adm-rev-btn.primary {
                background: linear-gradient(135deg, #059669, #10b981);
                border-color: transparent;
                color: #ffffff;
            }
            .adm-rev-btn.primary:hover { opacity: 0.95; }
            .adm-rev-btn.danger {
                background: #fef2f2;
                border-color: #fecaca;
                color: #b91c1c;
            }
            .adm-rev-btn.danger:hover { background: #fee2e2; }
            .adm-rev-btn.warn {
                background: #fffbeb;
                border-color: #fde68a;
                color: #b45309;
            }
            .adm-rev-btn.small {
                padding: 6px 10px;
                font-size: 0.78rem;
                border-radius: 8px;
            }

            /* Toolbar */
            .adm-rev-toolbar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                flex-wrap: wrap;
                margin-bottom: 16px;
                padding: 12px 14px;
                border-radius: 14px;
                background: #ffffff;
                border: 1px solid #e2e8f0;
            }
            .adm-rev-pills {
                display: flex;
                align-items: center;
                gap: 6px;
                flex-wrap: wrap;
            }
            .adm-rev-pill {
                padding: 7px 12px;
                border-radius: 999px;
                border: 1.5px solid #e2e8f0;
                background: #f8fafc;
                color: #475569;
                font-size: 0.8rem;
                font-weight: 700;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                gap: 6px;
            }
            .adm-rev-pill.active {
                background: #0f172a;
                border-color: #0f172a;
                color: #ffffff;
            }
            .adm-rev-pill .cnt {
                font-size: 0.72rem;
                padding: 1px 6px;
                border-radius: 999px;
                background: rgba(148, 163, 184, 0.25);
            }
            .adm-rev-pill.active .cnt {
                background: rgba(255, 255, 255, 0.22);
            }
            .adm-rev-pill.pending-alert .cnt {
                background: #f59e0b;
                color: #ffffff;
            }
            .adm-rev-search {
                min-width: 240px;
                flex: 1;
                max-width: 340px;
                padding: 8px 12px;
                border-radius: 10px;
                border: 1.5px solid #cbd5e1;
                font-size: 0.84rem;
                font-family: inherit;
                outline: none;
            }
            .adm-rev-search:focus { border-color: #059669; }

            /* Create Form Card */
            .adm-rev-create-card {
                margin-bottom: 18px;
                padding: 18px;
                border-radius: 16px;
                background: #f0fdf4;
                border: 1.5px solid #86efac;
            }
            .adm-rev-create-grid {
                display: grid;
                grid-template-columns: 2fr 1fr 1fr;
                gap: 12px;
                margin-bottom: 12px;
            }
            .adm-rev-label {
                display: block;
                font-size: 0.76rem;
                font-weight: 700;
                color: #1e293b;
                margin-bottom: 4px;
            }
            .adm-rev-input, .adm-rev-select, .adm-rev-textarea {
                width: 100%;
                padding: 9px 11px;
                border-radius: 10px;
                border: 1.5px solid #cbd5e1;
                background: #ffffff;
                font-family: inherit;
                font-size: 0.85rem;
                color: #0f172a;
                box-sizing: border-box;
            }
            .adm-rev-textarea { min-height: 76px; resize: vertical; }

            /* Cards List */
            .adm-rev-list {
                display: flex;
                flex-direction: column;
                gap: 12px;
            }
            .adm-rev-card {
                padding: 16px;
                border-radius: 16px;
                background: #ffffff;
                border: 1.5px solid #e2e8f0;
                box-shadow: 0 2px 6px rgba(15, 23, 42, 0.03);
            }
            .adm-rev-card.status-pending { border-left: 5px solid #f59e0b; }
            .adm-rev-card.status-approved { border-left: 5px solid #10b981; }
            .adm-rev-card.status-rejected { border-left: 5px solid #ef4444; opacity: 0.85; }

            .adm-rev-card-top {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 12px;
                flex-wrap: wrap;
                margin-bottom: 10px;
            }
            .adm-rev-badge {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 3px 9px;
                border-radius: 999px;
                font-size: 0.72rem;
                font-weight: 800;
                text-transform: uppercase;
            }
            .adm-rev-badge.pending { background: #fef3c7; color: #b45309; }
            .adm-rev-badge.approved { background: #dcfce7; color: #166534; }
            .adm-rev-badge.rejected { background: #fee2e2; color: #991b1b; }

            .adm-rev-author-box {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                padding: 6px 10px;
                border-radius: 10px;
                background: #f8fafc;
                border: 1px solid #e2e8f0;
                font-size: 0.78rem;
                color: #334155;
                margin-bottom: 10px;
                flex-wrap: wrap;
            }
            .adm-rev-author-box img {
                width: 22px;
                height: 22px;
                border-radius: 50%;
                object-fit: cover;
            }
            .adm-rev-comment-body {
                margin: 0 0 12px;
                font-size: 0.92rem;
                line-height: 1.5;
                color: #0f172a;
                white-space: pre-line;
                background: #fafafa;
                padding: 10px 12px;
                border-radius: 10px;
                border: 1px solid #f1f5f9;
            }
            .adm-rev-reply-box {
                margin-bottom: 12px;
                padding: 10px 12px;
                border-radius: 10px;
                background: #f0fdf4;
                border-left: 3px solid #059669;
                font-size: 0.84rem;
                color: #14532d;
            }
            .adm-rev-reply-editor {
                display: flex;
                gap: 8px;
                margin-top: 8px;
                margin-bottom: 10px;
                flex-wrap: wrap;
            }
            .adm-rev-reply-editor input {
                flex: 1;
                min-width: 220px;
            }
            .adm-rev-card-actions {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                flex-wrap: wrap;
                padding-top: 10px;
                border-top: 1px dashed #e2e8f0;
            }

            @media (max-width: 760px) {
                .adm-rev-create-grid { grid-template-columns: 1fr; }
            }
        `;
        document.head.appendChild(style);
    }

    async function fetchAdminReviews() {
        const email = getAdminEmail();
        if (!email) {
            throw new Error('Sesión de administrador no detectada.');
        }
        const res = await fetch(`${WORKER_URL}/admin/reviews`, {
            method: 'GET',
            headers: { 'X-Admin-Email': email },
            cache: 'no-store'
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
            throw new Error(data.message || 'No se pudieron cargar las opiniones.');
        }
        allReviews = Array.isArray(data.reviews) ? data.reviews : [];
        counts = data.counts || { total: allReviews.length, pending: 0, approved: 0, rejected: 0 };
    }

    function renderStarsText(rating) {
        const n = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
        return `<span style="color:#f59e0b; letter-spacing:1px; font-size:15px;">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span>`;
    }

    function renderAdminReviewsUI() {
        injectAdminReviewsStyles();
        const container = document.getElementById('admin-reviews-view');
        if (!container) return;

        const q = searchQuery.trim().toLowerCase();
        const filtered = allReviews.filter(r => {
            if (activeFilter !== 'all' && r.status !== activeFilter) return false;
            if (!q) return true;
            const hay = [
                r.productTitle,
                r.productId,
                r.comment,
                r.authorName,
                r.authorEmail,
                r.internalSource,
                r.reply && r.reply.text
            ].filter(Boolean).join(' ').toLowerCase();
            return hay.includes(q);
        });

        const products = getAllCatalogProducts();
        const todayStr = new Date().toISOString().slice(0, 10);

        container.innerHTML = `
            <div class="adm-rev-wrap">
                <div class="adm-rev-header">
                    <h2>
                        <span class="material-symbols-outlined" style="color:#f59e0b;">reviews</span>
                        <span>Moderación de Opiniones</span>
                    </h2>
                    <div class="adm-rev-header-actions">
                        <button type="button" class="adm-rev-btn primary" id="adm-rev-toggle-create">
                            <span class="material-symbols-outlined" style="font-size:18px;">add_comment</span>
                            <span>${showCreateForm ? 'Cerrar formulario' : 'Cargar opinión (Ilimitado)'}</span>
                        </button>
                        <button type="button" class="adm-rev-btn" id="adm-rev-refresh-btn">
                            <span class="material-symbols-outlined" style="font-size:18px;">refresh</span>
                            <span>Actualizar</span>
                        </button>
                    </div>
                </div>

                ${showCreateForm ? `
                    <div class="adm-rev-create-card">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
                            <strong style="color:#166534; font-size:0.95rem;">Cargar opinión directa como Admin (sin límite · se publica aprobada)</strong>
                            <span style="font-size:0.75rem; color:#15803d;">Nunca se muestra autor ni plataforma al público</span>
                        </div>
                        <div class="adm-rev-create-grid">
                            <div>
                                <label class="adm-rev-label" for="adm-rev-new-product">Producto *</label>
                                <select id="adm-rev-new-product" class="adm-rev-select">
                                    <option value="">-- Elegí un producto --</option>
                                    ${products.map(p => `<option value="${escapeHtml(p.id)}" data-title="${escapeHtml(p.title)}">${escapeHtml(p.title)} (#${escapeHtml(p.id)})</option>`).join('')}
                                </select>
                            </div>
                            <div>
                                <label class="adm-rev-label" for="adm-rev-new-date">Fecha</label>
                                <input type="date" id="adm-rev-new-date" class="adm-rev-input" value="${todayStr}">
                            </div>
                            <div>
                                <label class="adm-rev-label" for="adm-rev-new-source">Referencia interna (solo Admin)</label>
                                <input type="text" id="adm-rev-new-source" class="adm-rev-input" placeholder="Ej: Mercado Libre, Google, IG...">
                            </div>
                        </div>

                        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap:10px; margin-bottom:10px;">
                            <div>
                                <label class="adm-rev-label">Producto (1–5 ★)</label>
                                <div class="adm-rev-stars-group" data-group="product" style="display:flex; gap:3px;">
                                    ${[1, 2, 3, 4, 5].map(n => `
                                        <button type="button" class="adm-rev-star-btn" data-group="product" data-star="${n}" style="border:none; background:transparent; font-size:24px; cursor:pointer; color:${n <= createRating ? '#f59e0b' : '#cbd5e1'}; padding:0 2px;">★</button>
                                    `).join('')}
                                </div>
                            </div>
                            <div>
                                <label class="adm-rev-label">Atención (opcional)</label>
                                <div class="adm-rev-stars-group" data-group="service" style="display:flex; gap:3px;">
                                    ${[1, 2, 3, 4, 5].map(n => `
                                        <button type="button" class="adm-rev-star-btn" data-group="service" data-star="${n}" style="border:none; background:transparent; font-size:24px; cursor:pointer; color:${n <= createServiceRating ? '#f59e0b' : '#cbd5e1'}; padding:0 2px;">★</button>
                                    `).join('')}
                                </div>
                            </div>
                            <div>
                                <label class="adm-rev-label">Tienda (opcional)</label>
                                <div class="adm-rev-stars-group" data-group="store" style="display:flex; gap:3px;">
                                    ${[1, 2, 3, 4, 5].map(n => `
                                        <button type="button" class="adm-rev-star-btn" data-group="store" data-star="${n}" style="border:none; background:transparent; font-size:24px; cursor:pointer; color:${n <= createStoreRating ? '#f59e0b' : '#cbd5e1'}; padding:0 2px;">★</button>
                                    `).join('')}
                                </div>
                            </div>
                        </div>

                        <div style="margin-bottom:10px;">
                            <label class="adm-rev-label" for="adm-rev-new-comment">Comentario (opcional — podés cargar solo estrellas)</label>
                            <textarea id="adm-rev-new-comment" class="adm-rev-textarea" maxlength="1000" placeholder="Pegá o escribí la opinión del cliente (opcional)..."></textarea>
                        </div>

                        <div style="margin-bottom:12px;">
                            <label class="adm-rev-label" for="adm-rev-new-reply">Respuesta oficial de La Tarima (opcional)</label>
                            <input type="text" id="adm-rev-new-reply" class="adm-rev-input" maxlength="1000" placeholder="Ej: ¡Muchas gracias por elegirnos!">
                        </div>

                        <div style="display:flex; justify-content:flex-end; gap:8px;">
                            <button type="button" class="adm-rev-btn primary" id="adm-rev-create-submit">
                                <span class="material-symbols-outlined" style="font-size:18px;">publish</span>
                                <span>Publicar opinión</span>
                            </button>
                        </div>
                    </div>
                ` : ''}

                <div class="adm-rev-toolbar">
                    <div class="adm-rev-pills">
                        <button type="button" class="adm-rev-pill ${activeFilter === 'pending' ? 'active' : ''} ${counts.pending > 0 ? 'pending-alert' : ''}" data-filter="pending">
                            Pendientes <span class="cnt">${counts.pending}</span>
                        </button>
                        <button type="button" class="adm-rev-pill ${activeFilter === 'approved' ? 'active' : ''}" data-filter="approved">
                            Aprobados <span class="cnt">${counts.approved}</span>
                        </button>
                        <button type="button" class="adm-rev-pill ${activeFilter === 'rejected' ? 'active' : ''}" data-filter="rejected">
                            Rechazados <span class="cnt">${counts.rejected}</span>
                        </button>
                        <button type="button" class="adm-rev-pill ${activeFilter === 'all' ? 'active' : ''}" data-filter="all">
                            Todos <span class="cnt">${counts.total}</span>
                        </button>
                    </div>
                    <input type="search" id="adm-rev-search-input" class="adm-rev-search" value="${escapeHtml(searchQuery)}" placeholder="Buscar producto, texto o cuenta Google...">
                </div>

                <div class="adm-rev-list">
                    ${isLoading ? `
                        <div style="text-align:center; padding:32px; color:#64748b;">Cargando opiniones desde la nube...</div>
                    ` : filtered.length === 0 ? `
                        <div style="text-align:center; padding:36px 16px; background:#ffffff; border-radius:14px; border:1px dashed #cbd5e1; color:#64748b;">
                            No hay opiniones en esta vista.
                        </div>
                    ` : filtered.map(r => {
                        const statusLabel = r.status === 'approved' ? 'Aprobado' : (r.status === 'rejected' ? 'Rechazado' : 'Pendiente');
                        return `
                            <article class="adm-rev-card status-${escapeHtml(r.status)}" data-rev-id="${escapeHtml(r.id)}">
                                <div class="adm-rev-card-top">
                                    <div>
                                        <span class="adm-rev-badge ${escapeHtml(r.status)}">${statusLabel}</span>
                                        <strong style="margin-left:8px; font-size:0.95rem; color:#0f172a;">${escapeHtml(r.productTitle || ('Producto #' + r.productId))}</strong>
                                        <span style="font-size:0.76rem; color:#64748b; margin-left:4px;">(#${escapeHtml(r.productId)})</span>
                                    </div>
                                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                                        ${r.rating ? `<span><strong style="font-size:0.74rem; color:#475569;">Producto:</strong> ${renderStarsText(r.rating)}</span>` : ''}
                                        ${r.serviceRating ? `<span style="font-size:0.76rem; font-weight:700; background:#fffbeb; border:1px solid #fde68a; color:#92400e; padding:2px 8px; border-radius:999px;">Atención ★ ${r.serviceRating}</span>` : ''}
                                        ${r.storeRating ? `<span style="font-size:0.76rem; font-weight:700; background:#fffbeb; border:1px solid #fde68a; color:#92400e; padding:2px 8px; border-radius:999px;">Tienda ★ ${r.storeRating}</span>` : ''}
                                        <span style="font-size:0.78rem; color:#64748b; font-weight:600;">${escapeHtml(formatDateAR(r.createdAt))}</span>
                                    </div>
                                </div>

                                <div class="adm-rev-author-box">
                                    ${r.authorPicture ? `<img src="${escapeHtml(r.authorPicture)}" alt="">` : `<span class="material-symbols-outlined" style="font-size:18px; color:#64748b;">${r.isAdminCreated ? 'shield_person' : 'account_circle'}</span>`}
                                    <span><strong>${r.isAdminCreated ? 'Cargado por Admin' : escapeHtml(r.authorName || 'Usuario Google')}</strong></span>
                                    <span style="color:#64748b;">(${escapeHtml(r.authorEmail || 'sin email')})</span>
                                    ${r.internalSource ? `<span style="padding:2px 7px; border-radius:999px; background:#e2e8f0; color:#334155; font-size:0.72rem; font-weight:700;">Ref. interna: ${escapeHtml(r.internalSource)}</span>` : ''}
                                </div>

                                ${r.comment ? `<p class="adm-rev-comment-body">${escapeHtml(r.comment)}</p>` : `<p class="adm-rev-comment-body" style="color:#94a3b8; font-style:italic;">(Solo calificación con estrellas, sin comentario escrito)</p>`}

                                ${r.reply && r.reply.text ? `
                                    <div class="adm-rev-reply-box">
                                        <strong>Respuesta oficial (La Tarima Decoración):</strong> ${escapeHtml(r.reply.text)}
                                    </div>
                                ` : ''}

                                <div class="adm-rev-reply-editor">
                                    <input type="text" class="adm-rev-input adm-rev-reply-input" value="${escapeHtml(r.reply && r.reply.text ? r.reply.text : '')}" placeholder="Escribir respuesta oficial como La Tarima Decoración...">
                                    <button type="button" class="adm-rev-btn small adm-rev-save-reply-btn">
                                        <span class="material-symbols-outlined" style="font-size:16px;">reply</span>
                                        <span>${r.reply && r.reply.text ? 'Actualizar respuesta' : 'Responder como La Tarima'}</span>
                                    </button>
                                </div>

                                <div class="adm-rev-card-actions">
                                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                        ${r.status !== 'approved' ? `
                                            <button type="button" class="adm-rev-btn small primary adm-rev-approve-btn">
                                                <span class="material-symbols-outlined" style="font-size:16px;">check_circle</span>
                                                <span>Aprobar y publicar</span>
                                            </button>
                                        ` : ''}
                                        ${r.status !== 'rejected' ? `
                                            <button type="button" class="adm-rev-btn small warn adm-rev-reject-btn">
                                                <span class="material-symbols-outlined" style="font-size:16px;">visibility_off</span>
                                                <span>Rechazar / Ocultar</span>
                                            </button>
                                        ` : ''}
                                    </div>
                                    <button type="button" class="adm-rev-btn small danger adm-rev-delete-btn">
                                        <span class="material-symbols-outlined" style="font-size:16px;">delete</span>
                                        <span>Eliminar</span>
                                    </button>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            </div>
        `;

        bindAdminReviewsEvents(container);
    }

    function bindAdminReviewsEvents(container) {
        const toggleBtn = container.querySelector('#adm-rev-toggle-create');
        if (toggleBtn) {
            toggleBtn.onclick = () => {
                showCreateForm = !showCreateForm;
                renderAdminReviewsUI();
            };
        }

        const refreshBtn = container.querySelector('#adm-rev-refresh-btn');
        if (refreshBtn) {
            refreshBtn.onclick = () => loadAndRenderAdminReviews();
        }

        container.querySelectorAll('.adm-rev-pill').forEach(pill => {
            pill.onclick = () => {
                activeFilter = pill.dataset.filter || 'pending';
                renderAdminReviewsUI();
            };
        });

        const searchEl = container.querySelector('#adm-rev-search-input');
        if (searchEl) {
            searchEl.oninput = (e) => {
                searchQuery = e.target.value || '';
                renderAdminReviewsUI();
                const nextSearch = document.getElementById('adm-rev-search-input');
                if (nextSearch) {
                    nextSearch.focus();
                    nextSearch.setSelectionRange(nextSearch.value.length, nextSearch.value.length);
                }
            };
        }

        // Create form stars + submit
        container.querySelectorAll('.adm-rev-star-btn').forEach(btn => {
            btn.onclick = () => {
                const grp = btn.dataset.group || 'product';
                const val = Number(btn.dataset.star) || 0;
                if (grp === 'product') {
                    createRating = (createRating === val) ? 0 : val;
                } else if (grp === 'service') {
                    createServiceRating = (createServiceRating === val) ? 0 : val;
                } else if (grp === 'store') {
                    createStoreRating = (createStoreRating === val) ? 0 : val;
                }
                const activeVal = grp === 'product' ? createRating : (grp === 'service' ? createServiceRating : createStoreRating);
                container.querySelectorAll(`.adm-rev-star-btn[data-group="${grp}"]`).forEach(b => {
                    b.style.color = (Number(b.dataset.star) <= activeVal) ? '#f59e0b' : '#cbd5e1';
                });
            };
        });

        const createSubmit = container.querySelector('#adm-rev-create-submit');
        if (createSubmit) {
            createSubmit.onclick = async () => {
                const prodSel = document.getElementById('adm-rev-new-product');
                const dateEl = document.getElementById('adm-rev-new-date');
                const sourceEl = document.getElementById('adm-rev-new-source');
                const commentEl = document.getElementById('adm-rev-new-comment');
                const replyEl = document.getElementById('adm-rev-new-reply');

                const productId = prodSel ? prodSel.value : '';
                const selectedOpt = prodSel && prodSel.selectedOptions && prodSel.selectedOptions[0];
                const productTitle = selectedOpt ? (selectedOpt.dataset.title || selectedOpt.textContent) : '';
                const comment = (commentEl ? commentEl.value : '').trim();

                if (!productId) return alert('Elegí un producto.');
                if (!createRating && !createServiceRating && !createStoreRating) return alert('Elegí al menos una calificación de 1 a 5 estrellas.');

                let createdAt = Date.now();
                if (dateEl && dateEl.value) {
                    const d = new Date(dateEl.value + 'T12:00:00');
                    if (!Number.isNaN(d.getTime())) createdAt = d.getTime();
                }

                createSubmit.disabled = true;
                try {
                    const res = await fetch(`${WORKER_URL}/admin/reviews/create`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'X-Admin-Email': getAdminEmail()
                        },
                        body: JSON.stringify({
                            productId,
                            productTitle,
                            rating: createRating || null,
                            serviceRating: createServiceRating || null,
                            storeRating: createStoreRating || null,
                            comment,
                            createdAt,
                            internalSource: (sourceEl && sourceEl.value.trim()) ? sourceEl.value.trim() : 'Cargado por Admin',
                            replyText: (replyEl && replyEl.value.trim()) ? replyEl.value.trim() : ''
                        })
                    });
                    const data = await res.json();
                    if (!res.ok || !data.success) throw new Error(data.message || 'Error al publicar.');

                    if (window.ProductReviews) window.ProductReviews.invalidateCache(productId);
                    if (typeof window.showAdminToast === 'function') window.showAdminToast('✅ Opinión publicada correctamente');
                    if (commentEl) commentEl.value = '';
                    if (replyEl) replyEl.value = '';
                    activeFilter = 'approved';
                    await loadAndRenderAdminReviews();
                } catch (err) {
                    alert(err.message || 'No se pudo crear la opinión.');
                } finally {
                    createSubmit.disabled = false;
                }
            };
        }

        // Card actions
        container.querySelectorAll('.adm-rev-card').forEach(card => {
            const id = card.dataset.revId;
            const approveBtn = card.querySelector('.adm-rev-approve-btn');
            const rejectBtn = card.querySelector('.adm-rev-reject-btn');
            const deleteBtn = card.querySelector('.adm-rev-delete-btn');
            const saveReplyBtn = card.querySelector('.adm-rev-save-reply-btn');
            const replyInput = card.querySelector('.adm-rev-reply-input');

            if (approveBtn) {
                approveBtn.onclick = () => moderateReview(id, { status: 'approved' });
            }
            if (rejectBtn) {
                rejectBtn.onclick = () => moderateReview(id, { status: 'rejected' });
            }
            if (saveReplyBtn) {
                saveReplyBtn.onclick = () => {
                    const txt = replyInput ? replyInput.value.trim() : '';
                    moderateReview(id, { replyText: txt });
                };
            }
            if (deleteBtn) {
                deleteBtn.onclick = async () => {
                    if (!confirm('¿Eliminar esta opinión definitivamente?')) return;
                    try {
                        const res = await fetch(`${WORKER_URL}/admin/reviews/delete`, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'X-Admin-Email': getAdminEmail()
                            },
                            body: JSON.stringify({ id })
                        });
                        const data = await res.json();
                        if (!res.ok || !data.success) throw new Error(data.message || 'Error al eliminar.');
                        if (window.ProductReviews) window.ProductReviews.invalidateCache();
                        if (typeof window.showAdminToast === 'function') window.showAdminToast('🗑️ Opinión eliminada');
                        await loadAndRenderAdminReviews();
                    } catch (err) {
                        alert(err.message || 'No se pudo eliminar.');
                    }
                };
            }
        });
    }

    async function moderateReview(id, payload) {
        try {
            const res = await fetch(`${WORKER_URL}/admin/reviews/moderate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Admin-Email': getAdminEmail()
                },
                body: JSON.stringify({ id, ...payload })
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || 'Error al actualizar.');
            if (window.ProductReviews) window.ProductReviews.invalidateCache();
            if (typeof window.showAdminToast === 'function') window.showAdminToast('✅ Opinión actualizada');
            await loadAndRenderAdminReviews();
        } catch (err) {
            alert(err.message || 'No se pudo actualizar la opinión.');
        }
    }

    async function loadAndRenderAdminReviews() {
        isLoading = true;
        renderAdminReviewsUI();
        try {
            await fetchAdminReviews();
        } catch (err) {
            console.error('[AdminReviews] Error:', err);
            const container = document.getElementById('admin-reviews-view');
            if (container) {
                container.innerHTML = `<div class="adm-rev-wrap"><div style="padding:20px; background:#fee2e2; color:#991b1b; border-radius:12px;">⚠️ ${escapeHtml(err.message || 'Error cargando opiniones')}</div></div>`;
            }
            isLoading = false;
            return;
        }
        isLoading = false;
        renderAdminReviewsUI();
    }

    window.renderAdminReviews = loadAndRenderAdminReviews;
})();
