// js/admin-settings.js
// --- MODULE: ADJUSTMENTS & SETTINGS ---

(function() {
    
    window.switchSettingsTab = function(targetTabId) {
        document.querySelectorAll('.settings-tab-panel').forEach(p => p.style.display = 'none');
        document.querySelectorAll('.settings-nav-tab').forEach(t => {
            t.classList.remove('active');
            t.style.borderBottomColor = 'transparent';
            t.style.fontWeight = '700';
            t.style.color = 'var(--admin-text-muted)';
        });

        const activePanel = document.getElementById('settings-' + targetTabId);
        if (activePanel) activePanel.style.display = 'block';

        const activeBtn = document.querySelector('[data-settings-tab="' + targetTabId + '"]');
        if (activeBtn) {
            activeBtn.classList.add('active');
            activeBtn.style.borderBottomColor = 'var(--admin-accent)';
            activeBtn.style.fontWeight = '800';
            activeBtn.style.color = 'var(--admin-text-main)';
        }
    };

    window.initSettingsAdmin = function() {
        populateSettingsForm();
        bindFooterLivePreview();

        const btnSave = document.getElementById('admin-settings-save-btn');
        if (btnSave && !btnSave.dataset.settingsBound) {
            btnSave.dataset.settingsBound = 'true';
            btnSave.addEventListener('click', saveSettings);
        }

        const logoInput = document.getElementById('admin-settings-logo-input');
        if (logoInput && !logoInput.dataset.settingsBound) {
            logoInput.dataset.settingsBound = 'true';
            logoInput.addEventListener('change', uploadStoreLogo);
        }
    };

    const FOOTER_STYLE_PRESETS = {
        madera: {
            bgStart: '#241f1a',
            bgEnd: '#171310',
            borderColor: '#c0510a',
            titleColor: '#ffffff',
            textColor: '#e7dfd6',
            mutedColor: '#b8aea3',
            accentColor: '#eab308',
            badgeBg: '#0c2738',
            badgeTextColor: '#7dd3fc'
        },
        carbon: {
            bgStart: '#18181b',
            bgEnd: '#09090b',
            borderColor: '#f59e0b',
            titleColor: '#fafafa',
            textColor: '#e4e4e7',
            mutedColor: '#a1a1aa',
            accentColor: '#f59e0b',
            badgeBg: '#27272a',
            badgeTextColor: '#fde68a'
        },
        azul: {
            bgStart: '#0f172a',
            bgEnd: '#020617',
            borderColor: '#38bdf8',
            titleColor: '#f8fafc',
            textColor: '#cbd5e1',
            mutedColor: '#94a3b8',
            accentColor: '#38bdf8',
            badgeBg: '#1e293b',
            badgeTextColor: '#7dd3fc'
        },
        claro: {
            bgStart: '#f8fafc',
            bgEnd: '#eef2f6',
            borderColor: '#c0510a',
            titleColor: '#0f172a',
            textColor: '#334155',
            mutedColor: '#64748b',
            accentColor: '#c0510a',
            badgeBg: '#e0f2fe',
            badgeTextColor: '#0369a1'
        }
    };

    const QUICK_LINK_ACTIONS = [
        { value: 'view-catalogo', label: 'Ir a Catálogo' },
        { value: 'tracking', label: 'Abrir Seguir Pedido' },
        { value: 'view-about', label: 'Ir a Nosotros' },
        { value: 'view-home', label: 'Ir a Inicio' },
        { value: 'view-categories', label: 'Ir a Categorías' },
        { value: 'view-offers', label: 'Ir a Ofertas' },
        { value: 'view-videos', label: 'Ir a Videos' },
        { value: 'view-profile', label: 'Ir a Carrito' },
        { value: 'view-my-orders', label: 'Ir a Mis Compras' },
        { value: 'external', label: 'Enlace externo (URL)' }
    ];

    let footerQuickLinksDraft = [];

    function escAttr(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function renderQuickLinksEditor() {
        const listEl = document.getElementById('admin-footer-quicklinks-list');
        if (!listEl) return;

        if (!Array.isArray(footerQuickLinksDraft) || footerQuickLinksDraft.length === 0) {
            listEl.innerHTML = `<div style="font-size: 0.78rem; color: var(--admin-text-muted); font-style: italic; padding: 6px 2px;">Sin botones rápidos. Tocá "Agregar botón" para crear accesos directos.</div>`;
            return;
        }

        listEl.innerHTML = footerQuickLinksDraft.map((item, idx) => {
            const isExt = item.action === 'external';
            const optsHtml = QUICK_LINK_ACTIONS.map(o =>
                `<option value="${o.value}" ${item.action === o.value ? 'selected' : ''}>${o.label}</option>`
            ).join('');
            return `
                <div class="footer-ql-row" data-ql-idx="${idx}" style="display: grid; grid-template-columns: minmax(120px, 1fr) minmax(150px, 1fr) ${isExt ? 'minmax(160px, 1.3fr)' : ''} auto; gap: 6px; align-items: center; background: var(--admin-surface, #fff); border: 1px solid var(--admin-border-color); border-radius: 8px; padding: 6px 8px;">
                    <input type="text" class="premium-input footer-ql-label" data-ql-idx="${idx}" value="${escAttr(item.label || '')}" placeholder="Texto (ej: Catálogo)" style="padding: 0.4rem 0.6rem; font-size: 0.82rem;">
                    <select class="premium-select footer-ql-action" data-ql-idx="${idx}" style="padding: 0.4rem 0.55rem; font-size: 0.8rem;">${optsHtml}</select>
                    ${isExt ? `<input type="url" class="premium-input footer-ql-url" data-ql-idx="${idx}" value="${escAttr(item.url || '')}" placeholder="https://..." style="padding: 0.4rem 0.6rem; font-size: 0.8rem;">` : ''}
                    <div style="display: inline-flex; align-items: center; gap: 3px;">
                        <button type="button" class="btn-outline footer-ql-up" data-ql-idx="${idx}" title="Subir" ${idx === 0 ? 'disabled style="opacity:0.35; padding:4px 6px;"' : 'style="padding:4px 6px;"'}>↑</button>
                        <button type="button" class="btn-outline footer-ql-down" data-ql-idx="${idx}" title="Bajar" ${idx === footerQuickLinksDraft.length - 1 ? 'disabled style="opacity:0.35; padding:4px 6px;"' : 'style="padding:4px 6px;"'}>↓</button>
                        <button type="button" class="btn-outline footer-ql-del" data-ql-idx="${idx}" title="Quitar" style="padding:4px 6px; color:#dc2626; border-color:rgba(220,38,38,0.3);">✕</button>
                    </div>
                </div>
            `;
        }).join('');

        listEl.querySelectorAll('.footer-ql-label').forEach(inp => {
            inp.addEventListener('input', (e) => {
                const i = Number(e.target.dataset.qlIdx);
                if (footerQuickLinksDraft[i]) {
                    footerQuickLinksDraft[i].label = e.target.value;
                    updateFooterLivePreview();
                }
            });
        });
        listEl.querySelectorAll('.footer-ql-action').forEach(sel => {
            sel.addEventListener('change', (e) => {
                const i = Number(e.target.dataset.qlIdx);
                if (footerQuickLinksDraft[i]) {
                    footerQuickLinksDraft[i].action = e.target.value;
                    renderQuickLinksEditor();
                    updateFooterLivePreview();
                }
            });
        });
        listEl.querySelectorAll('.footer-ql-url').forEach(inp => {
            inp.addEventListener('input', (e) => {
                const i = Number(e.target.dataset.qlIdx);
                if (footerQuickLinksDraft[i]) {
                    footerQuickLinksDraft[i].url = e.target.value;
                    updateFooterLivePreview();
                }
            });
        });
        listEl.querySelectorAll('.footer-ql-up').forEach(btn => {
            btn.addEventListener('click', () => {
                const i = Number(btn.dataset.qlIdx);
                if (i > 0) {
                    const tmp = footerQuickLinksDraft[i - 1];
                    footerQuickLinksDraft[i - 1] = footerQuickLinksDraft[i];
                    footerQuickLinksDraft[i] = tmp;
                    renderQuickLinksEditor();
                    updateFooterLivePreview();
                }
            });
        });
        listEl.querySelectorAll('.footer-ql-down').forEach(btn => {
            btn.addEventListener('click', () => {
                const i = Number(btn.dataset.qlIdx);
                if (i < footerQuickLinksDraft.length - 1) {
                    const tmp = footerQuickLinksDraft[i + 1];
                    footerQuickLinksDraft[i + 1] = footerQuickLinksDraft[i];
                    footerQuickLinksDraft[i] = tmp;
                    renderQuickLinksEditor();
                    updateFooterLivePreview();
                }
            });
        });
        listEl.querySelectorAll('.footer-ql-del').forEach(btn => {
            btn.addEventListener('click', () => {
                const i = Number(btn.dataset.qlIdx);
                footerQuickLinksDraft.splice(i, 1);
                renderQuickLinksEditor();
                updateFooterLivePreview();
            });
        });
    }

    function applyColorInputsFromStyle(st) {
        if (!st) return;
        const map = {
            'admin-footer-color-bg-start': st.bgStart,
            'admin-footer-color-bg-end': st.bgEnd,
            'admin-footer-color-border': st.borderColor,
            'admin-footer-color-title': st.titleColor,
            'admin-footer-color-text': st.textColor,
            'admin-footer-color-muted': st.mutedColor,
            'admin-footer-color-accent': st.accentColor,
            'admin-footer-color-badge-bg': st.badgeBg,
            'admin-footer-color-badge-text': st.badgeTextColor
        };
        Object.entries(map).forEach(([id, val]) => {
            const el = document.getElementById(id);
            if (el && val) el.value = val;
        });
    }

    function populateFooterFormFromConfig(footerCfg) {
        const cfg = (typeof window.getEffectiveFooterConfig === 'function')
            ? window.getEffectiveFooterConfig(footerCfg)
            : { ...(window.DEFAULT_FOOTER_CONFIG || {}), ...(footerCfg || {}) };

        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ''; };
        const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = v !== false; };

        setChk('admin-footer-enabled', cfg.enabled);
        setChk('admin-footer-show-logo', cfg.showLogo);
        setVal('admin-footer-logo-url', cfg.logoUrl || 'img/logo_provisional.png');
        setVal('admin-footer-brand', cfg.brandName);
        setVal('admin-footer-tagline', cfg.tagline);
        setVal('admin-footer-description', cfg.description);
        setChk('admin-footer-show-social', cfg.showSocialLinks);
        setVal('admin-footer-social-heading', cfg.socialHeading);

        const visSoc = cfg.visibleSocials || {};
        ['instagram', 'tiktok', 'facebook', 'youtube', 'whatsapp', 'mercadolibre'].forEach(k => {
            setChk('admin-footer-soc-' + k, visSoc[k] !== false);
        });

        setChk('admin-footer-show-contact-col', cfg.showContactCol);
        setVal('admin-footer-contact-title', cfg.contactTitle);
        setVal('admin-footer-phone', cfg.phoneDisplay);
        setVal('admin-footer-email', cfg.email);
        setVal('admin-footer-hours', cfg.hours);

        footerQuickLinksDraft = Array.isArray(cfg.quickLinks)
            ? cfg.quickLinks.map(q => ({ label: q.label || '', action: q.action || 'view-catalogo', url: q.url || '' }))
            : [];
        renderQuickLinksEditor();

        setChk('admin-footer-show-location-col', cfg.showLocationCol);
        setVal('admin-footer-location-title', cfg.locationTitle);
        setVal('admin-footer-location', cfg.locationText);
        setVal('admin-footer-address-detail', cfg.addressDetail);
        setVal('admin-footer-shipping-note', cfg.shippingNote);
        setVal('admin-footer-maps-url', cfg.mapsUrl);
        setVal('admin-footer-maps-btn-text', cfg.mapsButtonText);

        setVal('admin-footer-copyright', cfg.copyrightText);
        setChk('admin-footer-show-badge', cfg.showBadge);
        setVal('admin-footer-badge-text', cfg.badgeText);
        setVal('admin-footer-badge-url', cfg.badgeUrl);

        applyColorInputsFromStyle(cfg.style || FOOTER_STYLE_PRESETS.madera);
        updateFooterLivePreview();
    }

    function readFooterFormValues() {
        const getVal = (id) => (document.getElementById(id)?.value || '').trim();
        const getChk = (id, def = true) => {
            const el = document.getElementById(id);
            return el ? el.checked : def;
        };
        const getCol = (id, fallback) => {
            const v = (document.getElementById(id)?.value || '').trim();
            return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : fallback;
        };

        return {
            enabled: getChk('admin-footer-enabled', true),
            showLogo: getChk('admin-footer-show-logo', true),
            logoUrl: getVal('admin-footer-logo-url') || 'img/logo_provisional.png',
            brandName: getVal('admin-footer-brand'),
            tagline: getVal('admin-footer-tagline'),
            description: getVal('admin-footer-description'),
            showSocialLinks: getChk('admin-footer-show-social', true),
            socialHeading: getVal('admin-footer-social-heading'),
            visibleSocials: {
                instagram: getChk('admin-footer-soc-instagram', true),
                tiktok: getChk('admin-footer-soc-tiktok', true),
                facebook: getChk('admin-footer-soc-facebook', true),
                youtube: getChk('admin-footer-soc-youtube', true),
                whatsapp: getChk('admin-footer-soc-whatsapp', true),
                mercadolibre: getChk('admin-footer-soc-mercadolibre', true)
            },
            showContactCol: getChk('admin-footer-show-contact-col', true),
            contactTitle: getVal('admin-footer-contact-title'),
            phoneDisplay: getVal('admin-footer-phone'),
            email: getVal('admin-footer-email'),
            hours: getVal('admin-footer-hours'),
            quickLinks: footerQuickLinksDraft
                .map(q => ({
                    label: String(q?.label || '').trim(),
                    action: String(q?.action || 'view-catalogo').trim(),
                    url: String(q?.url || '').trim()
                }))
                .filter(q => q.label.length > 0),
            showLocationCol: getChk('admin-footer-show-location-col', true),
            locationTitle: getVal('admin-footer-location-title'),
            locationText: getVal('admin-footer-location'),
            addressDetail: getVal('admin-footer-address-detail'),
            shippingNote: getVal('admin-footer-shipping-note'),
            mapsUrl: getVal('admin-footer-maps-url'),
            mapsButtonText: getVal('admin-footer-maps-btn-text'),
            copyrightText: getVal('admin-footer-copyright'),
            showBadge: getChk('admin-footer-show-badge', true),
            badgeText: getVal('admin-footer-badge-text'),
            badgeUrl: getVal('admin-footer-badge-url'),
            style: {
                bgStart: getCol('admin-footer-color-bg-start', '#241f1a'),
                bgEnd: getCol('admin-footer-color-bg-end', '#171310'),
                borderColor: getCol('admin-footer-color-border', '#c0510a'),
                titleColor: getCol('admin-footer-color-title', '#ffffff'),
                textColor: getCol('admin-footer-color-text', '#e7dfd6'),
                mutedColor: getCol('admin-footer-color-muted', '#b8aea3'),
                accentColor: getCol('admin-footer-color-accent', '#eab308'),
                badgeBg: getCol('admin-footer-color-badge-bg', '#0c2738'),
                badgeTextColor: getCol('admin-footer-color-badge-text', '#7dd3fc')
            },
            updatedAt: Date.now()
        };
    }

    function updateFooterLivePreview() {
        const previewEl = document.getElementById('admin-footer-live-preview');
        if (!previewEl || typeof window.buildGlobalFooterHtml !== 'function') return;
        const draftFooter = readFooterFormValues();
        const draftSocial = {
            instagram: (document.getElementById('admin-settings-instagram')?.value || '').trim(),
            whatsapp: (document.getElementById('admin-settings-whatsapp')?.value || '').trim(),
            facebook: (document.getElementById('admin-settings-facebook')?.value || '').trim(),
            youtube: (document.getElementById('admin-settings-youtube')?.value || '').trim(),
            tiktok: (document.getElementById('admin-settings-tiktok')?.value || '').trim(),
            mercadolibre: (document.getElementById('admin-settings-mercadolibre')?.value || '').trim()
        };
        if (typeof window.applyFooterThemeVars === 'function') {
            window.applyFooterThemeVars(previewEl, draftFooter);
        }
        previewEl.style.opacity = draftFooter.enabled ? '1' : '0.45';
        previewEl.innerHTML = window.buildGlobalFooterHtml(draftFooter, draftSocial, true);
    }

    function bindFooterLivePreview() {
        const ids = [
            'admin-footer-enabled', 'admin-footer-show-logo', 'admin-footer-logo-url',
            'admin-footer-brand', 'admin-footer-tagline', 'admin-footer-description',
            'admin-footer-show-social', 'admin-footer-social-heading',
            'admin-footer-soc-instagram', 'admin-footer-soc-tiktok', 'admin-footer-soc-facebook',
            'admin-footer-soc-youtube', 'admin-footer-soc-whatsapp', 'admin-footer-soc-mercadolibre',
            'admin-footer-show-contact-col', 'admin-footer-contact-title',
            'admin-footer-phone', 'admin-footer-email', 'admin-footer-hours',
            'admin-footer-show-location-col', 'admin-footer-location-title',
            'admin-footer-location', 'admin-footer-address-detail', 'admin-footer-shipping-note',
            'admin-footer-maps-url', 'admin-footer-maps-btn-text',
            'admin-footer-copyright', 'admin-footer-show-badge',
            'admin-footer-badge-text', 'admin-footer-badge-url',
            'admin-footer-color-bg-start', 'admin-footer-color-bg-end', 'admin-footer-color-border',
            'admin-footer-color-title', 'admin-footer-color-text', 'admin-footer-color-muted',
            'admin-footer-color-accent', 'admin-footer-color-badge-bg', 'admin-footer-color-badge-text',
            'admin-settings-instagram', 'admin-settings-whatsapp', 'admin-settings-facebook',
            'admin-settings-youtube', 'admin-settings-tiktok', 'admin-settings-mercadolibre'
        ];
        ids.forEach(id => {
            const el = document.getElementById(id);
            if (!el || el.dataset.footerPreviewBound) return;
            el.dataset.footerPreviewBound = 'true';
            el.addEventListener('input', updateFooterLivePreview);
            el.addEventListener('change', updateFooterLivePreview);
        });

        const btnAddQl = document.getElementById('btn-footer-add-quicklink');
        if (btnAddQl && !btnAddQl.dataset.footerBound) {
            btnAddQl.dataset.footerBound = 'true';
            btnAddQl.addEventListener('click', () => {
                footerQuickLinksDraft.push({ label: 'Nuevo enlace', action: 'view-catalogo', url: '' });
                renderQuickLinksEditor();
                updateFooterLivePreview();
            });
        }

        const btnReset = document.getElementById('btn-footer-reset-defaults');
        if (btnReset && !btnReset.dataset.footerBound) {
            btnReset.dataset.footerBound = 'true';
            btnReset.addEventListener('click', () => {
                if (!confirm('¿Restaurar todos los textos, botones y colores del pie de página a los valores originales? (Recordá tocar Guardar Cambios para confirmar)')) return;
                populateFooterFormFromConfig(window.DEFAULT_FOOTER_CONFIG || {});
            });
        }

        document.querySelectorAll('.btn-footer-preset').forEach(btn => {
            if (btn.dataset.footerBound) return;
            btn.dataset.footerBound = 'true';
            btn.addEventListener('click', () => {
                const key = btn.dataset.preset;
                const preset = FOOTER_STYLE_PRESETS[key];
                if (!preset) return;
                applyColorInputsFromStyle(preset);
                updateFooterLivePreview();
            });
        });

        updateFooterLivePreview();
    }

    function populateSettingsForm() {
        // Cargar Título e Identidad
        const homeConfig = window.appConfig && window.appConfig.home ? window.appConfig.home : {};
        const titleField = document.getElementById('admin-settings-title');
        const subtitleField = document.getElementById('admin-settings-subtitle');
        
        if (titleField) titleField.value = homeConfig.title || '';
        if (subtitleField) subtitleField.value = homeConfig.subtitle || '';

        // Cargar Redes Sociales
        const social = window.socialLinks || {};
        const instagramField = document.getElementById('admin-settings-instagram');
        const whatsappField = document.getElementById('admin-settings-whatsapp');
        const facebookField = document.getElementById('admin-settings-facebook');
        const youtubeField = document.getElementById('admin-settings-youtube');
        const tiktokField = document.getElementById('admin-settings-tiktok');
        const mercadolibreField = document.getElementById('admin-settings-mercadolibre');

        if (instagramField) instagramField.value = social.instagram || '';
        if (whatsappField) whatsappField.value = social.whatsapp || '';
        if (facebookField) facebookField.value = social.facebook || '';
        if (youtubeField) youtubeField.value = social.youtube || '';
        if (tiktokField) tiktokField.value = social.tiktok || '';
        if (mercadolibreField) mercadolibreField.value = social.mercadolibre || '';

        // Temática / Skin
        const themeSelect = document.getElementById('admin-settings-theme-select');
        if (themeSelect) {
            themeSelect.value = window.activeTheme || 'classic';
        }

        // Vacaciones
        const vacation = window.vacationConfig || {};
        const vacActive = document.getElementById('admin-settings-vacation-active');
        const vacShowModal = document.getElementById('admin-settings-vacation-show-modal');
        const vacModalImage = document.getElementById('admin-settings-vacation-modal-image');
        const vacStartEnd = document.getElementById('admin-settings-vacation-start-end');
        const vacDeliveries = document.getElementById('admin-settings-vacation-deliveries');
        const vacMessage = document.getElementById('admin-settings-vacation-message');

        if (vacActive) vacActive.checked = !!vacation.active;
        if (vacShowModal) vacShowModal.checked = vacation.showModal !== false;
        if (vacModalImage) vacModalImage.value = vacation.modalImage || '';
        if (vacStartEnd) vacStartEnd.value = vacation.startDate || '';
        if (vacDeliveries) vacDeliveries.value = vacation.deliveriesDate || '';
        if (vacMessage) vacMessage.value = vacation.message || '';

        // Pie de Página Global (100% editable)
        populateFooterFormFromConfig(window.footerConfig || (window.siteConfig && window.siteConfig.footerConfig) || {});
    }

    async function saveSettings() {
        const btnSave = document.getElementById('admin-settings-save-btn');
        const originalText = btnSave.innerHTML;
        btnSave.disabled = true;
        btnSave.innerHTML = '<span class="material-symbols-outlined spin">autorenew</span> Guardando...';

        try {
            // Actualizar Título de Home
            if (!window.appConfig) window.appConfig = {};
            if (!window.appConfig.home) window.appConfig.home = {};
            window.appConfig.home.title = document.getElementById('admin-settings-title').value.trim();
            window.appConfig.home.subtitle = document.getElementById('admin-settings-subtitle').value.trim();

            // Actualizar Redes Sociales
            if (!window.socialLinks) window.socialLinks = {};
            window.socialLinks.instagram = document.getElementById('admin-settings-instagram').value.trim();
            window.socialLinks.whatsapp = document.getElementById('admin-settings-whatsapp').value.trim();
            window.socialLinks.facebook = document.getElementById('admin-settings-facebook').value.trim();
            window.socialLinks.youtube = document.getElementById('admin-settings-youtube').value.trim();
            window.socialLinks.tiktok = document.getElementById('admin-settings-tiktok').value.trim();
            window.socialLinks.mercadolibre = document.getElementById('admin-settings-mercadolibre').value.trim();

            // Tema activo
            const themeSelect = document.getElementById('admin-settings-theme-select');
            if (themeSelect) {
                window.activeTheme = themeSelect.value;
            }

            // Vacaciones
            if (!window.vacationConfig) window.vacationConfig = {};
            window.vacationConfig.active = document.getElementById('admin-settings-vacation-active').checked;
            const vacShowModalEl = document.getElementById('admin-settings-vacation-show-modal');
            const vacModalImageEl = document.getElementById('admin-settings-vacation-modal-image');
            window.vacationConfig.showModal = vacShowModalEl ? vacShowModalEl.checked : true;
            window.vacationConfig.modalImage = vacModalImageEl ? vacModalImageEl.value.trim() : (window.vacationConfig.modalImage || '');
            window.vacationConfig.startDate = document.getElementById('admin-settings-vacation-start-end').value.trim();
            window.vacationConfig.deliveriesDate = document.getElementById('admin-settings-vacation-deliveries').value.trim();
            window.vacationConfig.message = document.getElementById('admin-settings-vacation-message').value.trim();

            // Pie de Página Global
            if (document.getElementById('admin-footer-brand')) {
                window.footerConfig = readFooterFormValues();
                if (window.siteConfig) window.siteConfig.footerConfig = window.footerConfig;
                try { localStorage.setItem('latarima_footer_config_v1', JSON.stringify(window.footerConfig)); } catch (_) {}
            }

            // Sincronizar pie de página y redes con Cloudflare KV (funciona también online fuera de la PC)
            let cloudFooterOk = false;
            if (typeof window.pushFooterToCloud === 'function') {
                cloudFooterOk = await window.pushFooterToCloud(window.footerConfig, window.socialLinks);
            }

            // Sincronizar con el servidor local (si estamos en localhost) y guardar en disco
            const hostNow = window.location.hostname;
            const isLocalSrv = hostNow === 'localhost' || hostNow === '127.0.0.1' || hostNow.startsWith('192.168.');
            if (isLocalSrv && typeof window.syncSiteConfigWithServer === 'function') {
                await window.syncSiteConfigWithServer();
            }

            // Actualizar vista del cliente, redes y pie de página en tiempo real
            applyThemeInRealTime();
            if (typeof window.initClientVacationMode === 'function') window.initClientVacationMode();
            if (typeof window.renderGlobalSocialLinks === 'function') window.renderGlobalSocialLinks();
            if (typeof window.renderGlobalFooter === 'function') window.renderGlobalFooter();
            updateFooterLivePreview();

            // Mostrar notificación exitosa
            if (typeof window.showAdminToast === 'function') {
                window.showAdminToast(cloudFooterOk ? '☁️ ¡Ajustes y Pie de Página guardados y sincronizados!' : '✅ ¡Ajustes y Pie de Página guardados!');
            } else {
                alert('¡Ajustes guardados correctamente!');
            }
        } catch (error) {
            console.error('Error al guardar ajustes:', error);
            alert('Error al conectar con el servidor para guardar ajustes.');
        } finally {
            btnSave.disabled = false;
            btnSave.innerHTML = originalText;
        }
    }

    function applyThemeInRealTime() {
        // Quitar clases previas
        document.body.className = document.body.className.replace(/\btheme-\S+/g, '');
        if (window.activeTheme && window.activeTheme !== 'classic') {
            document.body.classList.add('theme-' + window.activeTheme);
        }
    }

    async function uploadStoreLogo(e) {
        const file = e.target.files[0];
        if (!file) return;

        const statusLabel = document.getElementById('admin-settings-logo-status');
        if (statusLabel) statusLabel.textContent = 'Subiendo y optimizando...';

        const formData = new FormData();
        formData.append('category', 'logos');
        formData.append('title', 'logo_provisional'); // Nombre clave para el logo
        formData.append('image', file);

        try {
            const res = await fetch('/api/upload-image', {
                method: 'POST',
                body: formData
            });

            const data = await res.json();
            if (data.success) {
                // Actualizar logotipos en pantalla
                const logoImg = document.getElementById('admin-settings-logo-preview');
                if (logoImg) logoImg.src = data.url + '?v=' + Date.now();

                // Cambiar el logo principal del sitio y favicon en tiempo real
                const siteLogo = document.querySelector('.header-logo img, .splash-logo');
                if (siteLogo) siteLogo.src = data.url + '?v=' + Date.now();

                const faviconLinks = document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]');
                faviconLinks.forEach(link => {
                    link.href = 'favicon.ico?v=' + Date.now();
                });

                if (statusLabel) statusLabel.textContent = '¡Logo y favicon subidos con éxito!';
            } else {
                throw new Error(data.message);
            }
        } catch (err) {
            console.error('Error subiendo logo:', err);
            if (statusLabel) statusLabel.textContent = 'Error al subir logo.';
        }
    }

    window.initMaintenanceAdmin = function() {
        const optimizeBtn = document.getElementById('maintenance-optimize-images-btn');
        const statusMsg = document.getElementById('maintenance-optimize-status');
        if (!optimizeBtn) return;

        optimizeBtn.addEventListener('click', async () => {
            optimizeBtn.disabled = true;
            const originalBtnHtml = optimizeBtn.innerHTML;
            optimizeBtn.innerHTML = '<span class="material-symbols-outlined spin">autorenew</span> Optimizando...';
            
            if (statusMsg) {
                statusMsg.style.display = 'block';
                statusMsg.style.background = '#EFF6FF';
                statusMsg.style.color = '#1E40AF';
                statusMsg.textContent = '⏳ Ejecutando optimización en el servidor (conversión a WebP y limpieza de huérfanos)...';
            }
            
            try {
                const res = await fetch('/api/maintenance/clean-and-convert', {
                    method: 'POST'
                });
                const data = await res.json();
                
                if (data.success) {
                    if (statusMsg) {
                        statusMsg.style.background = '#DCFCE7';
                        statusMsg.style.color = '#15803D';
                        statusMsg.textContent = `✅ Catálogo optimizado con éxito! Se procesaron imágenes correctamente.`;
                    }
                    alert('Catálogo optimizado correctamente.');
                } else {
                    throw new Error(data.message || 'Error en la optimización');
                }
            } catch (err) {
                console.error('Error optimizando catálogo:', err);
                if (statusMsg) {
                    statusMsg.style.background = '#FEE2E2';
                    statusMsg.style.color = '#B91C1C';
                    statusMsg.textContent = '⚠️ Error al optimizar catálogo. Consulta la consola de Node para más detalles.';
                }
                alert('Error al optimizar catálogo.');
            } finally {
                optimizeBtn.disabled = false;
                optimizeBtn.innerHTML = originalBtnHtml;
            }
        });
    };

    window.initPagesGroupingAdmin = function() {
        // Nombres legibles para el encabezado del panel editor
        const PAGE_NAMES = {
            home:       'Inicio',
            categories: 'Categorías (Explorar)',
            catalogo:   'Catálogo Completo',
            videos:     'Videos',
            nosotros:   'Nosotros',
            avisos:     'Avisos',
            search:     'Buscador',
            cart:       'Carrito de Compras',
            mayorista:  'Canal Mayorista'
        };

        const cards = document.querySelectorAll('.page-card');
        const editorLabel = document.getElementById('page-editor-label');
        const allSubviews = document.querySelectorAll('#page-editor-content .admin-subview');

        function selectPage(pageKey) {
            // Marcar tarjeta activa
            cards.forEach(c => c.classList.toggle('active', c.getAttribute('data-page') === pageKey));

            // Actualizar etiqueta del panel
            if (editorLabel) editorLabel.textContent = PAGE_NAMES[pageKey] || pageKey;

            // Mostrar subvista correcta
            allSubviews.forEach(sv => {
                sv.style.display = sv.id === `subview-page-${pageKey}` ? 'block' : 'none';
            });

            // Scroll suave al panel editor
            const panel = document.querySelector('.page-editor-panel');
            if (panel) {
                setTimeout(() => panel.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
            }
        }

        // Asignar listeners a las tarjetas
        cards.forEach(card => {
            card.addEventListener('click', () => {
                selectPage(card.getAttribute('data-page'));
            });
        });

        // Inicializar mostrando "Inicio"
        selectPage('home');
    };
})();

