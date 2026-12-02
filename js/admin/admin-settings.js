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

    function readFooterFormValues() {
        const defaults = window.DEFAULT_FOOTER_CONFIG || {};
        return {
            enabled: document.getElementById('admin-footer-enabled') ? document.getElementById('admin-footer-enabled').checked : true,
            showSocialLinks: document.getElementById('admin-footer-show-social') ? document.getElementById('admin-footer-show-social').checked : true,
            brandName: (document.getElementById('admin-footer-brand')?.value || '').trim() || defaults.brandName || 'LA TARIMA',
            tagline: (document.getElementById('admin-footer-tagline')?.value || '').trim(),
            description: (document.getElementById('admin-footer-description')?.value || '').trim(),
            phoneDisplay: (document.getElementById('admin-footer-phone')?.value || '').trim(),
            email: (document.getElementById('admin-footer-email')?.value || '').trim(),
            hours: (document.getElementById('admin-footer-hours')?.value || '').trim(),
            locationText: (document.getElementById('admin-footer-location')?.value || '').trim(),
            addressDetail: (document.getElementById('admin-footer-address-detail')?.value || '').trim(),
            mapsUrl: (document.getElementById('admin-footer-maps-url')?.value || '').trim(),
            copyrightText: (document.getElementById('admin-footer-copyright')?.value || '').trim(),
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
        previewEl.style.opacity = draftFooter.enabled ? '1' : '0.45';
        previewEl.innerHTML = window.buildGlobalFooterHtml(draftFooter, draftSocial, true);
    }

    function bindFooterLivePreview() {
        const ids = [
            'admin-footer-enabled', 'admin-footer-show-social', 'admin-footer-brand',
            'admin-footer-tagline', 'admin-footer-description', 'admin-footer-phone',
            'admin-footer-email', 'admin-footer-hours', 'admin-footer-location',
            'admin-footer-address-detail', 'admin-footer-maps-url', 'admin-footer-copyright',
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
        const vacStartEnd = document.getElementById('admin-settings-vacation-start-end');
        const vacDeliveries = document.getElementById('admin-settings-vacation-deliveries');
        const vacMessage = document.getElementById('admin-settings-vacation-message');

        if (vacActive) vacActive.checked = !!vacation.active;
        if (vacStartEnd) vacStartEnd.value = vacation.startDate || '';
        if (vacDeliveries) vacDeliveries.value = vacation.deliveriesDate || '';
        if (vacMessage) vacMessage.value = vacation.message || '';

        // Pie de Página Global
        const footerCfg = {
            ...(window.DEFAULT_FOOTER_CONFIG || {}),
            ...(window.footerConfig || (window.siteConfig && window.siteConfig.footerConfig) || {})
        };
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
        const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = v !== false; };
        setChk('admin-footer-enabled', footerCfg.enabled);
        setChk('admin-footer-show-social', footerCfg.showSocialLinks);
        setVal('admin-footer-brand', footerCfg.brandName);
        setVal('admin-footer-tagline', footerCfg.tagline);
        setVal('admin-footer-description', footerCfg.description);
        setVal('admin-footer-phone', footerCfg.phoneDisplay);
        setVal('admin-footer-email', footerCfg.email);
        setVal('admin-footer-hours', footerCfg.hours);
        setVal('admin-footer-location', footerCfg.locationText);
        setVal('admin-footer-address-detail', footerCfg.addressDetail);
        setVal('admin-footer-maps-url', footerCfg.mapsUrl);
        setVal('admin-footer-copyright', footerCfg.copyrightText);
        updateFooterLivePreview();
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

