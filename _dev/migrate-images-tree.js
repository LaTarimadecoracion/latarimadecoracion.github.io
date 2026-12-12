// _dev/migrate-images-tree.js
// Migra (COPIA, sin borrar originales) todas las fotos de productos al árbol:
//   img/<rubro>/categorias/<categoria>/<producto>/<archivo>
// Mantiene 100% intactos logos, portadas de categoría, banners y URLs externas.

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.join(__dirname, '..');
const PROD_JS_PATH = path.join(ROOT_DIR, 'js', 'data', 'products-data.js');
const BACKUP_DIR = path.join(ROOT_DIR, '_archivo_local');

function slugify(str, maxLen = 60) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, maxLen)
        .replace(/-+$/g, '') || 'general';
}

const SYSTEM_UI_IMAGES = new Set([
    'img/logo_provisional.png',
    'img/logo-dark.png',
    'img/logo-light.png',
    'img/platinum.png'
]);

function isMigrableProductImg(src) {
    if (!src || typeof src !== 'string') return false;
    const clean = src.trim().replace(/^\/+/, '').split('?')[0];
    if (!clean.startsWith('img/')) return false;
    if (SYSTEM_UI_IMAGES.has(clean.toLowerCase())) return false;
    return true;
}

// 1. Backup de products-data.js
if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
const rawJs = fs.readFileSync(PROD_JS_PATH, 'utf8');
const backupFile = path.join(BACKUP_DIR, `products-data.backup-before-img-tree-${Date.now()}.js`);
fs.writeFileSync(backupFile, rawJs, 'utf8');

const cats = (new Function(rawJs + '; return productsData;'))();

// Mapa catId -> nombre legible
const catNameById = {};
cats.forEach(c => {
    if (c && c.id) catNameById[c.id] = c.name || c.id;
});

function resolveRubro(primaryCat, existingRubro) {
    if (primaryCat === 'cat-21-mu7q9i7y' || primaryCat === 'electricidad-todos') return 'electricidad';
    if (primaryCat === 'cat-23-mu93q76a' || primaryCat === 'herrajes-todos') return 'herrajes';
    if (primaryCat && String(primaryCat).startsWith('pintureria')) return 'pintureria';
    if (existingRubro && ['carpinteria', 'electricidad', 'herrajes', 'pintureria'].includes(String(existingRubro).toLowerCase())) {
        return String(existingRubro).toLowerCase();
    }
    return 'carpinteria';
}

// 2. Determinar carpeta destino única por producto (evitando colisión si 2 productos tienen el mismo título)
const prodMetaById = new Map();
const usedDestDirs = new Set();

cats.forEach(cat => {
    if (!cat || !Array.isArray(cat.products)) return;
    cat.products.forEach(p => {
        if (!p || !p.id) return;
        const pid = String(p.id).trim();
        if (prodMetaById.has(pid)) return;

        let primaryCat = p.primaryCatId;
        if (!primaryCat || String(primaryCat).endsWith('-todos')) {
            const fromArr = Array.isArray(p.categories) ? p.categories.find(c => c && !String(c).endsWith('-todos')) : '';
            primaryCat = fromArr || (!String(cat.id).endsWith('-todos') ? cat.id : '') || primaryCat || 'general';
        }
        const rubro = resolveRubro(primaryCat, p.rubro);
        const catLabel = catNameById[primaryCat] || primaryCat;
        const catSlug = slugify(catLabel, 40);
        let prodSlug = slugify(p.title || pid, 52);

        let destRelDir = `img/${rubro}/categorias/${catSlug}/${prodSlug}`;
        if (usedDestDirs.has(destRelDir)) {
            const suffix = slugify(p.shortId || pid, 12);
            prodSlug = `${prodSlug}-${suffix}`;
            destRelDir = `img/${rubro}/categorias/${catSlug}/${prodSlug}`;
        }
        usedDestDirs.add(destRelDir);
        prodMetaById.set(pid, { pid, rubro, primaryCat, catSlug, prodSlug, destRelDir });
    });
});

// 3. Copiar fotos (y sus _thumb.webp hermanos) y construir mapa de reemplazo por producto
let filesCopied = 0;
let thumbsCopied = 0;
let pathsUpdated = 0;
const missingSources = [];
const prodImgMaps = new Map(); // pid -> Map(oldCleanPath -> newRelPath)

function copyProductImage(pid, oldSrc) {
    if (!isMigrableProductImg(oldSrc)) return oldSrc;
    const cleanOld = oldSrc.trim().replace(/^\/+/, '').split('?')[0];
    const meta = prodMetaById.get(pid);
    if (!meta) return oldSrc;

    if (!prodImgMaps.has(pid)) prodImgMaps.set(pid, new Map());
    const pMap = prodImgMaps.get(pid);
    if (pMap.has(cleanOld)) return pMap.get(cleanOld);

    const srcAbs = path.join(ROOT_DIR, cleanOld);
    if (!fs.existsSync(srcAbs)) {
        missingSources.push({ pid, cleanOld });
        return oldSrc;
    }

    const baseName = path.basename(cleanOld);
    let destRel = `${meta.destRelDir}/${baseName}`;
    let destAbs = path.join(ROOT_DIR, destRel);

    // Si en el mismo producto había 2 archivos con el mismo nombre de distintas carpetas viejas, desambiguar
    const usedNewNames = new Set(pMap.values());
    if (usedNewNames.has(destRel) && cleanOld !== destRel) {
        const ext = path.extname(baseName);
        const stem = path.basename(baseName, ext);
        let idx = 2;
        while (usedNewNames.has(`${meta.destRelDir}/${stem}-${idx}${ext}`)) idx++;
        destRel = `${meta.destRelDir}/${stem}-${idx}${ext}`;
        destAbs = path.join(ROOT_DIR, destRel);
    }

    const destDirAbs = path.dirname(destAbs);
    if (!fs.existsSync(destDirAbs)) fs.mkdirSync(destDirAbs, { recursive: true });

    if (path.resolve(srcAbs) !== path.resolve(destAbs)) {
        fs.copyFileSync(srcAbs, destAbs);
        filesCopied++;
    }

    // Copiar también _thumb.webp si existe junto al original
    const ext = path.extname(cleanOld);
    const thumbOld = cleanOld.slice(0, -ext.length) + '_thumb.webp';
    const thumbSrcAbs = path.join(ROOT_DIR, thumbOld);
    if (fs.existsSync(thumbSrcAbs)) {
        const destExt = path.extname(destRel);
        const thumbDestRel = destRel.slice(0, -destExt.length) + '_thumb.webp';
        const thumbDestAbs = path.join(ROOT_DIR, thumbDestRel);
        if (path.resolve(thumbSrcAbs) !== path.resolve(thumbDestAbs)) {
            fs.copyFileSync(thumbSrcAbs, thumbDestAbs);
            thumbsCopied++;
        }
    }

    pMap.set(cleanOld, destRel);
    if (cleanOld !== destRel) pathsUpdated++;
    return destRel;
}

// 4. Aplicar en TODAS las categorías de productsData
cats.forEach(cat => {
    if (!cat || !Array.isArray(cat.products)) return;
    cat.products.forEach(p => {
        if (!p || !p.id) return;
        const pid = String(p.id).trim();
        const meta = prodMetaById.get(pid);
        if (meta) p.rubro = meta.rubro;

        if (typeof p.image === 'string') {
            p.image = copyProductImage(pid, p.image);
        } else if (Array.isArray(p.image)) {
            p.image = p.image.map(img => copyProductImage(pid, img));
        }

        if (Array.isArray(p.acabados_groups)) {
            p.acabados_groups.forEach(g => {
                if (g.cover_image) g.cover_image = copyProductImage(pid, g.cover_image);
                if (Array.isArray(g.images_list)) {
                    g.images_list = g.images_list.map(img => copyProductImage(pid, img));
                }
                if (Array.isArray(g.medidas_variants)) {
                    g.medidas_variants.forEach(v => {
                        if (v.image) v.image = copyProductImage(pid, v.image);
                    });
                }
            });
        }
    });
});

// 5. Guardar products-data.js actualizado
fs.writeFileSync(PROD_JS_PATH, 'const productsData = ' + JSON.stringify(cats, null, 4) + ';\n', 'utf8');

// 6. Auditoría post-migración: 100% de las rutas deben existir en disco
let checkedRefs = 0;
const brokenAfter = [];
cats.forEach(cat => {
    if (!cat || !Array.isArray(cat.products)) return;
    cat.products.forEach(p => {
        if (!p || !p.id) return;
        const check = (src) => {
            if (!src || typeof src !== 'string') return;
            const c = src.trim().replace(/^\/+/, '').split('?')[0];
            if (!c.startsWith('img/')) return;
            checkedRefs++;
            if (!fs.existsSync(path.join(ROOT_DIR, c))) {
                brokenAfter.push({ id: p.id, title: p.title, path: c });
            }
        };
        if (typeof p.image === 'string') check(p.image);
        else if (Array.isArray(p.image)) p.image.forEach(check);
        (p.acabados_groups || []).forEach(g => {
            check(g.cover_image);
            (g.images_list || []).forEach(check);
            (g.medidas_variants || []).forEach(v => check(v.image));
        });
    });
});

console.log(JSON.stringify({
    backupFile: path.relative(ROOT_DIR, backupFile),
    uniqueProductsMigrated: prodMetaById.size,
    filesCopied,
    thumbsCopied,
    pathsUpdated,
    missingSourcesCount: missingSources.length,
    checkedRefsAfter: checkedRefs,
    brokenAfterCount: brokenAfter.length,
    sampleDestDirs: [...prodMetaById.values()].slice(0, 8).map(m => m.destRelDir)
}, null, 2));
