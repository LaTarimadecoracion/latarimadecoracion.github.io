const fs = require('fs');
const path = require('path');

// 1. Leer archivo products-data.js (desde js/data/ con fallback a js/)
const productsPath = fs.existsSync(path.join(__dirname, '..', 'js', 'data', 'products-data.js'))
    ? path.join(__dirname, '..', 'js', 'data', 'products-data.js')
    : path.join(__dirname, '..', 'js', 'products-data.js');
const productsContent = fs.readFileSync(productsPath, 'utf8');

let productsArray = [];
try {
    const fn = new Function(productsContent + '\nreturn productsData;');
    productsArray = fn();
} catch(e) {
    console.error('Error parseando productsData:', e);
    process.exit(1);
}

const ROOT_DIR = path.join(__dirname, '..');
const DOCS_DIR = path.join(ROOT_DIR, 'docs');
const BASE_URL = 'https://latarimadecoracion.github.io';
const TODAY = new Date().toISOString().split('T')[0];

function toBase36(num) {
    if (typeof num !== 'number' || num <= 0 || isNaN(num)) return '0';
    return num.toString(36).toUpperCase();
}

function escapeHtml(text) {
    if (!text) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function safeWriteFileSync(filePath, content) {
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            fs.writeFileSync(filePath, content, 'utf8');
            return;
        } catch (err) {
            if (attempt === 2) {
                console.warn(`[SEO Warning] File busy, skipping transient lock: ${filePath}`);
            } else {
                const start = Date.now();
                while (Date.now() - start < 50) {} // 50ms pause
            }
        }
    }
}

function generateSeoHtml(product, shortCode, categoryName = '', canonicalCode = null) {
    let imageUrl = '';
    if (Array.isArray(product.image) && product.image.length > 0) {
        imageUrl = product.image[0];
    } else if (typeof product.image === 'string') {
        imageUrl = product.image;
    } else if (product.acabados_groups && product.acabados_groups.length > 0) {
        imageUrl = product.acabados_groups[0].cover_image || '';
    }
    
    // Si la imagen es relativa, asegurar URL absoluta
    if (imageUrl && !imageUrl.startsWith('http')) {
        const cleanPath = imageUrl.replace(/^[\/\\]/, '').split('/').map(encodeURIComponent).join('/');
        imageUrl = `${BASE_URL}/${cleanPath}`;
    }
    if (!imageUrl) {
        imageUrl = `${BASE_URL}/img/logo_provisional.png`;
    }
    
    // Mejor precio
    let bestPrice = 0;
    const firstGroup = (product.acabados_groups || []).find(g => !g.hidden);
    if (firstGroup && firstGroup.medidas_variants && firstGroup.medidas_variants.length > 0) {
        const firstVariant = firstGroup.medidas_variants.find(v => !v.hidden && v.showPrice !== false && Number(v.price) > 0);
        if (firstVariant) bestPrice = Number(firstVariant.price);
    }
    if (!bestPrice && product.showPrice !== false && Number(product.price) > 0) bestPrice = Number(product.price);

    const rawDesc = (product.description || 'Muebles infantiles y de diseño a medida en madera de pino y eucalipto. Directo de fábrica en Hurlingham, Buenos Aires.').replace(/<[^>]*>?/gm, '');
    const metaDesc = rawDesc.substring(0, 160).trim();
    const safeTitle = escapeHtml(product.title || 'Producto La Tarima');
    const safeDesc = escapeHtml(rawDesc);
    const safeCategory = escapeHtml(categoryName);
    
    const pageUrl = `${BASE_URL}/p/${shortCode}.html`;
    const isPrimaryCanonical = !canonicalCode || String(canonicalCode) === String(shortCode);
    const canonicalUrl = isPrimaryCanonical ? pageUrl : `${BASE_URL}/p/${canonicalCode}.html`;
    const robotsDirective = (isPrimaryCanonical && product.visible !== false) ? 'index, follow' : 'noindex, follow';
    const redirectTarget = `${BASE_URL}/?s=${shortCode}`;

    // Schema.org JSON-LD para indexación directa por Googlebot
    const schemaData = {
        "@context": "https://schema.org/",
        "@type": "Product",
        "name": product.title || "Producto La Tarima",
        "image": [imageUrl],
        "description": metaDesc,
        "brand": {
            "@type": "Brand",
            "name": "La Tarima Decoración"
        },
        "category": categoryName || "Muebles y Decoración",
        "offers": {
            "@type": "Offer",
            "url": canonicalUrl,
            "priceCurrency": "ARS",
            "price": bestPrice || 0,
            "availability": "https://schema.org/InStock",
            "itemCondition": "https://schema.org/NewCondition"
        }
    };

    return `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${safeTitle} | La Tarima Decoración</title>
    
    <meta name="robots" content="${robotsDirective}">
    <meta name="description" content="${escapeHtml(metaDesc)}">
    <link rel="canonical" href="${canonicalUrl}">

    <!-- Open Graph / Redes Sociales (WhatsApp, Facebook, Twitter, Instagram) -->
    <meta property="og:type" content="product">
    <meta property="og:site_name" content="LA TARIMA DECORACIÓN">
    <meta property="og:title" content="${safeTitle} - LA TARIMA">
    <meta property="og:description" content="${escapeHtml(metaDesc)}">
    <meta property="og:image" content="${imageUrl}">
    <meta property="og:image:secure_url" content="${imageUrl}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:url" content="${pageUrl}">
    
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${safeTitle} - LA TARIMA">
    <meta name="twitter:description" content="${escapeHtml(metaDesc)}">
    <meta name="twitter:image" content="${imageUrl}">

    <!-- Structured Data JSON-LD para Google Search & Shopping -->
    <script type="application/ld+json">
${JSON.stringify(schemaData, null, 2)}
    </script>
    
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 2rem; background: #FAF9F6; color: #1C1917; }
        .product-card { max-width: 600px; margin: 0 auto; background: white; border-radius: 16px; padding: 2rem; box-shadow: 0 4px 20px rgba(0,0,0,0.06); text-align: center; }
        img { max-width: 100%; height: auto; border-radius: 12px; margin-bottom: 1.5rem; }
        h1 { font-size: 1.6rem; margin-bottom: 0.5rem; }
        .category { color: #A0715B; font-weight: 700; text-transform: uppercase; font-size: 0.8rem; margin-bottom: 1rem; }
        .price { font-size: 1.5rem; font-weight: 800; color: #059669; margin: 1rem 0; }
        .desc { font-size: 0.95rem; line-height: 1.6; color: #44403C; text-align: left; margin-bottom: 2rem; }
        .btn-view { display: inline-block; background: #A0715B; color: white; padding: 12px 28px; border-radius: 50px; text-decoration: none; font-weight: 700; font-size: 1rem; transition: background 0.2s; }
        .btn-view:hover { background: #8C5E49; }
    </style>

    <script>
        (function() {
            var q = window.location.search;
            var target = "${redirectTarget}";
            // Redirigir a la app SPA preservando parámetros
            window.location.replace(q ? target + "&" + q.substring(1) : target);
        })();
    </script>
</head>
<body>
    <noscript>
        <div class="product-card">
            <span class="category">${safeCategory}</span>
            <h1>${safeTitle}</h1>
            <img src="${imageUrl}" alt="${safeTitle}">
            ${bestPrice ? `<div class="price">$${bestPrice.toLocaleString('es-AR')}</div>` : ''}
            <div class="desc">${safeDesc}</div>
            <a href="${redirectTarget}" class="btn-view">Ver en La Tarima</a>
        </div>
    </noscript>
    <p style="text-align: center; margin-top: 2rem; color: #78716C;">
        Cargando <a href="${redirectTarget}" style="color: #A0715B; font-weight: 700;">${safeTitle}</a> en La Tarima...
    </p>
</body>
</html>`;
}

// Cargar módulo de shortener para códigos Base36
global.window = { productsData: productsArray, location: { origin: BASE_URL, pathname: '/' } };
eval(fs.readFileSync(path.join(__dirname, '..', 'js', 'modules', 'shortener.js'), 'utf8'));
const TarimaShortener = global.window.TarimaShortener;

function run() {
    const rootPDir = path.join(ROOT_DIR, 'p');
    const docsPDir = path.join(DOCS_DIR, 'p');
    
    [rootPDir, docsPDir].forEach(dir => {
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    });

    // Sitemap limpio: solo URLs reales sin 404 y 1 URL canónica por producto visible (sin duplicados de variantes)
    const sitemapUrls = [
        { loc: `${BASE_URL}/`, priority: '1.0', changefreq: 'daily' },
        { loc: `${BASE_URL}/apps/calcular.html`, priority: '0.7', changefreq: 'monthly' }
    ];

    let count = 0;
    const addedShortCodes = new Set();
    const sitemapCanonicalSet = new Set();

    productsArray.forEach((category, cIdx) => {
        if (!category.products || !Array.isArray(category.products)) return;
        const isDraftCat = String(category.id || '').toLowerCase() === 'borrador';
        
        const catCode = toBase36(cIdx + 1);
        const catName = category.name || '';
        
        category.products.forEach((product, pIdx) => {
            if (!product || !product.id) return;
            
            const prodCode = toBase36(pIdx + 1);
            const shortCodeWithDot = `${catCode}.${prodCode}`;
            const shortCodeClean = product.id || `${catCode}${prodCode}`;
            
            // Generar HTML canónico para el ID principal del producto
            const htmlClean = generateSeoHtml(product, shortCodeClean, catName, shortCodeClean);
            safeWriteFileSync(path.join(rootPDir, `${shortCodeClean}.html`), htmlClean, 'utf8');
            if (fs.existsSync(DOCS_DIR)) {
                safeWriteFileSync(path.join(docsPDir, `${shortCodeClean}.html`), htmlClean, 'utf8');
            }
            addedShortCodes.add(shortCodeClean);
            count++;

            if (!isDraftCat && product.visible !== false && !sitemapCanonicalSet.has(shortCodeClean)) {
                sitemapCanonicalSet.add(shortCodeClean);
                sitemapUrls.push({
                    loc: `${BASE_URL}/p/${shortCodeClean}.html`,
                    priority: '0.8',
                    changefreq: 'weekly'
                });
            }

            // Si el ID del producto difiere del formato con punto (ej: 5.2 vs 52), generar alias apuntando canonical al ID principal
            if (shortCodeWithDot !== shortCodeClean) {
                const htmlWithDot = generateSeoHtml(product, shortCodeWithDot, catName, shortCodeClean);
                safeWriteFileSync(path.join(rootPDir, `${shortCodeWithDot}.html`), htmlWithDot, 'utf8');
                if (fs.existsSync(DOCS_DIR)) {
                    safeWriteFileSync(path.join(docsPDir, `${shortCodeWithDot}.html`), htmlWithDot, 'utf8');
                }
                addedShortCodes.add(shortCodeWithDot);
                count++;
            }
        });
    });

    // Páginas para códigos cortos de carrito y variantes (ej: B3D11, 121, etc.) — con canonical al producto principal
    if (TarimaShortener && typeof TarimaShortener.encodeShortCode === 'function') {
        productsArray.forEach(cat => {
            (cat.products || []).forEach(prod => {
                if (!prod || !prod.id) return;
                const catName = cat.name || '';
                const variantCodes = new Set();
                const baseC = TarimaShortener.encodeShortCode(prod.id, '', '', '', false);
                variantCodes.add(baseC);
                const grupos = (prod.acabados_groups || []).filter(g => !g.hidden);
                grupos.forEach(g => {
                    const medidas = g.medidas_variants || prod.medidas_variants || [];
                    if (medidas.length > 0) {
                        medidas.forEach(m => {
                            variantCodes.add(TarimaShortener.encodeShortCode(prod.id, g.acabado_name, m.medida, '', false));
                        });
                    } else {
                        variantCodes.add(TarimaShortener.encodeShortCode(prod.id, g.acabado_name, '', '', false));
                    }
                });

                // Generar también variante canónica con puntos (ej: B.1.1.1)
                const dotBaseC = TarimaShortener.encodeShortCode(prod.id, '', '', '', true);
                variantCodes.add(dotBaseC);
                grupos.forEach(g => {
                    const medidas = g.medidas_variants || prod.medidas_variants || [];
                    if (medidas.length > 0) {
                        medidas.forEach(m => {
                            variantCodes.add(TarimaShortener.encodeShortCode(prod.id, g.acabado_name, m.medida, '', true));
                        });
                    } else {
                        variantCodes.add(TarimaShortener.encodeShortCode(prod.id, g.acabado_name, '', '', true));
                    }
                });

                variantCodes.forEach(vCode => {
                    if (vCode && !addedShortCodes.has(vCode)) {
                        addedShortCodes.add(vCode);
                        const htmlVar = generateSeoHtml(prod, vCode, catName, prod.id);
                        safeWriteFileSync(path.join(rootPDir, `${vCode}.html`), htmlVar, 'utf8');
                        if (fs.existsSync(DOCS_DIR)) {
                            safeWriteFileSync(path.join(docsPDir, `${vCode}.html`), htmlVar, 'utf8');
                        }
                        count++;
                    }
                });
            });
        });
    }

    // Páginas SEO para aliases históricos (para que links viejos de WhatsApp/Facebook nunca se rompan)
    const LEGACY_ALIASES = {
        'F6': '4H', '6B': '4H', '61': '4E', '66': '4C', '68': '42',
        '82': '79', '93': '4D', '94': '4G', '6A': '4B', 'B2': '41',
        'B3': '4G', 'C4': 'B6', 'C5': 'B5', 'C6': 'B4', 'D1': '46',
        'D5': '4B', 'E6': '4F', 'F1': 'D6', 'F5': '79', '45': '43'
    };

    // Índice de productos planos por ID
    const flatProdsMap = new Map();
    productsArray.forEach(cat => {
        (cat.products || []).forEach(p => {
            if (p && p.id && !flatProdsMap.has(p.id)) flatProdsMap.set(p.id, { product: p, catName: cat.name || '' });
        });
    });

    Object.keys(LEGACY_ALIASES).forEach(legacyCode => {
        const targetId = LEGACY_ALIASES[legacyCode];
        const found = flatProdsMap.get(targetId);
        if (found) {
            addedShortCodes.add(legacyCode);
            const htmlLegacy = generateSeoHtml(found.product, legacyCode, found.catName, found.product.id);
            safeWriteFileSync(path.join(rootPDir, `${legacyCode}.html`), htmlLegacy, 'utf8');
            if (fs.existsSync(DOCS_DIR)) {
                safeWriteFileSync(path.join(docsPDir, `${legacyCode}.html`), htmlLegacy, 'utf8');
            }
            count++;
        }
    });

    // 1b. Limpiar archivos HTML huérfanos en /p y /docs/p de productos eliminados (evita fantasmas SEO)
    const validFileNames = new Set(Array.from(addedShortCodes).map(c => `${c}.html`));
    let removedOrphans = 0;
    [rootPDir, docsPDir].forEach(dir => {
        if (!fs.existsSync(dir)) return;
        try {
            const existingFiles = fs.readdirSync(dir);
            existingFiles.forEach(file => {
                if (file.endsWith('.html') && !validFileNames.has(file)) {
                    try {
                        fs.unlinkSync(path.join(dir, file));
                        removedOrphans++;
                    } catch (_) {}
                }
            });
        } catch (_) {}
    });
    if (removedOrphans > 0) {
        console.log(`🧹 Se eliminaron ${removedOrphans} páginas SEO huérfanas de productos borrados.`);
    }

    // 2. Generar sitemap.xml enriquecido
    const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls.map(u => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>
`;

    safeWriteFileSync(path.join(ROOT_DIR, 'sitemap.xml'), sitemapXml, 'utf8');
    if (fs.existsSync(DOCS_DIR)) {
        safeWriteFileSync(path.join(DOCS_DIR, 'sitemap.xml'), sitemapXml, 'utf8');
    }

    console.log(`✅ ¡Proceso completado con éxito!`);
    console.log(`📄 Se generaron ${count} páginas HTML con contenido e indexación en /p y /docs/p.`);
    console.log(`🗺️ Se actualizó sitemap.xml con ${sitemapUrls.length} URLs indexables.`);
}

run();
