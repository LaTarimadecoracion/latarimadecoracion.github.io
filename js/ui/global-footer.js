/**
 * =============================================================================
 * js/ui/global-footer.js
 * Pie de Página Global Editable con Redes Sociales Persistentes
 * La Tarima 2.0
 * =============================================================================
 */

(function (window) {
    'use strict';

    const WORKER_URL = 'https://super-shadow-4ad9.latarimadecoracion.workers.dev';
    const STORAGE_KEY = 'latarima_footer_config_v1';
    const HIDDEN_VIEWS = new Set([
        'view-admin',
        'view-calculator',
        'view-mayorista',
        'view-stock',
        'view-musica',
        'view-ayudin',
        'view-pedidos',
        'view-pedidos-admin',
        'view-editor'
    ]);

    const SOCIAL_META = [
        {
            key: 'instagram',
            label: 'Instagram',
            defaultUrl: 'https://www.instagram.com/latarimadecoracion/',
            svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>'
        },
        {
            key: 'tiktok',
            label: 'TikTok',
            defaultUrl: 'https://www.tiktok.com/@latarimadecoracion/',
            svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5"></path></svg>'
        },
        {
            key: 'facebook',
            label: 'Facebook',
            defaultUrl: 'https://www.facebook.com/latarimadecoracion/',
            svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path></svg>'
        },
        {
            key: 'youtube',
            label: 'YouTube',
            defaultUrl: 'https://www.youtube.com/@latarimadecoracion',
            svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33 2.78 2.78 0 0 0 1.94 2c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.33 29 29 0 0 0-.46-5.33z"></path><polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02"></polygon></svg>'
        },
        {
            key: 'whatsapp',
            label: 'WhatsApp',
            defaultUrl: 'https://wa.me/5491167007723',
            svg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>'
        },
        {
            key: 'mercadolibre',
            label: 'Mercado Libre',
            defaultUrl: 'https://www.mercadolibre.com.ar/pagina/latarima',
            svg: '<svg width="20" height="20" viewBox="0 0 640 512" fill="currentColor"><path d="M272.2 64.6l-51.1 51.1c-15.3 4.2-29.5 11.9-41.5 22.5L153 161.9C142.8 171 129.5 176 115.8 176L96 176l0 128c20.4 .6 39.8 8.9 54.3 23.4l35.6 35.6 7 7L219.9 397c6.2 6.2 16.4 6.2 22.6 0c1.7-1.7 3-3.7 3.7-5.8c2.8-7.7 9.3-13.5 17.3-15.3s16.4 .6 22.2 6.5L296.5 393c11.6 11.6 30.4 11.6 41.9 0c5.4-5.4 8.3-12.3 8.6-19.4c.4-8.8 5.6-16.6 13.6-20.4s17.3-3 24.4 2.1c9.4 6.7 22.5 5.8 30.9-2.6c9.4-9.4 9.4-24.6 0-33.9L340.1 243l-35.8 33c-27.3 25.2-69.2 25.6-97 .9c-31.7-28.2-32.4-77.4-1.6-106.5l70.1-66.2C303.2 78.4 339.4 64 377.1 64c36.1 0 71 13.3 97.9 37.2L505.1 128l38.9 0 40 0 40 0c8.8 0 16 7.2 16 16l0 208c0 17.7-14.3 32-32 32l-32 0c-11.8 0-22.2-6.4-27.7-16l-84.9 0c-3.4 6.7-7.9 13.1-13.5 18.7c-17.1 17.1-40.8 23.8-63 20.1c-3.6 7.3-8.5 14.1-14.6 20.2c-27.3 27.3-70 30-100.4 8.1c-25.1 20.8-62.5 19.5-86-4.1L159 404l-7-7-35.6-35.6c-5.5-5.5-12.7-8.7-20.4-9.3C96 369.7 81.6 384 64 384l-32 0c-17.7 0-32-14.3-32-32L0 144c0-8.8 7.2-16 16-16l40 0 40 0 19.8 0c2 0 3.9-.7 5.3-2l26.5-23.6C175.5 77.7 211.4 64 248.7 64L259 64c4.4 0 8.9 .2 13.2 .6zM544 320l0-144-48 0c-5.9 0-11.6-2.2-15.9-6.1l-36.9-32.8c-18.2-16.2-41.7-25.1-66.1-25.1c-25.4 0-49.8 9.7-68.3 27.1l-70.1 66.2c-10.3 9.8-10.1 26.3 .5 35.7c9.3 8.3 23.4 8.1 32.5-.3l71.9-66.4c9.7-9 24.9-8.4 33.9 1.4s8.4 24.9-1.4 33.9l-.8 .8 74.4 74.4c10 10 16.5 22.3 19.4 35.1l74.8 0z"/></svg>'
        }
    ];

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizeWhatsAppHref(raw) {
        const val = String(raw || '').trim();
        if (!val) return 'https://wa.me/5491167007723';
        if (/^https?:\/\//i.test(val)) return val;
        const digits = val.replace(/[^0-9]/g, '');
        return digits ? `https://wa.me/${digits}` : 'https://wa.me/5491167007723';
    }

    function sanitizeHexColor(raw, fallback) {
        const val = String(raw || '').trim();
        if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(val)) return val;
        return fallback;
    }

    function isLightHexColor(hex) {
        const clean = String(hex || '').replace('#', '');
        const full = clean.length === 3
            ? clean.split('').map(c => c + c).join('')
            : clean;
        if (full.length !== 6) return false;
        const r = parseInt(full.slice(0, 2), 16);
        const g = parseInt(full.slice(2, 4), 16);
        const b = parseInt(full.slice(4, 6), 16);
        const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return luminance > 0.62;
    }

    const FALLBACK_DEFAULTS = {
        enabled: true,
        showLogo: true,
        logoUrl: 'img/logo_provisional.png',
        brandName: 'LA TARIMA',
        tagline: 'Carpintería & Decoración · Fabricantes directos',
        description: 'Muebles infantiles y de diseño en madera hechos a medida en nuestro taller. Envíos a todo el país.',
        showSocialLinks: true,
        socialHeading: 'Seguinos en redes',
        visibleSocials: {
            instagram: true,
            tiktok: true,
            facebook: true,
            youtube: true,
            whatsapp: true,
            mercadolibre: true
        },
        showContactCol: true,
        contactTitle: 'Contacto',
        phoneDisplay: '+54 9 11 6700-7723',
        email: 'latarimadecoracion@gmail.com',
        hours: 'Lun a Vie 9 a 18 hs · Sáb 9 a 13 hs',
        quickLinks: [
            { label: 'Catálogo', action: 'view-catalogo', url: '' },
            { label: 'Seguir pedido', action: 'tracking', url: '' },
            { label: 'Nosotros', action: 'view-about', url: '' }
        ],
        showLocationCol: true,
        locationTitle: 'Dónde estamos',
        locationText: 'Hurlingham, Buenos Aires, Argentina',
        addressDetail: 'Retiro por taller con coordinación previa',
        shippingNote: 'Envíos a todo el país',
        mapsUrl: '',
        mapsButtonText: 'Ver en Google Maps',
        copyrightText: '© 2026 La Tarima Decoración · Todos los derechos reservados.',
        showBadge: true,
        badgeText: '🏆 MercadoLíder Platinum · Directo de Fábrica',
        badgeUrl: '',
        style: {
            bgStart: '#241f1a',
            bgEnd: '#171310',
            borderColor: '#c0510a',
            titleColor: '#ffffff',
            textColor: '#e7dfd6',
            mutedColor: '#b8aea3',
            accentColor: '#eab308',
            badgeBg: '#0c2738',
            badgeTextColor: '#7dd3fc'
        }
    };

    function getEffectiveFooterConfig(overrideCfg) {
        const base = window.DEFAULT_FOOTER_CONFIG || FALLBACK_DEFAULTS;
        const current = window.footerConfig || (window.siteConfig && window.siteConfig.footerConfig) || {};
        const over = (overrideCfg && typeof overrideCfg === 'object') ? overrideCfg : {};

        const mergedSocials = {
            ...(FALLBACK_DEFAULTS.visibleSocials),
            ...(base.visibleSocials || {}),
            ...(current.visibleSocials || {}),
            ...(over.visibleSocials || {})
        };
        const mergedStyle = {
            ...(FALLBACK_DEFAULTS.style),
            ...(base.style || {}),
            ...(current.style || {}),
            ...(over.style || {})
        };
        let quickLinks;
        if (Array.isArray(over.quickLinks)) {
            quickLinks = over.quickLinks;
        } else if (Array.isArray(current.quickLinks)) {
            quickLinks = current.quickLinks;
        } else if (Array.isArray(base.quickLinks)) {
            quickLinks = base.quickLinks;
        } else {
            quickLinks = FALLBACK_DEFAULTS.quickLinks;
        }

        return {
            ...FALLBACK_DEFAULTS,
            ...base,
            ...current,
            ...over,
            visibleSocials: mergedSocials,
            style: mergedStyle,
            quickLinks: quickLinks.map(q => ({
                label: String(q?.label || '').trim(),
                action: String(q?.action || 'view-catalogo').trim(),
                url: String(q?.url || '').trim()
            }))
        };
    }

    function applyFooterThemeVars(targetEl, overrideCfg = null) {
        if (!targetEl) return;
        const cfg = getEffectiveFooterConfig(overrideCfg);
        const st = cfg.style || FALLBACK_DEFAULTS.style;
        const bgStart = sanitizeHexColor(st.bgStart, '#241f1a');
        const bgEnd = sanitizeHexColor(st.bgEnd, '#171310');
        const borderColor = sanitizeHexColor(st.borderColor, '#c0510a');
        const titleColor = sanitizeHexColor(st.titleColor, '#ffffff');
        const textColor = sanitizeHexColor(st.textColor, '#e7dfd6');
        const mutedColor = sanitizeHexColor(st.mutedColor, '#b8aea3');
        const accentColor = sanitizeHexColor(st.accentColor, '#eab308');
        const badgeBg = sanitizeHexColor(st.badgeBg, '#0c2738');
        const badgeTextColor = sanitizeHexColor(st.badgeTextColor, '#7dd3fc');
        const lightMode = isLightHexColor(bgStart);

        targetEl.style.setProperty('--ft-bg-start', bgStart);
        targetEl.style.setProperty('--ft-bg-end', bgEnd);
        targetEl.style.setProperty('--ft-border', borderColor);
        targetEl.style.setProperty('--ft-title', titleColor);
        targetEl.style.setProperty('--ft-text', textColor);
        targetEl.style.setProperty('--ft-muted', mutedColor);
        targetEl.style.setProperty('--ft-accent', accentColor);
        targetEl.style.setProperty('--ft-badge-bg', badgeBg);
        targetEl.style.setProperty('--ft-badge-text', badgeTextColor);
        targetEl.style.setProperty('--ft-badge-border', lightMode ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.18)');
        targetEl.style.setProperty('--ft-divider', lightMode ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.1)');
        targetEl.style.setProperty('--ft-chip-bg', lightMode ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.08)');
        targetEl.style.setProperty('--ft-chip-border', lightMode ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.14)');
        targetEl.style.setProperty('--ft-chip-hover-bg', lightMode ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.16)');
        targetEl.style.setProperty('--ft-chip-hover-text', lightMode ? '#0f172a' : '#ffffff');

        const visibleCols = 1 + (cfg.showContactCol !== false ? 1 : 0) + (cfg.showLocationCol !== false ? 1 : 0);
        const colTemplate = visibleCols === 3 ? '1.35fr 1fr 1fr' : (visibleCols === 2 ? '1.25fr 1fr' : '1fr');
        targetEl.style.setProperty('--footer-cols', colTemplate);
    }

    function buildSocialLinksHtml(overrideSocial, cfg) {
        const linksMap = overrideSocial || window.socialLinks || (window.siteConfig && window.siteConfig.socialLinks) || {};
        const visMap = (cfg && cfg.visibleSocials) ? cfg.visibleSocials : FALLBACK_DEFAULTS.visibleSocials;
        const buttons = SOCIAL_META.map(item => {
            if (visMap[item.key] === false) return '';
            const rawUrl = (linksMap[item.key] !== undefined && linksMap[item.key] !== null)
                ? String(linksMap[item.key]).trim()
                : item.defaultUrl;
            if (!rawUrl) return '';
            const href = item.key === 'whatsapp' ? normalizeWhatsAppHref(rawUrl) : rawUrl;
            return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" class="footer-social-btn footer-social-${item.key}" title="${esc(item.label)}" aria-label="${esc(item.label)}">${item.svg}</a>`;
        }).filter(Boolean);

        if (buttons.length === 0) return '';
        const headingClean = String(cfg?.socialHeading ?? 'Seguinos en redes').trim();
        return `
            <div class="footer-social-block">
                ${headingClean ? `<span class="footer-social-heading">${esc(headingClean)}</span>` : ''}
                <div class="footer-social-row">${buttons.join('')}</div>
            </div>
        `;
    }

    function buildQuickLinkChipHtml(linkObj, isPreview) {
        const label = String(linkObj?.label || '').trim();
        if (!label) return '';
        const action = String(linkObj?.action || 'view-catalogo').trim();
        const rawUrl = String(linkObj?.url || '').trim();

        if (isPreview) {
            return `<a href="#" onclick="event.preventDefault();" class="footer-quick-chip">${esc(label)}</a>`;
        }
        if (action === 'external') {
            if (!/^https?:\/\//i.test(rawUrl)) {
                return `<a href="#" onclick="event.preventDefault();" class="footer-quick-chip">${esc(label)}</a>`;
            }
            return `<a href="${esc(rawUrl)}" target="_blank" rel="noopener noreferrer" class="footer-quick-chip">${esc(label)}</a>`;
        }
        if (action === 'tracking') {
            return `<a href="#" onclick="event.preventDefault(); if(window.openTrackingModal){window.openTrackingModal();}else if(window.navigateToView){window.navigateToView('view-my-orders');}" class="footer-quick-chip">${esc(label)}</a>`;
        }
        const safeViews = new Set(['view-home', 'view-categories', 'view-catalogo', 'view-offers', 'view-videos', 'view-profile', 'view-about', 'view-my-orders']);
        const targetView = safeViews.has(action) ? action : 'view-catalogo';
        return `<a href="#" onclick="event.preventDefault(); if(window.navigateToView){window.navigateToView('${targetView}');}" class="footer-quick-chip">${esc(label)}</a>`;
    }

    function buildGlobalFooterHtml(overrideCfg = null, overrideSocial = null, isPreview = false) {
        const cfg = getEffectiveFooterConfig(overrideCfg);
        const linksMap = overrideSocial || window.socialLinks || (window.siteConfig && window.siteConfig.socialLinks) || {};
        const waHref = normalizeWhatsAppHref(linksMap.whatsapp || cfg.phoneDisplay);
        const socialHtml = cfg.showSocialLinks !== false ? buildSocialLinksHtml(overrideSocial, cfg) : '';
        const mapsHref = (cfg.mapsUrl || '').trim();
        const mapsBtnText = (cfg.mapsButtonText || 'Ver en Google Maps').trim();
        const emailClean = (cfg.email || '').trim();
        const phoneClean = (cfg.phoneDisplay || '').trim();
        const hoursClean = (cfg.hours || '').trim();
        const locationClean = (cfg.locationText || '').trim();
        const addressDetailClean = (cfg.addressDetail || '').trim();
        const shippingNoteClean = (cfg.shippingNote || '').trim();
        const brandClean = (cfg.brandName || '').trim();
        const taglineClean = (cfg.tagline || '').trim();
        const descClean = (cfg.description || '').trim();
        const logoSrc = (cfg.logoUrl || 'img/logo_provisional.png').trim() || 'img/logo_provisional.png';
        const showLogo = cfg.showLogo !== false;
        const contactTitleClean = (cfg.contactTitle || 'Contacto').trim();
        const locationTitleClean = (cfg.locationTitle || 'Dónde estamos').trim();
        const copyClean = (cfg.copyrightText || '').trim();
        const showBadge = cfg.showBadge !== false;
        const badgeTextClean = (cfg.badgeText || '').trim();
        const badgeUrlClean = (cfg.badgeUrl || '').trim();

        const quickChipsHtml = (cfg.quickLinks || [])
            .map(q => buildQuickLinkChipHtml(q, isPreview))
            .filter(Boolean)
            .join('');

        let badgeHtml = '';
        if (showBadge && badgeTextClean) {
            if (badgeUrlClean && /^https?:\/\//i.test(badgeUrlClean) && !isPreview) {
                badgeHtml = `<a href="${esc(badgeUrlClean)}" target="_blank" rel="noopener noreferrer" class="footer-platinum-pill footer-platinum-link">${esc(badgeTextClean)}</a>`;
            } else {
                badgeHtml = `<span class="footer-platinum-pill">${esc(badgeTextClean)}</span>`;
            }
        }

        const contactColHtml = cfg.showContactCol !== false ? `
                    <!-- Columna 2: Contacto -->
                    <div class="footer-col footer-col-contact">
                        ${contactTitleClean ? `<h4 class="footer-col-title">${esc(contactTitleClean)}</h4>` : ''}
                        <ul class="footer-info-list">
                            ${phoneClean ? `
                                <li>
                                    <a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" class="footer-info-link"${isPreview ? ' onclick="event.preventDefault();"' : ''}>
                                        <span class="material-symbols-outlined footer-info-icon">chat</span>
                                        <span>${esc(phoneClean)}</span>
                                    </a>
                                </li>` : ''}
                            ${emailClean ? `
                                <li>
                                    <a href="mailto:${esc(emailClean)}" class="footer-info-link"${isPreview ? ' onclick="event.preventDefault();"' : ''}>
                                        <span class="material-symbols-outlined footer-info-icon">mail</span>
                                        <span>${esc(emailClean)}</span>
                                    </a>
                                </li>` : ''}
                            ${hoursClean ? `
                                <li class="footer-info-static">
                                    <span class="material-symbols-outlined footer-info-icon">schedule</span>
                                    <span>${esc(hoursClean)}</span>
                                </li>` : ''}
                        </ul>
                        ${quickChipsHtml ? `<div class="footer-quick-links">${quickChipsHtml}</div>` : ''}
                    </div>` : '';

        const locationColHtml = cfg.showLocationCol !== false ? `
                    <!-- Columna 3: Ubicación -->
                    <div class="footer-col footer-col-location">
                        ${locationTitleClean ? `<h4 class="footer-col-title">${esc(locationTitleClean)}</h4>` : ''}
                        <ul class="footer-info-list">
                            ${locationClean ? `
                                <li class="footer-info-static">
                                    <span class="material-symbols-outlined footer-info-icon">location_on</span>
                                    <span>${esc(locationClean)}</span>
                                </li>` : ''}
                            ${addressDetailClean ? `
                                <li class="footer-info-static footer-info-muted">
                                    <span class="material-symbols-outlined footer-info-icon">carpenter</span>
                                    <span>${esc(addressDetailClean)}</span>
                                </li>` : ''}
                            ${shippingNoteClean ? `
                                <li class="footer-info-static footer-info-muted">
                                    <span class="material-symbols-outlined footer-info-icon">local_shipping</span>
                                    <span>${esc(shippingNoteClean)}</span>
                                </li>` : ''}
                        </ul>
                        ${mapsHref && /^https?:\/\//i.test(mapsHref) ? `
                            <a href="${esc(mapsHref)}" target="_blank" rel="noopener noreferrer" class="footer-maps-btn"${isPreview ? ' onclick="event.preventDefault();"' : ''}>
                                <span class="material-symbols-outlined" style="font-size: 16px;">map</span>
                                <span>${esc(mapsBtnText || 'Ver en Google Maps')}</span>
                            </a>` : ''}
                    </div>` : '';

        const bottomHtml = (copyClean || badgeHtml) ? `
                <div class="global-footer-bottom">
                    <span class="footer-copyright">${esc(copyClean)}</span>
                    ${badgeHtml}
                </div>` : '';

        return `
            <div class="global-footer-inner">
                <div class="global-footer-grid">
                    <!-- Columna 1: Marca & Redes -->
                    <div class="footer-col footer-col-brand">
                        ${(showLogo || brandClean || taglineClean) ? `
                        <div class="footer-brand-header">
                            ${showLogo ? `<img src="${esc(logoSrc)}" alt="${esc(brandClean || 'Logo')}" class="footer-brand-logo" loading="lazy" onerror="this.style.display='none'">` : ''}
                            <div>
                                ${brandClean ? `<h3 class="footer-brand-name">${esc(brandClean)}</h3>` : ''}
                                ${taglineClean ? `<p class="footer-brand-tagline">${esc(taglineClean)}</p>` : ''}
                            </div>
                        </div>` : ''}
                        ${descClean ? `<p class="footer-brand-desc">${esc(descClean)}</p>` : ''}
                        ${socialHtml}
                    </div>
                    ${contactColHtml}
                    ${locationColHtml}
                </div>
                ${bottomHtml}
            </div>
        `;
    }

    function getActiveViewId() {
        const adminView = document.getElementById('view-admin');
        if (adminView && adminView.classList.contains('active')) return 'view-admin';
        const active = document.querySelector('#app-container > section.view.active');
        if (active) return active.id;
        try {
            const urlView = new URLSearchParams(window.location.search).get('view');
            if (urlView === 'admin') return 'view-admin';
        } catch (_) {}
        return 'view-home';
    }

    function updateGlobalFooterVisibility(viewId) {
        const footerEl = document.getElementById('global-site-footer');
        if (!footerEl) return;

        const adminView = document.getElementById('view-admin');
        const isAdminActive = Boolean(adminView && adminView.classList.contains('active'));
        let isAdminUrlPending = false;
        try {
            if (!viewId && new URLSearchParams(window.location.search).get('view') === 'admin') {
                isAdminUrlPending = true;
            }
        } catch (_) {}

        const targetId = isAdminActive ? 'view-admin' : (viewId || getActiveViewId());
        const cfg = getEffectiveFooterConfig();
        const isDesktop = window.innerWidth >= 900;
        const shouldHide = isAdminActive || isAdminUrlPending || !isDesktop || cfg.enabled === false || HIDDEN_VIEWS.has(targetId);

        footerEl.style.display = shouldHide ? 'none' : 'block';
        footerEl.classList.toggle('footer-detail-clearance', targetId === 'view-product-detail');

        const appContainer = document.getElementById('app-container');
        if (appContainer && !HIDDEN_VIEWS.has(targetId) && !isAdminActive) {
            if (!shouldHide) {
                appContainer.style.setProperty('padding-bottom', '0px', 'important');
            } else if (!isDesktop) {
                appContainer.style.setProperty('padding-bottom', '95px', 'important');
            }
        }
    }

    function renderGlobalFooter(viewId) {
        const footerEl = document.getElementById('global-site-footer');
        if (!footerEl) return;
        applyFooterThemeVars(footerEl);
        footerEl.innerHTML = buildGlobalFooterHtml();
        updateGlobalFooterVisibility(viewId);
    }

    async function pushFooterToCloud(footerCfg, socialLinksObj) {
        try {
            const payload = {
                footerConfig: footerCfg || window.footerConfig,
                socialLinks: socialLinksObj || window.socialLinks
            };
            if (payload.footerConfig) {
                localStorage.setItem(STORAGE_KEY, JSON.stringify({
                    ...payload.footerConfig,
                    updatedAt: Date.now()
                }));
            }
            const res = await fetch(`${WORKER_URL}/admin/site-footer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            return res.ok;
        } catch (_) {
            return false;
        }
    }

    async function syncFooterFromCloud() {
        try {
            const res = await fetch(`${WORKER_URL}/site-footer?t=${Date.now()}`, {
                method: 'GET',
                cache: 'no-store'
            });
            if (!res.ok) return false;
            const data = await res.json();
            if (!data || !data.success) return false;

            let updated = false;
            const localTs = Number(window.footerConfig && window.footerConfig.updatedAt || 0);
            const cloudTs = Number(data.updatedAt || (data.footerConfig && data.footerConfig.updatedAt) || 0);

            if (data.footerConfig && typeof data.footerConfig === 'object' && cloudTs >= localTs) {
                window.footerConfig = getEffectiveFooterConfig({
                    ...data.footerConfig,
                    updatedAt: cloudTs || Date.now()
                });
                if (window.siteConfig) window.siteConfig.footerConfig = window.footerConfig;
                try { localStorage.setItem(STORAGE_KEY, JSON.stringify(window.footerConfig)); } catch (_) {}
                updated = true;
            }
            if (data.socialLinks && typeof data.socialLinks === 'object' && cloudTs >= localTs) {
                window.socialLinks = { ...(window.socialLinks || {}), ...data.socialLinks };
                if (window.siteConfig) window.siteConfig.socialLinks = window.socialLinks;
                updated = true;
            }
            if (updated) {
                renderGlobalFooter();
            }
            return updated;
        } catch (_) {
            return false;
        }
    }

    window.getEffectiveFooterConfig = getEffectiveFooterConfig;
    window.applyFooterThemeVars = applyFooterThemeVars;
    window.buildGlobalFooterHtml = buildGlobalFooterHtml;
    window.renderGlobalFooter = renderGlobalFooter;
    window.updateGlobalFooterVisibility = updateGlobalFooterVisibility;
    window.pushFooterToCloud = pushFooterToCloud;
    window.syncFooterFromCloud = syncFooterFromCloud;

    document.addEventListener('DOMContentLoaded', () => {
        renderGlobalFooter();
        syncFooterFromCloud();
    });

    window.addEventListener('resize', () => {
        updateGlobalFooterVisibility();
    }, { passive: true });
})(window);
