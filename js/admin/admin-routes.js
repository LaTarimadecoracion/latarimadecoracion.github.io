/**
 * js/admin/admin-routes.js
 * Glosario de Páginas & Atajos URL (Short URLs) en el Panel Admin
 * Permite ver todas las páginas organizadas por grupo y agregar, editar o eliminar uno o varios atajos (/cat, /c, etc.).
 */
(function () {
    'use strict';

    let routesList = [];
    let searchQuery = '';
    let activeGroup = 'Todas';
    let initialized = false;

    function getBaseUrl() {
        let base = window.location.origin;
        const segments = window.location.pathname.split('/').filter(Boolean);
        if (segments.length > 0 && segments[0].toLowerCase() === 'latarimadecoracion.github.io') {
            base += '/latarimadecoracion.github.io';
        }
        return base;
    }

    function sanitizeAlias(raw) {
        return String(raw || '')
            .trim()
            .toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/^\/+|\/+$/g, '')
            .replace(/[^a-z0-9._-]+/g, '-')
            .replace(/^-+|-+$/g, '');
    }

    function parseAliasesString(str) {
        const parts = String(str || '').split(/[\s,;]+/).map(sanitizeAlias).filter(Boolean);
        return Array.from(new Set(parts));
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function toast(msg) {
        if (typeof window.showAdminToast === 'function') {
            window.showAdminToast(msg);
        } else if (typeof window.showToast === 'function') {
            window.showToast(msg);
        } else {
            alert(msg);
        }
    }

    function findAliasConflict(alias, excludeRouteId) {
        const clean = sanitizeAlias(alias);
        if (!clean) return null;
        for (const r of routesList) {
            if (!r || r.id === excludeRouteId) continue;
            if (Array.isArray(r.aliases) && r.aliases.some(a => sanitizeAlias(a) === clean)) {
                return r;
            }
        }
        return null;
    }

    async function loadRoutesData() {
        // 1. Intentar API local (si el servidor fue reiniciado y tiene los endpoints)
        try {
            const res = await fetch('/api/routes-config?t=' + Date.now());
            if (res.ok) {
                const json = await res.json();
                if (json && json.ok && Array.isArray(json.routes) && json.routes.length > 0) {
                    routesList = json.routes;
                    window.routesConfig = JSON.parse(JSON.stringify(routesList));
                    return;
                }
            }
        } catch (_) {}

        // 2. Fallback: variable global ya cargada por index.html
        if (Array.isArray(window.routesConfig) && window.routesConfig.length > 0) {
            routesList = JSON.parse(JSON.stringify(window.routesConfig));
            return;
        }

        // 3. Fallback directo al archivo js/data/routes-config.js (por si index.html estaba cacheado por SW)
        try {
            const res = await fetch('js/data/routes-config.js?t=' + Date.now(), { cache: 'no-store' });
            if (res.ok) {
                const raw = await res.text();
                const match = raw.match(/window\.routesConfig\s*=\s*(\[[\s\S]*\]);?\s*$/);
                if (match) {
                    const parsed = JSON.parse(match[1]);
                    if (Array.isArray(parsed)) {
                        routesList = parsed;
                        window.routesConfig = JSON.parse(JSON.stringify(parsed));
                        return;
                    }
                }
            }
        } catch (err) {
            console.warn('[AdminRoutes] Error leyendo fallback routes-config.js:', err);
        }

        routesList = [];
    }

    async function saveRoutesData() {
        window.routesConfig = JSON.parse(JSON.stringify(routesList));
        try {
            const res = await fetch('/api/save-routes-config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ routes: routesList })
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || !json.ok) {
                throw new Error(json.error || 'No se pudo guardar en el servidor local.');
            }
            return true;
        } catch (err) {
            toast('⚠️ Cambios aplicados en memoria, pero falló guardar en disco: ' + err.message);
            return false;
        }
    }

    function openEditor(routeObj = null) {
        const card = document.getElementById('routes-editor-card');
        const titleEl = document.getElementById('routes-editor-title');
        const idEl = document.getElementById('route-edit-id');
        const nameEl = document.getElementById('route-field-name');
        const groupEl = document.getElementById('route-field-group');
        const typeEl = document.getElementById('route-field-type');
        const targetEl = document.getElementById('route-field-target');
        const aliasesEl = document.getElementById('route-field-aliases');
        const descEl = document.getElementById('route-field-desc');
        if (!card) return;

        if (routeObj) {
            titleEl.textContent = `Editar: ${routeObj.name}`;
            idEl.value = routeObj.id;
            nameEl.value = routeObj.name || '';
            groupEl.value = routeObj.group || 'Tienda';
            typeEl.value = routeObj.targetType || 'view';
            targetEl.value = routeObj.target || '';
            aliasesEl.value = (routeObj.aliases || []).join(', ');
            descEl.value = routeObj.description || '';
        } else {
            titleEl.textContent = 'Nueva Página / Atajo';
            idEl.value = '';
            nameEl.value = '';
            groupEl.value = 'Personalizadas';
            typeEl.value = 'view';
            targetEl.value = '';
            aliasesEl.value = '';
            descEl.value = '';
        }

        card.style.display = 'block';
        nameEl.focus();
    }

    function closeEditor() {
        const card = document.getElementById('routes-editor-card');
        if (card) card.style.display = 'none';
    }

    async function handleEditorSubmit(e) {
        e.preventDefault();
        const editId = document.getElementById('route-edit-id').value.trim();
        const name = document.getElementById('route-field-name').value.trim();
        const group = document.getElementById('route-field-group').value.trim() || 'Personalizadas';
        const targetType = document.getElementById('route-field-type').value;
        const target = document.getElementById('route-field-target').value.trim();
        const aliases = parseAliasesString(document.getElementById('route-field-aliases').value);
        const description = document.getElementById('route-field-desc').value.trim();

        if (!name || !target) {
            toast('Completá el nombre y el destino.');
            return;
        }
        if (aliases.length === 0) {
            toast('Agregá al menos un atajo corto (ej: cat, c).');
            return;
        }

        // Verificar duplicados con otras páginas
        for (const a of aliases) {
            const conflict = findAliasConflict(a, editId || null);
            if (conflict) {
                toast(`⚠️ El atajo "/${a}" ya está usado en "${conflict.name}". Elegí otro o quitalo de ahí primero.`);
                return;
            }
        }

        if (editId) {
            const idx = routesList.findIndex(r => r.id === editId);
            if (idx >= 0) {
                routesList[idx] = {
                    ...routesList[idx],
                    name,
                    group,
                    targetType,
                    target,
                    aliases,
                    description
                };
            }
        } else {
            routesList.push({
                id: 'rt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                name,
                group,
                targetType,
                target,
                aliases,
                description,
                system: false
            });
        }

        closeEditor();
        renderGlossary();
        const ok = await saveRoutesData();
        if (ok) toast(editId ? '✅ Página y atajos actualizados' : '✅ Nueva página/atajo guardada');
    }

    async function addQuickAliases(routeId) {
        const route = routesList.find(r => r.id === routeId);
        if (!route) return;
        const input = window.prompt(
            `Agregar atajo(s) para "${route.name}"\n(Podés poner uno o varios separados por coma, ej: cat, c):`,
            ''
        );
        if (input === null) return;
        const newAliases = parseAliasesString(input);
        if (newAliases.length === 0) {
            toast('No ingresaste ningún atajo válido.');
            return;
        }

        const existing = Array.isArray(route.aliases) ? route.aliases : [];
        const toAdd = [];
        for (const a of newAliases) {
            if (existing.includes(a)) continue;
            const conflict = findAliasConflict(a, route.id);
            if (conflict) {
                toast(`⚠️ "/${a}" ya pertenece a "${conflict.name}" y se omitió.`);
                continue;
            }
            toAdd.push(a);
        }

        if (toAdd.length === 0) return;
        route.aliases = [...existing, ...toAdd];
        renderGlossary();
        const ok = await saveRoutesData();
        if (ok) toast(`✅ Agregado: ${toAdd.map(a => '/' + a).join(', ')}`);
    }

    async function removeSingleAlias(routeId, alias) {
        const route = routesList.find(r => r.id === routeId);
        if (!route || !Array.isArray(route.aliases)) return;
        route.aliases = route.aliases.filter(a => a !== alias);
        renderGlossary();
        const ok = await saveRoutesData();
        if (ok) toast(`🗑️ Atajo /${alias} eliminado de "${route.name}"`);
    }

    async function deleteRouteEntry(routeId) {
        const route = routesList.find(r => r.id === routeId);
        if (!route) return;
        const okConfirm = window.confirm(`¿Eliminar "${route.name}" y todos sus atajos (${(route.aliases || []).map(a => '/' + a).join(', ')}) del glosario?`);
        if (!okConfirm) return;
        routesList = routesList.filter(r => r.id !== routeId);
        renderGlossary();
        const ok = await saveRoutesData();
        if (ok) toast(`🗑️ "${route.name}" eliminada del glosario`);
    }

    function copyAliasUrl(alias) {
        const fullUrl = `${getBaseUrl()}/${alias}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(fullUrl).then(() => {
                toast(`📋 Copiado: ${fullUrl}`);
            }).catch(() => {
                window.prompt('Copiá este enlace:', fullUrl);
            });
        } else {
            window.prompt('Copiá este enlace:', fullUrl);
        }
    }

    function renderGroupFilters() {
        const container = document.getElementById('routes-group-filters');
        if (!container) return;
        const groups = ['Todas', ...Array.from(new Set(routesList.map(r => r.group || 'Personalizadas')))];
        if (!groups.includes(activeGroup)) activeGroup = 'Todas';

        container.innerHTML = groups.map(g => `
            <button type="button" class="routes-group-pill" data-group="${escapeHtml(g)}" style="
                border: 1.5px solid ${activeGroup === g ? 'var(--admin-accent, #A0715B)' : '#e2e8f0'};
                background: ${activeGroup === g ? 'var(--admin-accent, #A0715B)' : '#ffffff'};
                color: ${activeGroup === g ? '#ffffff' : '#475569'};
                border-radius: 999px;
                padding: 5px 12px;
                font-size: 0.78rem;
                font-weight: 700;
                cursor: pointer;
            ">${escapeHtml(g)}</button>
        `).join('');

        container.querySelectorAll('.routes-group-pill').forEach(btn => {
            btn.addEventListener('click', () => {
                activeGroup = btn.getAttribute('data-group') || 'Todas';
                renderGlossary();
            });
        });
    }

    function renderGlossary() {
        const listEl = document.getElementById('routes-glossary-list');
        const statsEl = document.getElementById('routes-stats-pill');
        const basePreview = document.getElementById('routes-base-url-preview');
        if (!listEl) return;

        const baseUrl = getBaseUrl();
        if (basePreview) basePreview.textContent = `${baseUrl.replace(/^https?:\/\//, '')}/atajo`;

        renderGroupFilters();

        const q = searchQuery.trim().toLowerCase().replace(/^\//, '');
        const filtered = routesList.filter(r => {
            if (!r) return false;
            if (activeGroup !== 'Todas' && (r.group || 'Personalizadas') !== activeGroup) return false;
            if (q) {
                const hay = `${r.name || ''} ${r.description || ''} ${r.target || ''} ${(r.aliases || []).join(' ')}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        const totalAliases = routesList.reduce((acc, r) => acc + ((r.aliases && r.aliases.length) || 0), 0);
        if (statsEl) {
            statsEl.textContent = `${routesList.length} páginas · ${totalAliases} atajos`;
        }

        if (filtered.length === 0) {
            listEl.innerHTML = `
                <div style="text-align: center; padding: 2.5rem 1rem; background: #fff; border: 1.5px dashed #cbd5e1; border-radius: 14px; color: #64748b;">
                    <span class="material-symbols-outlined" style="font-size: 40px; color: #cbd5e1; display: block; margin-bottom: 6px;">search_off</span>
                    No se encontraron páginas o atajos con ese filtro.
                </div>
            `;
            return;
        }

        // Agrupar por r.group
        const grouped = new Map();
        filtered.forEach(r => {
            const g = r.group || 'Personalizadas';
            if (!grouped.has(g)) grouped.set(g, []);
            grouped.get(g).push(r);
        });

        let html = '';
        grouped.forEach((items, groupName) => {
            html += `
                <div style="background: #ffffff; border: 1.5px solid var(--admin-border-color, #e2e8f0); border-radius: 14px; overflow: hidden;">
                    <div style="background: #f8fafc; padding: 10px 14px; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: space-between;">
                        <strong style="font-size: 0.88rem; color: #1e293b; text-transform: uppercase; letter-spacing: 0.4px;">${escapeHtml(groupName)}</strong>
                        <span style="font-size: 0.74rem; font-weight: 700; color: #64748b;">${items.length} ${items.length === 1 ? 'página' : 'páginas'}</span>
                    </div>
                    <div style="display: flex; flex-direction: column;">
            `;

            items.forEach((r, idx) => {
                const typeLabel = r.targetType === 'url' ? 'URL Externa' : (r.targetType === 'file' ? 'Archivo' : 'Vista');
                const typeBg = r.targetType === 'url' ? '#ede9fe' : (r.targetType === 'file' ? '#e0f2fe' : '#fef3c7');
                const typeColor = r.targetType === 'url' ? '#6d28d9' : (r.targetType === 'file' ? '#0369a1' : '#92400e');

                const aliasesHtml = (r.aliases || []).map(a => `
                    <span style="display: inline-flex; align-items: center; gap: 4px; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 999px; padding: 3px 6px 3px 10px; font-size: 0.78rem; font-weight: 800; color: #0f172a;">
                        <button type="button" class="rt-copy-alias" data-alias="${escapeHtml(a)}" title="Copiar ${escapeHtml(baseUrl + '/' + a)}" style="background: none; border: none; padding: 0; margin: 0; font: inherit; color: inherit; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;">
                            <span>/${escapeHtml(a)}</span>
                            <span class="material-symbols-outlined" style="font-size: 13px; color: #64748b;">content_copy</span>
                        </button>
                        <a href="${escapeHtml(baseUrl + '/' + a)}" target="_blank" rel="noopener" title="Abrir /${escapeHtml(a)}" style="color: #0284c7; display: inline-flex; align-items: center; text-decoration: none;">
                            <span class="material-symbols-outlined" style="font-size: 14px;">open_in_new</span>
                        </a>
                        <button type="button" class="rt-del-alias" data-id="${escapeHtml(r.id)}" data-alias="${escapeHtml(a)}" title="Quitar atajo /${escapeHtml(a)}" style="background: none; border: none; padding: 0 2px; margin: 0; cursor: pointer; color: #94a3b8; display: inline-flex; align-items: center; font-size: 14px;">×</button>
                    </span>
                `).join('');

                html += `
                    <div style="padding: 12px 14px; ${idx < items.length - 1 ? 'border-bottom: 1px solid #f1f5f9;' : ''} display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 10px;">
                        <div style="flex: 1; min-width: 240px;">
                            <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 4px;">
                                <strong style="font-size: 0.94rem; color: #0f172a;">${escapeHtml(r.name)}</strong>
                                <span style="font-size: 0.7rem; font-weight: 800; background: ${typeBg}; color: ${typeColor}; padding: 2px 8px; border-radius: 999px;">${typeLabel}: ${escapeHtml(r.target)}</span>
                            </div>
                            ${r.description ? `<div style="font-size: 0.8rem; color: #64748b; margin-bottom: 8px;">${escapeHtml(r.description)}</div>` : ''}
                            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px;">
                                ${aliasesHtml}
                                <button type="button" class="rt-add-alias" data-id="${escapeHtml(r.id)}" style="display: inline-flex; align-items: center; gap: 3px; background: #ecfdf5; color: #047857; border: 1px dashed #6ee7b7; border-radius: 999px; padding: 3px 10px; font-size: 0.76rem; font-weight: 800; cursor: pointer;">
                                    <span class="material-symbols-outlined" style="font-size: 14px;">add</span>
                                    <span>Atajo</span>
                                </button>
                            </div>
                        </div>
                        <div style="display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;">
                            <button type="button" class="rt-edit-entry" data-id="${escapeHtml(r.id)}" title="Editar página y atajos" style="width: 32px; height: 32px; border-radius: 8px; border: 1px solid #cbd5e1; background: #f8fafc; color: #334155; cursor: pointer; display: inline-flex; align-items: center; justify-content: center;">
                                <span class="material-symbols-outlined" style="font-size: 17px;">edit</span>
                            </button>
                            <button type="button" class="rt-del-entry" data-id="${escapeHtml(r.id)}" title="Eliminar del glosario" style="width: 32px; height: 32px; border-radius: 8px; border: 1px solid #fecaca; background: #fef2f2; color: #dc2626; cursor: pointer; display: inline-flex; align-items: center; justify-content: center;">
                                <span class="material-symbols-outlined" style="font-size: 17px;">delete</span>
                            </button>
                        </div>
                    </div>
                `;
            });

            html += `</div></div>`;
        });

        listEl.innerHTML = html;

        // Bind events
        listEl.querySelectorAll('.rt-copy-alias').forEach(btn => {
            btn.addEventListener('click', () => copyAliasUrl(btn.getAttribute('data-alias')));
        });
        listEl.querySelectorAll('.rt-del-alias').forEach(btn => {
            btn.addEventListener('click', () => removeSingleAlias(btn.getAttribute('data-id'), btn.getAttribute('data-alias')));
        });
        listEl.querySelectorAll('.rt-add-alias').forEach(btn => {
            btn.addEventListener('click', () => addQuickAliases(btn.getAttribute('data-id')));
        });
        listEl.querySelectorAll('.rt-edit-entry').forEach(btn => {
            btn.addEventListener('click', () => {
                const r = routesList.find(item => item.id === btn.getAttribute('data-id'));
                if (r) openEditor(r);
            });
        });
        listEl.querySelectorAll('.rt-del-entry').forEach(btn => {
            btn.addEventListener('click', () => deleteRouteEntry(btn.getAttribute('data-id')));
        });
    }

    window.initRoutesAdmin = async function () {
        if (!initialized) {
            initialized = true;
            document.getElementById('btn-routes-new')?.addEventListener('click', () => openEditor(null));
            document.getElementById('btn-routes-editor-close')?.addEventListener('click', closeEditor);
            document.getElementById('btn-routes-editor-cancel')?.addEventListener('click', closeEditor);
            document.getElementById('routes-editor-form')?.addEventListener('submit', handleEditorSubmit);
            document.getElementById('routes-search-input')?.addEventListener('input', (e) => {
                searchQuery = e.target.value || '';
                renderGlossary();
            });
        }
        await loadRoutesData();
        renderGlossary();
    };

    window.renderRoutesAdminTab = async function () {
        await window.initRoutesAdmin();
    };
})();
