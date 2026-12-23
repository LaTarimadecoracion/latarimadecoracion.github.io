// =============================================================================
// locations-config.js — Sucursales, Talleres, Galpones y Locales de La Tarima
// =============================================================================
// CÓMO USAR ESTA LISTA:
// - Para OCULTAR una tarjeta temporalmente: cambiá `active: false`.
// - Cuando inaugures el Galpón o el Local: cambiá `status: 'abierto'`, completá
//   `zone`, `hours` y `mapQuery`, y automáticamente pasa a mostrar mapa y botones.
// - Para AGREGAR más locales en el futuro: copiá uno de los bloques `{ ... }`
//   y pegalo al final del array `window.TARIMA_LOCATIONS`.
// =============================================================================

window.TARIMA_LOCATIONS = [
    {
        id: 'taller-hurlingham',
        active: true,
        status: 'abierto', // 'abierto' | 'proximamente'
        badge: 'Taller Principal',
        icon: 'carpenter',
        accentColor: '#dc2626',
        name: 'Taller Hurlingham',
        zone: 'Vergara y Jauretche, Hurlingham, Buenos Aires',
        hours: 'Retiro sin cargo coordinando día y horario por WhatsApp.',
        description: 'Fabricación directa y punto de retiro de pedidos.',
        mapQuery: 'vergara y jaureche, hurlingham, buenos aires, argentina',
        whatsappText: '¡Hola La Tarima! Quiero coordinar un retiro por el Taller de Hurlingham.'
    },
    {
        id: 'galpon-futuro',
        active: true,
        status: 'proximamente', // Cambiar a 'abierto' cuando esté disponible
        badge: 'Próximamente',
        icon: 'warehouse',
        accentColor: '#d97706',
        name: 'Galpón · Fábrica',
        zone: 'Dirección a confirmar',
        hours: 'Próxima apertura · Producción, stock y retiros mayoristas.',
        description: 'Estamos creciendo para sumar un espacio más grande de fabricación y logística.',
        mapQuery: '', // Ej: 'Av. Ejemplo 1234, Hurlingham, Buenos Aires'
        whatsappText: '¡Hola La Tarima! Quería consultar por novedades del próximo galpón.'
    },
    {
        id: 'local-futuro',
        active: true,
        status: 'proximamente', // Cambiar a 'abierto' cuando esté disponible
        badge: 'Próximamente',
        icon: 'storefront',
        accentColor: '#2563eb',
        name: 'Local · Showroom',
        zone: 'Dirección a confirmar',
        hours: 'Próxima apertura · Exhibición de muebles y atención al público.',
        description: 'Muy pronto vas a poder ver nuestros muebles en persona y llevártelos en el momento.',
        mapQuery: '', // Ej: 'Av. Comercial 567, Buenos Aires'
        whatsappText: '¡Hola La Tarima! Quería consultar por la apertura del futuro local.'
    }
];

window.renderNosotrosLocations = function () {
    const grid = document.getElementById('nos-locations-grid');
    if (!grid) return;

    const list = (window.TARIMA_LOCATIONS || []).filter(loc => loc && loc.active !== false);
    if (list.length === 0) {
        grid.innerHTML = '<p style="color:#64748b; font-size:0.86rem; margin:0;">Próximamente más ubicaciones.</p>';
        return;
    }

    grid.innerHTML = list.map((loc) => {
        const isSoon = loc.status === 'proximamente';
        const accent = loc.accentColor || '#a0715b';
        const hasMap = !isSoon && loc.mapQuery && loc.mapQuery.trim() !== '';
        const encodedQuery = hasMap ? encodeURIComponent(loc.mapQuery.trim()) : '';
        const waUrl = `https://wa.me/5491167007723?text=${encodeURIComponent(loc.whatsappText || `¡Hola La Tarima! Consulto por ${loc.name}.`)}`;

        const mediaHtml = hasMap
            ? `<div class="nos-loc-map">
                    <iframe
                        src="https://maps.google.com/maps?q=${encodedQuery}&output=embed&z=15"
                        allowfullscreen
                        loading="lazy"
                        title="Mapa de ${loc.name}"
                    ></iframe>
               </div>`
            : `<div class="nos-loc-soon-box">
                    <span class="material-symbols-outlined" style="font-size: 36px; color: ${accent}; opacity: 0.85;">${loc.icon || 'storefront'}</span>
                    <strong>Espacio en preparación</strong>
                    <span>Cuando abramos, acá vas a ver el mapa y horarios</span>
               </div>`;

        const actionsHtml = !isSoon
            ? `<div class="nos-loc-actions">
                    ${hasMap ? `<a href="https://maps.google.com/maps?q=${encodedQuery}" target="_blank" rel="noopener noreferrer" class="nos-map-btn">
                        <span class="material-symbols-outlined" style="font-size: 17px; color: #2563eb;">navigation</span>
                        Cómo llegar
                    </a>` : ''}
                    <a href="${waUrl}" target="_blank" rel="noopener noreferrer" class="nos-loc-wa-btn">
                        <span class="material-symbols-outlined" style="font-size: 17px;">chat</span>
                        Coordinar
                    </a>
               </div>`
            : `<div class="nos-loc-actions">
                    <span class="nos-loc-soon-pill">
                        <span class="material-symbols-outlined" style="font-size: 16px;">auto_awesome</span>
                        En proyecto · Muy pronto
                    </span>
               </div>`;

        return `
            <article class="nos-loc-card ${isSoon ? 'is-soon' : 'is-open'}" data-location-id="${loc.id || ''}">
                <div class="nos-loc-head">
                    <div class="nos-loc-icon" style="color: ${accent}; background: ${accent}14; border-color: ${accent}33;">
                        <span class="material-symbols-outlined">${loc.icon || 'location_on'}</span>
                    </div>
                    <div class="nos-loc-head-text">
                        <span class="nos-loc-badge ${isSoon ? 'badge-soon' : 'badge-open'}">${loc.badge || (isSoon ? 'Próximamente' : 'Abierto')}</span>
                        <h4>${loc.name || 'Sucursal'}</h4>
                    </div>
                </div>

                ${mediaHtml}

                <div class="nos-loc-body">
                    ${loc.description ? `<p class="nos-loc-desc">${loc.description}</p>` : ''}
                    <div class="nos-location-meta">
                        <div>
                            <span class="material-symbols-outlined" style="font-size: 17px; color: ${accent};">pin_drop</span>
                            <span>${loc.zone || 'A confirmar'}</span>
                        </div>
                        ${loc.hours ? `<div>
                            <span class="material-symbols-outlined" style="font-size: 17px; color: #16a34a;">schedule</span>
                            <span>${loc.hours}</span>
                        </div>` : ''}
                    </div>
                </div>

                ${actionsHtml}
            </article>
        `;
    }).join('');
};
