/* =============================================================================
   js/ui/desktop-header.js
   Lógica de la Cabecera de Escritorio estilo Mercado Libre (>= 900px)
   100% aislada del modo móvil.
   ============================================================================= */

(function () {
    function syncActive(viewId) {
        const links = document.querySelectorAll('.desktop-nav-link[data-target], .desktop-account-link[data-target]');
        links.forEach(link => {
            if (link.getAttribute('data-target') === viewId) {
                link.classList.add('active');
            } else {
                link.classList.remove('active');
            }
        });
    }

    function syncCartBadge() {
        const desktopBadge = document.getElementById('desktop-cart-badge');
        const menuCartBadge = document.getElementById('desktop-menu-cart-badge');
        try {
            const raw = localStorage.getItem('cartItems');
            const list = raw ? JSON.parse(raw) : [];
            const count = Array.isArray(list) ? list.length : 0;
            if (desktopBadge) {
                if (count > 0) {
                    desktopBadge.textContent = count;
                    desktopBadge.style.display = 'inline-flex';
                } else {
                    desktopBadge.style.display = 'none';
                }
            }
            if (menuCartBadge) {
                if (count > 0) {
                    menuCartBadge.textContent = count;
                    menuCartBadge.style.display = 'inline-flex';
                } else {
                    menuCartBadge.style.display = 'none';
                }
            }
        } catch (e) {
            if (desktopBadge) desktopBadge.style.display = 'none';
            if (menuCartBadge) menuCartBadge.style.display = 'none';
        }
    }

    function syncNotifBadge() {
        if (window.NotificationsCenter && typeof window.NotificationsCenter.syncBadges === 'function') {
            window.NotificationsCenter.syncBadges();
            return;
        }
        const mobileBadge = document.getElementById('header-nav-badge');
        const desktopBadge = document.getElementById('desktop-notif-badge');
        const menuNotifDot = document.getElementById('desktop-menu-notif-badge');
        if (!mobileBadge) return;
        const hasUnread = mobileBadge.style.display !== 'none';
        if (desktopBadge) desktopBadge.style.display = hasUnread ? 'inline-flex' : 'none';
        if (menuNotifDot) menuNotifDot.style.display = hasUnread ? 'block' : 'none';
    }

    const WORKER_URL = 'https://super-shadow-4ad9.latarimadecoracion.workers.dev';
    const GEO_META_KEY = 'latarima_geo_meta';
    let cpListenerAttached = false;

    function saveDetectedLocation(cp, localidad = '', provincia = '', isAuto = false) {
        let resolvedCity = localidad || '';
        let resolvedProv = provincia || '';
        const cleanCp = (cp || '').toString().replace(/\D/g, '').slice(0, 4);
        try {
            if (cleanCp && typeof window.lookupPostalCode === 'function') {
                const res = window.lookupPostalCode(cleanCp);
                if (res && !res.error) {
                    if (!resolvedCity) resolvedCity = res.localidad || res.partido || res.departamento || '';
                    if (!resolvedProv) resolvedProv = res.provincia || '';
                }
            }

            if (cleanCp || resolvedCity || resolvedProv) {
                if (window.UserDataManager && typeof window.UserDataManager.get === 'function' && typeof window.UserDataManager.save === 'function') {
                    const existing = window.UserDataManager.get() || {};
                    const existingZip = (existing.zipCode || '').trim();
                    const cpChanged = Boolean(cleanCp && cleanCp !== existingZip);
                    window.UserDataManager.save({
                        zipCode: cleanCp || existingZip || '',
                        locality: cpChanged ? resolvedCity : (resolvedCity || existing.locality || ''),
                        province: cpChanged ? resolvedProv : (resolvedProv || existing.province || '')
                    });
                } else {
                    const uRaw = localStorage.getItem('userData');
                    const existing = uRaw ? JSON.parse(uRaw) : {};
                    const existingZip = (existing.zipCode || '').trim();
                    const cpChanged = Boolean(cleanCp && cleanCp !== existingZip);
                    const updated = {
                        ...existing,
                        zipCode: cleanCp || existingZip || '',
                        locality: cpChanged ? resolvedCity : (resolvedCity || existing.locality || ''),
                        province: cpChanged ? resolvedProv : (resolvedProv || existing.province || '')
                    };
                    localStorage.setItem('userData', JSON.stringify(updated));
                    if (updated.zipCode) {
                        localStorage.setItem('user_offers_cp', updated.zipCode);
                    }
                    window.dispatchEvent(new CustomEvent('latarima:cp-updated', {
                        detail: {
                            zipCode: updated.zipCode,
                            locality: updated.locality || '',
                            province: updated.province || '',
                            userData: updated
                        }
                    }));
                }

                localStorage.setItem(GEO_META_KEY, JSON.stringify({
                    geoSource: isAuto ? 'auto' : 'manual',
                    ipCity: resolvedCity || ''
                }));
            }
        } catch (err) {}
        renderLocation();
        return { cp: cleanCp, locality: resolvedCity, province: resolvedProv };
    }

    function renderLocation() {
        const locValEl = document.getElementById('desktop-location-value');
        if (!locValEl) return;
        try {
            let data = {};
            if (window.UserDataManager && typeof window.UserDataManager.get === 'function') {
                data = window.UserDataManager.get() || {};
            } else {
                const raw = localStorage.getItem('userData');
                data = raw ? JSON.parse(raw) : {};
            }
            const zip = (window.UserDataManager && typeof window.UserDataManager.getZipCode === 'function')
                ? window.UserDataManager.getZipCode()
                : (data.zipCode || '').trim();
            let locality = (data.locality || '').trim();

            if (zip && !locality && typeof window.lookupPostalCode === 'function') {
                const res = window.lookupPostalCode(zip);
                if (res && !res.error) {
                    locality = (res.localidad || res.partido || '').trim();
                }
            }

            if (!zip && !locality) {
                try {
                    const metaRaw = localStorage.getItem(GEO_META_KEY);
                    if (metaRaw) {
                        const meta = JSON.parse(metaRaw);
                        if (meta && meta.ipCity) locality = String(meta.ipCity).trim();
                    }
                } catch (e) {}
            }

            if (zip && locality) {
                locValEl.textContent = `CP ${zip} (${locality})`;
                return;
            }
            if (zip) {
                locValEl.textContent = `CP ${zip}`;
                return;
            }
            if (locality) {
                locValEl.textContent = locality;
                return;
            }
        } catch (e) {}
        locValEl.textContent = 'Detectando...';
    }

    async function detectViaBrowserGPS(interactiveFeedback = null) {
        if (!('geolocation' in navigator)) {
            if (interactiveFeedback) {
                interactiveFeedback.textContent = 'Tu navegador no soporta geolocalización. Ingresá tu CP manualmente.';
                interactiveFeedback.style.display = 'block';
            }
            return false;
        }

        return new Promise((resolve) => {
            navigator.geolocation.getCurrentPosition(
                async (pos) => {
                    try {
                        const lat = pos.coords.latitude;
                        const lon = pos.coords.longitude;
                        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=16&addressdetails=1`, {
                            headers: { 'Accept-Language': 'es' }
                        });
                        if (res.ok) {
                            const data = await res.json();
                            const addr = (data && data.address) || {};
                            const rawPost = addr.postcode || '';
                            const cleanCp = rawPost.replace(/\D/g, '').slice(0, 4);
                            const city = addr.city || addr.town || addr.suburb || addr.municipality || addr.village || addr.state_district || '';
                            const state = addr.state || '';
                            if (cleanCp || city) {
                                saveDetectedLocation(cleanCp, city, state, true);
                                resolve(true);
                                return;
                            }
                        }
                    } catch (err) {
                        console.warn('[Geo] Error consultando Nominatim:', err);
                    }
                    if (interactiveFeedback) {
                        interactiveFeedback.textContent = 'No pudimos obtener el código postal exacto. Ingresalo abajo.';
                        interactiveFeedback.style.display = 'block';
                    }
                    resolve(false);
                },
                (err) => {
                    if (interactiveFeedback) {
                        interactiveFeedback.textContent = err.code === 1
                            ? 'Permiso de ubicación denegado. Podés ingresar tu CP manualmente.'
                            : 'No pudimos detectar tu GPS. Ingresá tu CP manualmente.';
                        interactiveFeedback.style.display = 'block';
                    }
                    resolve(false);
                },
                { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 }
            );
        });
    }

    async function autoDetectLocation() {
        // Si ya tenemos ubicación guardada con CP, no molestamos al usuario
        try {
            const existingZip = (window.UserDataManager && typeof window.UserDataManager.get === 'function')
                ? (window.UserDataManager.get().zipCode || '').trim()
                : (JSON.parse(localStorage.getItem('userData') || '{}').zipCode || '').trim();
            if (existingZip) {
                renderLocation();
                return;
            }
        } catch (e) {}

        let ipCity = '';
        let ipRegion = '';
        let ipCp = '';

        // 1. Intentar detección silenciosa por IP vía Cloudflare Worker (/geo)
        try {
            const res = await fetch(`${WORKER_URL}/geo`);
            if (res.ok) {
                const g = await res.json();
                if (g && g.success) {
                    ipCity = g.city || '';
                    ipRegion = g.region || '';
                    ipCp = (g.postalCode || '').replace(/\D/g, '').slice(0, 4);
                }
            }
        } catch (e) {}

        // Fallback silencioso IP público si el Worker aún no tiene /geo
        if (!ipCity && !ipCp) {
            try {
                const resIp = await fetch('https://ipapi.co/json/');
                if (resIp.ok) {
                    const g = await resIp.json();
                    if (g && !g.error) {
                        ipCity = g.city || '';
                        ipRegion = g.region || '';
                        ipCp = (g.postal || '').replace(/\D/g, '').slice(0, 4);
                    }
                }
            } catch (e) {}
        }

        if (ipCp && ipCity) {
            saveDetectedLocation(ipCp, ipCity, ipRegion, true);
            return;
        }

        if (ipCity) {
            saveDetectedLocation('', ipCity, ipRegion, true);
        }

        // 2. Si faltó el CP exacto y no preguntamos todavía en esta sesión, pedir permiso GPS amablemente
        const alreadyPrompted = sessionStorage.getItem('lt_geo_prompted');
        if (!alreadyPrompted && 'geolocation' in navigator) {
            sessionStorage.setItem('lt_geo_prompted', '1');
            const ok = await detectViaBrowserGPS(null);
            if (ok) return;
        }

        // Si ni IP ni GPS resolvieron, mostrar invitación limpia a ingresar CP
        const locValEl = document.getElementById('desktop-location-value');
        if (locValEl && (!locValEl.textContent || locValEl.textContent === 'Detectando...')) {
            locValEl.textContent = ipCity || 'Ingresá tu CP';
        }
    }

    function openLocationModal() {
        const existing = document.getElementById('desktop-cp-modal');
        if (existing) existing.remove();

        let currentCp = '';
        try {
            if (window.UserDataManager && typeof window.UserDataManager.getZipCode === 'function') {
                currentCp = window.UserDataManager.getZipCode();
            } else {
                const raw = localStorage.getItem('userData');
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed && parsed.zipCode) currentCp = String(parsed.zipCode).trim();
                }
            }
        } catch (e) {}

        const overlay = document.createElement('div');
        overlay.id = 'desktop-cp-modal';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.55);backdrop-filter:blur(4px);z-index:99999;display:flex;align-items:center;justify-content:center;padding:1rem;';
        overlay.innerHTML = `
            <div style="background:#fff;border-radius:16px;width:100%;max-width:400px;padding:1.5rem;box-shadow:0 20px 40px rgba(0,0,0,0.22);font-family:var(--font-main,'Outfit',sans-serif);">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.75rem;">
                    <h3 style="margin:0;font-size:1.05rem;font-weight:800;color:#0f172a;display:flex;align-items:center;gap:6px;">
                        <span class="material-symbols-outlined" style="color:var(--primary-color,#A0715B);">location_on</span>
                        Elegí dónde recibir tus compras
                    </h3>
                    <button type="button" id="close-desktop-cp-modal" style="background:none;border:none;font-size:1.3rem;cursor:pointer;color:#64748b;">&times;</button>
                </div>
                <p style="margin:0 0 1rem 0;font-size:0.84rem;color:#64748b;line-height:1.45;">
                    Detectá tu ubicación automáticamente o ingresá tu Código Postal para ver los costos de envío reales.
                </p>
                <button type="button" id="btn-desktop-detect-gps" style="width:100%;margin-bottom:1rem;background:#f8fafc;color:#0f172a;border:1.5px solid #cbd5e1;border-radius:10px;padding:0.65rem 1rem;font-weight:700;font-size:0.85rem;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;transition:all 0.15s;">
                    <span class="material-symbols-outlined" style="font-size:18px;color:var(--primary-color,#A0715B);">my_location</span>
                    <span id="lbl-detect-gps">Detectar mi ubicación exacta (GPS)</span>
                </button>
                <div style="font-size:0.74rem;font-weight:700;color:#94a3b8;text-transform:uppercase;margin-bottom:6px;text-align:center;">o ingresá tu Código Postal</div>
                <form id="form-desktop-cp" style="display:flex;gap:8px;align-items:stretch;">
                    <input type="text" id="input-desktop-cp" value="${currentCp}" placeholder="Ej: 1686 o 1425" inputmode="numeric" maxlength="8" required style="flex:1;min-width:0;padding:0.65rem 0.85rem;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.95rem;font-weight:600;outline:none;">
                    <button type="submit" id="btn-desktop-cp-submit" style="width:auto;max-width:none;flex-shrink:0;background:var(--primary-color,#A0715B);color:#fff;border:none;border-radius:10px;padding:0 1.15rem;font-weight:700;cursor:pointer;">Guardar</button>
                </form>
                <div id="desktop-cp-feedback" style="margin-top:0.65rem;font-size:0.8rem;color:#dc2626;display:none;"></div>
            </div>
        `;
        document.body.appendChild(overlay);

        const close = () => overlay.remove();
        overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
        document.getElementById('close-desktop-cp-modal')?.addEventListener('click', close);

        if (window.ensurePostalLookupLoaded) {
            window.ensurePostalLookupLoaded();
        }

        const feedback = document.getElementById('desktop-cp-feedback');
        document.getElementById('btn-desktop-detect-gps')?.addEventListener('click', async () => {
            const btn = document.getElementById('btn-desktop-detect-gps');
            const lbl = document.getElementById('lbl-detect-gps');
            if (feedback) feedback.style.display = 'none';
            if (btn) btn.disabled = true;
            if (lbl) lbl.textContent = 'Obteniendo ubicación...';
            const ok = await detectViaBrowserGPS(feedback);
            if (btn) btn.disabled = false;
            if (lbl) lbl.textContent = 'Detectar mi ubicación exacta (GPS)';
            if (ok) close();
        });

        const cpInputEl = document.getElementById('input-desktop-cp');
        if (cpInputEl) {
            setTimeout(() => { cpInputEl.focus(); cpInputEl.select(); }, 30);
        }

        document.getElementById('form-desktop-cp')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const val = (document.getElementById('input-desktop-cp')?.value || '').trim();
            const cleanCp = val.replace(/\D/g, '').slice(0, 4);
            if (!cleanCp || cleanCp.length < 4) {
                if (feedback) {
                    feedback.textContent = 'Ingresá un Código Postal numérico válido (4 dígitos).';
                    feedback.style.display = 'block';
                }
                return;
            }
            const submitBtn = document.getElementById('btn-desktop-cp-submit');
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = '...';
            }
            try {
                if (typeof window.lookupPostalCode !== 'function' && typeof window.ensurePostalLookupLoaded === 'function') {
                    await window.ensurePostalLookupLoaded();
                }
            } catch (_) {}
            const savedLoc = saveDetectedLocation(cleanCp, '', '', false);
            if (window.showToast) {
                const locLabel = savedLoc && savedLoc.locality ? ` (${savedLoc.locality})` : '';
                window.showToast(`Ubicación actualizada: CP ${cleanCp}${locLabel}`);
            }
            close();
        });
    }

    function closeNotifDropdown() {
        const wrapper = document.getElementById('desktop-notif-wrapper');
        const btn = document.getElementById('desktop-notif-btn');
        if (wrapper) wrapper.classList.remove('open');
        if (btn) btn.setAttribute('aria-expanded', 'false');
    }

    function toggleNotifDropdown(forceState) {
        const wrapper = document.getElementById('desktop-notif-wrapper');
        const btn = document.getElementById('desktop-notif-btn');
        if (!wrapper) return;
        const shouldOpen = typeof forceState === 'boolean'
            ? forceState
            : !wrapper.classList.contains('open');
        if (shouldOpen) {
            closeUserMenu();
            if (window.NotificationsCenter) {
                window.NotificationsCenter.renderDesktopDropdown();
                window.NotificationsCenter.scanAll();
            }
        }
        wrapper.classList.toggle('open', shouldOpen);
        if (btn) btn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
    }

    function closeUserMenu() {
        const wrapper = document.getElementById('desktop-user-menu-wrapper');
        const btn = document.getElementById('desktop-user-trigger');
        if (wrapper) wrapper.classList.remove('open');
        if (btn) btn.setAttribute('aria-expanded', 'false');
    }

    function toggleUserMenu(forceState) {
        const wrapper = document.getElementById('desktop-user-menu-wrapper');
        const btn = document.getElementById('desktop-user-trigger');
        if (!wrapper) return;
        const shouldOpen = typeof forceState === 'boolean'
            ? forceState
            : !wrapper.classList.contains('open');
        if (shouldOpen) closeNotifDropdown();
        wrapper.classList.toggle('open', shouldOpen);
        if (btn) btn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
    }

    function navigateFromMenu(viewId) {
        closeUserMenu();
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
        }
        if (window.navigateToView) {
            window.navigationHistory = [];
            window.navigateToView(viewId);
        }
    }

    let isQuickPublishingGithub = false;

    const CLIENT_PREVIEW_STORAGE_KEY = 'lt_client_preview_mode';

    function isClientPreviewActive() {
        try {
            return sessionStorage.getItem(CLIENT_PREVIEW_STORAGE_KEY) === '1';
        } catch (_) {
            return false;
        }
    }
    window.isClientPreviewActive = isClientPreviewActive;

    function isRealAdminStaff() {
        const currentUser = (window.AdminAuth && typeof window.AdminAuth.getCurrentUser === 'function')
            ? window.AdminAuth.getCurrentUser()
            : ((window.AdminAuth && typeof window.AdminAuth.getPublicUser === 'function') ? window.AdminAuth.getPublicUser() : null);
        return Boolean(
            window.AdminAuth && (
                (currentUser && (currentUser.role === 'superadmin' || currentUser.role === 'colaborador')) ||
                (typeof window.AdminAuth.isAuthenticated === 'function' && window.AdminAuth.isAuthenticated())
            )
        );
    }

    function syncClientPreviewTrigger() {
        const btn = document.getElementById('btn-desktop-client-preview');
        const realAdmin = isRealAdminStaff();
        const active = realAdmin && isClientPreviewActive();
        if (document.body) {
            document.body.classList.toggle('client-preview-mode', active);
        }
        if (!btn) return;
        btn.style.display = realAdmin ? 'inline-flex' : 'none';
        if (active) {
            btn.style.background = '#2563eb';
            btn.style.color = '#ffffff';
            btn.style.borderColor = '#1d4ed8';
            btn.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.25)';
            btn.title = 'Vista Cliente ACTIVA — Clic para volver a modo Admin';
            btn.setAttribute('aria-pressed', 'true');
        } else {
            btn.style.background = '#f1f5f9';
            btn.style.color = '#334155';
            btn.style.borderColor = '#cbd5e1';
            btn.style.boxShadow = 'none';
            btn.title = 'Ver la web como cliente';
            btn.setAttribute('aria-pressed', 'false');
        }
    }

    function toggleClientPreview() {
        if (!isRealAdminStaff()) return;
        const nextActive = !isClientPreviewActive();
        try {
            if (nextActive) {
                sessionStorage.setItem(CLIENT_PREVIEW_STORAGE_KEY, '1');
            } else {
                sessionStorage.removeItem(CLIENT_PREVIEW_STORAGE_KEY);
            }
        } catch (_) {}

        if (nextActive) {
            if (window.GodMode && typeof window.GodMode.isEnabled === 'function' && window.GodMode.isEnabled()) {
                window.GodMode.disable();
            }
            const adminView = document.getElementById('view-admin');
            if (adminView && adminView.classList.contains('active') && window.navigateToView) {
                window.navigateToView('view-home');
            }
        }

        renderAccount();
        window.dispatchEvent(new CustomEvent('latarima:client-preview-changed', { detail: { active: nextActive } }));
        window.dispatchEvent(new CustomEvent('latarima:auth-changed', { detail: { clientPreview: nextActive } }));

        if (typeof window.showToast === 'function') {
            window.showToast(
                nextActive
                    ? '👤 Vista Cliente activada (ves la web como cualquier cliente)'
                    : '🛡️ Vista Admin restaurada',
                'info'
            );
        }
    }

    function syncQuickPublishTrigger() {
        const btn = document.getElementById('btn-desktop-publish-github');
        if (!btn) return;
        const host = window.location.hostname || '';
        const isLocalServer = host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.') || host.startsWith('10.');
        const currentUser = (window.AdminAuth && typeof window.AdminAuth.getCurrentUser === 'function')
            ? window.AdminAuth.getCurrentUser()
            : ((window.AdminAuth && typeof window.AdminAuth.getPublicUser === 'function') ? window.AdminAuth.getPublicUser() : null);
        const isSuperAdmin = Boolean(currentUser && currentUser.role === 'superadmin');
        btn.style.display = (isLocalServer && isSuperAdmin && !isClientPreviewActive()) ? 'inline-flex' : 'none';
    }

    async function triggerQuickPublishGithub() {
        if (isQuickPublishingGithub) return;
        const btn = document.getElementById('btn-desktop-publish-github');
        if (!confirm('¿Querés compilar y subir todos los cambios actuales al servidor de GitHub?')) {
            return;
        }
        isQuickPublishingGithub = true;
        const origHtml = btn ? btn.innerHTML : '';
        if (btn) {
            btn.disabled = true;
            btn.style.opacity = '0.75';
            btn.style.pointerEvents = 'none';
            btn.innerHTML = '<span class="material-symbols-outlined" style="font-size: 18px; color: #fbbf24; animation: spin 1.2s linear infinite;">sync</span>';
        }
        try {
            const res = await fetch('/api/publish-github', { method: 'POST' });
            let data = {};
            try { data = await res.json(); } catch (_) {}
            if (res.ok && data.success) {
                if (typeof window.showToast === 'function') {
                    window.showToast('✅ ¡Cambios publicados en GitHub Pages!');
                } else {
                    alert('✅ ¡Web compilada y publicada exitosamente en GitHub Pages!');
                }
            } else {
                throw new Error(data.message || data.error || 'Error al publicar en GitHub (' + res.status + ')');
            }
        } catch (err) {
            console.error('[DesktopHeader] Error publicando a GitHub:', err);
            alert('⚠️ ' + (err.message || 'No se pudo subir a GitHub. Verificá que el servidor local esté activo.'));
        } finally {
            isQuickPublishingGithub = false;
            if (btn) {
                btn.disabled = false;
                btn.style.opacity = '';
                btn.style.pointerEvents = '';
                btn.innerHTML = origHtml;
            }
        }
    }

    function syncGodModeTrigger() {
        syncClientPreviewTrigger();
        syncQuickPublishTrigger();
        const btn = document.getElementById('btn-god-mode-trigger');
        if (!btn) return;
        const canGodMode = !isClientPreviewActive() && Boolean(
            window.AdminAuth && (
                typeof window.AdminAuth.hasPermission === 'function'
                    ? window.AdminAuth.hasPermission('godmode')
                    : (typeof window.AdminAuth.isAuthenticated === 'function' && window.AdminAuth.isAuthenticated())
            )
        );
        btn.style.display = canGodMode ? 'inline-flex' : 'none';
        if (!canGodMode && window.GodMode && typeof window.GodMode.isEnabled === 'function' && window.GodMode.isEnabled()) {
            window.GodMode.disable();
        }
    }

    function renderAccount() {
        syncGodModeTrigger();
        const container = document.getElementById('desktop-account-area');
        if (!container) return;

        const user = (window.AdminAuth && typeof window.AdminAuth.getPublicUser === 'function')
            ? window.AdminAuth.getPublicUser()
            : null;

        if (!user) {
            container.innerHTML = `
                <a href="#" class="desktop-account-link" onclick="event.preventDefault(); window.DesktopHeader.triggerClientLogin();">Creá tu cuenta</a>
                <a href="#" class="desktop-account-link desktop-account-login" onclick="event.preventDefault(); window.DesktopHeader.triggerClientLogin();">Ingresá</a>
            `;
            const mobBtn = document.getElementById('nav-user-btn-mobile');
            if (mobBtn) mobBtn.style.display = 'none';
            return;
        }

        const firstName = (user.nombre || 'Usuario').split(' ')[0];
        const initial = firstName.charAt(0).toUpperCase();
        const isStaff = !isClientPreviewActive() && (user.role === 'superadmin' || user.role === 'colaborador');
        const avatarHtml = user.picture
            ? `<img src="${user.picture}" alt="${firstName}" class="desktop-user-avatar-img" referrerpolicy="no-referrer" onerror="this.outerHTML='<span class=\\'desktop-user-avatar-initial\\'>${initial}</span>'">`
            : `<span class="desktop-user-avatar-initial">${initial}</span>`;

        // Sincronizar botón de usuario en cabecera móvil
        const mobBtn = document.getElementById('nav-user-btn-mobile');
        if (mobBtn) {
            mobBtn.style.display = 'inline-flex';
            mobBtn.innerHTML = user.picture
                ? `<img src="${user.picture}" alt="${firstName}" style="width: 100%; height: 100%; object-fit: cover;" referrerpolicy="no-referrer">`
                : `<span style="font-size: 0.75rem; font-weight: 800; color: #16a34a;">${initial}</span>`;
        }

        container.innerHTML = `
            <div class="desktop-user-menu-wrapper" id="desktop-user-menu-wrapper">
                <button type="button" class="desktop-user-trigger" id="desktop-user-trigger" title="Mi Cuenta y Perfil (Abrir panel lateral)">
                    ${avatarHtml}
                    <span class="desktop-user-greeting">Hola, <strong>${firstName}</strong></span>
                    <span class="material-symbols-outlined" style="font-size: 16px; color: #64748b; margin-left: 1px;">chevron_right</span>
                </button>
            </div>
        `;

        function openUserProfileDrawer() {
            if (window.UserProfileDrawer && typeof window.UserProfileDrawer.open === 'function') {
                window.UserProfileDrawer.open();
            } else if (window.ensureUserProfileModalLoaded) {
                window.ensureUserProfileModalLoaded().then(() => {
                    if (window.UserProfileDrawer) window.UserProfileDrawer.open();
                    else if (window.openUserProfileModal) window.openUserProfileModal();
                });
            } else if (window.openUserProfileModal) {
                window.openUserProfileModal();
            } else if (window.navigateToView) {
                window.navigateToView('view-user-profile');
            }
        }

        const triggerBtn = document.getElementById('desktop-user-trigger');
        if (triggerBtn) {
            triggerBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                closeUserMenu();
                openUserProfileDrawer();
            });
        }

        syncCartBadge();
        syncNotifBadge();
    }

    async function triggerClientLogin() {
        if (!window.AdminAuth || typeof window.AdminAuth.loginPublicStoreWithGoogle !== 'function') {
            alert('Cargando servicio de autenticación, intentá nuevamente en un segundo.');
            return;
        }
        try {
            const user = await window.AdminAuth.loginPublicStoreWithGoogle();
            renderAccount();
            if (window.NotificationsCenter && typeof window.NotificationsCenter.scanAll === 'function') {
                window.NotificationsCenter.scanAll();
            }
            const myOrdersEl = document.getElementById('view-my-orders');
            if (myOrdersEl && myOrdersEl.classList.contains('active') && window.MyOrders) {
                window.MyOrders.render();
            }
            if (window.showToast) {
                window.showToast(`¡Bienvenido/a, ${user.nombre}!`);
            }
        } catch (err) {
            if (err && err.code !== 'auth/popup-closed-by-user') {
                alert(err.message || 'No se pudo completar el inicio de sesión con Google.');
            }
        }
    }

    async function logout() {
        if (window.AdminAuth && typeof window.AdminAuth.logoutPublic === 'function') {
            await window.AdminAuth.logoutPublic();
        }
        syncGodModeTrigger();
        renderAccount();
        if (window.NotificationsCenter && typeof window.NotificationsCenter.scanAll === 'function') {
            window.NotificationsCenter.scanAll();
        }
        const myOrdersEl = document.getElementById('view-my-orders');
        if (myOrdersEl && myOrdersEl.classList.contains('active') && window.MyOrders) {
            window.MyOrders.render();
        }
    }

    function init() {
        renderLocation();
        syncGodModeTrigger();
        renderAccount();
        syncCartBadge();
        syncNotifBadge();

        if (window.innerWidth >= 900) {
            autoDetectLocation();
        }

        if (!cpListenerAttached) {
            cpListenerAttached = true;
            window.addEventListener('latarima:cp-updated', renderLocation);
        }

        window.addEventListener('latarima:auth-changed', syncGodModeTrigger);

        document.getElementById('desktop-location-btn')?.addEventListener('click', openLocationModal);

        document.getElementById('desktop-notif-btn')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeUserMenu();
            closeNotifDropdown();
            if (window.openUserProfileModal) {
                window.openUserProfileModal('notifications');
            } else if (window.ensureUserProfileModalLoaded) {
                window.ensureUserProfileModalLoaded().then(() => {
                    if (window.openUserProfileModal) window.openUserProfileModal('notifications');
                });
            } else if (window.navigateToView) {
                window.navigateToView('view-notifications');
            }
        });

        document.addEventListener('click', (e) => {
            const wrapper = document.getElementById('desktop-user-menu-wrapper');
            if (wrapper && wrapper.classList.contains('open') && !wrapper.contains(e.target)) {
                closeUserMenu();
            }
            const notifWrapper = document.getElementById('desktop-notif-wrapper');
            if (notifWrapper && notifWrapper.classList.contains('open') && !notifWrapper.contains(e.target)) {
                closeNotifDropdown();
            }
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeUserMenu();
                closeNotifDropdown();
            }
        });

        // Observar cambios de clase/estilo en el badge de notificaciones móvil para replicarlo en Desktop
        const mobileBadge = document.getElementById('header-nav-badge');
        if (mobileBadge && typeof MutationObserver !== 'undefined') {
            const obs = new MutationObserver(syncNotifBadge);
            obs.observe(mobileBadge, { attributes: true, attributeFilter: ['style'] });
        }
    }

    async function triggerVenderAction() {
        const user = (window.AdminAuth && typeof window.AdminAuth.getCurrentUser === 'function')
            ? window.AdminAuth.getCurrentUser()
            : null;
        const isAdminStaff = !isClientPreviewActive() && Boolean(
            window.AdminAuth && (
                (user && (user.role === 'superadmin' || user.role === 'colaborador')) ||
                (typeof window.AdminAuth.hasPermission === 'function' && window.AdminAuth.hasPermission('catalog')) ||
                (typeof window.AdminAuth.isAuthenticated === 'function' && window.AdminAuth.isAuthenticated())
            )
        );

        if (isAdminStaff) {
            const btn = document.getElementById('btn-desktop-vender');
            const origText = btn ? btn.textContent : 'Vender';
            if (btn) btn.textContent = 'Abriendo...';
            try {
                if (typeof window.openProductForm !== 'function' && typeof window.ensureAdminAreaLoaded === 'function') {
                    await window.ensureAdminAreaLoaded('catalog');
                }
                if (!Array.isArray(window.sessionProducts) || window.sessionProducts.length === 0) {
                    if (Array.isArray(window.productsData)) {
                        window.sessionProducts = JSON.parse(JSON.stringify(window.productsData));
                    }
                }
                if (typeof window.openProductForm === 'function') {
                    const cats = Array.isArray(window.sessionProducts) ? window.sessionProducts : [];
                    const firstRealCatIdx = cats.findIndex(c => c && c.id && c.id !== 'Borrador' && !String(c.id).endsWith('-todos'));
                    window.openProductForm(firstRealCatIdx >= 0 ? firstRealCatIdx : 0, null);
                } else if (window.navigateToView) {
                    window.navigateToView('view-admin', { tab: 'catalog' });
                }
            } catch (err) {
                console.error('[DesktopHeader] Error abriendo nueva publicación:', err);
                if (window.navigateToView) window.navigateToView('view-admin', { tab: 'catalog' });
            } finally {
                if (btn) btn.textContent = origText;
            }
            return;
        }

        window.navigationHistory = [];
        if (window.navigateToView) {
            window.navigateToView('view-vender');
        }
    }

    window.DesktopHeader = {
        syncActive,
        syncCartBadge,
        syncNotifBadge,
        syncGodModeTrigger,
        syncQuickPublishTrigger,
        syncClientPreviewTrigger,
        toggleClientPreview,
        isClientPreviewActive,
        triggerQuickPublishGithub,
        triggerVenderAction,
        renderLocation,
        openLocationModal,
        renderAccount,
        toggleUserMenu,
        closeUserMenu,
        navigateFromMenu,
        triggerClientLogin,
        logout
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
