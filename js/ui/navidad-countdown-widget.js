// =============================================================================
// navidad-countdown-widget.js — Widget flotante de cuenta regresiva de Navidad
// Arrastrable libremente a cualquier punto de la pantalla y cerrable con la X.
// Se muestra automáticamente cuando está activo el tema Navidad (theme-navidad).
// =============================================================================
(function () {
    'use strict';

    const WIDGET_ID = 'lt-navidad-countdown';
    const POS_STORAGE_KEY = 'ltNavidadWidgetPos';
    const DISMISS_STORAGE_KEY = 'ltNavidadWidgetDismissed';
    const RING_RADIUS = 27;
    const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

    function getCountdownData() {
        const now = new Date();
        const year = now.getFullYear();
        const todayMidnight = new Date(year, now.getMonth(), now.getDate());
        const christmas = new Date(year, 11, 25); // 25 de diciembre

        const diffDays = Math.round((christmas.getTime() - todayMidnight.getTime()) / 86400000);

        if (diffDays > 0) {
            // Progreso dentro de la ventana de diciembre (25 días hasta el 25/12)
            const windowDays = 25;
            const elapsed = Math.max(1, windowDays - Math.min(windowDays, diffDays));
            const progress = Math.min(0.96, Math.max(0.08, elapsed / windowDays));
            return {
                icon: '🎄',
                title: diffDays === 1 ? '1 día' : `${diffDays} días`,
                subtitle: 'para Navidad',
                progress
            };
        }

        if (diffDays === 0) {
            return {
                icon: '🎄',
                title: '¡Feliz',
                subtitle: 'Navidad!',
                progress: 1
            };
        }

        // Del 26 al 31 de diciembre: cuenta regresiva para Año Nuevo
        const newYear = new Date(year + 1, 0, 1);
        const daysToNewYear = Math.round((newYear.getTime() - todayMidnight.getTime()) / 86400000);
        if (daysToNewYear > 0 && daysToNewYear <= 7) {
            const progress = Math.min(0.95, Math.max(0.15, (7 - daysToNewYear) / 7));
            return {
                icon: '🥂',
                title: daysToNewYear === 1 ? '1 día' : `${daysToNewYear} días`,
                subtitle: 'para Año Nuevo',
                progress
            };
        }

        return {
            icon: '🎄',
            title: '¡Felices',
            subtitle: 'Fiestas!',
            progress: 1
        };
    }

    function isDismissed() {
        try {
            return sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1';
        } catch (e) {
            return false;
        }
    }

    function markDismissed() {
        try {
            sessionStorage.setItem(DISMISS_STORAGE_KEY, '1');
        } catch (e) {}
    }

    function loadSavedPos() {
        try {
            const raw = localStorage.getItem(POS_STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (typeof parsed.left === 'number' && typeof parsed.top === 'number') {
                return parsed;
            }
        } catch (e) {}
        return null;
    }

    function savePos(left, top) {
        try {
            localStorage.setItem(POS_STORAGE_KEY, JSON.stringify({ left, top }));
        } catch (e) {}
    }

    function clampToViewport(el, left, top) {
        const margin = 8;
        const rect = el.getBoundingClientRect();
        const width = rect.width || 236;
        const height = rect.height || 84;
        const maxLeft = Math.max(margin, window.innerWidth - width - margin);
        const maxTop = Math.max(margin, window.innerHeight - height - margin);
        return {
            left: Math.min(Math.max(margin, left), maxLeft),
            top: Math.min(Math.max(margin, top), maxTop)
        };
    }

    function applyPosition(el, left, top) {
        const clamped = clampToViewport(el, left, top);
        el.style.left = `${clamped.left}px`;
        el.style.top = `${clamped.top}px`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
        return clamped;
    }

    function attachDragHandlers(el) {
        let isDragging = false;
        let pointerId = null;
        let startX = 0;
        let startY = 0;
        let origLeft = 0;
        let origTop = 0;

        el.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            if (e.target.closest('.lt-navidad-close')) return;

            isDragging = true;
            pointerId = e.pointerId;
            const rect = el.getBoundingClientRect();
            startX = e.clientX;
            startY = e.clientY;
            origLeft = rect.left;
            origTop = rect.top;

            // Fijar coordenadas left/top al iniciar el arrastre
            el.style.left = `${origLeft}px`;
            el.style.top = `${origTop}px`;
            el.style.right = 'auto';
            el.style.bottom = 'auto';
            el.classList.add('is-dragging');

            try {
                el.setPointerCapture(pointerId);
            } catch (_) {}
        });

        el.addEventListener('pointermove', (e) => {
            if (!isDragging || e.pointerId !== pointerId) return;
            const nextLeft = origLeft + (e.clientX - startX);
            const nextTop = origTop + (e.clientY - startY);
            applyPosition(el, nextLeft, nextTop);
        });

        function finishDrag(e) {
            if (!isDragging || (pointerId !== null && e.pointerId !== pointerId)) return;
            isDragging = false;
            el.classList.remove('is-dragging');

            try {
                if (pointerId !== null && el.hasPointerCapture(pointerId)) {
                    el.releasePointerCapture(pointerId);
                }
            } catch (_) {}
            pointerId = null;

            const rect = el.getBoundingClientRect();
            const clamped = applyPosition(el, rect.left, rect.top);
            savePos(Math.round(clamped.left), Math.round(clamped.top));
        }

        el.addEventListener('pointerup', finishDrag);
        el.addEventListener('pointercancel', finishDrag);
    }

    function createWidget() {
        if (document.getElementById(WIDGET_ID) || isDismissed()) return;

        const data = getCountdownData();
        const dashOffset = RING_CIRCUMFERENCE * (1 - data.progress);

        const el = document.createElement('div');
        el.id = WIDGET_ID;
        el.className = 'lt-navidad-widget';
        el.setAttribute('role', 'region');
        el.setAttribute('aria-label', `${data.title} ${data.subtitle}`);
        el.title = 'Arrastrá para mover';

        el.innerHTML = `
            <button type="button" class="lt-navidad-close" aria-label="Cerrar" title="Cerrar">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                    <path d="M18 6L6 18M6 6l12 12"></path>
                </svg>
            </button>
            <div class="lt-navidad-ring-wrap" aria-hidden="true">
                <svg class="lt-navidad-ring-svg" viewBox="0 0 64 64">
                    <circle class="lt-navidad-ring-track" cx="32" cy="32" r="${RING_RADIUS}"></circle>
                    <circle class="lt-navidad-ring-progress" cx="32" cy="32" r="${RING_RADIUS}"
                        style="stroke-dasharray: ${RING_CIRCUMFERENCE.toFixed(2)}; stroke-dashoffset: ${dashOffset.toFixed(2)};"></circle>
                </svg>
                <div class="lt-navidad-icon">${data.icon}</div>
            </div>
            <div class="lt-navidad-text">
                <div class="lt-navidad-title">${data.title}</div>
                <div class="lt-navidad-sub">${data.subtitle}</div>
            </div>
        `;

        document.body.appendChild(el);

        const saved = loadSavedPos();
        if (saved) {
            applyPosition(el, saved.left, saved.top);
        }

        const closeBtn = el.querySelector('.lt-navidad-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                markDismissed();
                el.classList.add('is-closing');
                setTimeout(() => el.remove(), 220);
            });
        }

        attachDragHandlers(el);
    }

    function removeWidget() {
        const existing = document.getElementById(WIDGET_ID);
        if (existing) existing.remove();
    }

    function syncWithTheme() {
        const isNavidad = document.body.classList.contains('theme-navidad');
        if (isNavidad && !isDismissed()) {
            createWidget();
        } else {
            removeWidget();
        }
    }

    function init() {
        syncWithTheme();

        // Mantener dentro de pantalla al redimensionar o rotar el celular
        window.addEventListener('resize', () => {
            const el = document.getElementById(WIDGET_ID);
            if (!el) return;
            if (el.style.left && el.style.top) {
                const rect = el.getBoundingClientRect();
                applyPosition(el, rect.left, rect.top);
            }
        });

        // Reaccionar si cambia el tema dinámicamente
        if (typeof MutationObserver !== 'undefined') {
            const observer = new MutationObserver(() => syncWithTheme());
            observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
