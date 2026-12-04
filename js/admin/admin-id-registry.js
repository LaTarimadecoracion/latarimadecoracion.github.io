// js/admin/admin-id-registry.js
// --- PANEL DE GESTIÓN DE BASE DE IDs MULTI-PLATAFORMA ---
// Prioridad: ID Propio de la WEB -> Mercado Libre (ML) -> Tiendanube (TN) -> Otras plataformas extensibles.

(function(window) {
    'use strict';

    let hasUnsavedChanges = false;
    let activeModalTarget = null; // { webId, gIdx, vIdx, title, acabado, medida }
    let cachedIndex = null;

    function esc(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function markDirty(flag = true) {
        hasUnsavedChanges = flag;
        const lbl = document.getElementById('btn-idreg-save-label');
        const btn = document.getElementById('btn-idreg-save');
        if (lbl) lbl.textContent = flag ? 'Guardar Base de IDs •' : 'Guardar Base de IDs';
        if (btn) btn.style.boxShadow = flag ? '0 0 0 3px rgba(234, 179, 8, 0.35)' : '';
    }

    function getRegistry() {
        return window.TarimaIdRegistry || null;
    }

    function populateCategoryFilter() {
        const sel = document.getElementById('idreg-table-category');
        if (!sel) return;
        const current = sel.value || 'all';
        const cats = (window.sessionProducts || [])
            .filter(c => c && c.id && !String(c.id).endsWith('-todos'))
            .map(c => ({ id: c.id, name: c.name || c.id }))
            .sort((a, b) => a.name.localeCompare(b.name, 'es'));

        sel.innerHTML = `<option value="all">Todas las categorías</option>` +
            cats.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
        if ([...sel.options].some(o => o.value === current)) sel.value = current;
    }

    function renderStats(idx) {
        const st = idx.stats;
        const totalV = Math.max(1, st.totalVariants);
        const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };

        setTxt('idreg-stat-web', String(st.totalProducts));
        setTxt('idreg-stat-variants', `${st.totalVariants} variantes activas`);
        setTxt('idreg-stat-ml', String(st.variantsWithMl));
        setTxt('idreg-stat-ml-pct', `${Math.round((st.variantsWithMl / totalV) * 100)}% vinculado`);
        setTxt('idreg-stat-tn', String(st.variantsWithTn));
        setTxt('idreg-stat-tn-pct', `${Math.round((st.variantsWithTn / totalV) * 100)}% vinculado`);
        setTxt('idreg-stat-other', String(st.variantsWithOther));
        setTxt('idreg-stat-unique', `${st.uniqueExternalKeys} IDs externos únicos`);
    }

    function renderChipsHtml(row, platformKey, idsList, sharedSet) {
        const reg = getRegistry();
        const meta = reg.getPlatformMeta(platformKey);
        const chips = (idsList || []).map(idVal => {
            const compKey = `${platformKey}:${idVal}`;
            const isShared = sharedSet.has(compKey);
            const sharedBadge = isShared ? ` title="ID compartido con más de 1 variante"` : '';
            const prefix = (platformKey !== 'ml' && platformKey !== 'tn') ? `<strong>${esc(meta.short)}:</strong> ` : '';
            return `
                <span class="idreg-chip"${sharedBadge} style="display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 999px; font-size: 0.74rem; font-weight: 700; background: ${meta.bg}; color: ${meta.text}; border: 1px solid ${isShared ? '#ea580c' : meta.color}55; font-family: monospace;">
                    <span>${prefix}${esc(idVal)}</span>
                    ${isShared ? '<span style="color:#ea580c;font-family:sans-serif;" title="Compartido">★</span>' : ''}
                    <button type="button" class="btn-idreg-del-chip" data-web-id="${esc(row.webId)}" data-g-idx="${row.gIdx}" data-v-idx="${row.vIdx}" data-plat="${esc(platformKey)}" data-ext-id="${esc(idVal)}" title="Quitar este ID" style="background: none; border: none; color: inherit; cursor: pointer; font-weight: 900; padding: 0 2px; line-height: 1; opacity: 0.75;">×</button>
                </span>
            `;
        }).join('');
        return chips;
    }

    function renderTable() {
        const reg = getRegistry();
        const tbody = document.getElementById('idreg-table-tbody');
        const countEl = document.getElementById('idreg-table-count');
        if (!reg || !tbody) return;

        cachedIndex = reg.buildLiveIndex();
        renderStats(cachedIndex);

        // Detectar IDs externos compartidos por más de una variante
        const sharedSet = new Set();
        Object.entries(cachedIndex.byExternalId).forEach(([compKey, refs]) => {
            if (Array.isArray(refs) && refs.length > 1) sharedSet.add(compKey);
        });

        const searchQ = (document.getElementById('idreg-table-search')?.value || '').trim().toLowerCase();
        const catFilter = document.getElementById('idreg-table-category')?.value || 'all';
        const modeFilter = document.getElementById('idreg-table-filter')?.value || 'all';

        const filtered = cachedIndex.flatRows.filter(row => {
            if (catFilter !== 'all' && row.category !== catFilter && !(row.product?.categories || []).includes(catFilter)) {
                return false;
            }
            const mlIds = row.external_ids.ml || [];
            const tnIds = row.external_ids.tn || [];
            const otherEntries = Object.entries(row.external_ids).filter(([k, arr]) => k !== 'ml' && k !== 'tn' && arr.length > 0);

            if (modeFilter === 'has-ml' && mlIds.length === 0) return false;
            if (modeFilter === 'no-ml' && mlIds.length > 0) return false;
            if (modeFilter === 'has-tn' && tnIds.length === 0) return false;
            if (modeFilter === 'no-tn' && tnIds.length > 0) return false;
            if (modeFilter === 'has-other' && otherEntries.length === 0) return false;
            if (modeFilter === 'shared') {
                const hasShared = Object.entries(row.external_ids).some(([p, arr]) => arr.some(id => sharedSet.has(`${p}:${id}`)));
                if (!hasShared) return false;
            }

            if (searchQ) {
                const cleanQ = searchQ.replace(/^#/, '');
                const allExtStr = Object.entries(row.external_ids)
                    .map(([p, arr]) => arr.map(id => `${p}:${id} ${id}`).join(' '))
                    .join(' ')
                    .toLowerCase();
                const hay = `${row.webId} ${row.title} ${row.acabado} ${row.medida} ${row.category} ${allExtStr}`.toLowerCase();
                const normMlQ = cleanQ.replace(/^mla-?/i, 'mla');
                if (!hay.includes(cleanQ) && !hay.includes(normMlQ)) return false;
            }
            return true;
        });

        if (countEl) {
            countEl.textContent = `Mostrando ${filtered.length} de ${cachedIndex.flatRows.length} variantes`;
        }

        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" style="padding: 2rem; text-align: center; color: var(--admin-text-muted);">No hay productos o variantes que coincidan con el filtro actual.</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map(row => {
            const mlIds = row.external_ids.ml || [];
            const tnIds = row.external_ids.tn || [];
            const otherEntries = Object.entries(row.external_ids).filter(([k, arr]) => k !== 'ml' && k !== 'tn' && arr.length > 0);
            const otherChipsHtml = otherEntries.map(([plat, arr]) => renderChipsHtml(row, plat, arr, sharedSet)).join('');
            const thumb = row.image || 'img/logo_provisional.png';

            return `
                <tr style="border-bottom: 1px solid var(--admin-border-color);" data-web-id="${esc(row.webId)}">
                    <td style="padding: 9px 12px; vertical-align: middle;">
                        <button type="button" class="btn-idreg-copy-web" data-copy="${esc(row.webId)}" title="Clic para copiar ID WEB prioritario" style="display: inline-flex; align-items: center; gap: 4px; background: #0f172a; color: #ffffff; border: none; border-radius: 7px; padding: 4px 8px; font-size: 0.74rem; font-weight: 800; font-family: monospace; cursor: pointer;">
                            <span>#${esc(row.webId)}</span>
                        </button>
                    </td>
                    <td style="padding: 9px 12px; vertical-align: middle;">
                        <div style="display: flex; align-items: center; gap: 9px;">
                            <img src="${esc(thumb)}" alt="" loading="lazy" onerror="this.src='img/logo_provisional.png'" style="width: 36px; height: 36px; border-radius: 7px; object-fit: cover; border: 1px solid var(--admin-border-color); flex-shrink: 0;">
                            <div style="min-width: 0;">
                                <div style="font-weight: 700; color: var(--admin-text-main); line-height: 1.25;">${esc(row.title)}</div>
                                <div style="font-size: 0.73rem; color: var(--admin-text-muted); margin-top: 2px;">
                                    ${esc(row.acabado)} · <strong>${esc(row.medida)}</strong>
                                    ${row.price > 0 ? ` · $${row.price.toLocaleString('es-AR')}` : ''}
                                </div>
                            </div>
                        </div>
                    </td>
                    <td style="padding: 9px 12px; vertical-align: middle;">
                        <div style="display: flex; flex-wrap: wrap; gap: 5px; align-items: center;">
                            ${renderChipsHtml(row, 'ml', mlIds, sharedSet)}
                            <button type="button" class="btn-idreg-add" data-web-id="${esc(row.webId)}" data-g-idx="${row.gIdx}" data-v-idx="${row.vIdx}" data-plat="ml" style="background: none; border: 1px dashed #ca8a04; color: #a16207; border-radius: 999px; padding: 2px 8px; font-size: 0.72rem; font-weight: 800; cursor: pointer;">+ ML</button>
                        </div>
                    </td>
                    <td style="padding: 9px 12px; vertical-align: middle;">
                        <div style="display: flex; flex-wrap: wrap; gap: 5px; align-items: center;">
                            ${renderChipsHtml(row, 'tn', tnIds, sharedSet)}
                            <button type="button" class="btn-idreg-add" data-web-id="${esc(row.webId)}" data-g-idx="${row.gIdx}" data-v-idx="${row.vIdx}" data-plat="tn" style="background: none; border: 1px dashed #2563eb; color: #1d4ed8; border-radius: 999px; padding: 2px 8px; font-size: 0.72rem; font-weight: 800; cursor: pointer;">+ TN</button>
                        </div>
                    </td>
                    <td style="padding: 9px 12px; vertical-align: middle;">
                        <div style="display: flex; flex-wrap: wrap; gap: 5px; align-items: center;">
                            ${otherChipsHtml}
                            <button type="button" class="btn-idreg-add" data-web-id="${esc(row.webId)}" data-g-idx="${row.gIdx}" data-v-idx="${row.vIdx}" data-plat="ml2" style="background: none; border: 1px dashed #7c3aed; color: #6d28d9; border-radius: 999px; padding: 2px 8px; font-size: 0.72rem; font-weight: 800; cursor: pointer;">+ Otra</button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    function runUniversalResolver() {
        const reg = getRegistry();
        const input = document.getElementById('idreg-resolver-input');
        const box = document.getElementById('idreg-resolver-result');
        const clearBtn = document.getElementById('btn-idreg-resolve-clear');
        if (!reg || !input || !box) return;

        const q = input.value.trim();
        if (!q) {
            box.style.display = 'none';
            box.innerHTML = '';
            if (clearBtn) clearBtn.style.display = 'none';
            return;
        }
        if (clearBtn) clearBtn.style.display = 'inline-flex';

        const res = reg.resolveId(q);
        box.style.display = 'block';

        if (!res.found) {
            const suggestions = reg.suggestWebMatchesByTitle(q, 3);
            const sugHtml = suggestions.length > 0
                ? `<div style="margin-top: 8px; font-size: 0.78rem; color: var(--admin-text-muted);">Posibles coincidencias por nombre: ${suggestions.map(s => `<strong>#${esc(s.row.webId)} ${esc(s.row.title)}</strong> (${esc(s.row.medida)})`).join(' · ')}</div>`
                : '';
            box.innerHTML = `
                <div style="background: #fff7ed; border: 1px solid #fdba74; color: #9a3412; border-radius: 10px; padding: 0.85rem 1rem;">
                    <div style="font-weight: 800; font-size: 0.85rem;">⚠️ ${esc(res.detectedLabel)} — <code>${esc(res.normalizedId || q)}</code></div>
                    <div style="font-size: 0.8rem; margin-top: 3px;">Este identificador todavía no está vinculado a ningún producto WEB en la base.</div>
                    ${sugHtml}
                </div>
            `;
            return;
        }

        const badgeBg = res.detectedType === 'web' ? '#0f172a' : (reg.getPlatformMeta(res.detectedType).color || '#2563eb');
        const rowsHtml = res.matches.map(m => {
            const extMap = m.external_ids || m.variant?.external_ids || m.webEntry?.external_ids || {};
            const siblingBadges = Object.entries(extMap).map(([plat, ids]) => {
                const pm = reg.getPlatformMeta(plat);
                return ids.map(id => `<span style="background:${pm.bg}; color:${pm.text}; padding:2px 7px; border-radius:999px; font-size:0.72rem; font-weight:800; font-family:monospace;">${esc(pm.short)}: ${esc(id)}</span>`).join(' ');
            }).join(' ');
            return `
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; background: #ffffff; border: 1px solid #bbf7d0; border-radius: 8px; padding: 0.55rem 0.75rem; margin-top: 6px;">
                    <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                        <span style="background: #0f172a; color: #fff; font-family: monospace; font-weight: 900; font-size: 0.74rem; padding: 3px 8px; border-radius: 6px;">ID WEB #${esc(m.webId)}</span>
                        <strong style="font-size: 0.84rem; color: #0f172a;">${esc(m.title)}</strong>
                        ${m.medida ? `<span style="font-size: 0.76rem; color: #475569;">(${esc(m.acabado)} · ${esc(m.medida)})</span>` : ''}
                    </div>
                    <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                        ${siblingBadges || '<span style="font-size:0.74rem;color:#64748b;">Sin IDs externos aún</span>'}
                    </div>
                </div>
            `;
        }).join('');

        box.innerHTML = `
            <div style="background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 10px; padding: 0.85rem 1rem;">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <span style="background: ${badgeBg}; color: #fff; font-size: 0.72rem; font-weight: 800; padding: 3px 9px; border-radius: 999px; text-transform: uppercase;">${esc(res.detectedLabel)}</span>
                    <code style="font-weight: 800; font-size: 0.84rem; color: #166534;">${esc(res.normalizedId)}</code>
                    <span style="font-size: 0.8rem; color: #166534;">→ ${res.matches.length} coincidencia(s) en tu catálogo WEB</span>
                </div>
                ${rowsHtml}
            </div>
        `;
    }

    function openAddIdModal(webId, gIdx, vIdx, defaultPlat) {
        const reg = getRegistry();
        if (!reg || !cachedIndex) return;
        const row = cachedIndex.flatRows.find(r => r.webId === String(webId) && r.gIdx === Number(gIdx) && r.vIdx === Number(vIdx));
        if (!row) return;

        activeModalTarget = { webId: row.webId, gIdx: row.gIdx, vIdx: row.vIdx, title: row.title, acabado: row.acabado, medida: row.medida };
        const modal = document.getElementById('idreg-add-modal');
        const sub = document.getElementById('idreg-add-modal-subtitle');
        const platSel = document.getElementById('idreg-modal-platform');
        const customWrap = document.getElementById('idreg-modal-custom-plat-wrap');
        const customIn = document.getElementById('idreg-modal-custom-plat');
        const valIn = document.getElementById('idreg-modal-value');
        const prev = document.getElementById('idreg-modal-preview');

        if (sub) sub.innerHTML = `<strong>ID WEB #${esc(row.webId)}</strong> · ${esc(row.title)} <span style="opacity:0.8;">(${esc(row.acabado)} · ${esc(row.medida)})</span>`;
        if (platSel) platSel.value = ['ml', 'tn', 'ml2', 'other'].includes(defaultPlat) ? defaultPlat : 'ml';
        if (customWrap) customWrap.style.display = 'none';
        if (customIn) customIn.value = '';
        if (valIn) valIn.value = '';
        if (prev) prev.innerHTML = '';
        if (modal) modal.style.display = 'flex';
        if (valIn) setTimeout(() => valIn.focus(), 40);
    }

    function closeAddIdModal() {
        const modal = document.getElementById('idreg-add-modal');
        if (modal) modal.style.display = 'none';
        activeModalTarget = null;
    }

    function getSelectedModalPlatform() {
        const selVal = document.getElementById('idreg-modal-platform')?.value || 'ml';
        if (selVal === '__custom__') {
            return getRegistry().normalizePlatformKey(document.getElementById('idreg-modal-custom-plat')?.value || 'other');
        }
        return selVal;
    }

    function updateModalPreview() {
        const reg = getRegistry();
        const prev = document.getElementById('idreg-modal-preview');
        const raw = document.getElementById('idreg-modal-value')?.value || '';
        if (!reg || !prev) return;
        if (!raw.trim()) {
            prev.innerHTML = '';
            return;
        }
        const plat = getSelectedModalPlatform();
        const norm = reg.normalizeExternalId(plat, raw);
        const meta = reg.getPlatformMeta(plat);
        const existing = reg.resolveId(`${plat}:${norm}`);
        let dupNote = '';
        if (existing.found && existing.matches.length > 0) {
            const first = existing.matches[0];
            dupNote = `<div style="margin-top:4px; color:#b45309; font-weight:700;">⚠️ Ya vinculado a WEB #${esc(first.webId)} (${esc(first.title)}${first.medida ? ' · ' + esc(first.medida) : ''}). Podés vincularlo igual si comparten publicación.</div>`;
        }
        prev.innerHTML = `Se guardará como <strong>${esc(meta.short)}:</strong> <code>${esc(norm)}</code>${dupNote}`;
    }

    function confirmAddIdModal() {
        const reg = getRegistry();
        if (!reg || !activeModalTarget) return;
        const rawVal = (document.getElementById('idreg-modal-value')?.value || '').trim();
        if (!rawVal) return;

        const plat = getSelectedModalPlatform();
        const normId = reg.normalizeExternalId(plat, rawVal);
        if (!normId) return;

        const idx = reg.buildLiveIndex();
        const row = idx.flatRows.find(r => r.webId === activeModalTarget.webId && r.gIdx === activeModalTarget.gIdx && r.vIdx === activeModalTarget.vIdx);
        const currentMap = row ? JSON.parse(JSON.stringify(row.external_ids || {})) : {};
        const nextMap = reg.mergeExternalIdsMaps(currentMap, { [plat]: [normId] });

        reg.setVariantExternalIds(activeModalTarget.webId, activeModalTarget.gIdx, activeModalTarget.vIdx, nextMap);
        markDirty(true);
        closeAddIdModal();
        renderTable();
        if (typeof window.showAdminToast === 'function') {
            window.showAdminToast(`✅ ID ${plat.toUpperCase()}:${normId} agregado (tocá Guardar Base de IDs para grabar).`);
        }
    }

    function deleteChip(webId, gIdx, vIdx, plat, extId) {
        const reg = getRegistry();
        if (!reg) return;
        const idx = reg.buildLiveIndex();
        const row = idx.flatRows.find(r => r.webId === String(webId) && r.gIdx === Number(gIdx) && r.vIdx === Number(vIdx));
        if (!row) return;

        const nextMap = JSON.parse(JSON.stringify(row.external_ids || {}));
        if (Array.isArray(nextMap[plat])) {
            nextMap[plat] = nextMap[plat].filter(x => x !== extId);
            if (nextMap[plat].length === 0) delete nextMap[plat];
        }
        reg.setVariantExternalIds(webId, Number(gIdx), Number(vIdx), nextMap);
        markDirty(true);
        renderTable();
    }

    function autoExtractAllFromLinks() {
        const reg = getRegistry();
        if (!reg) return;
        let extractedCount = 0;
        const seenProdIds = new Set();

        (window.sessionProducts || []).forEach(cat => {
            if (!cat || !Array.isArray(cat.products)) return;
            cat.products.forEach(p => {
                if (!p || !p.id) return;
                const before = JSON.stringify({ p: p.external_ids || {}, g: (p.acabados_groups || []).map(g => (g.medidas_variants || []).map(v => v.external_ids || {})) });
                reg.hydrateProductExternalIds(p);
                const after = JSON.stringify({ p: p.external_ids || {}, g: (p.acabados_groups || []).map(g => (g.medidas_variants || []).map(v => v.external_ids || {})) });
                if (before !== after && !seenProdIds.has(String(p.id))) {
                    seenProdIds.add(String(p.id));
                    extractedCount++;
                    p.last_modified = Date.now();
                }
            });
        });

        renderTable();
        if (extractedCount > 0) markDirty(true);
        const msg = extractedCount > 0
            ? `✨ Se extrajeron IDs en ${extractedCount} producto(s). Tocá "Guardar Base de IDs" para grabar en disco.`
            : '✅ Todos los links actuales de ML/TN ya estaban sincronizados en la Base de IDs.';
        if (typeof window.showAdminToast === 'function') window.showAdminToast(msg);
    }

    function exportIdMapCsv() {
        const reg = getRegistry();
        if (!reg) return;
        const idx = reg.buildLiveIndex();
        const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const lines = [
            ['ID_WEB', 'Titulo', 'Categoria', 'Acabado', 'Medida', 'Precio', 'IDs_ML', 'IDs_TN', 'Otros_IDs', 'Link'].join(';')
        ];

        idx.flatRows.forEach(r => {
            const ml = (r.external_ids.ml || []).join(' | ');
            const tn = (r.external_ids.tn || []).join(' | ');
            const others = Object.entries(r.external_ids)
                .filter(([k]) => k !== 'ml' && k !== 'tn')
                .map(([k, arr]) => arr.map(id => `${k.toUpperCase()}:${id}`).join(' | '))
                .join(' | ');
            lines.push([
                csvEsc(r.webId),
                csvEsc(r.title),
                csvEsc(r.category),
                csvEsc(r.acabado),
                csvEsc(r.medida),
                csvEsc(r.price),
                csvEsc(ml),
                csvEsc(tn),
                csvEsc(others),
                csvEsc(r.link)
            ].join(';'));
        });

        const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `la-tarima-base-ids-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function runBatchCrossCheck() {
        const reg = getRegistry();
        const rawText = (document.getElementById('idreg-batch-input')?.value || '').trim();
        const outEl = document.getElementById('idreg-batch-results');
        if (!reg || !outEl) return;

        if (!rawText) {
            outEl.style.display = 'none';
            return;
        }

        const selPlat = document.getElementById('idreg-batch-platform')?.value || 'ml';
        const plat = selPlat === '__custom__'
            ? reg.normalizePlatformKey(document.getElementById('idreg-batch-custom-plat')?.value || 'other')
            : selPlat;
        const meta = reg.getPlatformMeta(plat);

        const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        const parsed = [];
        lines.forEach(line => {
            // Saltar encabezados típicos de CSV
            if (/^(id|item_id|mla|codigo|sku)[;,\t]/i.test(line)) return;
            const parts = line.split(/[;\t,]/).map(s => s.trim().replace(/^"|"$/g, ''));
            const rawId = parts[0] || '';
            const extTitle = parts.slice(1).join(' ').trim();
            const normId = reg.normalizeExternalId(plat, rawId);
            if (!normId) return;
            parsed.push({ normId, extTitle, rawLine: line });
        });

        if (parsed.length === 0) {
            outEl.style.display = 'block';
            outEl.innerHTML = `<div style="padding:0.75rem; background:#fff7ed; border:1px solid #fdba74; border-radius:8px; font-size:0.8rem; color:#9a3412;">No se detectaron IDs válidos en el texto pegado.</div>`;
            return;
        }

        const idx = reg.buildLiveIndex();
        let alreadyLinked = 0;
        let unlinked = 0;
        const allOptionsHtml = idx.flatRows.map(r =>
            `<option value="${esc(r.rowId)}">#${esc(r.webId)} · ${esc(r.title)} (${esc(r.acabado)} · ${esc(r.medida)})</option>`
        ).join('');

        const rowsHtml = parsed.map((item, bIdx) => {
            const res = reg.resolveId(`${plat}:${item.normId}`);
            if (res.found && res.matches.length > 0) {
                alreadyLinked++;
                const m = res.matches[0];
                return `
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:7px 10px; border-bottom:1px solid var(--admin-border-color); background:#f0fdf4;">
                        <div style="font-size:0.8rem;">
                            <span style="background:${meta.bg}; color:${meta.text}; font-family:monospace; font-weight:800; padding:2px 6px; border-radius:6px;">${esc(meta.short)}:${esc(item.normId)}</span>
                            <span style="margin-left:6px; color:#166534; font-weight:700;">✅ Ya vinculado a WEB #${esc(m.webId)} · ${esc(m.title)} ${m.medida ? '(' + esc(m.medida) + ')' : ''}</span>
                        </div>
                    </div>
                `;
            }

            unlinked++;
            const sugs = item.extTitle ? reg.suggestWebMatchesByTitle(item.extTitle, 1) : [];
            const bestRowId = sugs[0]?.row?.rowId || '';
            return `
                <div class="idreg-batch-unlinked" data-batch-idx="${bIdx}" style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; padding:8px 10px; border-bottom:1px solid var(--admin-border-color); background:#fffbeb;">
                    <div style="min-width:210px; flex:1; font-size:0.8rem;">
                        <span style="background:${meta.bg}; color:${meta.text}; font-family:monospace; font-weight:800; padding:2px 6px; border-radius:6px;">${esc(meta.short)}:${esc(item.normId)}</span>
                        ${item.extTitle ? `<span style="margin-left:6px; color:#0f172a; font-weight:600;">${esc(item.extTitle)}</span>` : ''}
                    </div>
                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <select class="premium-select idreg-batch-target-sel" style="max-width:300px; padding:4px 8px; font-size:0.78rem;">
                            <option value="">-- Elegir producto/variante WEB --</option>
                            ${allOptionsHtml.replace(`value="${esc(bestRowId)}"`, `value="${esc(bestRowId)}" selected`)}
                        </select>
                        <button type="button" class="btn-primary btn-idreg-batch-link" data-plat="${esc(plat)}" data-ext-id="${esc(item.normId)}" style="width: auto; max-width: none; white-space: nowrap; padding:4px 10px; font-size:0.76rem;">Vincular</button>
                    </div>
                </div>
            `;
        }).join('');

        outEl.style.display = 'block';
        outEl.innerHTML = `
            <div style="border:1px solid var(--admin-border-color); border-radius:10px; overflow:hidden;">
                <div style="padding:8px 12px; background:var(--admin-surface-hover); font-size:0.8rem; font-weight:800; display:flex; gap:12px; flex-wrap:wrap;">
                    <span>Total analizados: ${parsed.length}</span>
                    <span style="color:#15803d;">✅ Ya vinculados: ${alreadyLinked}</span>
                    <span style="color:#b45309;">🟡 Pendientes de vincular: ${unlinked}</span>
                </div>
                <div style="max-height: 320px; overflow-y: auto;">${rowsHtml}</div>
            </div>
        `;
    }

    async function saveIdRegistryToServer() {
        const btn = document.getElementById('btn-idreg-save');
        const origHtml = btn ? btn.innerHTML : '';
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span class="material-symbols-outlined spin" style="font-size:18px;">sync</span> <span>Guardando...</span>';
        }

        try {
            const reg = getRegistry();
            if (reg) {
                (window.sessionProducts || []).forEach(cat => {
                    (cat?.products || []).forEach(p => reg.hydrateProductExternalIds(p));
                });
            }

            try {
                localStorage.setItem('sessionProducts', JSON.stringify(window.sessionProducts));
            } catch (_) {}

            if (typeof window.saveProductsToServer === 'function') {
                await window.saveProductsToServer();
            } else {
                const res = await fetch('/api/save-products', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(window.sessionProducts || [])
                });
                if (!res.ok) throw new Error('Error guardando productos en servidor.');
            }

            // Reconfirmar rebuild del id-map en servidor si el endpoint está activo
            try {
                await fetch('/api/rebuild-id-map', { method: 'POST' });
            } catch (_) {}

            markDirty(false);
            renderTable();
            if (typeof window.showAdminToast === 'function') {
                window.showAdminToast('✅ Base de IDs guardada y sincronizada en catálogo + data/id-map.json');
            }
        } catch (err) {
            console.error('[IdRegistry] Error guardando:', err);
            alert('Error al guardar la Base de IDs: ' + err.message);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = origHtml;
                markDirty(hasUnsavedChanges);
            }
        }
    }

    function bindEventsOnce() {
        const root = document.getElementById('admin-id-registry-view');
        if (!root || root.dataset.idRegBound === 'true') return;
        root.dataset.idRegBound = 'true';

        document.getElementById('btn-idreg-resolve')?.addEventListener('click', runUniversalResolver);
        document.getElementById('idreg-resolver-input')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); runUniversalResolver(); }
        });
        document.getElementById('btn-idreg-resolve-clear')?.addEventListener('click', () => {
            const inp = document.getElementById('idreg-resolver-input');
            if (inp) inp.value = '';
            runUniversalResolver();
        });

        document.getElementById('idreg-table-search')?.addEventListener('input', renderTable);
        document.getElementById('idreg-table-category')?.addEventListener('change', renderTable);
        document.getElementById('idreg-table-filter')?.addEventListener('change', renderTable);

        document.getElementById('btn-idreg-auto-extract')?.addEventListener('click', autoExtractAllFromLinks);
        document.getElementById('btn-idreg-export-csv')?.addEventListener('click', exportIdMapCsv);
        document.getElementById('btn-idreg-save')?.addEventListener('click', saveIdRegistryToServer);

        // Delegación en la tabla
        document.getElementById('idreg-table-tbody')?.addEventListener('click', (e) => {
            const copyBtn = e.target.closest('.btn-idreg-copy-web');
            if (copyBtn) {
                const txt = copyBtn.dataset.copy || '';
                if (navigator.clipboard && txt) navigator.clipboard.writeText(txt).catch(() => {});
                if (typeof window.showAdminToast === 'function') window.showAdminToast(`📋 ID WEB #${txt} copiado`);
                return;
            }
            const addBtn = e.target.closest('.btn-idreg-add');
            if (addBtn) {
                openAddIdModal(addBtn.dataset.webId, addBtn.dataset.gIdx, addBtn.dataset.vIdx, addBtn.dataset.plat);
                return;
            }
            const delBtn = e.target.closest('.btn-idreg-del-chip');
            if (delBtn) {
                deleteChip(delBtn.dataset.webId, delBtn.dataset.gIdx, delBtn.dataset.vIdx, delBtn.dataset.plat, delBtn.dataset.extId);
            }
        });

        // Modal agregar ID
        document.getElementById('btn-idreg-modal-close')?.addEventListener('click', closeAddIdModal);
        document.getElementById('btn-idreg-modal-cancel')?.addEventListener('click', closeAddIdModal);
        document.getElementById('btn-idreg-modal-confirm')?.addEventListener('click', confirmAddIdModal);
        document.getElementById('idreg-modal-platform')?.addEventListener('change', (e) => {
            const wrap = document.getElementById('idreg-modal-custom-plat-wrap');
            if (wrap) wrap.style.display = e.target.value === '__custom__' ? 'block' : 'none';
            updateModalPreview();
        });
        document.getElementById('idreg-modal-custom-plat')?.addEventListener('input', updateModalPreview);
        document.getElementById('idreg-modal-value')?.addEventListener('input', updateModalPreview);
        document.getElementById('idreg-modal-value')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); confirmAddIdModal(); }
        });

        // Cruce masivo
        document.getElementById('idreg-batch-platform')?.addEventListener('change', (e) => {
            const wrap = document.getElementById('idreg-batch-custom-wrap');
            if (wrap) wrap.style.display = e.target.value === '__custom__' ? 'block' : 'none';
        });
        document.getElementById('idreg-batch-file')?.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                const ta = document.getElementById('idreg-batch-input');
                if (ta) ta.value = String(reader.result || '');
                runBatchCrossCheck();
            };
            reader.readAsText(file, 'utf-8');
        });
        document.getElementById('btn-idreg-batch-analyze')?.addEventListener('click', runBatchCrossCheck);
        document.getElementById('idreg-batch-results')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.btn-idreg-batch-link');
            if (!btn) return;
            const rowWrap = btn.closest('.idreg-batch-unlinked');
            const sel = rowWrap?.querySelector('.idreg-batch-target-sel');
            const chosenRowId = sel?.value || '';
            if (!chosenRowId) {
                alert('Elegí primero a qué producto/variante WEB querés vincular este ID.');
                return;
            }
            const [webId, gIdxStr, vIdxStr] = chosenRowId.split('::');
            const gIdx = Number(gIdxStr);
            const vIdx = Number(vIdxStr);
            const plat = btn.dataset.plat;
            const extId = btn.dataset.extId;
            const reg = getRegistry();
            const idx = reg.buildLiveIndex();
            const row = idx.flatRows.find(r => r.webId === webId && r.gIdx === gIdx && r.vIdx === vIdx);
            const nextMap = reg.mergeExternalIdsMaps(row ? row.external_ids : {}, { [plat]: [extId] });
            reg.setVariantExternalIds(webId, gIdx, vIdx, nextMap);
            markDirty(true);
            renderTable();
            runBatchCrossCheck();
            if (typeof window.showAdminToast === 'function') {
                window.showAdminToast(`🔗 ${plat.toUpperCase()}:${extId} vinculado a WEB #${webId}`);
            }
        });
    }

    window.initIdRegistryAdmin = function() {
        bindEventsOnce();
        populateCategoryFilter();
        renderTable();
    };
})(window);
