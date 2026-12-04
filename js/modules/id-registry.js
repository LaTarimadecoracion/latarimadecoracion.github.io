// js/modules/id-registry.js
// --- MOTOR UNIFICADO DE IDENTIFICADORES MULTI-PLATAFORMA (LA TARIMA 2.0) ---
// Prioridad: 1) ID WEB (Maestro) -> 2) Mercado Libre (ML) -> 3) Tiendanube (TN) -> 4) Otras plataformas extensibles.

(function(window) {
    'use strict';

    const DEFAULT_PLATFORMS = [
        { key: 'ml', label: 'Mercado Libre', short: 'ML', color: '#eab308', bg: '#fef9c3', text: '#854d0e' },
        { key: 'tn', label: 'Tiendanube', short: 'TN', color: '#2563eb', bg: '#dbeafe', text: '#1e40af' },
        { key: 'ml2', label: 'Mercado Libre 2', short: 'ML2', color: '#f59e0b', bg: '#ffedd5', text: '#9a3412' },
        { key: 'other', label: 'Otra Plataforma', short: 'EXT', color: '#64748b', bg: '#f1f5f9', text: '#334155' }
    ];

    function slugifyKey(str) {
        return String(str || '')
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'unico';
    }

    function normalizePlatformKey(rawPlatform) {
        const p = String(rawPlatform || '').trim().toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9_-]/g, '');
        if (!p || p === 'mercadolibre' || p === 'meli' || p === 'mla') return 'ml';
        if (p === 'tiendanube' || p === 'nuvemshop' || p === 'tnube') return 'tn';
        if (p === 'mercadolibre2' || p === 'meli2' || p === 'ml_2') return 'ml2';
        return p;
    }

    function getPlatformMeta(platformKey) {
        const key = normalizePlatformKey(platformKey);
        const found = DEFAULT_PLATFORMS.find(p => p.key === key);
        if (found) return found;
        return {
            key,
            label: key.toUpperCase(),
            short: key.toUpperCase().slice(0, 4),
            color: '#7c3aed',
            bg: '#f3e8ff',
            text: '#6b21a8'
        };
    }

    function normalizeExternalId(platform, rawValue) {
        const plat = normalizePlatformKey(platform);
        const val = String(rawValue || '').trim();
        if (!val) return '';

        if (plat === 'ml' || plat === 'ml2') {
            const upMatch = val.match(/\b(ML[A-Z]U\d{5,})\b/i);
            if (upMatch) return upMatch[1].toUpperCase();
            const mlaMatch = val.match(/\b(ML[A-Z])[-_]?(\d{5,})\b/i);
            if (mlaMatch) return `${mlaMatch[1].toUpperCase()}${mlaMatch[2]}`;
            const plainDigits = val.match(/^(\d{7,14})$/);
            if (plainDigits) return `MLA${plainDigits[1]}`;
            return val.toUpperCase().replace(/\s+/g, '');
        }

        if (plat === 'tn') {
            if (/^https?:\/\//i.test(val)) {
                const numMatch = val.match(/\/products\/(\d+)/i) || val.match(/[?&]product_id=(\d+)/i);
                if (numMatch) return numMatch[1];
                try {
                    const u = new URL(val);
                    const segs = u.pathname.split('/').filter(Boolean);
                    if (segs.length > 0) return segs[segs.length - 1].toLowerCase();
                } catch (_) {}
            }
            return val.replace(/^TN[-:_]/i, '').trim();
        }

        return val;
    }

    function extractExternalFromLink(rawLink) {
        const link = String(rawLink || '').trim();
        if (!link) return null;

        if (/mercadolibre\.com|mercadolivre\.com|mlstatic\.com/i.test(link) || /\bML[A-Z]U?-?\d{5,}\b/i.test(link)) {
            const id = normalizeExternalId('ml', link);
            if (id) return { platform: 'ml', id };
        }
        if (/tiendanube\.com|mitiendanube\.com|nuvemshop/i.test(link)) {
            const id = normalizeExternalId('tn', link);
            if (id) return { platform: 'tn', id };
        }
        return null;
    }

    function normalizeExternalIdsMap(rawMap) {
        const out = {};
        if (!rawMap || typeof rawMap !== 'object') return out;

        Object.entries(rawMap).forEach(([rawPlat, rawList]) => {
            const plat = normalizePlatformKey(rawPlat);
            const list = Array.isArray(rawList) ? rawList : (rawList ? [rawList] : []);
            const set = new Set();
            list.forEach(item => {
                const norm = normalizeExternalId(plat, item);
                if (norm) set.add(norm);
            });
            if (set.size > 0) out[plat] = Array.from(set);
        });
        return out;
    }

    function mergeExternalIdsMaps(targetMap, extraMap) {
        const base = normalizeExternalIdsMap(targetMap);
        const extra = normalizeExternalIdsMap(extraMap);
        Object.entries(extra).forEach(([plat, ids]) => {
            const set = new Set(base[plat] || []);
            ids.forEach(id => set.add(id));
            if (set.size > 0) base[plat] = Array.from(set);
        });
        return base;
    }

    /**
     * Detecta qué tipo de ID pegó el usuario ("web", "ml", "tn", "ml2", "other" o prefijo "plat:id").
     */
    function classifyInput(rawInput) {
        const raw = String(rawInput || '').trim();
        if (!raw) return { kind: 'empty', platform: null, normalized: '' };

        // Prefijo explícito tipo "ml:MLA123", "tn:4567", "web:57", "ml2:MLA999"
        const prefMatch = raw.match(/^([a-z0-9_-]{2,12})\s*:\s*(.+)$/i);
        if (prefMatch && !/^https?$/i.test(prefMatch[1])) {
            const pRaw = prefMatch[1].toLowerCase();
            const rest = prefMatch[2].trim();
            if (pRaw === 'web' || pRaw === 'propio' || pRaw === 'id') {
                return { kind: 'web', platform: 'web', normalized: rest.replace(/^#/, '') };
            }
            const plat = normalizePlatformKey(pRaw);
            return { kind: 'external', platform: plat, normalized: normalizeExternalId(plat, rest) };
        }

        // URL o código de Mercado Libre
        const fromLink = extractExternalFromLink(raw);
        if (fromLink) {
            return { kind: 'external', platform: fromLink.platform, normalized: fromLink.id };
        }

        // Prefijo #57 -> ID Web explícito
        if (/^#[a-z0-9_-]+$/i.test(raw)) {
            return { kind: 'web', platform: 'web', normalized: raw.slice(1) };
        }

        return { kind: 'any', platform: null, normalized: raw };
    }

    function getUniqueProductsFromSession(categoriesOverride) {
        const source = Array.isArray(categoriesOverride)
            ? categoriesOverride
            : (Array.isArray(window.sessionProducts) ? window.sessionProducts : []);
        const map = new Map();
        source.forEach(cat => {
            if (!cat || !Array.isArray(cat.products)) return;
            cat.products.forEach(p => {
                if (!p || !p.id) return;
                const pid = String(p.id).trim();
                if (!map.has(pid)) map.set(pid, p);
            });
        });
        return map;
    }

    function hydrateProductExternalIds(product) {
        if (!product || typeof product !== 'object') return product;

        let prodMap = normalizeExternalIdsMap(product.external_ids);
        const prodLinkFallback = product.link || product.mercadolibre_link || product.mlLink || '';
        const extProd = extractExternalFromLink(prodLinkFallback);
        if (extProd) prodMap = mergeExternalIdsMaps(prodMap, { [extProd.platform]: [extProd.id] });
        if (Object.keys(prodMap).length > 0) product.external_ids = prodMap;

        if (Array.isArray(product.acabados_groups)) {
            product.acabados_groups.forEach(grp => {
                if (!grp || !Array.isArray(grp.medidas_variants)) return;
                grp.medidas_variants.forEach(v => {
                    if (!v || typeof v !== 'object') return;
                    let vMap = normalizeExternalIdsMap(v.external_ids);
                    const extV = extractExternalFromLink(v.link);
                    if (extV) vMap = mergeExternalIdsMaps(vMap, { [extV.platform]: [extV.id] });
                    if (Object.keys(vMap).length > 0) v.external_ids = vMap;
                });
            });
        }
        return product;
    }

    /**
     * Construye el índice en memoria (idéntico al de data/id-map.json) a partir de sessionProducts vivo.
     */
    function buildLiveIndex(categoriesOverride) {
        const uniqueMap = getUniqueProductsFromSession(categoriesOverride);
        const byWebId = {};
        const byExternalId = {};
        const byRawId = {};
        const flatRows = [];

        let variantsWithMl = 0;
        let variantsWithTn = 0;
        let variantsWithOther = 0;

        const addRef = (platform, extId, ref) => {
            const plat = normalizePlatformKey(platform);
            const normId = normalizeExternalId(plat, extId);
            if (!normId) return;

            const compKey = `${plat}:${normId}`;
            if (!byExternalId[compKey]) byExternalId[compKey] = [];
            if (!byExternalId[compKey].some(r => r.webId === ref.webId && r.gIdx === ref.gIdx && r.vIdx === ref.vIdx && r.scope === ref.scope)) {
                byExternalId[compKey].push({ platform: plat, id: normId, ...ref });
            }

            const rawKey = normId.toUpperCase();
            if (!byRawId[rawKey]) byRawId[rawKey] = [];
            if (!byRawId[rawKey].some(r => r.platform === plat && r.webId === ref.webId && r.gIdx === ref.gIdx && r.vIdx === ref.vIdx && r.scope === ref.scope)) {
                byRawId[rawKey].push({ platform: plat, id: normId, ...ref });
            }
        };

        uniqueMap.forEach((product, webId) => {
            hydrateProductExternalIds(product);
            const title = String(product.title || '').trim();
            const category = String(product.primaryCatId || (Array.isArray(product.categories) ? product.categories[0] : '') || '').trim();
            const image = Array.isArray(product.image) ? (product.image[0] || '') : (product.image || '');
            const prodExt = normalizeExternalIdsMap(product.external_ids);

            Object.entries(prodExt).forEach(([plat, ids]) => {
                ids.forEach(id => addRef(plat, id, {
                    webId, title, category, image, acabado: '', medida: '', gIdx: -1, vIdx: -1, scope: 'product', product
                }));
            });

            const variants = [];
            if (Array.isArray(product.acabados_groups) && product.acabados_groups.length > 0) {
                product.acabados_groups.forEach((grp, gIdx) => {
                    if (!grp || !Array.isArray(grp.medidas_variants)) return;
                    const acabado = String(grp.acabado_name || 'Estándar').trim();
                    grp.medidas_variants.forEach((v, vIdx) => {
                        if (!v || typeof v !== 'object') return;
                        const medida = String(v.medida || 'Estándar').trim();
                        const vExt = normalizeExternalIdsMap(v.external_ids);

                        if (vExt.ml && vExt.ml.length > 0) variantsWithMl++;
                        if (vExt.tn && vExt.tn.length > 0) variantsWithTn++;
                        if (Object.keys(vExt).some(k => k !== 'ml' && k !== 'tn' && vExt[k].length > 0)) variantsWithOther++;

                        Object.entries(vExt).forEach(([plat, ids]) => {
                            ids.forEach(id => addRef(plat, id, {
                                webId, title, category, image: grp.cover_image || image, acabado, medida, gIdx, vIdx, scope: 'variant', product, variant: v
                            }));
                        });

                        const rowObj = {
                            rowId: `${webId}::${gIdx}::${vIdx}`,
                            webId,
                            title,
                            category,
                            image: grp.cover_image || image,
                            acabado,
                            medida,
                            price: Number(v.price) || 0,
                            hidden: v.hidden === true,
                            link: String(v.link || '').trim(),
                            gIdx,
                            vIdx,
                            external_ids: vExt,
                            productExternalIds: prodExt,
                            product,
                            variant: v
                        };
                        variants.push(rowObj);
                        flatRows.push(rowObj);
                    });
                });
            } else {
                const rowObj = {
                    rowId: `${webId}::-1::-1`,
                    webId,
                    title,
                    category,
                    image,
                    acabado: 'Único',
                    medida: 'Estándar',
                    price: Number(product.price) || 0,
                    hidden: product.visible === false,
                    link: String(product.link || '').trim(),
                    gIdx: -1,
                    vIdx: -1,
                    external_ids: prodExt,
                    productExternalIds: prodExt,
                    product,
                    variant: null
                };
                flatRows.push(rowObj);
            }

            byWebId[webId] = {
                webId,
                title,
                category,
                image,
                visible: product.visible !== false,
                external_ids: prodExt,
                variants,
                product
            };
        });

        return {
            byWebId,
            byExternalId,
            byRawId,
            flatRows,
            stats: {
                totalProducts: uniqueMap.size,
                totalVariants: flatRows.length,
                variantsWithMl,
                variantsWithTn,
                variantsWithOther,
                uniqueExternalKeys: Object.keys(byExternalId).length
            }
        };
    }

    /**
     * Resuelve CUALQUIER ID o URL ingresado y devuelve exactamente qué tipo de ID es y a qué producto WEB pertenece.
     */
    function resolveId(rawInput, categoriesOverride) {
        const classified = classifyInput(rawInput);
        if (classified.kind === 'empty') return { found: false, input: rawInput, detectedType: null, matches: [] };

        const idx = buildLiveIndex(categoriesOverride);
        const qNorm = classified.normalized;
        const qUpper = qNorm.toUpperCase();

        // 1. PRIORIDAD MÁXIMA: ID propio de la WEB
        if (classified.kind === 'web' || (classified.kind === 'any' && idx.byWebId[qNorm])) {
            const webEntry = idx.byWebId[qNorm];
            if (webEntry) {
                return {
                    found: true,
                    input: rawInput,
                    detectedType: 'web',
                    detectedLabel: 'ID Propio de la WEB (Maestro)',
                    normalizedId: webEntry.webId,
                    webProduct: webEntry,
                    matches: webEntry.variants.length > 0
                        ? webEntry.variants.map(v => ({
                            platform: 'web',
                            id: webEntry.webId,
                            webId: webEntry.webId,
                            title: webEntry.title,
                            category: webEntry.category,
                            image: v.image,
                            acabado: v.acabado,
                            medida: v.medida,
                            gIdx: v.gIdx,
                            vIdx: v.vIdx,
                            scope: 'variant',
                            external_ids: v.external_ids
                        }))
                        : [{
                            platform: 'web',
                            id: webEntry.webId,
                            webId: webEntry.webId,
                            title: webEntry.title,
                            category: webEntry.category,
                            image: webEntry.image,
                            acabado: '',
                            medida: '',
                            gIdx: -1,
                            vIdx: -1,
                            scope: 'product',
                            external_ids: webEntry.external_ids
                        }]
                };
            }
        }

        // 2. Búsqueda exacta en plataforma específica (ej. ml:MLA123 o tn:999)
        if (classified.platform && classified.platform !== 'web') {
            const compKey = `${classified.platform}:${qNorm}`;
            const hits = idx.byExternalId[compKey] || idx.byRawId[qUpper] || [];
            if (hits.length > 0) {
                const meta = getPlatformMeta(hits[0].platform || classified.platform);
                return {
                    found: true,
                    input: rawInput,
                    detectedType: meta.key,
                    detectedLabel: `${meta.label} (${meta.short})`,
                    normalizedId: qNorm,
                    matches: hits.map(h => ({
                        ...h,
                        webEntry: idx.byWebId[h.webId] || null
                    }))
                };
            }
        }

        // 3. Búsqueda por ID externo puro (en cualquier plataforma registrada)
        const rawHits = idx.byRawId[qUpper] || [];
        if (rawHits.length > 0) {
            const meta = getPlatformMeta(rawHits[0].platform);
            return {
                found: true,
                input: rawInput,
                detectedType: meta.key,
                detectedLabel: `${meta.label} (${meta.short})`,
                normalizedId: qNorm,
                matches: rawHits.map(h => ({
                    ...h,
                    webEntry: idx.byWebId[h.webId] || null
                }))
            };
        }

        // 4. Si era un código ML válido sin vincular aún, informar tipo detectado aunque no esté vinculado
        if (classified.platform && classified.platform !== 'web') {
            const meta = getPlatformMeta(classified.platform);
            return {
                found: false,
                input: rawInput,
                detectedType: meta.key,
                detectedLabel: `${meta.label} (${meta.short}) — Sin vincular`,
                normalizedId: qNorm,
                matches: []
            };
        }

        return {
            found: false,
            input: rawInput,
            detectedType: null,
            detectedLabel: 'No encontrado en la base',
            normalizedId: qNorm,
            matches: []
        };
    }

    /**
     * Mutación limpia: agrega o quita un ID externo en una variante o producto y sincroniza todas las copias en sessionProducts.
     */
    function setVariantExternalIds(webId, gIdx, vIdx, nextExternalIdsMap) {
        const cleanMap = normalizeExternalIdsMap(nextExternalIdsMap);
        const targetId = String(webId).trim();
        let updatedProduct = null;

        (window.sessionProducts || []).forEach(cat => {
            if (!cat || !Array.isArray(cat.products)) return;
            cat.products.forEach(p => {
                if (!p || String(p.id).trim() !== targetId) return;
                if (gIdx >= 0 && vIdx >= 0 && p.acabados_groups?.[gIdx]?.medidas_variants?.[vIdx]) {
                    const v = p.acabados_groups[gIdx].medidas_variants[vIdx];
                    if (Object.keys(cleanMap).length > 0) {
                        v.external_ids = JSON.parse(JSON.stringify(cleanMap));
                    } else {
                        delete v.external_ids;
                    }
                } else {
                    if (Object.keys(cleanMap).length > 0) {
                        p.external_ids = JSON.parse(JSON.stringify(cleanMap));
                    } else {
                        delete p.external_ids;
                    }
                }
                p.last_modified = Date.now();
                updatedProduct = p;
            });
        });

        return updatedProduct;
    }

    /**
     * Sugiere las mejores coincidencias en el catálogo WEB para un título externo (para emparejar CSV/ML sin duplicar).
     */
    function suggestWebMatchesByTitle(externalTitle, limit = 3) {
        const stop = new Set(['de', 'para', 'con', 'sin', 'por', 'los', 'las', 'del', 'una', 'uno', 'madera', 'pino', 'cm']);
        const tokenize = (s) => String(s || '')
            .toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9x]+/g, ' ')
            .trim()
            .split(/\s+/)
            .filter(t => t.length >= 2 && !stop.has(t));

        const qTokens = tokenize(externalTitle);
        if (qTokens.length === 0) return [];
        const qSet = new Set(qTokens);

        const idx = buildLiveIndex();
        const scored = [];
        idx.flatRows.forEach(row => {
            const rowTokens = tokenize(`${row.title} ${row.acabado} ${row.medida}`);
            if (rowTokens.length === 0) return;
            let hits = 0;
            rowTokens.forEach(t => { if (qSet.has(t)) hits++; });
            if (hits === 0) return;
            const score = hits / Math.sqrt(qTokens.length * rowTokens.length);
            scored.push({ score, row });
        });

        scored.sort((a, b) => b.score - a.score);
        return scored.slice(0, limit);
    }

    window.TarimaIdRegistry = {
        DEFAULT_PLATFORMS,
        slugifyKey,
        normalizePlatformKey,
        getPlatformMeta,
        normalizeExternalId,
        extractExternalFromLink,
        normalizeExternalIdsMap,
        mergeExternalIdsMaps,
        classifyInput,
        hydrateProductExternalIds,
        buildLiveIndex,
        resolveId,
        setVariantExternalIds,
        suggestWebMatchesByTitle
    };
})(window);
