/* =============================================================================
   js/ui/product-reviews.js
   Sistema de Opiniones y Reseñas de Productos (5 Estrellas + Modal Privado)
   - Solo visible dentro de un Modal.
   - Login obligatorio con Google para comentar (Firebase Auth).
   - 100% anónimo hacia el público (sin autor ni plataforma).
   - Respuestas oficiales firmadas por "La Tarima Decoración".
   - Los Admins pueden publicar opiniones ilimitadas directo desde el modal.
   ============================================================================= */

(function () {
    'use strict';

    const WORKER_URL = 'https://super-shadow-4ad9.latarimadecoracion.workers.dev';
    const STAR_LABELS = {
        1: 'Malo',
        2: 'Regular',
        3: 'Bueno',
        4: 'Muy bueno',
        5: 'Excelente'
    };

    let currentProduct = null;
    let currentData = null;
    let selectedRating = 0;
    let selectedServiceRating = 0;
    let selectedStoreRating = 0;
    let currentEligibility = null;
    let stylesInjected = false;
    let modalInjected = false;
    const summaryCache = new Map();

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
                day: 'numeric',
                month: 'short',
                year: 'numeric'
            });
        } catch (_) {
            return '';
        }
    }

    function renderStarsHtml(rating, sizePx = 16) {
        const val = Math.max(0, Math.min(5, Number(rating) || 0));
        let html = `<span class="lt-stars-row" style="font-size:${sizePx}px;" aria-label="${val} de 5 estrellas">`;
        for (let i = 1; i <= 5; i++) {
            const filled = val >= i - 0.25;
            html += `<span class="lt-star ${filled ? 'filled' : 'empty'}">★</span>`;
        }
        html += '</span>';
        return html;
    }

    function getLoggedPublicUser() {
        if (!window.AdminAuth) return null;
        if (typeof window.AdminAuth.getPublicUser === 'function') {
            const pub = window.AdminAuth.getPublicUser();
            if (pub && pub.email) return pub;
        }
        if (typeof window.AdminAuth.getCurrentUser === 'function') {
            const adm = window.AdminAuth.getCurrentUser();
            if (adm && adm.email) return adm;
        }
        return null;
    }

    function isAdminUser() {
        return !!(window.AdminAuth && typeof window.AdminAuth.isAuthenticated === 'function' && window.AdminAuth.isAuthenticated());
    }

    function getAdminEmail() {
        if (!isAdminUser()) return '';
        const u = window.AdminAuth.getCurrentUser ? window.AdminAuth.getCurrentUser() : null;
        return (u && u.email) ? String(u.email).trim().toLowerCase() : '';
    }

    function injectStyles() {
        if (stylesInjected) return;
        stylesInjected = true;
        const style = document.createElement('style');
        style.id = 'lt-product-reviews-styles';
        style.textContent = `
            #detail-reviews-trigger {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 8px;
                width: 100%;
                margin-top: 2px;
                padding: 0.72rem 1rem;
                border-radius: 12px;
                background: #fffbeb;
                border: 1.5px solid #fde68a;
                color: #78350f;
                font-size: 0.88rem;
                font-weight: 700;
                cursor: pointer;
                transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
                font-family: var(--font-main, inherit);
                box-sizing: border-box;
                flex-wrap: wrap;
            }
            #detail-reviews-trigger:hover {
                background: #fef3c7;
                box-shadow: 0 3px 10px rgba(217, 119, 6, 0.16);
                transform: translateY(-1px);
            }
            #detail-reviews-trigger.is-empty {
                background: #f8fafc;
                border-color: #e2e8f0;
                color: #475569;
            }
            #detail-reviews-trigger.is-empty:hover {
                background: #f1f5f9;
                box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
            }
            .lt-stars-row {
                display: inline-flex;
                align-items: center;
                gap: 1px;
                line-height: 1;
            }
            .lt-star.filled { color: #f59e0b; }
            .lt-star.empty { color: #cbd5e1; }

            /* Modal Overlay */
            #lt-reviews-modal-overlay {
                position: fixed;
                inset: 0;
                z-index: 99990;
                background: rgba(15, 23, 42, 0.62);
                backdrop-filter: blur(4px);
                display: none;
                align-items: center;
                justify-content: center;
                padding: 16px;
                box-sizing: border-box;
                animation: ltRevFadeIn 0.18s ease;
            }
            #lt-reviews-modal-overlay.open {
                display: flex;
            }
            @keyframes ltRevFadeIn {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            .lt-reviews-modal {
                width: 100%;
                max-width: 640px;
                max-height: 90vh;
                background: #ffffff;
                border-radius: 20px;
                box-shadow: 0 24px 60px rgba(15, 23, 42, 0.28);
                display: flex;
                flex-direction: column;
                overflow: hidden;
                font-family: var(--font-main, 'Outfit', sans-serif);
                color: #0f172a;
            }
            .lt-reviews-modal-header {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 12px;
                padding: 18px 20px 14px;
                border-bottom: 1px solid #e2e8f0;
                background: #fafaf9;
            }
            .lt-reviews-modal-title {
                margin: 0;
                font-size: 1.15rem;
                font-weight: 800;
                color: #0f172a;
                display: flex;
                align-items: center;
                gap: 8px;
            }
            .lt-reviews-modal-subtitle {
                margin: 3px 0 0;
                font-size: 0.82rem;
                color: #64748b;
                font-weight: 500;
                line-height: 1.3;
            }
            .lt-reviews-close-btn {
                width: 36px;
                height: 36px;
                border-radius: 10px;
                border: 1px solid #e2e8f0;
                background: #ffffff;
                color: #475569;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                flex-shrink: 0;
                transition: background 0.15s ease;
            }
            .lt-reviews-close-btn:hover { background: #f1f5f9; color: #0f172a; }

            .lt-reviews-modal-body {
                padding: 18px 20px 24px;
                overflow-y: auto;
                display: flex;
                flex-direction: column;
                gap: 16px;
            }

            /* Summary Box */
            .lt-reviews-summary-card {
                display: grid;
                grid-template-columns: auto 1fr;
                gap: 18px;
                align-items: center;
                padding: 16px;
                border-radius: 16px;
                background: linear-gradient(135deg, #fffbeb 0%, #fefce8 100%);
                border: 1px solid #fde68a;
            }
            .lt-reviews-avg-col {
                text-align: center;
                min-width: 110px;
                padding-right: 14px;
                border-right: 1px solid rgba(217, 119, 6, 0.2);
            }
            .lt-reviews-avg-num {
                font-size: 2.3rem;
                font-weight: 900;
                line-height: 1;
                color: #78350f;
            }
            .lt-reviews-avg-count {
                font-size: 0.78rem;
                font-weight: 600;
                color: #92400e;
                margin-top: 4px;
            }
            .lt-reviews-bars-col {
                display: flex;
                flex-direction: column;
                gap: 4px;
            }
            .lt-rev-bar-row {
                display: flex;
                align-items: center;
                gap: 8px;
                font-size: 0.76rem;
                font-weight: 700;
                color: #78350f;
            }
            .lt-rev-bar-track {
                flex: 1;
                height: 7px;
                background: rgba(217, 119, 6, 0.15);
                border-radius: 999px;
                overflow: hidden;
            }
            .lt-rev-bar-fill {
                height: 100%;
                background: #f59e0b;
                border-radius: 999px;
                transition: width 0.3s ease;
            }

            /* Compose Card */
            .lt-reviews-compose-card {
                border: 1.5px solid #e2e8f0;
                border-radius: 16px;
                padding: 15px 16px;
                background: #f8fafc;
            }
            .lt-reviews-compose-card.admin-mode {
                border-color: #86efac;
                background: #f0fdf4;
            }
            .lt-reviews-compose-title {
                margin: 0 0 10px;
                font-size: 0.92rem;
                font-weight: 800;
                color: #0f172a;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                flex-wrap: wrap;
            }
            .lt-admin-pill {
                font-size: 0.7rem;
                font-weight: 800;
                padding: 3px 8px;
                border-radius: 999px;
                background: #166534;
                color: #ffffff;
                text-transform: uppercase;
                letter-spacing: 0.4px;
            }
            .lt-google-login-prompt {
                display: flex;
                flex-direction: column;
                align-items: center;
                text-align: center;
                gap: 10px;
                padding: 10px 6px;
            }
            .lt-google-login-prompt p {
                margin: 0;
                font-size: 0.85rem;
                color: #475569;
                line-height: 1.4;
            }
            .lt-btn-google {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 10px;
                padding: 10px 18px;
                border-radius: 12px;
                border: 1.5px solid #cbd5e1;
                background: #ffffff;
                color: #0f172a;
                font-size: 0.88rem;
                font-weight: 700;
                cursor: pointer;
                box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
                transition: all 0.15s ease;
            }
            .lt-btn-google:hover {
                border-color: #94a3b8;
                background: #f8fafc;
                transform: translateY(-1px);
            }
            .lt-star-picker {
                display: flex;
                align-items: center;
                gap: 4px;
                margin-bottom: 6px;
                flex-wrap: wrap;
            }
            .lt-rating-group-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                padding: 7px 10px;
                border-radius: 10px;
                background: #ffffff;
                border: 1px solid #e2e8f0;
                margin-bottom: 8px;
                flex-wrap: wrap;
            }
            .lt-rating-group-row.locked {
                background: #f0fdf4;
                border-color: #bbf7d0;
            }
            .lt-rating-group-label {
                font-size: 0.82rem;
                font-weight: 800;
                color: #1e293b;
                display: flex;
                align-items: center;
                gap: 5px;
                min-width: 110px;
            }
            .lt-rating-locked-pill {
                font-size: 0.74rem;
                font-weight: 700;
                color: #166534;
                background: #dcfce7;
                padding: 3px 9px;
                border-radius: 999px;
                display: inline-flex;
                align-items: center;
                gap: 4px;
            }
            .lt-extra-summary-pills {
                grid-column: 1 / -1;
                display: flex;
                align-items: center;
                gap: 10px;
                flex-wrap: wrap;
                padding-top: 10px;
                border-top: 1px solid rgba(217, 119, 6, 0.18);
            }
            .lt-extra-summary-pill {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                padding: 5px 11px;
                border-radius: 999px;
                background: #ffffff;
                border: 1px solid #fde68a;
                font-size: 0.78rem;
                font-weight: 700;
                color: #78350f;
            }
            .lt-review-subratings {
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
                margin-top: 6px;
            }
            .lt-review-subrating-chip {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                font-size: 0.74rem;
                font-weight: 700;
                color: #475569;
                background: #f8fafc;
                border: 1px solid #e2e8f0;
                border-radius: 999px;
                padding: 2px 8px;
            }
            .lt-star-pick-btn {
                border: none;
                background: transparent;
                font-size: 28px;
                line-height: 1;
                cursor: pointer;
                padding: 2px;
                color: #cbd5e1;
                transition: transform 0.12s ease, color 0.12s ease;
            }
            .lt-star-pick-btn.active { color: #f59e0b; }
            .lt-star-pick-btn:hover { transform: scale(1.15); }
            .lt-star-pick-label {
                font-size: 0.82rem;
                font-weight: 700;
                color: #b45309;
                margin-left: 6px;
            }
            .lt-rev-textarea {
                width: 100%;
                min-height: 82px;
                padding: 10px 12px;
                border-radius: 12px;
                border: 1.5px solid #cbd5e1;
                background: #ffffff;
                font-family: inherit;
                font-size: 0.88rem;
                color: #0f172a;
                resize: vertical;
                box-sizing: border-box;
                outline: none;
            }
            .lt-rev-textarea:focus {
                border-color: #059669;
                box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.12);
            }
            .lt-rev-admin-extras {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 10px;
                margin-top: 10px;
            }
            .lt-rev-field-label {
                display: block;
                font-size: 0.74rem;
                font-weight: 700;
                color: #334155;
                margin-bottom: 4px;
            }
            .lt-rev-input {
                width: 100%;
                padding: 8px 10px;
                border-radius: 10px;
                border: 1.5px solid #cbd5e1;
                background: #ffffff;
                font-family: inherit;
                font-size: 0.84rem;
                color: #0f172a;
                box-sizing: border-box;
            }
            .lt-rev-form-footer {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                margin-top: 10px;
                flex-wrap: wrap;
            }
            .lt-rev-privacy-note {
                font-size: 0.74rem;
                color: #64748b;
                display: flex;
                align-items: center;
                gap: 4px;
            }
            .lt-rev-submit-btn {
                padding: 10px 18px;
                border-radius: 11px;
                border: none;
                background: linear-gradient(135deg, #059669, #10b981);
                color: #ffffff;
                font-weight: 800;
                font-size: 0.86rem;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                transition: opacity 0.15s ease, transform 0.15s ease;
            }
            .lt-rev-submit-btn:hover { transform: translateY(-1px); }
            .lt-rev-submit-btn:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }

            .lt-rev-feedback {
                margin-top: 10px;
                padding: 10px 12px;
                border-radius: 10px;
                font-size: 0.83rem;
                font-weight: 600;
                display: none;
            }
            .lt-rev-feedback.success {
                display: block;
                background: #dcfce7;
                color: #166534;
                border: 1px solid #86efac;
            }
            .lt-rev-feedback.error {
                display: block;
                background: #fee2e2;
                color: #991b1b;
                border: 1px solid #fca5a5;
            }

            /* Reviews List */
            .lt-reviews-list {
                display: flex;
                flex-direction: column;
                gap: 12px;
            }
            .lt-review-item {
                padding: 14px 16px;
                border-radius: 14px;
                border: 1px solid #e2e8f0;
                background: #ffffff;
            }
            .lt-review-item-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                margin-bottom: 8px;
            }
            .lt-review-date {
                font-size: 0.75rem;
                color: #94a3b8;
                font-weight: 600;
            }
            .lt-review-text {
                margin: 0;
                font-size: 0.9rem;
                line-height: 1.5;
                color: #1e293b;
                white-space: pre-line;
                word-break: break-word;
            }

            /* Official Web Reply */
            .lt-review-official-reply {
                margin-top: 12px;
                padding: 11px 13px;
                border-radius: 12px;
                background: #f8fafc;
                border-left: 3.5px solid #059669;
            }
            .lt-reply-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                margin-bottom: 6px;
                flex-wrap: wrap;
            }
            .lt-reply-brand {
                display: inline-flex;
                align-items: center;
                gap: 7px;
                font-size: 0.8rem;
                font-weight: 800;
                color: #0f172a;
            }
            .lt-reply-brand img {
                width: 22px;
                height: 22px;
                border-radius: 6px;
                object-fit: cover;
                border: 1px solid #e2e8f0;
                background: #ffffff;
            }
            .lt-reply-badge {
                font-size: 0.68rem;
                font-weight: 800;
                padding: 2px 7px;
                border-radius: 999px;
                background: #dcfce7;
                color: #166534;
            }
            .lt-reply-text {
                margin: 0;
                font-size: 0.85rem;
                line-height: 1.45;
                color: #334155;
                white-space: pre-line;
                word-break: break-word;
            }

            .lt-reviews-empty {
                text-align: center;
                padding: 26px 16px;
                color: #64748b;
                font-size: 0.9rem;
                background: #f8fafc;
                border-radius: 14px;
                border: 1px dashed #cbd5e1;
            }

            @media (max-width: 600px) {
                #lt-reviews-modal-overlay { padding: 8px; }
                .lt-reviews-modal { max-height: 92vh; border-radius: 16px; }
                .lt-reviews-summary-card { grid-template-columns: 1fr; gap: 12px; }
                .lt-reviews-avg-col { border-right: none; border-bottom: 1px solid rgba(217, 119, 6, 0.2); padding-right: 0; padding-bottom: 10px; }
                .lt-rev-admin-extras { grid-template-columns: 1fr; }
            }
        `;
        document.head.appendChild(style);
    }

    function ensureModalDom() {
        injectStyles();
        if (modalInjected && document.getElementById('lt-reviews-modal-overlay')) return;
        modalInjected = true;

        const overlay = document.createElement('div');
        overlay.id = 'lt-reviews-modal-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'lt-reviews-modal-title');
        overlay.innerHTML = `
            <div class="lt-reviews-modal" id="lt-reviews-modal-box">
                <div class="lt-reviews-modal-header">
                    <div style="min-width:0;">
                        <h3 class="lt-reviews-modal-title" id="lt-reviews-modal-title">
                            <span class="material-symbols-outlined" style="color:#f59e0b; font-size:22px;">star</span>
                            <span>Opiniones del producto</span>
                        </h3>
                        <p class="lt-reviews-modal-subtitle" id="lt-reviews-modal-product-name"></p>
                    </div>
                    <button type="button" class="lt-reviews-close-btn" id="lt-reviews-close-btn" aria-label="Cerrar opiniones">
                        <span class="material-symbols-outlined" style="font-size:20px;">close</span>
                    </button>
                </div>
                <div class="lt-reviews-modal-body" id="lt-reviews-modal-body">
                    <div id="lt-reviews-summary-slot"></div>
                    <div id="lt-reviews-compose-slot"></div>
                    <div id="lt-reviews-list-slot"></div>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal();
        });
        document.getElementById('lt-reviews-close-btn').addEventListener('click', closeModal);
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && overlay.classList.contains('open')) {
                closeModal();
            }
        });
    }

    function closeModal() {
        const overlay = document.getElementById('lt-reviews-modal-overlay');
        if (overlay) overlay.classList.remove('open');
        document.body.style.overflow = '';
    }

    async function fetchProductReviews(productId, forceRefresh = false) {
        const pid = String(productId || '').trim();
        if (!pid) return { total: 0, average: 0, distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }, reviews: [] };

        if (!forceRefresh && summaryCache.has(pid)) {
            return summaryCache.get(pid);
        }

        const res = await fetch(`${WORKER_URL}/reviews?productId=${encodeURIComponent(pid)}`, {
            method: 'GET',
            cache: 'no-store'
        });
        if (!res.ok) throw new Error('No se pudieron cargar las opiniones.');
        const data = await res.json();
        const normalized = {
            total: Number(data.total) || 0,
            average: Number(data.average) || 0,
            distribution: data.distribution || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
            serviceAverage: Number(data.serviceAverage) || 0,
            serviceCount: Number(data.serviceCount) || 0,
            storeAverage: Number(data.storeAverage) || 0,
            storeCount: Number(data.storeCount) || 0,
            reviews: Array.isArray(data.reviews) ? data.reviews : []
        };
        summaryCache.set(pid, normalized);
        return normalized;
    }

    function updateDetailTrigger(product, data) {
        injectStyles();
        const trigger = document.getElementById('detail-reviews-trigger');
        if (!trigger || !product) return;

        trigger.style.display = 'flex';
        trigger.onclick = () => openModal(product);

        if (!data) {
            trigger.classList.add('is-empty');
            trigger.innerHTML = `
                <span class="material-symbols-outlined" style="font-size:16px; color:#f59e0b;">star</span>
                <span>Opiniones</span>
            `;
            return;
        }

        if (data.total > 0) {
            trigger.classList.remove('is-empty');
            const labelCount = data.total === 1 ? '1 opinión' : `${data.total} opiniones`;
            trigger.innerHTML = `
                ${renderStarsHtml(data.average, 15)}
                <span>${data.average.toFixed(1)}</span>
                <span style="font-weight:600; color:#92400e;">(${labelCount})</span>
                <span style="text-decoration:underline; margin-left:2px;">Ver opiniones</span>
            `;
        } else {
            trigger.classList.add('is-empty');
            trigger.innerHTML = `
                <span class="material-symbols-outlined" style="font-size:16px; color:#f59e0b;">rate_review</span>
                <span>Sin opiniones aún · <strong>Opinar</strong></span>
            `;
        }
    }

    async function loadSummaryForProduct(product) {
        if (!product || !product.id) return;
        updateDetailTrigger(product, null);
        try {
            const data = await fetchProductReviews(product.id, false);
            const activeView = document.getElementById('view-product-detail');
            if (!activeView || activeView.dataset.productId === String(product.id) || !activeView.dataset.productId) {
                updateDetailTrigger(product, data);
            }
        } catch (err) {
            console.warn('[ProductReviews] Error cargando resumen:', err);
        }
    }

    function renderSummaryBox(data) {
        const slot = document.getElementById('lt-reviews-summary-slot');
        if (!slot) return;

        const hasAny = data && (data.total > 0 || data.serviceCount > 0 || data.storeCount > 0);
        if (!hasAny) {
            slot.innerHTML = '';
            return;
        }

        const total = data.total || 0;
        const barsHtml = [5, 4, 3, 2, 1].map((st) => {
            const cnt = Number(data.distribution && data.distribution[st]) || 0;
            const pct = total > 0 ? Math.round((cnt / total) * 100) : 0;
            return `
                <div class="lt-rev-bar-row">
                    <span style="min-width:26px;">${st} ★</span>
                    <div class="lt-rev-bar-track"><div class="lt-rev-bar-fill" style="width:${pct}%;"></div></div>
                    <span style="min-width:24px; text-align:right; color:#92400e;">${cnt}</span>
                </div>
            `;
        }).join('');

        const extraPills = [];
        if (data.serviceCount > 0) {
            extraPills.push(`<span class="lt-extra-summary-pill"><span class="material-symbols-outlined" style="font-size:15px; color:#d97706;">support_agent</span> Atención: <strong>★ ${data.serviceAverage.toFixed(1)}</strong> <span style="color:#92400e; font-weight:600;">(${data.serviceCount})</span></span>`);
        }
        if (data.storeCount > 0) {
            extraPills.push(`<span class="lt-extra-summary-pill"><span class="material-symbols-outlined" style="font-size:15px; color:#d97706;">storefront</span> Tienda: <strong>★ ${data.storeAverage.toFixed(1)}</strong> <span style="color:#92400e; font-weight:600;">(${data.storeCount})</span></span>`);
        }

        slot.innerHTML = `
            <div class="lt-reviews-summary-card">
                <div class="lt-reviews-avg-col">
                    <div class="lt-reviews-avg-num">${total > 0 ? data.average.toFixed(1) : '—'}</div>
                    <div style="margin-top:4px;">${renderStarsHtml(total > 0 ? data.average : 0, 17)}</div>
                    <div class="lt-reviews-avg-count">${total === 1 ? '1 calificación' : `${total} calificaciones`}</div>
                </div>
                <div class="lt-reviews-bars-col">${barsHtml}</div>
                ${extraPills.length > 0 ? `<div class="lt-extra-summary-pills">${extraPills.join('')}</div>` : ''}
            </div>
        `;
    }

    async function renderComposeBox() {
        const slot = document.getElementById('lt-reviews-compose-slot');
        if (!slot) return;

        const user = getLoggedPublicUser();
        const isAdmin = isAdminUser();

        if (!user && !isAdmin) {
            slot.innerHTML = `
                <div class="lt-reviews-compose-card">
                    <div class="lt-google-login-prompt">
                        <p><strong>¿Compraste este producto por la web?</strong><br>Iniciá sesión con tu cuenta de Google para verificar tu pedido entregado y dejar tu opinión. Tu nombre nunca se mostrará públicamente.</p>
                        <button type="button" class="lt-btn-google" id="lt-rev-google-login-btn">
                            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
                            <span>Iniciar sesión con Google para opinar</span>
                        </button>
                    </div>
                </div>
            `;
            const loginBtn = document.getElementById('lt-rev-google-login-btn');
            if (loginBtn) {
                loginBtn.addEventListener('click', async () => {
                    if (!window.AdminAuth || typeof window.AdminAuth.loginPublicStoreWithGoogle !== 'function') {
                        alert('El inicio de sesión con Google aún no está listo. Intentá de nuevo en unos segundos.');
                        return;
                    }
                    loginBtn.disabled = true;
                    loginBtn.querySelector('span').textContent = 'Conectando con Google...';
                    try {
                        await window.AdminAuth.loginPublicStoreWithGoogle();
                        renderComposeBox();
                    } catch (err) {
                        loginBtn.disabled = false;
                        loginBtn.querySelector('span').textContent = 'Iniciar sesión con Google para opinar';
                        if (err && err.code !== 'auth/popup-closed-by-user') {
                            alert(err.message || 'No se pudo iniciar sesión con Google.');
                        }
                    }
                });
            }
            return;
        }

        // Si es cliente común (no admin), verificar que tenga un pedido ENTREGADO de este producto
        if (!isAdmin && currentProduct && currentProduct.id && user && user.email) {
            slot.innerHTML = `
                <div class="lt-reviews-compose-card" style="text-align:center; color:#64748b; font-size:0.85rem;">
                    Verificando estado de tu compra...
                </div>
            `;
            try {
                const checkRes = await fetch(
                    `${WORKER_URL}/reviews/can-review?productId=${encodeURIComponent(String(currentProduct.id))}&email=${encodeURIComponent(String(user.email).trim().toLowerCase())}`,
                    { method: 'GET', cache: 'no-store' }
                );
                if (!checkRes.ok) {
                    slot.innerHTML = `
                        <div class="lt-reviews-compose-card" style="background:#fef2f2; border-color:#fecaca; color:#991b1b; display:flex; align-items:center; gap:10px; font-size:0.84rem; line-height:1.45;">
                            <span class="material-symbols-outlined" style="font-size:22px; flex-shrink:0;">cloud_off</span>
                            <div>El servicio de opiniones aún no está activo en el servidor (HTTP ${checkRes.status}). Intentá de nuevo en unos minutos.</div>
                        </div>
                    `;
                    return;
                }
                const checkData = await checkRes.json();
                currentEligibility = checkData;
                if (!checkData || !checkData.canReview) {
                    const reason = checkData && checkData.reason;
                    let icon = 'verified_user';
                    let bg = '#f8fafc';
                    let border = '#e2e8f0';
                    let color = '#475569';
                    let text = 'Solo quienes compraron este producto por la web y recibieron su pedido pueden dejar una opinión.';

                    if (reason === 'order_not_delivered') {
                        icon = 'local_shipping';
                        bg = '#fffbeb';
                        border = '#fde68a';
                        color = '#92400e';
                        text = '¡Registramos tu compra de este producto! Vas a poder dejar tu opinión apenas tu pedido figure como <strong>Entregado</strong>.';
                    } else if (reason === 'already_reviewed') {
                        icon = 'check_circle';
                        bg = '#f0fdf4';
                        border = '#86efac';
                        color = '#166534';
                        text = '¡Gracias! Ya completaste toda tu calificación para este producto.';
                    }

                    slot.innerHTML = `
                        <div class="lt-reviews-compose-card" style="background:${bg}; border-color:${border}; color:${color}; display:flex; align-items:center; gap:10px; font-size:0.84rem; line-height:1.45;">
                            <span class="material-symbols-outlined" style="font-size:22px; flex-shrink:0;">${icon}</span>
                            <div>${text}</div>
                        </div>
                    `;
                    return;
                }
            } catch (err) {
                console.warn('[ProductReviews] Error verificando elegibilidad:', err);
            }
        } else if (isAdmin) {
            currentEligibility = { mode: 'admin', missingFields: ['rating', 'serviceRating', 'storeRating', 'comment'], existingValues: null };
        }

        const isCompleteMode = !isAdmin && currentEligibility && currentEligibility.mode === 'complete';
        const missing = (currentEligibility && Array.isArray(currentEligibility.missingFields))
            ? currentEligibility.missingFields
            : ['rating', 'serviceRating', 'storeRating', 'comment'];
        const existingVals = (currentEligibility && currentEligibility.existingValues) || {};

        const canRateProduct = isAdmin || missing.includes('rating');
        const canRateService = isAdmin || missing.includes('serviceRating');
        const canRateStore = isAdmin || missing.includes('storeRating');
        const canComment = isAdmin || missing.includes('comment');

        selectedRating = canRateProduct ? (isCompleteMode ? 0 : 5) : 0;
        selectedServiceRating = 0;
        selectedStoreRating = 0;
        const todayStr = new Date().toISOString().slice(0, 10);

        const buildStarRowHtml = (fieldKey, labelText, iconName, isEditable, existingStarVal, initialVal) => {
            if (!isEditable) {
                return `
                    <div class="lt-rating-group-row locked">
                        <span class="lt-rating-group-label"><span class="material-symbols-outlined" style="font-size:17px; color:#16a34a;">${iconName}</span>${labelText}</span>
                        <span class="lt-rating-locked-pill">${renderStarsHtml(existingStarVal, 14)} · Ya calificado ✓</span>
                    </div>
                `;
            }
            return `
                <div class="lt-rating-group-row" data-rating-group="${fieldKey}">
                    <span class="lt-rating-group-label"><span class="material-symbols-outlined" style="font-size:17px; color:#d97706;">${iconName}</span>${labelText}</span>
                    <div style="display:flex; align-items:center; gap:3px;">
                        ${[1, 2, 3, 4, 5].map(n => `
                            <button type="button" class="lt-star-pick-btn ${n <= initialVal ? 'active' : ''}" data-group="${fieldKey}" data-star="${n}" aria-label="${labelText}: ${n} estrellas" style="font-size:24px;">★</button>
                        `).join('')}
                        <span class="lt-star-pick-label" data-label-for="${fieldKey}" style="min-width:68px;">${initialVal ? STAR_LABELS[initialVal] : 'Opcional'}</span>
                    </div>
                </div>
            `;
        };

        slot.innerHTML = `
            <div class="lt-reviews-compose-card ${isAdmin ? 'admin-mode' : ''}">
                <div class="lt-reviews-compose-title">
                    <span>${isAdmin ? 'Agregar calificación a este producto' : (isCompleteMode ? 'Completá los campos pendientes' : 'Calificá tu compra')}</span>
                    ${isAdmin ? '<span class="lt-admin-pill">Admin · Ilimitado y directo</span>' : (isCompleteMode ? '<span style="font-size:0.72rem; font-weight:700; color:#b45309; background:#fef3c7; padding:3px 8px; border-radius:999px;">Un solo uso por campo</span>' : '')}
                </div>

                ${buildStarRowHtml('product', 'Producto', 'inventory_2', canRateProduct, existingVals.rating, selectedRating)}
                ${buildStarRowHtml('service', 'Atención', 'support_agent', canRateService, existingVals.serviceRating, selectedServiceRating)}
                ${buildStarRowHtml('store', 'Tienda', 'storefront', canRateStore, existingVals.storeRating, selectedStoreRating)}

                ${canComment ? `
                    <textarea id="lt-rev-comment-input" class="lt-rev-textarea" maxlength="1000" placeholder="${isAdmin ? 'Comentario (opcional — podés publicar solo estrellas)...' : 'Comentario opcional (podés calificar solo con estrellas o escribir tu experiencia)...'}"></textarea>
                ` : `
                    <div class="lt-rating-group-row locked" style="margin-top:4px;">
                        <span class="lt-rating-group-label"><span class="material-symbols-outlined" style="font-size:17px; color:#16a34a;">chat</span>Comentario</span>
                        <span class="lt-rating-locked-pill">Ya enviado ✓</span>
                    </div>
                `}

                ${isAdmin ? `
                    <div class="lt-rev-admin-extras">
                        <div>
                            <label class="lt-rev-field-label" for="lt-rev-admin-date">Fecha de la opinión</label>
                            <input type="date" id="lt-rev-admin-date" class="lt-rev-input" value="${todayStr}">
                        </div>
                        <div>
                            <label class="lt-rev-field-label" for="lt-rev-admin-source">Referencia interna (nunca pública)</label>
                            <input type="text" id="lt-rev-admin-source" class="lt-rev-input" maxlength="80" placeholder="Ej: Mercado Libre, Google, IG...">
                        </div>
                    </div>
                    <div style="margin-top:10px;">
                        <label class="lt-rev-field-label" for="lt-rev-admin-reply">Respuesta oficial de La Tarima (opcional)</label>
                        <input type="text" id="lt-rev-admin-reply" class="lt-rev-input" maxlength="1000" placeholder="Ej: ¡Muchas gracias por tu compra!">
                    </div>
                ` : ''}
                <div class="lt-rev-form-footer">
                    <span class="lt-rev-privacy-note">
                        <span class="material-symbols-outlined" style="font-size:15px;">visibility_off</span>
                        <span>${isAdmin ? 'Se publica al instante sin mostrar autor ni plataforma.' : 'Tu nombre nunca se muestra. Podés dejar campos vacíos y completarlos después (1 solo uso por campo).'}</span>
                    </span>
                    <button type="button" class="lt-rev-submit-btn" id="lt-rev-submit-btn">
                        <span class="material-symbols-outlined" style="font-size:17px;">${isAdmin ? 'publish' : 'send'}</span>
                        <span>${isAdmin ? 'Publicar ahora' : (isCompleteMode ? 'Guardar pendientes' : 'Enviar calificación')}</span>
                    </button>
                </div>
                <div class="lt-rev-feedback" id="lt-rev-feedback"></div>
            </div>
        `;

        const paintGroup = (groupKey, val) => {
            slot.querySelectorAll(`.lt-star-pick-btn[data-group="${groupKey}"]`).forEach(btn => {
                const n = Number(btn.dataset.star);
                btn.classList.toggle('active', n <= val);
            });
            const lbl = slot.querySelector(`[data-label-for="${groupKey}"]`);
            if (lbl) lbl.textContent = val ? (STAR_LABELS[val] || '') : 'Opcional';
        };

        slot.querySelectorAll('.lt-star-pick-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const groupKey = btn.dataset.group;
                const clickedStar = Number(btn.dataset.star);
                if (groupKey === 'product') {
                    selectedRating = (selectedRating === clickedStar) ? 0 : clickedStar;
                    paintGroup('product', selectedRating);
                } else if (groupKey === 'service') {
                    selectedServiceRating = (selectedServiceRating === clickedStar) ? 0 : clickedStar;
                    paintGroup('service', selectedServiceRating);
                } else if (groupKey === 'store') {
                    selectedStoreRating = (selectedStoreRating === clickedStar) ? 0 : clickedStar;
                    paintGroup('store', selectedStoreRating);
                }
            });
        });

        const submitBtn = document.getElementById('lt-rev-submit-btn');
        submitBtn.addEventListener('click', () => handleSubmitReview(isAdmin));
    }

    async function handleSubmitReview(isAdmin) {
        if (!currentProduct || !currentProduct.id) return;
        const inputEl = document.getElementById('lt-rev-comment-input');
        const feedbackEl = document.getElementById('lt-rev-feedback');
        const submitBtn = document.getElementById('lt-rev-submit-btn');

        const comment = (inputEl ? inputEl.value : '').trim();
        const showFeedback = (type, msg) => {
            if (!feedbackEl) return;
            feedbackEl.className = 'lt-rev-feedback ' + type;
            feedbackEl.textContent = msg;
        };

        if (!selectedRating && !selectedServiceRating && !selectedStoreRating && !comment) {
            showFeedback('error', 'Elegí al menos una calificación con estrellas o escribí un comentario.');
            return;
        }

        submitBtn.disabled = true;
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<span>Enviando...</span>';

        try {
            if (isAdmin) {
                const dateEl = document.getElementById('lt-rev-admin-date');
                const sourceEl = document.getElementById('lt-rev-admin-source');
                const replyEl = document.getElementById('lt-rev-admin-reply');
                let createdAt = Date.now();
                if (dateEl && dateEl.value) {
                    const parsedDate = new Date(dateEl.value + 'T12:00:00');
                    if (!Number.isNaN(parsedDate.getTime())) createdAt = parsedDate.getTime();
                }

                const res = await fetch(`${WORKER_URL}/admin/reviews/create`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Admin-Email': getAdminEmail()
                    },
                    body: JSON.stringify({
                        productId: String(currentProduct.id),
                        productTitle: currentProduct.title || '',
                        rating: selectedRating || null,
                        serviceRating: selectedServiceRating || null,
                        storeRating: selectedStoreRating || null,
                        comment,
                        createdAt,
                        internalSource: (sourceEl && sourceEl.value.trim()) ? sourceEl.value.trim() : 'Cargado por Admin',
                        replyText: (replyEl && replyEl.value.trim()) ? replyEl.value.trim() : ''
                    })
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.message || 'No se pudo publicar la opinión.');
                }

                if (inputEl) inputEl.value = '';
                if (replyEl) replyEl.value = '';
                showFeedback('success', '¡Calificación publicada al instante! Podés cargar otra cuando quieras.');

                summaryCache.delete(String(currentProduct.id));
                currentData = await fetchProductReviews(currentProduct.id, true);
                renderSummaryBox(currentData);
                renderReviewsList(currentData);
                updateDetailTrigger(currentProduct, currentData);
            } else {
                const user = getLoggedPublicUser();
                if (!user || !user.email) {
                    throw new Error('Debés iniciar sesión con Google para comentar.');
                }
                const res = await fetch(`${WORKER_URL}/reviews`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        productId: String(currentProduct.id),
                        productTitle: currentProduct.title || '',
                        rating: selectedRating || null,
                        serviceRating: selectedServiceRating || null,
                        storeRating: selectedStoreRating || null,
                        comment,
                        authorEmail: user.email,
                        authorName: user.nombre || user.name || 'Usuario Google',
                        authorUid: user.id || user.uid || '',
                        authorPicture: user.picture || ''
                    })
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.message || 'No se pudo enviar tu calificación.');
                }

                if (inputEl) inputEl.value = '';
                showFeedback('success', data.message || '¡Gracias! Tu calificación quedó pendiente de revisión.');
                setTimeout(() => {
                    renderComposeBox();
                }, 1400);
            }
        } catch (err) {
            showFeedback('error', err.message || 'Ocurrió un error al enviar.');
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalText;
        }
    }

    function renderReviewsList(data) {
        const slot = document.getElementById('lt-reviews-list-slot');
        if (!slot) return;

        const reviews = (data && Array.isArray(data.reviews)) ? data.reviews : [];
        if (reviews.length === 0) {
            slot.innerHTML = `
                <div class="lt-reviews-empty">
                    <span class="material-symbols-outlined" style="font-size:32px; color:#cbd5e1; display:block; margin-bottom:6px;">forum</span>
                    Todavía no hay opiniones publicadas para este producto.<br>
                    ¡Sé el primero en compartir tu experiencia!
                </div>
            `;
            return;
        }

        slot.innerHTML = `
            <div class="lt-reviews-list">
                ${reviews.map(r => `
                    <article class="lt-review-item">
                        <div class="lt-review-item-top">
                            ${r.rating ? renderStarsHtml(r.rating, 16) : '<span style="font-size:0.78rem; font-weight:700; color:#64748b;">Calificación verificada</span>'}
                            <span class="lt-review-date">${escapeHtml(formatDateAR(r.createdAt))}</span>
                        </div>
                        ${r.comment ? `<p class="lt-review-text">${escapeHtml(r.comment)}</p>` : ''}
                        ${(r.serviceRating || r.storeRating) ? `
                            <div class="lt-review-subratings">
                                ${r.serviceRating ? `<span class="lt-review-subrating-chip">Atención: <strong style="color:#d97706;">★ ${r.serviceRating}</strong></span>` : ''}
                                ${r.storeRating ? `<span class="lt-review-subrating-chip">Tienda: <strong style="color:#d97706;">★ ${r.storeRating}</strong></span>` : ''}
                            </div>
                        ` : ''}
                        ${(r.reply && r.reply.text) ? `
                            <div class="lt-review-official-reply">
                                <div class="lt-reply-header">
                                    <span class="lt-reply-brand">
                                        <img src="img/logo_provisional.png" alt="La Tarima">
                                        <span>La Tarima Decoración</span>
                                        <span class="lt-reply-badge">Respuesta oficial</span>
                                    </span>
                                    <span class="lt-review-date">${escapeHtml(formatDateAR(r.reply.repliedAt))}</span>
                                </div>
                                <p class="lt-reply-text">${escapeHtml(r.reply.text)}</p>
                            </div>
                        ` : ''}
                    </article>
                `).join('')}
            </div>
        `;
    }

    async function openModal(product) {
        if (!product || !product.id) return;
        ensureModalDom();
        currentProduct = product;

        const nameEl = document.getElementById('lt-reviews-modal-product-name');
        if (nameEl) nameEl.textContent = product.title || `Producto #${product.id}`;

        const overlay = document.getElementById('lt-reviews-modal-overlay');
        overlay.classList.add('open');
        document.body.style.overflow = 'hidden';

        renderComposeBox();

        const listSlot = document.getElementById('lt-reviews-list-slot');
        const summarySlot = document.getElementById('lt-reviews-summary-slot');
        if (summarySlot) summarySlot.innerHTML = '';
        if (listSlot) {
            listSlot.innerHTML = `<div class="lt-reviews-empty">Cargando opiniones...</div>`;
        }

        try {
            currentData = await fetchProductReviews(product.id, true);
            renderSummaryBox(currentData);
            renderReviewsList(currentData);
            updateDetailTrigger(product, currentData);
        } catch (err) {
            if (listSlot) {
                listSlot.innerHTML = `<div class="lt-reviews-empty">No se pudieron cargar las opiniones en este momento.</div>`;
            }
        }
    }

    // Re-renderizar el formulario si el usuario inicia o cierra sesión mientras el modal está abierto
    window.addEventListener('latarima:auth-changed', () => {
        const overlay = document.getElementById('lt-reviews-modal-overlay');
        if (overlay && overlay.classList.contains('open')) {
            renderComposeBox();
        }
    });

    window.ProductReviews = {
        openModal,
        closeModal,
        loadSummaryForProduct,
        invalidateCache: (productId) => {
            if (productId) summaryCache.delete(String(productId));
            else summaryCache.clear();
        }
    };
})();
