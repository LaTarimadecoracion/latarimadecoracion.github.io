// _dev/fix-short-ids.js
// Normaliza shortId en todos los productos de La Tarima 2.0 (0 faltantes, 0 duplicados)

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.join(__dirname, '..');
const PRODUCTS_JS_PATH = path.join(ROOT_DIR, 'js', 'data', 'products-data.js');
const DATA_PRODUCTS_DIR = path.join(ROOT_DIR, 'data', 'products');
const CATALOG_INDEX_PATH = path.join(ROOT_DIR, 'data', 'catalog-index.json');

// 1. Cargar products-data.js
const rawJs = fs.readFileSync(PRODUCTS_JS_PATH, 'utf8');
const cats = (new Function(rawJs + '; return productsData;'))();

// 2. Recolectar productos únicos en orden estable y asignar shortIds 100% únicos
const usedShortIds = new Set();
const assignedByProdId = new Map();
const seenOrder = [];

// Primera pasada: recolectar todos los IDs de producto únicos
cats.forEach(cat => {
    if (!cat || !Array.isArray(cat.products)) return;
    cat.products.forEach(p => {
        if (!p || !p.id) return;
        const pid = String(p.id).trim();
        if (!assignedByProdId.has(pid)) {
            assignedByProdId.set(pid, null);
            seenOrder.push({ pid, existingShort: p.shortId ? String(p.shortId).trim().toUpperCase() : '', title: p.title || '' });
        }
    });
});

let preservedCount = 0;
let fixedDupCount = 0;
let fixedMissingCount = 0;

// Segunda pasada: conservar shortId válido en el primer dueño si no está usado
seenOrder.forEach(entry => {
    if (entry.existingShort && /^[A-Z0-9]{1,4}$/.test(entry.existingShort) && !usedShortIds.has(entry.existingShort)) {
        usedShortIds.add(entry.existingShort);
        assignedByProdId.set(entry.pid, entry.existingShort);
        preservedCount++;
    }
});

// Tercera pasada: asignar nuevos shortId Base-36 sin colisión a los faltantes y duplicados
let seq = 140; // Empieza en "3W", bien ordenado y corto (2-3 chars)
function nextUniqueShortId() {
    let candidate = seq.toString(36).toUpperCase();
    while (usedShortIds.has(candidate)) {
        seq++;
        candidate = seq.toString(36).toUpperCase();
    }
    usedShortIds.add(candidate);
    seq++;
    return candidate;
}

seenOrder.forEach(entry => {
    if (!assignedByProdId.get(entry.pid)) {
        const fresh = nextUniqueShortId();
        assignedByProdId.set(entry.pid, fresh);
        if (entry.existingShort) fixedDupCount++;
        else fixedMissingCount++;
    }
});

// 3. Aplicar en todas las categorías de products-data.js
cats.forEach(cat => {
    if (!cat || !Array.isArray(cat.products)) return;
    cat.products.forEach(p => {
        if (!p || !p.id) return;
        const pid = String(p.id).trim();
        const finalShort = assignedByProdId.get(pid);
        if (finalShort) p.shortId = finalShort;
    });
});

fs.writeFileSync(PRODUCTS_JS_PATH, 'const productsData = ' + JSON.stringify(cats, null, 4) + ';\n', 'utf8');

// 4. Sincronizar todos los archivos individuales data/products/**/*.json
let updatedJsonFiles = 0;
function walkProducts(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            walkProducts(full);
        } else if (entry.name.endsWith('.json')) {
            try {
                const doc = JSON.parse(fs.readFileSync(full, 'utf8'));
                if (doc && doc.id) {
                    const pid = String(doc.id).trim();
                    const finalShort = assignedByProdId.get(pid);
                    if (finalShort && doc.shortId !== finalShort) {
                        doc.shortId = finalShort;
                        fs.writeFileSync(full, JSON.stringify(doc, null, 2), 'utf8');
                        updatedJsonFiles++;
                    }
                }
            } catch (e) {}
        }
    }
}
walkProducts(DATA_PRODUCTS_DIR);

// 5. Sincronizar data/catalog-index.json
let updatedIndexItems = 0;
if (fs.existsSync(CATALOG_INDEX_PATH)) {
    try {
        const idx = JSON.parse(fs.readFileSync(CATALOG_INDEX_PATH, 'utf8'));
        if (Array.isArray(idx)) {
            idx.forEach(item => {
                if (item && item.id) {
                    const finalShort = assignedByProdId.get(String(item.id).trim());
                    if (finalShort && item.shortId !== finalShort) {
                        item.shortId = finalShort;
                        updatedIndexItems++;
                    }
                }
            });
            fs.writeFileSync(CATALOG_INDEX_PATH, JSON.stringify(idx, null, 2), 'utf8');
        }
    } catch (e) {}
}

console.log(JSON.stringify({
    totalUniqueProducts: seenOrder.length,
    preservedCount,
    fixedDupCount,
    fixedMissingCount,
    updatedJsonFiles,
    updatedIndexItems
}, null, 2));
