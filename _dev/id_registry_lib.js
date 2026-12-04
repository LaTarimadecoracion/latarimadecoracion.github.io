// _dev/id_registry_lib.js
// Motor compartido en Node para normalizar IDs multi-plataforma (WEB prioritario -> ML, TN, ML2, otras)
// y construir la Base Cruzada de Equivalencias: data/id-map.json (+ espejo docs/data/id-map.json).

const fs = require('fs');
const path = require('path');

const DEFAULT_PLATFORMS = [
    { key: 'ml', label: 'Mercado Libre', short: 'ML', color: '#eab308' },
    { key: 'tn', label: 'Tiendanube', short: 'TN', color: '#2563eb' },
    { key: 'ml2', label: 'Mercado Libre 2', short: 'ML2', color: '#f59e0b' },
    { key: 'other', label: 'Otra Plataforma', short: 'EXT', color: '#64748b' }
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

function makeVariantKey(webId, acabado, medida, idx = 0) {
    const base = `${String(webId).trim()}::${slugifyKey(acabado)}::${slugifyKey(medida)}`;
    return idx > 0 ? `${base}#${idx}` : base;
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
        // Si pegó URL de Tiendanube, intentar extraer ID numérico o slug final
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

    for (const [rawPlat, rawList] of Object.entries(rawMap)) {
        const plat = normalizePlatformKey(rawPlat);
        const list = Array.isArray(rawList) ? rawList : (rawList ? [rawList] : []);
        const cleanSet = new Set();
        for (const item of list) {
            const norm = normalizeExternalId(plat, item);
            if (norm) cleanSet.add(norm);
        }
        if (cleanSet.size > 0) {
            out[plat] = Array.from(cleanSet);
        }
    }
    return out;
}

function mergeExternalIdsMaps(targetMap, extraMap) {
    const base = normalizeExternalIdsMap(targetMap);
    const extra = normalizeExternalIdsMap(extraMap);
    for (const [plat, ids] of Object.entries(extra)) {
        const set = new Set(base[plat] || []);
        ids.forEach(id => set.add(id));
        if (set.size > 0) base[plat] = Array.from(set);
    }
    return base;
}

/**
 * Hidrata `external_ids` en un producto y sus variantes (auto-extrayendo desde `link` sin pisar los manuales).
 * Muta el objeto producto in-place y lo devuelve.
 */
function hydrateProductExternalIds(product) {
    if (!product || typeof product !== 'object') return product;

    // 1. Nivel producto
    let prodMap = normalizeExternalIdsMap(product.external_ids);
    const prodLinkFallback = product.link || product.mercadolibre_link || product.mlLink || '';
    const extractedProd = extractExternalFromLink(prodLinkFallback);
    if (extractedProd) {
        prodMap = mergeExternalIdsMaps(prodMap, { [extractedProd.platform]: [extractedProd.id] });
    }
    if (Object.keys(prodMap).length > 0) {
        product.external_ids = prodMap;
    } else if (product.external_ids && Object.keys(product.external_ids).length === 0) {
        delete product.external_ids;
    }

    // 2. Nivel variante (acabados_groups -> medidas_variants)
    if (Array.isArray(product.acabados_groups)) {
        product.acabados_groups.forEach(grp => {
            if (!grp || !Array.isArray(grp.medidas_variants)) return;
            grp.medidas_variants.forEach(v => {
                if (!v || typeof v !== 'object') return;
                let vMap = normalizeExternalIdsMap(v.external_ids);
                const extracted = extractExternalFromLink(v.link);
                if (extracted) {
                    vMap = mergeExternalIdsMaps(vMap, { [extracted.platform]: [extracted.id] });
                }
                if (Object.keys(vMap).length > 0) {
                    v.external_ids = vMap;
                } else if (v.external_ids && Object.keys(v.external_ids).length === 0) {
                    delete v.external_ids;
                }
            });
        });
    }

    return product;
}

/**
 * Construye el índice maestro cruzado `data/id-map.json` desde un Map o Array de productos únicos.
 * Prioridad: WEB (maestro) -> ML, TN, ML2 y cualquier otra plataforma.
 */
function buildIdMapFromProducts(uniqueProductsIterable) {
    const byWebId = {};
    const byExternalId = {};
    const byRawId = {};
    const discoveredPlatforms = new Map(DEFAULT_PLATFORMS.map(p => [p.key, { ...p }]));

    let totalProducts = 0;
    let totalVariants = 0;
    let variantsWithMl = 0;
    let variantsWithTn = 0;
    let variantsWithOther = 0;

    const addExternalRef = (platform, extId, refObj) => {
        const plat = normalizePlatformKey(platform);
        const normId = normalizeExternalId(plat, extId);
        if (!normId) return;

        if (!discoveredPlatforms.has(plat)) {
            discoveredPlatforms.set(plat, {
                key: plat,
                label: plat.toUpperCase(),
                short: plat.toUpperCase().slice(0, 4),
                color: '#64748b'
            });
        }

        const compositeKey = `${plat}:${normId}`;
        if (!byExternalId[compositeKey]) byExternalId[compositeKey] = [];
        const alreadyInExt = byExternalId[compositeKey].some(
            r => r.webId === refObj.webId && r.variantKey === refObj.variantKey && r.scope === refObj.scope
        );
        if (!alreadyInExt) {
            byExternalId[compositeKey].push({ ...refObj });
        }

        const rawKey = normId.toUpperCase();
        if (!byRawId[rawKey]) byRawId[rawKey] = [];
        const alreadyInRaw = byRawId[rawKey].some(
            r => r.platform === plat && r.webId === refObj.webId && r.variantKey === refObj.variantKey && r.scope === refObj.scope
        );
        if (!alreadyInRaw) {
            byRawId[rawKey].push({ platform: plat, ...refObj });
        }
    };

    for (const product of uniqueProductsIterable) {
        if (!product || !product.id) continue;
        hydrateProductExternalIds(product);
        totalProducts++;

        const webId = String(product.id).trim();
        const title = String(product.title || '').trim();
        const category = String(product.primaryCatId || (Array.isArray(product.categories) ? product.categories[0] : '') || '').trim();
        const coverImg = Array.isArray(product.image) ? (product.image[0] || '') : (product.image || '');
        const prodExt = normalizeExternalIdsMap(product.external_ids);

        // Registrar IDs externos a nivel producto
        for (const [plat, ids] of Object.entries(prodExt)) {
            ids.forEach(id => {
                addExternalRef(plat, id, {
                    webId,
                    title,
                    category,
                    acabado: '',
                    medida: '',
                    variantKey: '',
                    scope: 'product'
                });
            });
        }

        const variantsOut = [];
        const seenVarKeys = new Map();

        if (Array.isArray(product.acabados_groups) && product.acabados_groups.length > 0) {
            product.acabados_groups.forEach((grp, gIdx) => {
                if (!grp || !Array.isArray(grp.medidas_variants)) return;
                const acabado = String(grp.acabado_name || 'Estándar').trim();
                grp.medidas_variants.forEach((v, vIdx) => {
                    if (!v || typeof v !== 'object') return;
                    totalVariants++;
                    const medida = String(v.medida || 'Estándar').trim();
                    const baseKey = makeVariantKey(webId, acabado, medida, 0);
                    const dupCount = seenVarKeys.get(baseKey) || 0;
                    seenVarKeys.set(baseKey, dupCount + 1);
                    const variantKey = makeVariantKey(webId, acabado, medida, dupCount);

                    const vExt = normalizeExternalIdsMap(v.external_ids);
                    if (vExt.ml && vExt.ml.length > 0) variantsWithMl++;
                    if (vExt.tn && vExt.tn.length > 0) variantsWithTn++;
                    if (Object.keys(vExt).some(k => k !== 'ml' && k !== 'tn' && vExt[k].length > 0)) variantsWithOther++;

                    for (const [plat, ids] of Object.entries(vExt)) {
                        ids.forEach(id => {
                            addExternalRef(plat, id, {
                                webId,
                                title,
                                category,
                                acabado,
                                medida,
                                variantKey,
                                gIdx,
                                vIdx,
                                scope: 'variant'
                            });
                        });
                    }

                    variantsOut.push({
                        variantKey,
                        gIdx,
                        vIdx,
                        acabado,
                        medida,
                        price: Number(v.price) || 0,
                        hidden: v.hidden === true,
                        link: String(v.link || '').trim(),
                        external_ids: vExt
                    });
                });
            });
        }

        byWebId[webId] = {
            webId,
            title,
            category,
            rubro: product.rubro || 'carpinteria',
            image: coverImg,
            visible: product.visible !== false,
            external_ids: prodExt,
            variants: variantsOut
        };
    }

    return {
        version: 1,
        priorityOrder: ['web', 'ml', 'tn', 'ml2', 'other'],
        updatedAt: Date.now(),
        platforms: Array.from(discoveredPlatforms.values()),
        stats: {
            totalProducts,
            totalVariants,
            variantsWithMl,
            variantsWithTn,
            variantsWithOther,
            uniqueExternalKeys: Object.keys(byExternalId).length
        },
        byWebId,
        byExternalId,
        byRawId
    };
}

function collectUniqueProductsFromCategories(categoriesArray) {
    const map = new Map();
    if (!Array.isArray(categoriesArray)) return map;
    categoriesArray.forEach(cat => {
        if (!cat || !Array.isArray(cat.products)) return;
        cat.products.forEach(p => {
            if (!p || !p.id) return;
            const pid = String(p.id).trim();
            if (!map.has(pid)) {
                map.set(pid, p);
            }
        });
    });
    return map;
}

function writeIdMapFiles(rootDir, idMapObj) {
    const dataPath = path.join(rootDir, 'data', 'id-map.json');
    const docsPath = path.join(rootDir, 'docs', 'data', 'id-map.json');
    const json = JSON.stringify(idMapObj, null, 2);

    fs.mkdirSync(path.dirname(dataPath), { recursive: true });
    fs.writeFileSync(dataPath, json, 'utf8');

    if (fs.existsSync(path.join(rootDir, 'docs'))) {
        fs.mkdirSync(path.dirname(docsPath), { recursive: true });
        fs.writeFileSync(docsPath, json, 'utf8');
    }
    return { dataPath, docsPath, bytes: json.length };
}

function rebuildIdMapFromProductFiles(rootDir) {
    const productsRoot = path.join(rootDir, 'data', 'products');
    const uniqueMap = new Map();

    function walk(dir) {
        if (!fs.existsSync(dir)) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(full);
            } else if (entry.isFile() && entry.name.endsWith('.json')) {
                try {
                    const p = JSON.parse(fs.readFileSync(full, 'utf8'));
                    if (p && p.id) uniqueMap.set(String(p.id).trim(), p);
                } catch (_) {}
            }
        }
    }

    walk(productsRoot);
    const idMap = buildIdMapFromProducts(uniqueMap.values());
    writeIdMapFiles(rootDir, idMap);
    return idMap;
}

module.exports = {
    DEFAULT_PLATFORMS,
    slugifyKey,
    makeVariantKey,
    normalizePlatformKey,
    normalizeExternalId,
    extractExternalFromLink,
    normalizeExternalIdsMap,
    mergeExternalIdsMaps,
    hydrateProductExternalIds,
    buildIdMapFromProducts,
    collectUniqueProductsFromCategories,
    writeIdMapFiles,
    rebuildIdMapFromProductFiles
};
