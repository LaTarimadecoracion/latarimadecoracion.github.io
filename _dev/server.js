const express = require('express');
const fs      = require('fs');
const fse     = require('fs-extra');  // fs-extra para operaciones segúras
const path = require('path');
const ROOT_DIR = require('path').join(__dirname, '..');
const multer  = require('multer');
const sharp   = require('sharp');     // Conversión de imágenes a WebP
const idRegistryLib = require('./id_registry_lib');


const app = express();
const PORT = 7000;



// Ensure offers database file exists
const offersDbPath = path.join(ROOT_DIR, 'js', 'data', 'offers-data.js');
if (!fs.existsSync(offersDbPath)) {
    fs.writeFileSync(offersDbPath, 'const offersData = [];\n', 'utf8');
}

// Ensure payment config database file exists
const paymentConfigDbPath = path.join(ROOT_DIR, 'js', 'data', 'payment-config.js');
if (!fs.existsSync(paymentConfigDbPath)) {
    const defaultPaymentConfig = {
        transfer: { active: true, alias: 'VENUS.PULMON.METRO', cbu: '0720048988000002273736', bank: 'Banco Santander', titular: 'Yonatan Lucas Orellana', cuit: '20-35281538-2', discountPercent: 0 },
        mercadopago: { active: false, mode: 'sandbox', publicKey: '', accessToken: '', maxInstallments: 12 },
        credit: { active: true, surchargePercent: 0 }
    };
    fs.writeFileSync(paymentConfigDbPath, '// js/payment-config.js\nwindow.sessionPaymentConfig = ' + JSON.stringify(defaultPaymentConfig, null, 4) + ';\n', 'utf8');
}

// Ensure shipping config database file exists
const shippingConfigDbPath = path.join(ROOT_DIR, 'js', 'data', 'shipping-config.js');
if (!fs.existsSync(shippingConfigDbPath)) {
    const defaultShippingData = {
        logistica: {
            caba: { active: true, baseCost: 4070 },
            cordon_1: { active: true, baseCost: 5380 },
            cordon_2: { active: true, baseCost: 8280 },
            resto_provincias: { active: true, baseCost: 0, requireWA: true }
        },
        flete: {
            flete_zona_1: { active: true, baseCost: 4500 },
            flete_zona_2: { active: true, baseCost: 7500 },
            flete_zona_3: { active: true, baseCost: 11000 },
            flete_fuera_rango: { active: false, baseCost: 0, requireWA: true }
        },
        otro: {
            otro_amba: { active: true, baseCost: 0 },
            otro_interior: { active: true, baseCost: 0, requireWA: true }
        }
    };
    fs.writeFileSync(shippingConfigDbPath, '// js/shipping-config.js\nwindow.sessionShippingFullData = ' + JSON.stringify(defaultShippingData, null, 4) + ';\n', 'utf8');
}

// Helper para incrementar la versión del Service Worker automáticamente tras modificaciones
function bumpServiceWorkerVersion() {
    try {
        const swPaths = [
            path.join(ROOT_DIR, 'sw.js'),
            path.join(ROOT_DIR, 'docs', 'sw.js')
        ];
        const newVersion = `tarima-cache-v59-${Date.now()}`;
        
        swPaths.forEach(swPath => {
            if (fs.existsSync(swPath)) {
                let content = fs.readFileSync(swPath, 'utf8');
                content = content.replace(/const\s+CACHE_NAME\s*=\s*['"][^'"]+['"];?/, `const CACHE_NAME = '${newVersion}';`);
                fs.writeFileSync(swPath, content, 'utf8');
            }
        });
        console.log(`⚡ Versión de Service Worker actualizada automáticamente a: ${newVersion}`);
    } catch (e) {
        console.error('⚠️ Error actualizando versión de Service Worker:', e);
    }
}

// Ensure orders database file exists
const ordersDbPath = path.join(ROOT_DIR, 'js', 'data', 'orders-data.js');
if (!fs.existsSync(ordersDbPath)) {
    fs.writeFileSync(ordersDbPath, 'const ordersData = [];\n', 'utf8');
}

// Ensure orders config file exists
const ordersConfigDbPath = path.join(ROOT_DIR, 'js', 'data', 'orders-config.js');
const defaultOrdersConfig = {
    milestones: {
        readyDesc: '¡Tu pedido ya está listo! ✅',
        retiraTitle: 'Retiro por Taller',
        retiraDesc: 'Ya podés retirar tu pedido por nuestro domicilio. Coordinaremos el día y horario con vos 🏁',
        envioTitle: 'Despacho de Pedido',
        envioDesc: 'Tu pedido se encuentra en proceso de despacho o en camino. Podés seguir su recorrido en el apartado de abajo ⬇️'
    },
    conditions: [
        { id: '1', title: 'Retiro por Taller:', text: 'Una vez finalizado su pedido, coordinaremos previamente el día y horario para que pueda retirarlo por nuestro taller. Las visitas se realizan únicamente con coordinación previa para asegurar nuestra disponibilidad al recibirlo.' },
        { id: '2', title: 'Envíos a Domicilio:', text: 'Trabajamos con Correo Argentino, Vía Cargo y Cadetería/Envíos Particulares. Si requiere un transporte en especial, puede coordinarlo con nosotros. La información y número de seguimiento aparecerán automáticamente en esta página una vez despachado.' },
        { id: '3', title: 'Pago de Saldos:', text: 'El saldo pendiente deberá abonarse en su totalidad al momento de retirar por el taller o de manera previa al despacho en caso de envío.' },
        { id: '4', title: 'Plazo para Retirar (Abandono):', text: 'Una vez listo el pedido, se dispone de un plazo máximo de 30 días hábiles para ser retirado. Transcurrido dicho período, el pedido será considerado como abandonado sin posibilidad de reembolso.' },
        { id: '5', title: 'Cancelaciones y Modificaciones:', text: 'Una vez confirmado el pedido, tenés un plazo de 48 hs (dependiendo del producto) para solicitar la cancelación de la compra o modificarla, sujeto a evaluación del estado en taller.' },
        { id: '6', title: 'Facturación:', text: 'Emitimos factura sobre el valor del producto (no incluye costo de envío). Si requiere Factura A, deberá informarlo previamente para coordinar los datos correspondientes.' },
        { id: '7', title: 'Contacto y Atención:', text: 'Ante cualquier duda o consulta sobre el estado de su pedido, envianos un mensaje por WhatsApp al taller mencionando tu N° de Orden.' }
    ],
    calendar: {
        workingDays: [1, 2, 3, 4, 5],
        openTime: '09:00',
        closeTime: '18:00',
        cutoffHour: 14,
        holidays: [
            { date: '2026-01-01', name: 'Año Nuevo 🎆', recurring: true },
            { date: '2026-02-16', name: 'Carnaval (Lunes) 🎭', recurring: false },
            { date: '2026-02-17', name: 'Carnaval (Martes) 🎭', recurring: false },
            { date: '2026-03-23', name: 'Feriado Turístico (Puente) 🌴', recurring: false },
            { date: '2026-03-24', name: 'Día de la Memoria 🇦🇷', recurring: true },
            { date: '2026-04-02', name: 'Día del Veterano y Caídos en Malvinas 🇦🇷', recurring: true },
            { date: '2026-04-03', name: 'Viernes Santo ⛪', recurring: false },
            { date: '2026-05-01', name: 'Día del Trabajador 🛠️', recurring: true },
            { date: '2026-05-25', name: 'Día de la Revolución de Mayo 🇦🇷', recurring: true },
            { date: '2026-06-17', name: 'Gral. Martín Miguel de Güemes 🇦🇷', recurring: false },
            { date: '2026-06-20', name: 'Día de la Bandera 🇦🇷', recurring: true },
            { date: '2026-07-09', name: 'Día de la Independencia 🇦🇷', recurring: true },
            { date: '2026-07-10', name: 'Feriado Turístico (Puente) 🌴', recurring: false },
            { date: '2026-08-17', name: 'Paso a la Inmortalidad del Gral. San Martín 🇦🇷', recurring: false },
            { date: '2026-10-12', name: 'Día del Respeto a la Diversidad Cultural 🇦🇷', recurring: false },
            { date: '2026-11-20', name: 'Día de la Soberanía Nacional 🇦🇷', recurring: false },
            { date: '2026-12-07', name: 'Feriado Turístico (Puente) 🌴', recurring: false },
            { date: '2026-12-08', name: 'Día de la Inmaculada Concepción 🇦🇷', recurring: true },
            { date: '2026-12-25', name: 'Navidad 🎅', recurring: true }
        ]
    }
};

function getOrdersConfig() {
    try {
        if (fs.existsSync(ordersConfigDbPath)) {
            const content = fs.readFileSync(ordersConfigDbPath, 'utf8');
            const jsonMatch = content.match(/const\s+ordersConfig\s*=\s*([\s\S]*?);?\s*$/);
            if (jsonMatch && jsonMatch[1]) {
                return JSON.parse(jsonMatch[1]);
            }
        }
    } catch (e) {
        console.error('⚠️ Error leyendo orders-config.js:', e);
    }
    return defaultOrdersConfig;
}

// Escanear carpeta de música en el arranque
const scanMusica = require('./scan-musica');
try {
    scanMusica(ROOT_DIR);
} catch (err) {
    console.error('❌ Error escaneando música al arrancar el servidor:', err);
}

// Configure body parser for JSON (with higher limit to support large product arrays)
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Helper function to serve index.html with dynamic Open Graph tags
const serveIndexWithOG = (req, res) => {
    const indexHtmlPath = path.join(ROOT_DIR, 'index.html');
    
    try {
        if (fs.existsSync(indexHtmlPath)) {
            let html = fs.readFileSync(indexHtmlPath, 'utf8');
            
            // If there's a product query parameter, we want to inject metadata
            const prodParam = req.query.prod || req.query.product || req.query.p;
            if (prodParam) {
                const databasePath = path.join(ROOT_DIR, 'js', 'data', 'products-data.js');
                if (fs.existsSync(databasePath)) {
                    const rawFile = fs.readFileSync(databasePath, 'utf8');
                    const jsonStr = rawFile
                        .replace(/^\s*const\s+productsData\s*=\s*/, '')
                        .replace(/;\s*$/, '')
                        .trim();
                    const productsData = JSON.parse(jsonStr);
                    
                    // Find product by ID/slug
                    let foundProduct = null;
                    for (const category of productsData) {
                        if (category.products) {
                            const p = category.products.find(prod => prod.id === prodParam);
                            if (p) {
                                foundProduct = p;
                                break;
                            }
                        }
                    }
                    
                    if (foundProduct) {
                        const host = req.get('host');
                        const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
                        const baseUrl = `${protocol}://${host}`;
                        
                        let imageUrl = Array.isArray(foundProduct.image) ? foundProduct.image[0] : foundProduct.image;
                        if (!imageUrl && Array.isArray(foundProduct.acabados_groups) && foundProduct.acabados_groups[0]) {
                            imageUrl = foundProduct.acabados_groups[0].cover_image;
                        }
                        if (imageUrl && typeof imageUrl === 'string' && !imageUrl.startsWith('http://') && !imageUrl.startsWith('https://')) {
                            imageUrl = `${baseUrl}/${imageUrl.replace(/^\//, '')}`;
                        } else if (!imageUrl) {
                            imageUrl = `${baseUrl}/img/logo_provisional.png`;
                        }
                        
                        const productUrl = `${baseUrl}/?prod=${prodParam}`;
                        const pageTitle = `${foundProduct.title} | LA TARIMA`;
                        const pageDesc = foundProduct.description || '';
                        
                        const escapeAttr = (str) => {
                            if (!str) return '';
                            return str
                                .replace(/&/g, '&amp;')
                                .replace(/"/g, '&quot;')
                                .replace(/'/g, '&#039;')
                                .replace(/</g, '&lt;')
                                .replace(/>/g, '&gt;');
                        };
                        
                        const replaceMetaTag = (htmlContent, property, newValue) => {
                            const regex = new RegExp(`(<meta\\s+[^>]*property="${property}"[^>]*content=")([^"]*)("[^>]*>)`, 'gi');
                            if (regex.test(htmlContent)) {
                                return htmlContent.replace(regex, `$1${newValue}$3`);
                            }
                            const regexAlt = new RegExp(`(<meta\\s+[^>]*content=")([^"]*)("[^>]*property="${property}"[^>]*>)`, 'gi');
                            if (regexAlt.test(htmlContent)) {
                                return htmlContent.replace(regexAlt, `$1${newValue}$3`);
                            }
                            return htmlContent;
                        };
                        
                        html = html.replace(/<title>.*?<\/title>/i, `<title>${escapeAttr(pageTitle)}</title>`);
                        html = replaceMetaTag(html, 'og:title', escapeAttr(foundProduct.title));
                        html = replaceMetaTag(html, 'og:description', escapeAttr(pageDesc));
                        html = replaceMetaTag(html, 'og:image', escapeAttr(imageUrl));
                        html = replaceMetaTag(html, 'og:url', escapeAttr(productUrl));
                        
                        console.log(`📡 [OG Injector] Servida metadata dinámica para: ${foundProduct.title}`);
                        return res.send(html);
                    }
                }
            }
            
            // If no product query param or product not found, serve regular index.html
            return res.send(html);
        }
    } catch (error) {
        console.error('❌ Error serving index with dynamic OG tags:', error);
    }
    
    // Standard fallback if files not found or read error
    res.sendFile(indexHtmlPath);
};

// Intercept requests to root or index.html to inject Open Graph tags dynamically
app.get(['/', '/index.html'], (req, res, next) => {
    // Only run if there is a query parameter, otherwise let express.static handle it (highly efficient)
    if (req.query.prod || req.query.product || req.query.p) {
        return serveIndexWithOG(req, res);
    }
    next();
});

// Disable caching specifically for development assets so changes reflect immediately
app.use((req, res, next) => {
    if (req.path.startsWith('/js/') || req.path.startsWith('/css/') || req.path === '/sw.js' || req.path === '/' || req.path === '/index.html') {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
    }
    next();
});

// Manejo de rutas limpias SPA (/stock, /mayorista, /catalogo, /musica, /alquileres, /admin)
app.get(['/stock', '/mayorista', '/catalogo', '/musica', '/musica-taller', '/alquileres', '/admin'], (req, res) => {
    res.sendFile(path.join(ROOT_DIR, 'index.html'));
});

// Serve static files from the current directory
app.use('/FLUX', express.static(path.join(ROOT_DIR, '..', 'FLUX')));
app.use(express.static(ROOT_DIR));

const sanitizeFolderName = (name) => {
    if (!name) return '';
    return name.toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") // Saca acentos
        .replace(/[^a-z0-9]+/g, '-')     // Reemplaza espacios y raros por guión único
        .replace(/^-+|-+$/g, '');
};

// Multer storage configuration for image uploads
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const cat = (req.body && req.body.category) || (req.query && req.query.category) || '';
        if (cat === 'logos') {
            const targetDir = path.join(ROOT_DIR, 'img');
            fs.mkdirSync(targetDir, { recursive: true });
            return cb(null, targetDir);
        }

        // Obtenemos los datos sanitizados forzados a minúsculas (árbol img/<rubro>/categorias/<categoria>/<producto>)
        const rubroFolder = (sanitizeFolderName(req.body.rubro) || 'carpinteria').toLowerCase();
        const catFolder = (sanitizeFolderName(req.body.category) || 'general').toLowerCase();
        const prodFolder = sanitizeFolderName(req.body.title).toLowerCase();

        // Construimos la ruta base: img/[rubro]/categorias/[categoria]/[producto] (siempre 100% minúsculas)
        let targetDir = path.join(ROOT_DIR, 'img', rubroFolder, 'categorias', catFolder);
        if (prodFolder) {
            targetDir = path.join(targetDir, prodFolder);
        }

        // Forzar la creación recursiva de las carpetas en el disco en minúsculas
        fs.mkdirSync(targetDir, { recursive: true });

        cb(null, targetDir);
    },
    filename: function (req, file, cb) {
        const cat = (req.body && req.body.category) || (req.query && req.query.category) || '';
        if (cat === 'logos' || file.fieldname === 'logo') {
            return cb(null, 'logo_provisional.png');
        }

        const prodFolder = sanitizeFolderName(req.body.title).toLowerCase();
        const cleanOriginal = file.originalname.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_-]/g, '').replace(/\.[^/.]+$/, "");
        // Garantizar extensión .webp en minúsculas
        const uniqueName = prodFolder 
            ? `${Date.now()}-${cleanOriginal || 'imagen'}.webp`
            : `portada-${cleanOriginal || 'imagen'}.webp`;
        cb(null, uniqueName);
    }
});

const upload = multer({ storage: storage });

// (La ruta activa /api/upload-image con Sharp WebP + _thumb.webp está definida más abajo)

// Function to generate SEO HTML stubs for WhatsApp/Facebook
function generateSeoStubs(productsArray) {
    const pDir = path.join(ROOT_DIR, 'p');
    
    // Create /p folder if it doesn't exist
    if (!fs.existsSync(pDir)) {
        fs.mkdirSync(pDir, { recursive: true });
    }
    
    // Generate an HTML file for each product
    productsArray.forEach(category => {
        if (!category.products) return;
        category.products.forEach(product => {
            if (!product.id) return;
            
            let imageUrl = '';
            if (Array.isArray(product.image) && product.image.length > 0) {
                imageUrl = product.image[0];
            } else if (typeof product.image === 'string') {
                imageUrl = product.image;
            } else if (product.acabados_groups && product.acabados_groups.length > 0) {
                imageUrl = product.acabados_groups[0].cover_image || '';
            }
            
            // Format URL to be absolute
            if (imageUrl && !imageUrl.startsWith('http')) {
                imageUrl = 'https://latarimadecoracion.github.io/' + imageUrl.replace(/^[\/\\]/, '');
            }
            if (!imageUrl) {
                imageUrl = 'https://latarimadecoracion.github.io/img/logo_provisional.png';
            }
            
            let desc = product.description || 'Muebles infantiles y de diseño a medida.';
            desc = desc.replace(/<[^>]*>?/gm, '').substring(0, 150).replace(/"/g, '&quot;');
            const safeTitle = (product.title || '').replace(/"/g, '&quot;');

            const html = `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${safeTitle} | LA TARIMA</title>
    <meta property="og:type" content="website">
    <meta property="og:title" content="${safeTitle} - LA TARIMA">
    <meta property="og:description" content="${desc}">
    <meta property="og:image" content="${imageUrl}">
    <meta property="og:url" content="https://latarimadecoracion.github.io/p/${product.id}.html">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${safeTitle} - LA TARIMA">
    <meta name="twitter:description" content="${desc}">
    <meta name="twitter:image" content="${imageUrl}">
    
    
    <script>
        var q = window.location.search;
        var p = "https://latarimadecoracion.github.io/?prod=${product.id}";
        window.location.replace(q ? p + "&" + q.substring(1) : p);
    </script>
</head>
<body>
    <p>Redirigiendo a <a href="https://latarimadecoracion.github.io/?prod=${product.id}">${safeTitle}</a>...</p>
</body>
</html>`;
            
            fs.writeFileSync(path.join(pDir, `${product.id}.html`), html, 'utf8');
        });
    });
    console.log('✅ SEO Stubs estáticos generados en la carpeta /p');
}

// Helper: eliminar fichas p-{id}.json duplicadas/huérfanas en data/products y docs/data/products
function removeProductJsonFiles(pid, keepRelPath = null) {
    const cleanId = String(pid || '').trim();
    if (!cleanId) return 0;
    const targetName = `p-${cleanId}.json`;
    let removed = 0;

    const scanAndRemove = (baseDir) => {
        if (!fs.existsSync(baseDir)) return;
        const walk = (dir) => {
            let entries = [];
            try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
            for (const entry of entries) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) {
                    walk(full);
                } else if (entry.name === targetName) {
                    const relFromRoot = path.relative(ROOT_DIR, full).replace(/\\/g, '/');
                    const normalizedKeep = keepRelPath ? keepRelPath.replace(/\\/g, '/') : null;
                    if (normalizedKeep && (relFromRoot === normalizedKeep || relFromRoot === 'docs/' + normalizedKeep)) {
                        continue;
                    }
                    try {
                        fs.unlinkSync(full);
                        removed++;
                        console.log(`🧹 Ficha JSON antigua/eliminada removida: ${relFromRoot}`);
                    } catch (_) {}
                }
            }
        };
        walk(baseDir);
    };

    scanAndRemove(path.join(ROOT_DIR, 'data', 'products'));
    scanAndRemove(path.join(ROOT_DIR, 'docs', 'data', 'products'));
    return removed;
}

// Helper: auto-build serializado y con debounce para evitar colisiones en Windows
let _autoBuildTimer = null;
let _autoBuildRunning = false;
let _autoBuildQueued = false;
function scheduleAutoBuild(reason = 'change') {
    if (_autoBuildTimer) clearTimeout(_autoBuildTimer);
    _autoBuildTimer = setTimeout(() => {
        _autoBuildTimer = null;
        if (_autoBuildRunning) {
            _autoBuildQueued = true;
            return;
        }
        _autoBuildRunning = true;
        const { exec } = require('child_process');
        exec('node _dev/build.js', { cwd: ROOT_DIR }, (err) => {
            _autoBuildRunning = false;
            if (err) console.error(`⚠️ [AutoBuild:${reason}] Error ejecutando build automático:`, err);
            else console.log(`⚡ [AutoBuild:${reason}] Carpeta /docs/ sincronizada automáticamente.`);
            if (_autoBuildQueued) {
                _autoBuildQueued = false;
                scheduleAutoBuild('queued');
            }
        });
    }, 800);
}

// Helper global: garantiza que todo producto de La Tarima tenga un shortId único (prioridad ID WEB)
function ensureUniqueShortIdForProduct(product) {
    if (!product || !product.id) return;
    const pid = String(product.id).trim();
    const indexPath = path.join(ROOT_DIR, 'data', 'catalog-index.json');
    const used = new Set();
    let existingForSelf = '';

    if (fs.existsSync(indexPath)) {
        try {
            const list = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
            if (Array.isArray(list)) {
                list.forEach(item => {
                    if (!item || !item.shortId) return;
                    const s = String(item.shortId).trim().toUpperCase();
                    if (String(item.id).trim() === pid) existingForSelf = s;
                    else if (s) used.add(s);
                });
            }
        } catch (_) {}
    }

    const incoming = product.shortId ? String(product.shortId).trim().toUpperCase() : '';
    if (incoming && /^[A-Z0-9]{1,6}$/.test(incoming) && !used.has(incoming)) {
        product.shortId = incoming;
        return;
    }
    if (existingForSelf && /^[A-Z0-9]{1,6}$/.test(existingForSelf) && !used.has(existingForSelf)) {
        product.shortId = existingForSelf;
        return;
    }

    let seq = 140;
    let candidate = seq.toString(36).toUpperCase();
    while (used.has(candidate)) {
        seq++;
        candidate = seq.toString(36).toUpperCase();
    }
    product.shortId = candidate;
}

function ensureUniqueShortIdsInCatalog(productsArray) {
    if (!Array.isArray(productsArray)) return;
    const used = new Set();
    const assigned = new Map();
    productsArray.forEach(cat => {
        if (!cat || !Array.isArray(cat.products)) return;
        cat.products.forEach(p => {
            if (!p || !p.id) return;
            const pid = String(p.id).trim();
            if (assigned.has(pid)) return;
            const s = p.shortId ? String(p.shortId).trim().toUpperCase() : '';
            if (s && /^[A-Z0-9]{1,6}$/.test(s) && !used.has(s)) {
                used.add(s);
                assigned.set(pid, s);
            } else {
                assigned.set(pid, null);
            }
        });
    });
    let seq = 140;
    const nextShort = () => {
        let c = seq.toString(36).toUpperCase();
        while (used.has(c)) { seq++; c = seq.toString(36).toUpperCase(); }
        used.add(c);
        seq++;
        return c;
    };
    productsArray.forEach(cat => {
        if (!cat || !Array.isArray(cat.products)) return;
        cat.products.forEach(p => {
            if (!p || !p.id) return;
            const pid = String(p.id).trim();
            if (!assigned.get(pid)) assigned.set(pid, nextShort());
            p.shortId = assigned.get(pid);
        });
    });
}

// API Endpoint para guardar un producto individual de forma desacoplada
app.post('/api/save-product-single', (req, res) => {
    try {
        const product = req.body;
        if (!product || !product.id) {
            return res.status(400).json({ success: false, message: 'Producto inválido o sin ID.' });
        }

        const pid = String(product.id).trim();
        // Garantizar shortId único por defecto (venga de formulario manual o Importador ML)
        ensureUniqueShortIdForProduct(product);
        // Auto-hidratar IDs externos desde links (ML / TN) sin pisar IDs manuales
        idRegistryLib.hydrateProductExternalIds(product);

        // Determinar rubro y categoría limpia
        let primaryCat = product.primaryCatId;
        if (!primaryCat || primaryCat.endsWith('-todos')) {
            primaryCat = (product.categories && product.categories.find(c => !c.endsWith('-todos'))) || (product.categories && product.categories[0]) || 'carpinteria-todos';
            product.primaryCatId = primaryCat;
        }

        const CAT_SLUGS = {
            'Vinotecas': 'vinotecas', 'Percheros': 'percheros', 'Barandas': 'barandas',
            'Organizadores': 'organizadores', 'Estantes': 'estantes', 'cunas-madera-pino': 'cunas-madera-pino',
            'camas-madera-pino': 'camas-madera-pino', 'muebles': 'escaleras', 'Steps': 'fitness-steps',
            'Juguetes': 'rincon-infantil', 'sillas-sillones': 'sillas-sillones', 'Mesas-madera': 'mesas-madera',
            'jardin-patio': 'jardin-patio', 'Hogar': 'hogar', 'productos-algarrobo': 'productos-algarrobo',
            'bazar-cocina': 'bazar-cocina', 'cajones-madera': 'cajones-madera', 'Podios': 'podios',
            'Borrador': 'borrador', 'cat-21-mu7q9i7y': 'kits-electricos', 'cat-23-mu93q76a': 'tornillos'
        };

        const catSlug = CAT_SLUGS[primaryCat] || String(primaryCat).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9_-]/g, '-').replace(/--+/g, '-').replace(/^-|-$/g, '') || 'general';
        let rubro = 'carpinteria';
        if (primaryCat === 'cat-21-mu7q9i7y' || primaryCat === 'electricidad-todos') rubro = 'electricidad';
        else if (primaryCat === 'cat-23-mu93q76a' || primaryCat === 'herrajes-todos') rubro = 'herrajes';
        else if (primaryCat && primaryCat.startsWith('pintureria')) rubro = 'pintureria';
        product.rubro = rubro;

        const dataProductsDir = path.join(ROOT_DIR, 'data', 'products', rubro, catSlug);
        const docsProductsDir = path.join(ROOT_DIR, 'docs', 'data', 'products', rubro, catSlug);
        [dataProductsDir, docsProductsDir].forEach(d => {
            if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
        });

        // 1. Guardar ficha individual y purgar posibles copias viejas si cambió de categoría/rubro
        const relFilePath = `data/products/${rubro}/${catSlug}/p-${pid}.json`;
        removeProductJsonFiles(pid, relFilePath);
        const singleJson = JSON.stringify(product, null, 2);
        fs.writeFileSync(path.join(dataProductsDir, `p-${pid}.json`), singleJson, 'utf8');
        fs.writeFileSync(path.join(docsProductsDir, `p-${pid}.json`), singleJson, 'utf8');
        console.log(`✅ Ficha individual guardada: ${relFilePath}`);

        // 2. Actualizar catalog-index.json
        const indexPath = path.join(ROOT_DIR, 'data', 'catalog-index.json');
        const docsIndexPath = path.join(ROOT_DIR, 'docs', 'data', 'catalog-index.json');
        let indexList = [];
        if (fs.existsSync(indexPath)) {
            try { indexList = JSON.parse(fs.readFileSync(indexPath, 'utf8')); } catch (e) {}
        }

        const firstAcabado = (product.acabados_groups && product.acabados_groups.find(g => !g.hidden)) ||
                             (product.acabados_groups && product.acabados_groups[0]) || {};
        const firstMedida = (firstAcabado.medidas_variants && firstAcabado.medidas_variants.find(m => !m.hidden && m.showPrice !== false && Number(m.price) > 0)) ||
                            (firstAcabado.medidas_variants && firstAcabado.medidas_variants[0]) || {};

        let coverImg = firstAcabado.cover_image || '';
        if (!coverImg && product.image) {
            coverImg = Array.isArray(product.image) ? product.image[0] : product.image;
        }

        const repPrice = (firstMedida && firstMedida.showPrice !== false && Number(firstMedida.price) > 0)
            ? Number(firstMedida.price)
            : ((!product.acabados_groups || product.acabados_groups.length === 0) && product.showPrice !== false && Number(product.price) > 0 ? Number(product.price) : 0);

        const indexEntry = {
            id: product.id,
            shortId: product.shortId || null,
            title: product.title,
            rubro: rubro,
            primaryCatId: product.primaryCatId,
            categories: product.categories || [],
            subcategoria: product.subcategoria || '',
            price: repPrice,
            image: coverImg,
            tags: product.tags || [],
            visible: product.visible !== false,
            last_modified: product.last_modified || Date.now(),
            file: relFilePath
        };

        const existingIdx = indexList.findIndex(item => String(item.id).trim() === pid);
        if (existingIdx >= 0) {
            indexList[existingIdx] = indexEntry;
        } else {
            indexList.push(indexEntry);
        }

        const indexJson = JSON.stringify(indexList, null, 2);
        fs.writeFileSync(indexPath, indexJson, 'utf8');
        fs.writeFileSync(docsIndexPath, indexJson, 'utf8');

        // 3. Mantener actualizado js/products-data.js como respaldo de compatibilidad
        try {
            const legacyPath = path.join(ROOT_DIR, 'js', 'data', 'products-data.js');
            if (fs.existsSync(legacyPath)) {
                let code = fs.readFileSync(legacyPath, 'utf8');
                code = code.replace(/^\s*const\s+productsData\s*=/, 'global.tempLegacy =');
                eval(code);
                const categories = global.tempLegacy || [];
                let modified = false;

                categories.forEach(cat => {
                    if (Array.isArray(cat.products)) {
                        const pIdx = cat.products.findIndex(p => p && String(p.id).trim() === pid);
                        const belongs = (product.categories && product.categories.includes(cat.id)) || (product.primaryCatId === cat.id);
                        if (pIdx >= 0) {
                            if (belongs) {
                                cat.products[pIdx] = product;
                                modified = true;
                            } else {
                                cat.products.splice(pIdx, 1);
                                modified = true;
                            }
                        } else if (belongs) {
                            cat.products.push(product);
                            modified = true;
                        }
                    }
                });

                if (modified) {
                    fs.writeFileSync(legacyPath, 'const productsData = ' + JSON.stringify(categories, null, 4) + ';\n', 'utf8');
                    console.log('✅ js/products-data.js de respaldo actualizado.');
                }
            }
        } catch (legacyErr) {
            console.warn('⚠️ Error sincronizando js/products-data.js de respaldo:', legacyErr);
        }

        // 3b. Sincronizar Base Cruzada de IDs (data/id-map.json + docs/data/id-map.json)
        try {
            idRegistryLib.rebuildIdMapFromProductFiles(ROOT_DIR);
        } catch (idMapErr) {
            console.warn('⚠️ Error actualizando data/id-map.json:', idMapErr.message);
        }

        // 4. Actualizar SEO
        try {
            const { execSync } = require('child_process');
            execSync('node _dev/update_seo.js', { cwd: ROOT_DIR, stdio: 'inherit' });
        } catch (seoErr) {
            console.warn('⚠️ Error ejecutando update_seo.js:', seoErr);
        }

        scheduleAutoBuild('save-product-single');
        return res.json({ success: true, message: `Producto ${pid} guardado exitosamente.` });
    } catch (err) {
        console.error('❌ Error en /api/save-product-single:', err);
        return res.status(500).json({ success: false, message: err.message });
    }
});

// API Endpoints para Base Cruzada de IDs Multi-Plataforma (WEB prioritario -> ML, TN, otras)
app.get('/api/id-map', (req, res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
        const idMapPath = path.join(ROOT_DIR, 'data', 'id-map.json');
        if (fs.existsSync(idMapPath)) {
            return res.json(JSON.parse(fs.readFileSync(idMapPath, 'utf8')));
        }
        const built = idRegistryLib.rebuildIdMapFromProductFiles(ROOT_DIR);
        return res.json(built);
    } catch (err) {
        console.error('❌ Error leyendo /api/id-map:', err);
        return res.status(500).json({ success: false, message: err.message });
    }
});

app.post('/api/rebuild-id-map', (req, res) => {
    try {
        const built = idRegistryLib.rebuildIdMapFromProductFiles(ROOT_DIR);
        return res.json({ success: true, stats: built.stats, updatedAt: built.updatedAt });
    } catch (err) {
        console.error('❌ Error reconstruyendo /api/rebuild-id-map:', err);
        return res.status(500).json({ success: false, message: err.message });
    }
});

// Espejo local + sincronización bidireccional con Cloudflare KV
const CLOUD_PRICES_FILE = path.join(ROOT_DIR, 'data', 'cloud-prices.json');
app.get('/api/precios-nube', (req, res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
        if (fs.existsSync(CLOUD_PRICES_FILE)) {
            const data = JSON.parse(fs.readFileSync(CLOUD_PRICES_FILE, 'utf8'));
            return res.json({
                success: true,
                updatedAt: data.updatedAt || 0,
                updatedBy: data.updatedBy || 'admin',
                products: data.products || {},
                deletedProducts: data.deletedProducts || {},
                workshop: data.workshop || null
            });
        }
        return res.json({ success: true, updatedAt: 0, products: {}, deletedProducts: {}, workshop: null });
    } catch (e) {
        return res.json({ success: true, updatedAt: 0, products: {}, deletedProducts: {}, workshop: null });
    }
});

app.post('/api/admin/precios-nube', (req, res) => {
    try {
        const body = req.body || {};
        let existing = { updatedAt: 0, products: {}, deletedProducts: {}, workshop: null };
        if (fs.existsSync(CLOUD_PRICES_FILE)) {
            try { existing = JSON.parse(fs.readFileSync(CLOUD_PRICES_FILE, 'utf8')); } catch (_) {}
        }
        const prevTopTs = Number(existing.updatedAt) || 0;
        const now = Date.now();
        const mergedProducts = {};
        for (const [k, v] of Object.entries(existing.products || {})) {
            if (v && typeof v === 'object') {
                mergedProducts[k] = v.updatedAt ? v : { ...v, updatedAt: prevTopTs };
            }
        }
        const mergedDeleted = { ...(existing.deletedProducts || {}) };

        if (body.products && typeof body.products === 'object') {
            for (const [rawPid, pDelta] of Object.entries(body.products)) {
                const pid = String(rawPid).trim();
                if (!pid || !pDelta) continue;
                const prev = mergedProducts[pid] || {};
                const nextVariants = pDelta.replaceVariants
                    ? (pDelta.variants || {})
                    : { ...(prev.variants || {}), ...(pDelta.variants || {}) };
                mergedProducts[pid] = {
                    ...prev,
                    ...pDelta,
                    variants: nextVariants,
                    updatedAt: Number(pDelta.updatedAt) || now
                };
                delete mergedProducts[pid].replaceVariants;
                delete mergedDeleted[pid];
            }
        }

        if (Array.isArray(body.deletedProducts)) {
            body.deletedProducts.forEach(id => {
                const pid = String(id || '').trim();
                if (pid) {
                    mergedDeleted[pid] = now;
                    delete mergedProducts[pid];
                }
            });
        } else if (body.deletedProducts && typeof body.deletedProducts === 'object') {
            for (const [rawPid, ts] of Object.entries(body.deletedProducts)) {
                const pid = String(rawPid).trim();
                if (pid && ts) {
                    mergedDeleted[pid] = Number(ts) || now;
                    delete mergedProducts[pid];
                }
            }
        }

        if (Array.isArray(body.restoreProductIds)) {
            body.restoreProductIds.forEach(id => {
                const pid = String(id || '').trim();
                if (pid) delete mergedDeleted[pid];
            });
        }

        if (Array.isArray(body.clearProductIds)) {
            body.clearProductIds.forEach(id => {
                const pid = String(id || '').trim();
                if (pid) delete mergedProducts[pid];
            });
        }

        const merged = {
            updatedAt: now,
            updatedBy: body.updatedBy || 'admin',
            products: mergedProducts,
            deletedProducts: mergedDeleted,
            workshop: body.workshop || existing.workshop || null
        };
        fs.writeFileSync(CLOUD_PRICES_FILE, JSON.stringify(merged, null, 2), 'utf8');
        return res.json({
            success: true,
            count: Object.keys(merged.products).length,
            deletedCount: Object.keys(merged.deletedProducts).length,
            updatedAt: merged.updatedAt
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
});

// Sincronizar cambios/borrados recibidos desde Cloudflare KV hacia los archivos físicos de la PC
app.post('/api/sync-from-cloud', (req, res) => {
    try {
        const body = req.body || {};
        const cloudUpdatedAt = Number(body.updatedAt) || 0;
        const cloudProducts = (body.products && typeof body.products === 'object') ? body.products : {};
        const cloudDeleted = (body.deletedProducts && typeof body.deletedProducts === 'object') ? body.deletedProducts : {};

        // 1. Guardar espejo local en data/cloud-prices.json
        try {
            const mirrorPayload = {
                updatedAt: cloudUpdatedAt || Date.now(),
                updatedBy: body.updatedBy || 'cloud',
                products: cloudProducts,
                deletedProducts: cloudDeleted,
                workshop: body.workshop || null
            };
            fs.writeFileSync(CLOUD_PRICES_FILE, JSON.stringify(mirrorPayload, null, 2), 'utf8');
        } catch (_) {}

        // 2. Aplicar cambios y borrados más nuevos sobre js/data/products-data.js
        const productsFilePath = path.join(ROOT_DIR, 'js', 'data', 'products-data.js');
        if (!fs.existsSync(productsFilePath)) {
            return res.json({ success: true, changed: false, updatedCount: 0, deletedCount: 0 });
        }

        const vm = require('vm');
        const rawCode = fs.readFileSync(productsFilePath, 'utf8');
        const sandbox = {};
        vm.runInNewContext(rawCode.replace(/^\s*const\s+productsData\s*=/, 'productsData ='), sandbox);
        const categories = sandbox.productsData;
        if (!Array.isArray(categories)) {
            return res.status(500).json({ success: false, message: 'products-data.js inválido.' });
        }

        let changed = false;
        const updatedIds = new Set();
        const deletedIds = new Set();

        categories.forEach(cat => {
            if (!cat || !Array.isArray(cat.products)) return;
            const beforeLen = cat.products.length;
            cat.products = cat.products.filter(p => {
                if (!p || !p.id) return false;
                const pid = String(p.id).trim();
                const delTs = Number(cloudDeleted[pid] || 0);
                const prodTs = Number(p.last_modified || 0);
                if (delTs > 0 && delTs >= prodTs) {
                    deletedIds.add(pid);
                    return false;
                }
                return true;
            });
            if (cat.products.length !== beforeLen) changed = true;

            cat.products.forEach(p => {
                if (!p || !p.id) return;
                const pid = String(p.id).trim();
                const live = cloudProducts[pid];
                if (!live || typeof live !== 'object') return;

                const liveTs = Number(live.updatedAt || cloudUpdatedAt || 0);
                const prodTs = Number(p.last_modified || 0);
                // Respetar timestamps: nunca pisar un producto local más nuevo con un delta viejo
                if (liveTs > 0 && prodTs > 0 && liveTs < prodTs) return;

                const beforeSnap = JSON.stringify({
                    visible: p.visible,
                    discountPercent: p.discountPercent || 0,
                    price: p.price,
                    showPrice: p.showPrice,
                    cost_price: p.cost_price,
                    acabados_groups: p.acabados_groups
                });

                if (live.visible !== undefined) p.visible = Boolean(live.visible);
                if (live.discountPercent !== undefined) {
                    const dPct = Number(live.discountPercent) || 0;
                    if (dPct > 0) p.discountPercent = dPct;
                    else delete p.discountPercent;
                }
                const hasGroups = Array.isArray(p.acabados_groups) && p.acabados_groups.length > 0;

                if (!hasGroups || live.hasRootPrice === true) {
                    if (live.price !== undefined && live.price !== null) {
                        const pNum = Number(live.price);
                        p.price = (!isNaN(pNum) && pNum > 0) ? pNum : '';
                    }
                    if (live.showPrice !== undefined) {
                        p.showPrice = Boolean(live.showPrice);
                    } else if (live.price !== undefined && Number(live.price) <= 0) {
                        p.showPrice = false;
                    }
                    if (live.cost_price !== undefined) {
                        p.cost_price = Number(live.cost_price);
                    }
                }

                if (hasGroups && live.acabadosDiscounts && typeof live.acabadosDiscounts === 'object') {
                    p.acabados_groups.forEach(g => {
                        if (!g) return;
                        const acabName = String(g.acabado_name || 'Único').trim();
                        if (live.acabadosDiscounts[acabName] !== undefined) {
                            const gDisc = Number(live.acabadosDiscounts[acabName]) || 0;
                            if (gDisc > 0) g.discountPercent = gDisc;
                            else delete g.discountPercent;
                        }
                    });
                }

                if (live.variants && typeof live.variants === 'object' && hasGroups) {
                    p.acabados_groups.forEach(g => {
                        if (!g || !Array.isArray(g.medidas_variants)) return;
                        const acabName = String(g.acabado_name || 'Único').trim();
                        g.medidas_variants.forEach((v, vIdx) => {
                            if (!v) return;
                            const vMedida = String(v.medida || '').trim() || `var_${vIdx}`;
                            const vLive = live.variants[`${acabName}::${vMedida}`] || live.variants[vMedida];
                            if (vLive) {
                                if (vLive.price !== undefined && vLive.price !== null) {
                                    const pNum = Number(vLive.price);
                                    v.price = (!isNaN(pNum) && pNum > 0) ? pNum : '';
                                }
                                if (vLive.showPrice !== undefined) {
                                    v.showPrice = Boolean(vLive.showPrice);
                                } else if (vLive.price !== undefined && Number(vLive.price) <= 0) {
                                    v.showPrice = false;
                                }
                                if (vLive.cost_price !== undefined) {
                                    v.cost_price = Number(vLive.cost_price);
                                }
                                if (vLive.hidden !== undefined) {
                                    v.hidden = Boolean(vLive.hidden);
                                }
                            }
                        });
                    });
                }

                const afterSnap = JSON.stringify({
                    visible: p.visible,
                    discountPercent: p.discountPercent || 0,
                    price: p.price,
                    showPrice: p.showPrice,
                    cost_price: p.cost_price,
                    acabados_groups: p.acabados_groups
                });

                if (beforeSnap !== afterSnap) {
                    if (liveTs > prodTs) p.last_modified = liveTs;
                    else p.last_modified = Date.now();
                    updatedIds.add(pid);
                    changed = true;
                }
            });
        });

        if (changed) {
            fs.writeFileSync(productsFilePath, 'const productsData = ' + JSON.stringify(categories, null, 4) + ';\n', 'utf8');
            deletedIds.forEach(pid => removeProductJsonFiles(pid));
            console.log(`☁️➡️💻 [SyncFromCloud] Aplicados ${updatedIds.size} precios/visibilidad y ${deletedIds.size} borrados en products-data.js`);

            try {
                const { execSync } = require('child_process');
                execSync('node _dev/split_products.js', { cwd: ROOT_DIR, stdio: 'inherit' });
            } catch (splitErr) {
                console.warn('⚠️ [SyncFromCloud] Error ejecutando split_products.js:', splitErr);
            }
            try {
                const { execSync } = require('child_process');
                execSync('node _dev/update_seo.js', { cwd: ROOT_DIR, stdio: 'inherit' });
            } catch (seoErr) {
                console.warn('⚠️ [SyncFromCloud] Error ejecutando update_seo.js:', seoErr);
            }
            scheduleAutoBuild('sync-from-cloud');
        }

        return res.json({
            success: true,
            changed,
            updatedCount: updatedIds.size,
            deletedCount: deletedIds.size
        });
    } catch (err) {
        console.error('❌ Error en /api/sync-from-cloud:', err);
        return res.status(500).json({ success: false, message: err.message });
    }
});

// API Endpoint to save productsData JSON
app.post('/api/save-products', (req, res) => {
    try {
        const productsArray = req.body;
        
        if (!Array.isArray(productsArray)) {
            return res.status(400).json({ success: false, message: 'El payload debe ser un array.' });
        }

        // Garantizar shortId único + auto-hidratar external_ids en todas las categorías antes de guardar
        ensureUniqueShortIdsInCatalog(productsArray);
        productsArray.forEach(cat => {
            if (cat && Array.isArray(cat.products)) {
                cat.products.forEach(p => idRegistryLib.hydrateProductExternalIds(p));
            }
        });

        const fileContent = 'const productsData = ' + JSON.stringify(productsArray, null, 4) + ';\n';
        const filePath = path.join(ROOT_DIR, 'js', 'data', 'products-data.js');
        
        fs.writeFileSync(filePath, fileContent, 'utf8');
        console.log('✅ js/data/products-data.js actualizado correctamente.');

        // Sincronizar automáticamente data/products/ y data/catalog-index.json
        try {
            const { execSync } = require('child_process');
            execSync('node _dev/split_products.js', { cwd: ROOT_DIR, stdio: 'inherit' });
        } catch (splitErr) {
            console.warn('⚠️ Error ejecutando split_products.js:', splitErr);
        }
        
        // Generar archivos estáticos para Redes Sociales y Sitemap completo para Google
        try {
            const { execSync } = require('child_process');
            execSync('node _dev/update_seo.js', { cwd: ROOT_DIR, stdio: 'inherit' });
        } catch (seoErr) {
            console.warn('⚠️ Error ejecutando update_seo.js:', seoErr);
            generateSeoStubs(productsArray);
        }

        // Limpieza de fotos huérfanas/eliminadas del servidor físico
        try {
            const activeImagePaths = new Set();
            
            // Función auxiliar para registrar imágenes de un array de productos
            const addProductImages = (items) => {
                items.forEach(p => {
                    if (!p) return;
                    if (typeof p.image === 'string') activeImagePaths.add(p.image.replace(/^[\/\\]/, ''));
                    else if (Array.isArray(p.image)) p.image.forEach(img => typeof img === 'string' && activeImagePaths.add(img.replace(/^[\/\\]/, '')));
                    if (p.acabados_groups) {
                        p.acabados_groups.forEach(g => {
                            if (typeof g.cover_image === 'string') activeImagePaths.add(g.cover_image.replace(/^[\/\\]/, ''));
                            if (Array.isArray(g.images_list)) {
                                g.images_list.forEach(img => typeof img === 'string' && activeImagePaths.add(img.replace(/^[\/\\]/, '')));
                            }
                        });
                    }
                });
            };

            // 1. Productos regulares y portadas de categorías
            productsArray.forEach(cat => {
                if (typeof cat.image === 'string') activeImagePaths.add(cat.image.replace(/^[\/\\]/, ''));
                if (cat.products) addProductImages(cat.products);
            });



            // 3. Ofertas
            try {
                const offersPath = path.join(ROOT_DIR, 'js', 'data', 'offers-data.js');
                if (fs.existsSync(offersPath)) {
                    const rawOffers = fs.readFileSync(offersPath, 'utf8');
                    const match = rawOffers.match(/const\s+offersData\s*=\s*(\[.*?\]);?\s*$/s);
                    if (match && match[1]) {
                        addProductImages(JSON.parse(match[1]));
                    }
                }
            } catch (e) { console.warn('Error parseando offersData', e); }

            // 4. Configuración del sitio (Avisos, logos)
            try {
                const configPath = path.join(ROOT_DIR, 'js', 'data', 'site-config.js');
                if (fs.existsSync(configPath)) {
                    const rawConfig = fs.readFileSync(configPath, 'utf8');
                    const match = rawConfig.match(/window\.siteConfig\s*=\s*(\{.*?\});?\s*$/s);
                    if (match && match[1]) {
                        const config = JSON.parse(match[1]);
                        if (config.avisos) {
                            config.avisos.forEach(a => {
                                if (typeof a.image === 'string') activeImagePaths.add(a.image.replace(/^[\/\\]/, ''));
                            });
                        }
                    }
                }
            } catch (e) { console.warn('Error parseando siteConfig', e); }

            // Agregar imágenes seguras por defecto
            activeImagePaths.add('img/logo_provisional.png');
            activeImagePaths.add('img/logo-dark.png');
            activeImagePaths.add('img/logo-light.png');
            activeImagePaths.add('img/Platinum.png');

            // Proteger también las miniaturas (_thumb.webp) correspondientes a cada imagen activa
            for (const imgP of Array.from(activeImagePaths)) {
                if (/\.(webp|jpe?g|png)$/i.test(imgP) && !imgP.endsWith('_thumb.webp')) {
                    activeImagePaths.add(imgP.replace(/\.(webp|jpe?g|png)$/i, '_thumb.webp'));
                }
            }

            // Función recursiva para escanear y eliminar imágenes físicas que ya no están en productos
            const cleanOrphanImages = (dirPath) => {
                if (!fs.existsSync(dirPath)) return;
                const items = fs.readdirSync(dirPath, { withFileTypes: true });
                items.forEach(item => {
                    const fullPath = path.join(dirPath, item.name);
                    if (item.isDirectory()) {
                        cleanOrphanImages(fullPath);
                        // Si la carpeta quedó vacía la removemos
                        if (fs.readdirSync(fullPath).length === 0) {
                            try { fs.rmdirSync(fullPath); } catch (e) {}
                        }
                    } else {
                        const relPath = path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/');
                        // Si es una imagen en img/ y no pertenece a ninguna categoría ni producto actual, eliminarla
                        if (relPath.startsWith('img/') && !relPath.includes('portada-') && !activeImagePaths.has(relPath)) {
                            try {
                                // Proteger fotos recién subidas (menos de 1 hora de antigüedad)
                                const stat = fs.statSync(fullPath);
                                const isRecentlyUploaded = (Date.now() - stat.mtimeMs) < 3600000; // 1 hora
                                
                                if (!isRecentlyUploaded) {
                                    fs.unlinkSync(fullPath);
                                    console.log(`🗑️ Foto eliminada del disco por no estar en uso: ${relPath}`);
                                } else {
                                    console.log(`🛡️ Foto huérfana protegida por ser reciente: ${relPath}`);
                                }
                            } catch (e) {}
                        }
                    }
                });
            };

            cleanOrphanImages(path.join(ROOT_DIR, 'img'));
        } catch (cleanErr) {
            console.warn('⚠️ Error limpiando fotos huérfanas:', cleanErr);
        }

        // Auto-ejecutar build local serializado para actualizar /docs/ sin colisiones
        scheduleAutoBuild('save-products');

        res.json({ success: true, message: 'Productos guardados exitosamente.' });
    } catch (error) {
        console.error('❌ Error guardando productos:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor.' });
    }
});

// =========================================================================
// API ENDPOINT: SCRAPING Y LECTURA INTELIGENTE DE MERCADO LIBRE
// =========================================================================
app.post('/api/scrape-ml-product', async (req, res) => {
    try {
        const { url } = req.body;
        if (!url || typeof url !== 'string') {
            return res.status(400).json({ success: false, message: 'URL o ID de publicación inválido.' });
        }

        // 1. Extraer ID de Mercado Libre (ej: MLA123456789 o MLA-123456789)
        const idMatch = url.match(/MLA-?(\d+)/i);
        const mlaId = idMatch ? `MLA${idMatch[1]}` : null;

        let productData = {
            title: '',
            price: 0,
            description: '',
            permalink: url,
            pictures: []
        };

        let fetchSuccess = false;

        // A. Intentar por la API oficial abierta de Mercado Libre
        if (mlaId) {
            try {
                const apiRes = await fetch(`https://api.mercadolibre.com/items/${mlaId}`);
                if (apiRes.ok) {
                    const item = await apiRes.json();
                    productData.title = item.title || '';
                    productData.price = item.price || 0;
                    productData.permalink = item.permalink || url;

                    if (Array.isArray(item.pictures)) {
                        productData.pictures = item.pictures
                            .filter(p => {
                                const sizeStr = String(p.max_size || p.size || '');
                                const sm = sizeStr.match(/(\d+)\s*x\s*(\d+)/i);
                                if (sm) {
                                    const w = Number(sm[1]) || 0;
                                    const h = Number(sm[2]) || 0;
                                    if (Math.max(w, h) < 500 || Math.min(w, h) < 250) return false;
                                }
                                return true;
                            })
                            .map(p => p.secure_url || p.url)
                            .filter(Boolean);
                    }

                    // Obtener descripción si está disponible
                    try {
                        const descRes = await fetch(`https://api.mercadolibre.com/items/${mlaId}/description`);
                        if (descRes.ok) {
                            const descJson = await descRes.json();
                            productData.description = descJson.plain_text || descJson.text || '';
                        }
                    } catch (e) {}

                    fetchSuccess = true;
                }
            } catch (apiErr) {
                console.warn('⚠️ API pública ML no respondió:', apiErr.message);
            }
        }

        // B. Fallback: Intentar lectura HTML directa
        if (!fetchSuccess) {
            const targetUrl = url.startsWith('http') ? url : (mlaId ? `https://articulo.mercadolibre.com.ar/${mlaId}` : null);
            if (targetUrl) {
                try {
                    const pageRes = await fetch(targetUrl, {
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
                        }
                    });

                    if (pageRes.ok) {
                        const html = await pageRes.text();
                        
                        if (!html.includes('suspicious-traffic-frontend')) {
                            const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
                            if (titleMatch) {
                                productData.title = titleMatch[1].replace(/\|.*$/i, '').replace(/Mercado Libre.*$/i, '').trim();
                            }

                            const priceMatch = html.match(/"price"\s*:\s*([0-9.]+)/i);
                            if (priceMatch) {
                                productData.price = parseFloat(priceMatch[1]) || 0;
                            }

                            const normHtml = html.replace(/\\u002F/gi, '/').replace(/\\\//g, '/');
                            const mlThumbRe = /-(?:I|S|T|R|Q|N|V|W|E|G|C|Y|AB|AC|AD|B|M|P)\.(?:webp|jpe?g|png)(?:\?.*)?$/i;
                            const mlLargeRe = /-(?:O|F|L|Z)\.(?:webp|jpe?g|png)(?:\?.*)?$/i;
                            const picked = [];
                            let zm;
                            const zoomRe = /data-zoom=["'](https:\/\/http2\.mlstatic\.com\/[^"']+)["']/gi;
                            while ((zm = zoomRe.exec(normHtml)) !== null) picked.push(zm[1]);
                            if (picked.length === 0) {
                                const gb = normHtml.match(/"gallery"\s*:\s*\{[\s\S]{0,12000}?"pictures"\s*:\s*\[([\s\S]{0,15000}?)\]/i);
                                if (gb && gb[1]) {
                                    const idRe = /"id"\s*:\s*"(\d{5,}-[A-Z]{2,4}\d+_\d{4,8})"/gi;
                                    while ((zm = idRe.exec(gb[1])) !== null) {
                                        picked.push(`https://http2.mlstatic.com/D_NQ_NP_2X_${zm[1]}-F.webp`);
                                    }
                                }
                            }
                            if (picked.length === 0) {
                                const rawMatches = normHtml.match(/https:\/\/http2\.mlstatic\.com\/D_NQ_NP_[^"'\s)]+/gi) || [];
                                rawMatches.forEach(u => {
                                    if (!/D_Q_NP_/i.test(u) && !mlThumbRe.test(u) && (mlLargeRe.test(u) || /D_NQ_NP_2X_/i.test(u))) {
                                        picked.push(u);
                                    }
                                });
                            }
                            const seenMlIds = new Set();
                            productData.pictures = picked.map(u => {
                                const idM = u.match(/(\d{5,}-[A-Z]{2,4}\d+_\d{4,8})/i);
                                const extM = u.match(/\.(webp|jpe?g|png)(?:\?.*)?$/i);
                                const ext = extM ? extM[1].toLowerCase() : 'webp';
                                return idM ? `https://http2.mlstatic.com/D_NQ_NP_2X_${idM[1]}-F.${ext}` : u;
                            }).filter(u => {
                                const idM = u.match(/(\d{5,}-[A-Z]{2,4}\d+_\d{4,8})/i);
                                const key = idM ? idM[1].toUpperCase() : u.split('?')[0];
                                if (seenMlIds.has(key)) return false;
                                seenMlIds.add(key);
                                return true;
                            }).slice(0, 15);

                            if (productData.title) fetchSuccess = true;
                        }
                    }
                } catch (htmlErr) {
                    console.warn('⚠️ Falló lectura HTML directa:', htmlErr.message);
                }
            }
        }

        // C. Fallback Inteligente por URL (slug y parámetros):
        // Si Mercado Libre bloqueó la consulta automática (403 o captcha) extraemos el título y código de la propia URL
        if (!fetchSuccess && !productData.title && url.startsWith('http')) {
            try {
                const parsedUrl = new URL(url);
                const pathParts = parsedUrl.pathname.split('/').filter(Boolean);
                if (pathParts.length > 0) {
                    const rawSlug = pathParts[0];
                    if (rawSlug && rawSlug !== 'p' && rawSlug !== 'up') {
                        const cleanedTitle = rawSlug
                            .split('-')
                            .filter(Boolean)
                            .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
                            .join(' ');
                        
                        if (cleanedTitle.length > 3) {
                            productData.title = cleanedTitle;
                            productData.permalink = url;
                            fetchSuccess = true;
                            productData.isPartial = true;
                        }
                    }
                }
            } catch (urlErr) {}
        }

        if (!fetchSuccess && !productData.title) {
            return res.status(422).json({
                success: false,
                message: 'Mercado Libre bloqueó la lectura directa por captcha. Podés usar la pestaña "2. Modo Asistido / Pegar Texto" para cargar los datos.'
            });
        }

        return res.json({ 
            success: true, 
            product: productData,
            isPartial: !!productData.isPartial,
            message: productData.isPartial 
                ? 'Título y enlace extraídos desde la URL. Mercado Libre protegió las fotos/precio con captcha: completá precio y fotos en el panel derecho o usá la pestaña 2.' 
                : 'Datos obtenidos exitosamente.'
        });
    } catch (err) {
        console.error('❌ Error en /api/scrape-ml-product:', err);
        return res.status(500).json({ success: false, message: err.message });
    }
});

// =========================================================================
// API ENDPOINT: DESCARGAR IMÁGENES REMOTAS Y CONVERTIR A WEBP LOCAL
// =========================================================================
app.post('/api/download-remote-images', async (req, res) => {
    try {
        const { title, images, rubro, category } = req.body;
        if (!Array.isArray(images) || images.length === 0) {
            return res.json({ success: true, savedImages: [] });
        }

        const safeRubro = (sanitizeFolderName(rubro) || 'carpinteria').toLowerCase();
        const safeCat = (sanitizeFolderName(category) || 'general').toLowerCase();
        const safeTitle = sanitizeFolderName(title || 'producto-importado').toLowerCase();
        const relDir = `img/${safeRubro}/categorias/${safeCat}/${safeTitle}`;
        const targetDir = path.join(ROOT_DIR, 'img', safeRubro, 'categorias', safeCat, safeTitle);
        const docsTargetDir = path.join(ROOT_DIR, 'docs', 'img', safeRubro, 'categorias', safeCat, safeTitle);

        [targetDir, docsTargetDir].forEach(d => {
            if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
        });

        const savedRelativePaths = [];
        let skippedSmallCount = 0;
        const MIN_MAX_SIDE = 500;
        const MIN_SHORT_SIDE = 250;

        for (let i = 0; i < images.length; i++) {
            const imgUrl = images[i];
            if (!imgUrl || !imgUrl.startsWith('http')) continue;

            try {
                const imgRes = await fetch(imgUrl);
                if (!imgRes.ok) continue;

                const buffer = Buffer.from(await imgRes.arrayBuffer());

                // Guardia real de dimensiones: descartar miniaturas / íconos pequeños antes de guardar
                const meta = await sharp(buffer).metadata();
                const w = Number(meta && meta.width) || 0;
                const h = Number(meta && meta.height) || 0;
                if (Math.max(w, h) < MIN_MAX_SIDE || Math.min(w, h) < MIN_SHORT_SIDE) {
                    skippedSmallCount++;
                    console.log(`🚫 Miniatura descartada automáticamente (${w}x${h}px): ${imgUrl}`);
                    continue;
                }

                const fileName = `${Date.now()}-${i + 1}-imagen.webp`;
                const finalPath = path.join(targetDir, fileName);
                const docsFinalPath = path.join(docsTargetDir, fileName);

                // Convertir y optimizar con sharp a WebP
                await sharp(buffer)
                    .webp({ quality: 85 })
                    .toFile(finalPath);

                try {
                    const { generateThumbForFile } = require('./generate-thumbs');
                    const thumbPath = await generateThumbForFile(finalPath);
                    if (thumbPath) {
                        const docsThumbPath = docsFinalPath.replace(/\.webp$/i, '_thumb.webp');
                        try { fs.copyFileSync(thumbPath, docsThumbPath); } catch (e) {}
                    }
                } catch (e) {}

                try { fs.copyFileSync(finalPath, docsFinalPath); } catch (e) {}

                savedRelativePaths.push(`${relDir}/${fileName}`);
            } catch (downloadErr) {
                console.warn(`⚠️ No se pudo descargar foto ${imgUrl}:`, downloadErr.message);
            }
        }

        console.log(`✅ ${savedRelativePaths.length} fotos grandes descargadas en ${relDir}/ (${skippedSmallCount} miniaturas descartadas)`);
        return res.json({ success: true, savedImages: savedRelativePaths, skippedSmallCount });
    } catch (err) {
        console.error('❌ Error en /api/download-remote-images:', err);
        return res.status(500).json({ success: false, message: err.message });
    }
});

// API Endpoint to save assistant rules (Bot-Demo1.csv)
app.post('/api/save-assistant-rules', (req, res) => {
    try {
        const { csvText } = req.body;
        if (typeof csvText !== 'string') {
            return res.status(400).json({ success: false, message: 'El payload debe contener csvText de tipo string.' });
        }

        const filePath = path.join(ROOT_DIR, 'asist', 'Bot-Demo1.csv');
        fs.writeFileSync(filePath, csvText, 'utf8');
        console.log('✅ asist/Bot-Demo1.csv actualizado correctamente.');

        res.json({ success: true, message: 'Reglas del asistente guardadas exitosamente.' });
    } catch (error) {
        console.error('❌ Error guardando reglas del asistente:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor.' });
    }
});

// API Endpoint to save assistant global configuration (config.json)
app.post('/api/save-assistant-config', (req, res) => {
    try {
        const { enabled } = req.body;
        if (typeof enabled !== 'boolean') {
            return res.status(400).json({ success: false, message: 'El payload debe contener enabled de tipo boolean.' });
        }

        const filePath = path.join(ROOT_DIR, 'asist', 'config.json');
        fs.writeFileSync(filePath, JSON.stringify({ enabled }, null, 2), 'utf8');
        console.log(`✅ asist/config.json actualizado correctamente (enabled: ${enabled}).`);

        res.json({ success: true, message: 'Configuración del asistente guardada exitosamente.' });
    } catch (error) {
        console.error('❌ Error guardando configuración del asistente:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor.' });
    }
});



// API Endpoint to save offersData JSON
app.post('/api/save-offers', (req, res) => {
    try {
        const offersArray = req.body;
        
        if (!Array.isArray(offersArray)) {
            return res.status(400).json({ success: false, message: 'El payload debe ser un array.' });
        }

        const fileContent = 'const offersData = ' + JSON.stringify(offersArray, null, 4) + ';\n';
        const filePath = path.join(ROOT_DIR, 'js', 'data', 'offers-data.js');
        
        fs.writeFileSync(filePath, fileContent, 'utf8');
        console.log('✅ js/offers-data.js actualizado correctamente.');
        res.json({ success: true, message: 'Ofertas guardadas exitosamente.' });
    } catch (error) {
        console.error('❌ Error guardando ofertas:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor.' });
    }
});

// API Endpoint to save siteConfig JSON
app.post('/api/save-site-config', (req, res) => {
    try {
        const siteConfig = req.body;
        
        if (typeof siteConfig !== 'object' || siteConfig === null) {
            return res.status(400).json({ success: false, message: 'El payload debe ser un objeto válido.' });
        }

        const fileContent = '// js/data/site-config.js\n// --- SITE CONFIGURATION DATABASE ---\n// Overwritten automatically by the Node server. DO NOT EDIT MANUALLY.\n\nwindow.siteConfig = ' + JSON.stringify(siteConfig, null, 4) + ';\n';
        const filePath = path.join(ROOT_DIR, 'js', 'data', 'site-config.js');
        
        fs.writeFileSync(filePath, fileContent, 'utf8');
        console.log('✅ js/data/site-config.js actualizado correctamente.');
        res.json({ success: true, message: 'Configuración de sitio guardada exitosamente.' });
    } catch (error) {
        console.error('❌ Error guardando configuración de sitio:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor al guardar configuración.' });
    }
});

// API Endpoint to save cortesConfig JSON
app.post('/api/save-cortes-config', (req, res) => {
    try {
        const cortesConfig = req.body;
        
        if (typeof cortesConfig !== 'object' || cortesConfig === null) {
            return res.status(400).json({ success: false, message: 'El payload debe ser un objeto válido.' });
        }

        const fileContent = '// js/data/cortes-config.js\n// --- CORTES DE MADERA CONFIGURATION DATABASE ---\n// Overwritten automatically by the Node server. DO NOT EDIT MANUALLY.\n\nwindow.cortesConfig = ' + JSON.stringify(cortesConfig, null, 4) + ';\n';
        const filePath = path.join(ROOT_DIR, 'js', 'data', 'cortes-config.js');
        const docsPath = path.join(ROOT_DIR, 'docs', 'js', 'data', 'cortes-config.js');
        
        fs.writeFileSync(filePath, fileContent, 'utf8');
        try { 
            const docsJsDir = path.join(ROOT_DIR, 'docs', 'js');
            if (fs.existsSync(docsJsDir)) {
                const docsDataDir = path.join(docsJsDir, 'data');
                if (!fs.existsSync(docsDataDir)) fs.mkdirSync(docsDataDir, { recursive: true });
                fs.writeFileSync(docsPath, fileContent, 'utf8');
            }
        } catch (e) {}

        console.log('✅ js/data/cortes-config.js guardado exitosamente.');
        res.json({ success: true, message: 'Configuración de cortes guardada exitosamente.' });
    } catch (error) {
        console.error('❌ Error guardando configuración de cortes:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor al guardar configuración de cortes.' });
    }
});

// API Endpoint to save cajonesConfig JSON
app.post('/api/save-cajones-config', (req, res) => {
    try {
        const cajonesConfig = req.body;
        
        if (typeof cajonesConfig !== 'object' || cajonesConfig === null) {
            return res.status(400).json({ success: false, message: 'El payload debe ser un objeto válido.' });
        }

        const fileContent = '// js/data/cajones-config.js\n// --- CAJONES CROSSFIT & PLIOMÉTRICOS CONFIGURATION DATABASE ---\n// Overwritten automatically by the Node server. DO NOT EDIT MANUALLY.\n\nwindow.cajonesConfig = ' + JSON.stringify(cajonesConfig, null, 4) + ';\n';
        const filePath = path.join(ROOT_DIR, 'js', 'data', 'cajones-config.js');
        const docsPath = path.join(ROOT_DIR, 'docs', 'js', 'data', 'cajones-config.js');
        
        fs.writeFileSync(filePath, fileContent, 'utf8');
        try { 
            const docsDataDir = path.join(ROOT_DIR, 'docs', 'js', 'data');
            if (!fs.existsSync(docsDataDir)) fs.mkdirSync(docsDataDir, { recursive: true });
            fs.writeFileSync(docsPath, fileContent, 'utf8');
        } catch (e) {}

        console.log('✅ js/data/cajones-config.js guardado exitosamente.');
        res.json({ success: true, message: 'Configuración de cajones crossfit guardada exitosamente.' });
    } catch (error) {
        console.error('❌ Error guardando configuración de cajones:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor al guardar configuración de cajones.' });
    }
});

// API Endpoints: Registro Global de Actividad / Auditoría Admin (solo local, excluido de docs/)
const AUDIT_LOG_PATH = path.join(ROOT_DIR, 'data', 'admin-audit-log.json');
const MAX_SERVER_AUDIT_ENTRIES = 1000;

app.get('/api/audit-log', (req, res) => {
    try {
        if (!fs.existsSync(AUDIT_LOG_PATH)) {
            return res.json({ success: true, entries: [] });
        }
        const raw = fs.readFileSync(AUDIT_LOG_PATH, 'utf8');
        const entries = JSON.parse(raw || '[]');
        res.json({ success: true, entries: Array.isArray(entries) ? entries : [] });
    } catch (error) {
        console.error('❌ Error leyendo admin-audit-log.json:', error);
        res.status(500).json({ success: false, entries: [], message: 'Error leyendo el historial.' });
    }
});

app.post('/api/audit-log', (req, res) => {
    try {
        const entry = req.body;
        if (!entry || typeof entry !== 'object') {
            return res.status(400).json({ success: false, message: 'Entrada de auditoría inválida.' });
        }
        const dataDir = path.join(ROOT_DIR, 'data');
        if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

        let entries = [];
        if (fs.existsSync(AUDIT_LOG_PATH)) {
            try {
                const parsed = JSON.parse(fs.readFileSync(AUDIT_LOG_PATH, 'utf8') || '[]');
                if (Array.isArray(parsed)) entries = parsed;
            } catch (_) {}
        }

        const safeEntry = {
            id: String(entry.id || ('log_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6))),
            timestamp: Number(entry.timestamp) || Date.now(),
            date: String(entry.date || ''),
            time: String(entry.time || ''),
            module: String(entry.module || 'General'),
            action: String(entry.action || 'Modificación'),
            target: String(entry.target || ''),
            details: Array.isArray(entry.details) ? entry.details.map(String).slice(0, 12) : (entry.details ? [String(entry.details)] : []),
            user: {
                nombre: String(entry.user?.nombre || 'Admin Local'),
                email: String(entry.user?.email || ''),
                role: String(entry.user?.role || 'admin')
            }
        };

        entries.unshift(safeEntry);
        if (entries.length > MAX_SERVER_AUDIT_ENTRIES) {
            entries = entries.slice(0, MAX_SERVER_AUDIT_ENTRIES);
        }

        fs.writeFileSync(AUDIT_LOG_PATH, JSON.stringify(entries, null, 2), 'utf8');
        res.json({ success: true, entry: safeEntry, total: entries.length });
    } catch (error) {
        console.error('❌ Error guardando admin-audit-log.json:', error);
        res.status(500).json({ success: false, message: 'Error guardando el registro de actividad.' });
    }
});

app.delete('/api/audit-log', (req, res) => {
    try {
        const dataDir = path.join(ROOT_DIR, 'data');
        if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
        fs.writeFileSync(AUDIT_LOG_PATH, '[]', 'utf8');
        res.json({ success: true, message: 'Historial limpiado.' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Error limpiando el historial.' });
    }
});

// API Endpoint to save paymentConfig JSON
app.post('/api/save-payment-config', (req, res) => {
    try {
        const paymentConfig = req.body;
        
        if (typeof paymentConfig !== 'object' || paymentConfig === null) {
            return res.status(400).json({ success: false, message: 'El payload debe ser un objeto válido.' });
        }

        // Si enviaron un accessToken privado, lo guardamos en un archivo local privado (_dev/mp-secret.json)
        // y lo limpiamos del js/data/payment-config.js público para que GitHub nunca bloquee el push.
        const mpSecretPath = path.join(ROOT_DIR, '_dev', 'mp-secret.json');
        let currentSecret = {};
        if (fs.existsSync(mpSecretPath)) {
            try { currentSecret = JSON.parse(fs.readFileSync(mpSecretPath, 'utf8')); } catch(e) {}
        }

        if (paymentConfig.mercadopago && paymentConfig.mercadopago.accessToken && paymentConfig.mercadopago.accessToken !== '********') {
            currentSecret.accessToken = paymentConfig.mercadopago.accessToken.trim();
            try { fs.writeFileSync(mpSecretPath, JSON.stringify(currentSecret, null, 2), 'utf8'); } catch (e) {}
        }

        // Copia limpia para el frontend público (sin accessToken en texto plano)
        const publicConfig = JSON.parse(JSON.stringify(paymentConfig));
        if (publicConfig.mercadopago) {
            publicConfig.mercadopago.hasLocalSecret = !!(currentSecret.accessToken);
            publicConfig.mercadopago.accessToken = '';
        }

        const fileContent = '// js/data/payment-config.js\n// --- PAYMENT CONFIGURATION DATABASE ---\n// Overwritten automatically by the Node server. DO NOT EDIT MANUALLY.\n\nwindow.sessionPaymentConfig = ' + JSON.stringify(publicConfig, null, 4) + ';\n';
        const filePath = path.join(ROOT_DIR, 'js', 'data', 'payment-config.js');
        const docsPath = path.join(ROOT_DIR, 'docs', 'js', 'data', 'payment-config.js');
        
        fs.writeFileSync(filePath, fileContent, 'utf8');
        try {
            const docsDataDir = path.join(ROOT_DIR, 'docs', 'js', 'data');
            if (!fs.existsSync(docsDataDir)) fs.mkdirSync(docsDataDir, { recursive: true });
            if (fs.existsSync(docsPath)) fs.unlinkSync(docsPath);
            fs.writeFileSync(docsPath, fileContent, 'utf8');
        } catch (e) {}

        console.log('✅ js/data/payment-config.js actualizado correctamente.');
        res.json({ success: true, message: 'Configuración de pagos guardada exitosamente.' });
    } catch (error) {
        console.error('❌ Error guardando configuración de pagos:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor al guardar configuración de pagos.' });
    }
});

// API Endpoint para crear Preferencia de Pago en Mercado Pago (Checkout Pro)
app.post('/api/mercadopago/preference', async (req, res) => {
    try {
        const body = req.body || {};
        const mpSecretPath = path.join(ROOT_DIR, '_dev', 'mp-secret.json');
        let secretToken = body.accessToken || '';
        if (!secretToken && fs.existsSync(mpSecretPath)) {
            try {
                const sec = JSON.parse(fs.readFileSync(mpSecretPath, 'utf8'));
                secretToken = sec.accessToken || '';
            } catch (e) {}
        }

        if (!secretToken) {
            return res.status(400).json({
                success: false,
                message: 'Falta configurar el Access Token de Mercado Pago en el Panel de Administración ➔ Métodos de Pago.'
            });
        }

        const title = String(body.title || 'Pedido La Tarima Carpintería').substring(0, 250);
        const amount = Math.round(Number(body.amount) || 0);
        if (amount <= 0) {
            return res.status(400).json({ success: false, message: 'El monto a cobrar debe ser mayor a $0.' });
        }

        const maxInstallments = parseInt(body.maxInstallments, 10) || 12;
        const rawOriginUrl = body.originUrl || 'https://latarimadecoracion.github.io';
        const isPublicHttpsOrigin = /^https:\/\//i.test(rawOriginUrl) && !/localhost|127\.0\.0\.1|192\.168\./i.test(rawOriginUrl);
        const safeBackOrigin = isPublicHttpsOrigin ? rawOriginUrl : 'https://latarimadecoracion.github.io';
        const externalRef = body.externalReference || ('LT-' + Date.now());

        const preferencePayload = {
            items: [
                {
                    id: String(body.itemId || 'pedido-latarima'),
                    title: title,
                    description: String(body.description || title).substring(0, 250),
                    quantity: 1,
                    currency_id: 'ARS',
                    unit_price: amount
                }
            ],
            payer: {
                name: body.payerName || '',
                email: body.payerEmail || 'comprador@latarima.com.ar',
                phone: {
                    number: body.payerPhone || ''
                }
            },
            payment_methods: {
                installments: maxInstallments
            },
            back_urls: {
                success: `${safeBackOrigin}/?mp_status=approved&ref=${encodeURIComponent(externalRef)}`,
                failure: `${safeBackOrigin}/?mp_status=failure&ref=${encodeURIComponent(externalRef)}`,
                pending: `${safeBackOrigin}/?mp_status=pending&ref=${encodeURIComponent(externalRef)}`
            },
            auto_return: 'approved',
            external_reference: externalRef,
            statement_descriptor: 'LA TARIMA'
        };

        const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${secretToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(preferencePayload)
        });

        const mpData = await mpRes.json();
        if (!mpRes.ok || (!mpData.init_point && !mpData.sandbox_init_point)) {
            console.error('❌ Error respuesta Mercado Pago:', mpData);
            return res.status(mpRes.status || 500).json({
                success: false,
                message: mpData.message || 'Mercado Pago rechazó la creación del link. Verificá tu Access Token.',
                details: mpData
            });
        }

        const checkoutUrl = (body.mode === 'sandbox' && mpData.sandbox_init_point)
            ? mpData.sandbox_init_point
            : mpData.init_point;

        return res.json({
            success: true,
            id: mpData.id,
            init_point: checkoutUrl,
            sandbox_init_point: mpData.sandbox_init_point,
            external_reference: externalRef
        });
    } catch (error) {
        console.error('❌ Error en /api/mercadopago/preference:', error);
        return res.status(500).json({ success: false, message: error.message || 'Error conectando con Mercado Pago.' });
    }
});

// =============================================================================
// API Provisoria: Vinculador Visual La Tarima <-> Mercado Libre (/apps/ml-matcher.html)
// =============================================================================
app.get('/api/ml-matcher/data', (req, res) => {
    try {
        const mlCachePath = path.join(__dirname, 'ml-excel-cache.json');
        const mlItems = fs.existsSync(mlCachePath)
            ? JSON.parse(fs.readFileSync(mlCachePath, 'utf8'))
            : [];

        const prodJsPath = path.join(ROOT_DIR, 'js', 'data', 'products-data.js');
        const rawJs = fs.readFileSync(prodJsPath, 'utf8');
        const cats = (new Function(rawJs + '; return productsData;'))();

        const seen = new Map();
        cats.forEach(cat => {
            if (!cat || !Array.isArray(cat.products)) return;
            const catLabel = cat.name || cat.id || '';
            cat.products.forEach(p => {
                if (!p || !p.id || seen.has(String(p.id))) return;
                const mlIds = new Set();
                if (p.external_ids && Array.isArray(p.external_ids.ml)) {
                    p.external_ids.ml.forEach(x => x && mlIds.add(String(x).trim().toUpperCase()));
                }
                let minPrice = Infinity;
                (p.acabados_groups || []).forEach(g => (g.medidas_variants || []).forEach(v => {
                    if (v.external_ids && Array.isArray(v.external_ids.ml)) {
                        v.external_ids.ml.forEach(x => x && mlIds.add(String(x).trim().toUpperCase()));
                    }
                    const n = Number(v.price);
                    if (n > 0 && n < minPrice) minPrice = n;
                }));
                if (minPrice === Infinity && Number(p.price) > 0) minPrice = Number(p.price);

                const acabados = (Array.isArray(p.acabados_groups) ? p.acabados_groups : []).map(g => ({
                    acabado_name: g.acabado_name || g.name || 'Base',
                    hidden: !!g.hidden,
                    medidas_variants: (Array.isArray(g.medidas_variants) ? g.medidas_variants : []).map(v => {
                        const vMlas = (v.external_ids && Array.isArray(v.external_ids.ml))
                            ? v.external_ids.ml.map(x => String(x || '').trim().toUpperCase()).filter(Boolean)
                            : [];
                        // También detectar MLA dentro de v.link si external_ids.ml está vacío
                        if (vMlas.length === 0 && typeof v.link === 'string') {
                            const mLink = v.link.match(/MLA-?(\d+)/i);
                            if (mLink) vMlas.push('MLA' + mLink[1]);
                        }
                        return {
                            medida: v.medida || v.label || v.name || '',
                            price: (v.price === '' || v.price === null || v.price === undefined) ? '' : Number(v.price),
                            showPrice: v.showPrice !== false,
                            hidden: !!v.hidden,
                            default: !!v.default,
                            link: v.link || '',
                            mlIds: [...new Set(vMlas)]
                        };
                    })
                }));

                seen.set(String(p.id), {
                    id: String(p.id),
                    shortId: p.shortId || '',
                    title: p.title || '',
                    category: p.primaryCatId || catLabel,
                    image: typeof p.image === 'string' ? p.image : (Array.isArray(p.image) ? p.image[0] : 'img/logo_provisional.png'),
                    price: minPrice === Infinity ? 0 : minPrice,
                    mlIds: [...mlIds],
                    acabados_groups: acabados
                });
            });
        });

        res.json({
            success: true,
            webProducts: [...seen.values()],
            mlItems
        });
    } catch (e) {
        console.error('❌ Error en /api/ml-matcher/data:', e);
        res.status(500).json({ success: false, error: e.message });
    }
});

async function writeFileWithRetry(filePath, content, maxAttempts = 6) {
    let lastErr;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            fs.writeFileSync(filePath, content, 'utf8');
            return;
        } catch (err) {
            lastErr = err;
            const code = err && err.code;
            if (attempt < maxAttempts && (code === 'UNKNOWN' || code === 'EBUSY' || code === 'EPERM' || code === 'EACCES')) {
                await new Promise(r => setTimeout(r, 120 * attempt));
                continue;
            }
            // Último intento por archivo temporal + reemplazo si Windows mantiene bloqueo directo
            try {
                const tmpPath = `${filePath}.tmp-${Date.now()}`;
                fs.writeFileSync(tmpPath, content, 'utf8');
                fs.renameSync(tmpPath, filePath);
                return;
            } catch (tmpErr) {
                throw lastErr;
            }
        }
    }
    throw lastErr;
}

app.post('/api/ml-matcher/save', async (req, res) => {
    try {
        const linksByWebId = (req.body && req.body.linksByWebId) || {};
        const prodJsPath = path.join(ROOT_DIR, 'js', 'data', 'products-data.js');
        const rawJs = fs.readFileSync(prodJsPath, 'utf8');
        const cats = (new Function(rawJs + '; return productsData;'))();

        const updatedIds = new Set();
        cats.forEach(cat => {
            if (!cat || !Array.isArray(cat.products)) return;
            cat.products.forEach(p => {
                if (!p || !p.id) return;
                const pid = String(p.id);
                if (!Object.prototype.hasOwnProperty.call(linksByWebId, pid)) return;
                const newMlas = Array.isArray(linksByWebId[pid])
                    ? [...new Set(linksByWebId[pid].map(x => String(x || '').trim().toUpperCase()).filter(Boolean))]
                    : [];
                // Preservar los MLAU... que ya existían, reemplazar los MLA... por la selección exacta del usuario
                const existingMlau = (p.external_ids && Array.isArray(p.external_ids.ml))
                    ? p.external_ids.ml.filter(x => /^MLAU/i.test(String(x)))
                    : [];
                if (!p.external_ids) p.external_ids = {};
                p.external_ids.ml = [...new Set([...newMlas, ...existingMlau])];
                updatedIds.add(pid);
            });
        });

        await writeFileWithRetry(prodJsPath, 'const productsData = ' + JSON.stringify(cats, null, 4) + ';\n');

        // Sincronizar también en data/products/**/*.json
        let jsonUpdated = 0;
        const walkProducts = (dir) => {
            if (!fs.existsSync(dir)) return;
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) walkProducts(full);
                else if (entry.name.endsWith('.json')) {
                    try {
                        const d = JSON.parse(fs.readFileSync(full, 'utf8'));
                        if (d && d.id && Object.prototype.hasOwnProperty.call(linksByWebId, String(d.id))) {
                            const newMlas = Array.isArray(linksByWebId[String(d.id)])
                                ? [...new Set(linksByWebId[String(d.id)].map(x => String(x || '').trim().toUpperCase()).filter(Boolean))]
                                : [];
                            const existingMlau = (d.external_ids && Array.isArray(d.external_ids.ml))
                                ? d.external_ids.ml.filter(x => /^MLAU/i.test(String(x)))
                                : [];
                            if (!d.external_ids) d.external_ids = {};
                            d.external_ids.ml = [...new Set([...newMlas, ...existingMlau])];
                            fs.writeFileSync(full, JSON.stringify(d, null, 2), 'utf8');
                            jsonUpdated++;
                        }
                    } catch (_) {}
                }
            }
        };
        walkProducts(path.join(ROOT_DIR, 'data', 'products'));

        console.log(`🔗 [ML Matcher] Guardadas vinculaciones para ${updatedIds.size} productos (${jsonUpdated} fichas JSON).`);
        res.json({ success: true, updatedProducts: updatedIds.size, jsonUpdated });
    } catch (e) {
        console.error('❌ Error en /api/ml-matcher/save:', e);
        res.status(500).json({ success: false, error: e.message });
    }
});

app.post('/api/ml-matcher/delete-ml', (req, res) => {
    try {
        const rawIds = (req.body && Array.isArray(req.body.itemIds)) ? req.body.itemIds : [];
        const toDelete = new Set(rawIds.map(x => String(x || '').trim().toUpperCase()).filter(Boolean));
        if (toDelete.size === 0) {
            return res.json({ success: true, removedCount: 0 });
        }
        const mlCachePath = path.join(__dirname, 'ml-excel-cache.json');
        const mlItems = fs.existsSync(mlCachePath)
            ? JSON.parse(fs.readFileSync(mlCachePath, 'utf8'))
            : [];
        const before = mlItems.length;
        const filtered = mlItems.filter(m => !toDelete.has(String(m.item_id || '').trim().toUpperCase()));
        fs.writeFileSync(mlCachePath, JSON.stringify(filtered, null, 2), 'utf8');
        const removedCount = before - filtered.length;
        console.log(`🗑️ [ML Matcher] Eliminadas ${removedCount} publicaciones del listado ML (quedan ${filtered.length}).`);
        res.json({ success: true, removedCount, remaining: filtered.length });
    } catch (e) {
        console.error('❌ Error en /api/ml-matcher/delete-ml:', e);
        res.status(500).json({ success: false, error: e.message });
    }
});

app.post('/api/ml-matcher/save-variants', async (req, res) => {
    try {
        const variantsByWebId = (req.body && req.body.variantsByWebId) || {};
        const prodJsPath = path.join(ROOT_DIR, 'js', 'data', 'products-data.js');
        const rawJs = fs.readFileSync(prodJsPath, 'utf8');
        const cats = (new Function(rawJs + '; return productsData;'))();

        const mergeAcabados = (existingGroups, incomingGroups, productCover) => {
            const oldGroups = Array.isArray(existingGroups) ? existingGroups : [];
            const defaultCover = (oldGroups[0] && oldGroups[0].cover_image) || productCover || 'img/logo_provisional.png';
            const defaultImages = (oldGroups[0] && Array.isArray(oldGroups[0].images_list) && oldGroups[0].images_list.length)
                ? [...oldGroups[0].images_list]
                : [defaultCover];

            return (Array.isArray(incomingGroups) ? incomingGroups : []).map((incG, gIdx) => {
                const matchOldG = oldGroups.find(og => (og.acabado_name || og.name || '') === incG.acabado_name) || oldGroups[gIdx] || {};
                const oldVars = Array.isArray(matchOldG.medidas_variants) ? matchOldG.medidas_variants : [];

                const mergedVars = (Array.isArray(incG.medidas_variants) ? incG.medidas_variants : []).map((incV, vIdx) => {
                    const cleanMlas = Array.isArray(incV.mlIds)
                        ? [...new Set(incV.mlIds.map(x => String(x || '').trim().toUpperCase()).filter(Boolean))]
                        : [];
                    const primaryMla = cleanMlas.find(x => /^MLA\d+$/i.test(x)) || '';
                    const matchOldV = oldVars.find(ov => (ov.medida || ov.label || '') === incV.medida)
                        || (primaryMla ? oldVars.find(ov => ov.external_ids && Array.isArray(ov.external_ids.ml) && ov.external_ids.ml.includes(primaryMla)) : null)
                        || {};

                    const priceVal = (incV.price === '' || incV.price === null || incV.price === undefined)
                        ? ''
                        : (Number(incV.price) || 0);
                    const linkVal = incV.link
                        || matchOldV.link
                        || (primaryMla ? `https://articulo.mercadolibre.com.ar/${primaryMla.replace(/^MLA/, 'MLA-')}` : '');

                    return {
                        ...matchOldV,
                        medida: String(incV.medida || '').trim() || 'Estándar',
                        link: linkVal,
                        default: !!incV.default || (gIdx === 0 && vIdx === 0 && !incG.medidas_variants.some(x => x.default)),
                        hidden: !!incV.hidden,
                        linkLabel: matchOldV.linkLabel || '',
                        iconType: matchOldV.iconType || 'local_shipping',
                        highlight: !!matchOldV.highlight,
                        price: priceVal,
                        cost_price: Number(matchOldV.cost_price) || (typeof priceVal === 'number' ? priceVal : 0),
                        legend: matchOldV.legend || '',
                        showPrice: typeof priceVal === 'number' && priceVal > 0 ? (incV.showPrice !== false) : false,
                        logisticaEnabled: matchOldV.logisticaEnabled !== false,
                        external_ids: {
                            ...(matchOldV.external_ids || {}),
                            ml: cleanMlas
                        }
                    };
                });

                return {
                    ...matchOldG,
                    acabado_name: String(incG.acabado_name || 'Natural').trim() || 'Natural',
                    description: matchOldG.description || '',
                    cover_image: matchOldG.cover_image || defaultCover,
                    images_list: (Array.isArray(matchOldG.images_list) && matchOldG.images_list.length) ? matchOldG.images_list : defaultImages,
                    hidden: !!incG.hidden,
                    medidas_variants: mergedVars
                };
            });
        };

        const updatedIds = new Set();
        cats.forEach(cat => {
            if (!cat || !Array.isArray(cat.products)) return;
            cat.products.forEach(p => {
                if (!p || !p.id) return;
                const pid = String(p.id);
                if (!Object.prototype.hasOwnProperty.call(variantsByWebId, pid)) return;
                const cover = typeof p.image === 'string' ? p.image : (Array.isArray(p.image) ? p.image[0] : 'img/logo_provisional.png');
                p.acabados_groups = mergeAcabados(p.acabados_groups, variantsByWebId[pid], cover);
                // Asegurar que p.external_ids.ml incluya todos los MLA presentes en sus variantes
                const allMlas = new Set((p.external_ids && Array.isArray(p.external_ids.ml)) ? p.external_ids.ml : []);
                p.acabados_groups.forEach(g => (g.medidas_variants || []).forEach(v => {
                    (v.external_ids && Array.isArray(v.external_ids.ml) ? v.external_ids.ml : []).forEach(id => allMlas.add(id));
                }));
                if (!p.external_ids) p.external_ids = {};
                p.external_ids.ml = [...allMlas];
                updatedIds.add(pid);
            });
        });

        await writeFileWithRetry(prodJsPath, 'const productsData = ' + JSON.stringify(cats, null, 4) + ';\n');

        let jsonUpdated = 0;
        const walkProducts = async (dir) => {
            if (!fs.existsSync(dir)) return;
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) await walkProducts(full);
                else if (entry.name.endsWith('.json')) {
                    try {
                        const d = JSON.parse(fs.readFileSync(full, 'utf8'));
                        if (d && d.id && Object.prototype.hasOwnProperty.call(variantsByWebId, String(d.id))) {
                            const cover = typeof d.image === 'string' ? d.image : (Array.isArray(d.image) ? d.image[0] : 'img/logo_provisional.png');
                            d.acabados_groups = mergeAcabados(d.acabados_groups, variantsByWebId[String(d.id)], cover);
                            const allMlas = new Set((d.external_ids && Array.isArray(d.external_ids.ml)) ? d.external_ids.ml : []);
                            d.acabados_groups.forEach(g => (g.medidas_variants || []).forEach(v => {
                                (v.external_ids && Array.isArray(v.external_ids.ml) ? v.external_ids.ml : []).forEach(id => allMlas.add(id));
                            }));
                            if (!d.external_ids) d.external_ids = {};
                            d.external_ids.ml = [...allMlas];
                            await writeFileWithRetry(full, JSON.stringify(d, null, 2));
                            jsonUpdated++;
                        }
                    } catch (_) {}
                }
            }
        };
        await walkProducts(path.join(ROOT_DIR, 'data', 'products'));

        console.log(`🧩 [ML Matcher] Variantes guardadas para ${updatedIds.size} productos (${jsonUpdated} fichas JSON).`);
        res.json({ success: true, updatedProducts: updatedIds.size, jsonUpdated });
    } catch (e) {
        console.error('❌ Error en /api/ml-matcher/save-variants:', e);
        res.status(500).json({ success: false, error: e.message });
    }
});

// API Endpoint to build and publish to GitHub Pages
app.post('/api/publish-github', async (req, res) => {
    // Verificar que la petición provenga de la PC local (localhost) o de la red local (LAN)
    const clientIp = req.ip || req.connection.remoteAddress || '';
    const cleanIp = clientIp.replace(/^.*:/, ''); // Extraer IPv4 de ::ffff:192.168.x.x
    const isLocalAccess = clientIp === '127.0.0.1' || clientIp === '::1' || clientIp.endsWith('127.0.0.1') || cleanIp === '127.0.0.1' || cleanIp.startsWith('192.168.') || cleanIp.startsWith('10.') || cleanIp.startsWith('172.');
    
    if (!isLocalAccess) {
        console.warn(`⚠️ Intento de publicación denegado desde IP externa: ${clientIp}`);
        return res.status(403).json({ 
            success: false, 
            message: 'Acceso denegado. La publicación a GitHub solo se puede realizar desde la PC local o red local.' 
        });
    }

    console.log('🚀 Iniciando publicación a GitHub...');
    const { exec } = require('child_process');
    const execPromise = (cmd, options = {}) => {
        return new Promise((resolve, reject) => {
            const opts = Object.assign({ cwd: ROOT_DIR, timeout: 120000, env: process.env }, options);
            exec(cmd, opts, (error, stdout, stderr) => {
                if (error) {
                    reject({ error, stdout, stderr });
                } else {
                    resolve({ stdout, stderr });
                }
            });
        });
    };

    // Helper para remover el archivo de bloqueo lock de Git si quedó varado
    const cleanGitLock = () => {
        try {
            // Si hay un proceso git colgado en Windows, forzar su cierre para liberar el lock
            const { execSync } = require('child_process');
            execSync('taskkill /F /IM git.exe /IM git-credential-manager.exe /IM git-remote-https.exe /T 2>nul || exit 0', { shell: 'cmd.exe' });
        } catch (e) {}

        const lockFilePath = path.join(ROOT_DIR, '.git', 'index.lock');
        if (fs.existsSync(lockFilePath)) {
            try { fs.unlinkSync(lockFilePath); } catch (e) {}
        }
    };

    try {
        // Paso 1: Compilar
        console.log('1. Compilando la web...');
        await execPromise('node _dev/build.js');

        // Paso 2: Staging de archivos (limpiando lock file si quedó bloqueado)
        console.log('2. Staging files...');
        cleanGitLock();
        await execPromise('git add .');

        // Paso 3: Comprobar si hay cambios para hacer commit
        cleanGitLock();
        const { stdout: statusOut } = await execPromise('git status --porcelain');
        
        if (statusOut.trim().length > 0) {
            console.log('3. Guardando cambios (commit)...');
            cleanGitLock();
            await execPromise('git commit -m "Actualización desde Panel de Administración"');
        } else {
            console.log('3. No hay cambios pendientes para guardar (omitiendo commit).');
        }

        // Paso 4: Subir a GitHub
        console.log('4. Subiendo cambios a GitHub (push)...');
        cleanGitLock();
        const { stdout: pushOut } = await execPromise('git push');
        
        console.log('✅ Publicación a GitHub completada exitosamente.');
        res.json({ 
            success: true, 
            message: 'Web compilada y publicada exitosamente en GitHub Pages.',
            details: pushOut
        });

    } catch (errObj) {
        console.error('❌ Error en la publicación:', errObj);
        let errMsg = errObj.error ? errObj.error.message : (typeof errObj === 'string' ? errObj : 'Error desconocido');
        const errDetails = (errObj.stderr || errObj.stdout || '').toString();

        if (errDetails.includes('could not read Username') || errDetails.includes('terminal prompts disabled') || errDetails.includes('Permission denied') || errDetails.includes('Authentication failed')) {
            errMsg = '🔑 Git requiere autenticación con tu cuenta de GitHub. Abrí una consola/CMD en tu PC y ejecutá "git push" manualmente una vez para iniciar sesión o guardar tus credenciales.';
        } else if (errObj.error && errObj.error.killed) {
            errMsg = '⏳ La subida a GitHub excedió el tiempo máximo de espera. Verificá tu conexión a Internet.';
        }

        res.status(500).json({ 
            success: false, 
            message: errMsg, 
            error: errMsg,
            details: errDetails
        });
    }
});

// Archivo físico para almacenar conteo de vistas
const VIEWS_FILE = path.join(__dirname, 'views-stats.json');

// Helper para leer vistas
const readViewsStats = () => {
    try {
        if (fs.existsSync(VIEWS_FILE)) {
            return JSON.parse(fs.readFileSync(VIEWS_FILE, 'utf8'));
        }
    } catch (e) {
        console.error('❌ Error leyendo views-stats.json:', e);
    }
    return {};
};

// Helper para guardar vistas
const saveViewsStats = (stats) => {
    try {
        fs.writeFileSync(VIEWS_FILE, JSON.stringify(stats, null, 2), 'utf8');
    } catch (e) {
        console.error('❌ Error guardando views-stats.json:', e);
    }
};

// API Endpoint para obtener el mapa de vistas
app.get('/api/views', (req, res) => {
    res.json(readViewsStats());
});

// API Endpoints para transmisión de escáner remoto en tiempo real (Celular -> PC)
let lastRemoteScanCode = null;
let lastRemoteScanTimestamp = 0;

app.post('/api/remote-scan', (req, res) => {
    const { code } = req.body || {};
    if (!code) {
        return res.status(400).json({ success: false, message: 'Código no provisto' });
    }
    lastRemoteScanCode = String(code).trim();
    lastRemoteScanTimestamp = Date.now();
    console.log(`📱 [Escáner Remoto] Recibido desde celular: ${lastRemoteScanCode}`);
    res.json({ success: true, code: lastRemoteScanCode, ts: lastRemoteScanTimestamp });
});

app.get('/api/remote-scan/poll', (req, res) => {
    const since = parseInt(req.query.since) || 0;
    if (lastRemoteScanTimestamp > since && lastRemoteScanCode) {
        return res.json({ success: true, code: lastRemoteScanCode, ts: lastRemoteScanTimestamp });
    }
    res.json({ success: false, code: null, ts: lastRemoteScanTimestamp });
});

// API Endpoint para registrar una visita de un producto
app.post('/api/products/view', (req, res) => {
    const { productId } = req.body;
    if (!productId) {
        return res.status(400).json({ success: false, message: 'productId es requerido.' });
    }
    
    const stats = readViewsStats();
    stats[productId] = (stats[productId] || 0) + 1;
    saveViewsStats(stats);
    
    res.json({ success: true, views: stats[productId] });
});

// API Endpoint para guardar tarifas de envíos en disco (js/shipping-config.js)
app.post('/api/save-shipping-full', (req, res) => {
    try {
        const fullData = req.body;
        if (!fullData || typeof fullData !== 'object') {
            return res.status(400).json({ success: false, message: 'Datos de envío no válidos.' });
        }
        const fileContent = '// js/shipping-config.js\nwindow.sessionShippingFullData = ' + JSON.stringify(fullData, null, 4) + ';\n';
        fs.writeFileSync(shippingConfigDbPath, fileContent, 'utf8');
        console.log('✅ Tarifas de envío guardadas exitosamente en js/shipping-config.js');
        res.json({ success: true, message: 'Tarifas guardadas exitosamente.' });
    } catch (e) {
        console.error('❌ Error guardando tarifas de envío:', e);
        res.status(500).json({ success: false, message: 'Error interno al guardar tarifas.' });
    }
});

// API Endpoint to upload an image
app.post('/api/upload-image', upload.single('image'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: 'No se subió ningún archivo.' });
        }

        // Optimizar la imagen subida en caliente sin agregar márgenes blancos (respeta 3:2 -> 1200x800 exacto)
        try {
            const inputBuffer = fs.readFileSync(req.file.path);
            const processedBuffer = await sharp(inputBuffer)
                .rotate()
                .resize({
                    width: 1200,
                    height: 1200,
                    fit: 'inside',
                    withoutEnlargement: true
                })
                .webp({ quality: 85 })
                .toBuffer();
            
            fs.writeFileSync(req.file.path, processedBuffer);
            try {
                const { generateThumbForFile } = require('./generate-thumbs');
                await generateThumbForFile(req.file.path, true);
            } catch (e) {}
            console.log(`✨ Imagen subida optimizada sin márgenes blancos (WebP + miniatura): ${req.file.path}`);
        } catch (sharpError) {
            console.error('⚠️ Error al optimizar la imagen con Sharp:', sharpError.message);
        }

        const rubroFolder = (sanitizeFolderName(req.body.rubro) || 'carpinteria').toLowerCase();
        const catFolder = (sanitizeFolderName(req.body.category) || 'general').toLowerCase();
        const prodFolder = sanitizeFolderName(req.body.title).toLowerCase();
        
        let publicPath = `img/${rubroFolder}/categorias/${catFolder}/`;
        if (prodFolder) publicPath += `${prodFolder}/`;
        
        const imagePath = publicPath + req.file.filename;
        
        console.log(`✅ Imagen subida: ${imagePath}`);
        // Return the relative path
        res.json({ success: true, imagePath: imagePath });
    } catch (error) {
        console.error('❌ Error subiendo imagen:', error);
        res.status(500).json({ success: false, message: 'Error subiendo la imagen.' });
    }
});

app.post('/api/categories/edit', upload.single('image'), async (req, res) => {
    try {
        const { id, oldName, newName, currentImageUrl, rubro } = req.body;
        
        const rubroFolder = rubro && rubro !== 'carpinteria' ? sanitizeFolderName(rubro) : '';
        const oldFolder = sanitizeFolderName(oldName);
        const newFolder = sanitizeFolderName(newName);
        
        const oldDirPath = rubroFolder 
            ? path.join(ROOT_DIR, 'img', rubroFolder, oldFolder)
            : path.join(ROOT_DIR, 'img', oldFolder);
            
        const newDirPath = rubroFolder 
            ? path.join(ROOT_DIR, 'img', rubroFolder, newFolder)
            : path.join(ROOT_DIR, 'img', newFolder);

        // CASO 1: Si el nombre cambió, renombramos la carpeta física (tenga o no nueva foto)
        if (oldFolder !== newFolder && fs.existsSync(oldDirPath)) {
            fs.renameSync(oldDirPath, newDirPath);
        }

        const publicPath = rubroFolder ? `img/${rubroFolder}/${newFolder}/` : `img/${newFolder}/`;
        let finalImageUrl = currentImageUrl; 

        // Si el nombre de la carpeta cambió, actualizamos la ruta base de la imagen vieja
        if (oldFolder !== newFolder && currentImageUrl) {
            const oldImgPrefix = rubroFolder ? `img/${rubroFolder}/${oldFolder}/` : `img/${oldFolder}/`;
            const newImgPrefix = rubroFolder ? `img/${rubroFolder}/${newFolder}/` : `img/${newFolder}/`;
            finalImageUrl = currentImageUrl.replace(oldImgPrefix, newImgPrefix);
        }

        // CASO 2: Si el usuario SÍ subió una nueva foto de portada
        if (req.file) {
            // Optimizar la portada de la categoría sin agregar márgenes blancos
            try {
                const inputBuffer = fs.readFileSync(req.file.path);
                const processedBuffer = await sharp(inputBuffer)
                    .rotate()
                    .resize({
                        width: 1200,
                        height: 1200,
                        fit: 'inside',
                        withoutEnlargement: true
                    })
                    .webp({ quality: 85 })
                    .toBuffer();
                
                fs.writeFileSync(req.file.path, processedBuffer);
                console.log(`✨ Portada de categoría optimizada sin márgenes blancos (WebP): ${req.file.path}`);
            } catch (sharpError) {
                console.error('⚠️ Error al optimizar portada de categoría con Sharp:', sharpError.message);
            }

            const finalImgName = `portada-${Date.now()}-${req.file.originalname.replace(/\s+/g, '_')}`;
            const finalImgPath = path.join(newDirPath, finalImgName);
            
            if (!fs.existsSync(newDirPath)){
                fs.mkdirSync(newDirPath, { recursive: true });
            }

            // Multer la deja temporalmente en el destino asignado; la renombramos
            fs.renameSync(req.file.path, finalImgPath);
            try {
                const { generateThumbForFile } = require('./generate-thumbs');
                await generateThumbForFile(finalImgPath);
            } catch (e) {}
            finalImageUrl = publicPath + finalImgName;
        }

        res.json({
            success: true,
            newFolderName: newFolder,
            imageUrl: finalImageUrl 
        });
    } catch (error) {
        console.error('❌ Error editando categoría:', error);
        res.status(500).json({ success: false, message: 'Error editando la categoría.' });
    }
});

app.post('/api/products/delete', (req, res) => {
    try {
        const { id, title, category, rubro } = req.body;
        
        const rubroFolder = rubro && rubro !== 'carpinteria' ? sanitizeFolderName(rubro) : '';
        const catFolder = sanitizeFolderName(category);
        const prodFolder = sanitizeFolderName(title);

        if (catFolder && prodFolder) {
            const productDirPath = rubroFolder
                ? path.join(ROOT_DIR, 'img', rubroFolder, catFolder, prodFolder)
                : path.join(ROOT_DIR, 'img', catFolder, prodFolder);

            // REGLA DE ORO: Borrado físico recursivo de la carpeta del producto
            if (fs.existsSync(productDirPath)) {
                fs.rmSync(productDirPath, { recursive: true, force: true });
                console.log(`🧹 Éxito: Carpeta física de producto eliminada: ${productDirPath}`);
            }
        }

        // Eliminar también cualquier ficha individual p-{id}.json en data/products y docs/data/products
        if (id) {
            removeProductJsonFiles(String(id).trim());
        }

        res.json({ success: true, message: "Producto y archivos físicos eliminados con éxito." });
    } catch (error) {
        console.error('❌ Error eliminando producto:', error);
        res.status(500).json({ success: false, message: 'Error eliminando el producto.' });
    }
});

app.post('/api/categories/delete', (req, res) => {
    try {
        const { name, rubro } = req.body;
        const rubroFolder = rubro && rubro !== 'carpinteria' ? sanitizeFolderName(rubro) : '';
        const catFolder = sanitizeFolderName(name);

        if (catFolder) {
            const categoryDirPath = rubroFolder
                ? path.join(ROOT_DIR, 'img', rubroFolder, catFolder)
                : path.join(ROOT_DIR, 'img', catFolder);

            // REGLA DE ORO: Borrado físico recursivo de la carpeta madre de la categoría
            if (fs.existsSync(categoryDirPath)) {
                fs.rmSync(categoryDirPath, { recursive: true, force: true });
                console.log(`🧹 Carpeta de categoría eliminada con todo su contenido: ${categoryDirPath}`);
            }
        }

        res.json({ success: true, message: "Categoría y árbol de archivos eliminados." });
    } catch (error) {
        console.error('❌ Error eliminando categoría:', error);
        res.status(500).json({ success: false, message: 'Error eliminando la categoría.' });
    }
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// MANTENIMIENTO: Limpiar huérfanos y convertir todo a WebP
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
app.post('/api/maintenance/clean-and-convert', async (req, res) => {
    const log = [];
    const databasePath = path.join(ROOT_DIR, 'js', 'data', 'products-data.js');
    const imgDir       = path.join(ROOT_DIR, 'img');

    try {
        // ── 1. Leer y parsear products-data.js ──
        const rawFile = fs.readFileSync(databasePath, 'utf8');
        // El archivo tiene el formato: const productsData = [...JSON...];
        const jsonStr = rawFile
            .replace(/^\s*const\s+productsData\s*=\s*/, '')
            .replace(/;\s*$/, '')
            .trim();
        const productsData = JSON.parse(jsonStr);

        // ── 2. Mapear rutas activas en la BD y normalizar extensiones a .webp ──
        const validWebpPaths = new Set();

        function normalizeToWebP(route) {
            if (!route || typeof route !== 'string') return route;
            // Ignorar rutas externas (http/https) o data URLs
            if (route.startsWith('http') || route.startsWith('data:')) return route;
            const parsed = path.parse(route);
            const newRoute = (parsed.dir ? parsed.dir + '/' : '') + parsed.name + '.webp';
            validWebpPaths.add(newRoute);
            return newRoute;
        }

        productsData.forEach(category => {
            category.image = normalizeToWebP(category.image);
            (category.products || []).forEach(product => {
                (product.acabados_groups || []).forEach(group => {
                    group.cover_image  = normalizeToWebP(group.cover_image);
                    group.images_list  = (group.images_list || []).map(normalizeToWebP);
                });
            });
        });

        // ── 2b. Mapear y normalizar rutas en site-config.js ──
        const configPath = path.join(ROOT_DIR, 'js', 'data', 'site-config.js');
        let siteConfig = null;
        if (fs.existsSync(configPath)) {
            try {
                const rawConfig = fs.readFileSync(configPath, 'utf8');
                const configJsonStr = rawConfig
                    .replace(/^\s*window\.siteConfig\s*=\s*/, '')
                    .replace(/;\s*$/, '')
                    .trim();
                siteConfig = JSON.parse(configJsonStr);
            } catch (err) {
                log.push(`⚠️ Error leyendo/parseando site-config.js: ${err.message}`);
            }
        }

        if (siteConfig) {
            // Recorrer recursivamente y normalizar cualquier cadena que empiece con "img/"
            function normalizeConfigImages(obj) {
                if (!obj || typeof obj !== 'object') return;
                for (const key in obj) {
                    if (typeof obj[key] === 'string' && obj[key].startsWith('img/')) {
                        obj[key] = normalizeToWebP(obj[key]);
                    } else if (typeof obj[key] === 'object') {
                        normalizeConfigImages(obj[key]);
                    }
                }
            }
            normalizeConfigImages(siteConfig);
        }

        // ── 2c. Extraer archivos protegidos de html, css y js en el raíz del proyecto ──
        const protectedPaths = new Set();
        try {
            const rootFiles = fs.readdirSync(ROOT_DIR);
            for (const file of rootFiles) {
                const ext = path.extname(file).toLowerCase();
                if (['.html', '.css', '.js'].includes(ext) && file !== 'products-data.js' && file !== 'site-config.js') {
                    const content = fs.readFileSync(path.join(ROOT_DIR, file), 'utf8');
                    const matches = content.match(/img\/[a-zA-Z0-9_\-\.\/]+/g);
                    if (matches) {
                        matches.forEach(match => {
                            const cleanMatch = match.replace(/['"\)\(;,>]/g, '').trim();
                            protectedPaths.add(cleanMatch);
                        });
                    }
                }
            }
        } catch (err) {
            log.push(`⚠️ Error escaneando archivos estáticos para protección: ${err.message}`);
        }

        // ── 3. Escanear todos los archivos físicos en img/ ──
        const allFilesOnDisk = [];

        async function scanDir(dir) {
            if (!await fse.pathExists(dir)) return;
            const entries = await fse.readdir(dir);
            for (const entry of entries) {
                const fullPath = path.join(dir, entry);
                const stat     = await fse.stat(fullPath);
                if (stat.isDirectory()) {
                    await scanDir(fullPath);
                } else {
                    const ext = path.extname(entry).toLowerCase();
                    // Solo procesar archivos de imagen
                    if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'].includes(ext)) {
                        allFilesOnDisk.push({
                            absolute:      fullPath,
                            relative:      path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/'),
                            ext:           ext,
                            nameWithoutExt: path.parse(fullPath).name,
                            dir:           path.dirname(fullPath)
                        });
                    }
                }
            }
        }
        await scanDir(imgDir);

        // ── 4. Comparar y actuar ──
        let convertedCount = 0;
        let deletedCount   = 0;
        let keptCount      = 0;

        for (const file of allFilesOnDisk) {
            // La ruta webp equivalente a este archivo físico (relativa al root del proyecto)
            const equivalentWebpRelative = path.relative(
                ROOT_DIR,
                path.join(file.dir, file.nameWithoutExt + '.webp')
            ).replace(/\\/g, '/');

            const isInDB  = validWebpPaths.has(equivalentWebpRelative);
            const isWebP  = file.ext === '.webp';
            const isRootImg = file.dir === imgDir;
            const isProtected = isRootImg || protectedPaths.has(file.relative);

            if (isProtected) {
                // Mantener intacto sin borrar ni convertir (a menos que esté también en DB)
                keptCount++;
                log.push(`🛡️ PROTEGIDO: ${file.relative}`);
            } else if (isInDB && isWebP) {
                // CASO 3: En uso y ya es WebP → mantener intacto
                keptCount++;
                log.push(`✅ OK:        ${file.relative}`);

            } else if (isInDB && !isWebP) {
                // CASO 1: En uso pero formato viejo → convertir a WebP y eliminar original
                const targetWebpPath = path.join(file.dir, file.nameWithoutExt + '.webp');
                try {
                    await sharp(file.absolute)
                        .webp({ quality: 80 })
                        .toFile(targetWebpPath);
                    await fse.remove(file.absolute);
                    convertedCount++;
                    log.push(`🔄 Convertido: ${file.relative}  →  ...${file.nameWithoutExt}.webp`);
                } catch (err) {
                    log.push(`⚠️  Error convirtiendo ${file.relative}: ${err.message}`);
                }

            } else {
                // CASO 2: Huérfano (no está en la BD ni protegido) → eliminar
                try {
                    await fse.remove(file.absolute);
                    deletedCount++;
                    log.push(`🗑️ Eliminado:  ${file.relative}`);
                } catch (err) {
                    log.push(`⚠️  Error eliminando ${file.relative}: ${err.message}`);
                }
            }
        }

        // ── 5. Guardar bases de datos unificadas ──
        const updatedContent = `const productsData = ${JSON.stringify(productsData, null, 4)};
`;
        await fse.writeFile(databasePath, updatedContent, 'utf8');
        log.push(`\n💾 products-data.js actualizado con rutas .webp unificadas.`);

        if (siteConfig) {
            const fileContent = '// js/site-config.js\n// --- SITE CONFIGURATION DATABASE ---\n// Overwritten automatically by the Node server. DO NOT EDIT MANUALLY.\n\nwindow.siteConfig = ' + JSON.stringify(siteConfig, null, 4) + ';\n';
            await fse.writeFile(configPath, fileContent, 'utf8');
            log.push(`💾 site-config.js actualizado con rutas .webp unificadas.`);
        }

        console.log('\n🧹 MANTENIMIENTO COMPLETADO:\n' + log.join('\n'));

        res.status(200).json({
            success: true,
            summary: {
                imagenes_mantenidas:   keptCount,
                convertidas_a_webp:    convertedCount,
                huerfanos_eliminados:  deletedCount
            },
            log
        });

    } catch (error) {
        console.error('❌ Error en mantenimiento:', error);
        res.status(500).json({ success: false, error: error.message, log });
    }
});

// --- ENDPOINTS PARA PEDIDOS AUTÓNOMOS ---

// ordersDbPath is already declared at the top of the file

function getCalendarConfigServer() {
    const cfg = getOrdersConfig();
    const cal = (cfg && cfg.calendar && typeof cfg.calendar === 'object') ? cfg.calendar : defaultOrdersConfig.calendar;
    const workingDays = Array.isArray(cal.workingDays) && cal.workingDays.length > 0 ? cal.workingDays.map(Number) : [1, 2, 3, 4, 5];
    const cutoffHour = Number.isFinite(Number(cal.cutoffHour)) ? Number(cal.cutoffHour) : 14;
    const holidays = Array.isArray(cal.holidays) ? cal.holidays : [];
    return { workingDays, cutoffHour, holidays };
}

function isNonWorkingDateServer(d, cal) {
    const c = cal || getCalendarConfigServer();
    if (!c.workingDays.includes(d.getDay())) return true;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const iso = `${y}-${m}-${day}`;
    const mmdd = `${m}-${day}`;
    return c.holidays.some(h => {
        if (!h || !h.date) return false;
        const hDate = String(h.date).trim();
        if (hDate === iso) return true;
        if (h.recurring && hDate.length >= 10 && hDate.slice(5, 10) === mmdd) return true;
        return false;
    });
}

function calculateEstimatedReadyDate(startDateStr, prepDaysMin, prepDaysMax) {
    if (typeof prepDaysMax === 'undefined') {
        prepDaysMax = prepDaysMin;
    }
    const cal = getCalendarConfigServer();
    let date = new Date(startDateStr);
    let hour = date.getHours();
    
    // Regla de corte: si se carga a partir de la hora de corte o es día no laborable / feriado,
    // el pedido empieza a correr el próximo día hábil desde las 00hs.
    let startOnNextBusinessDay = false;
    if (isNonWorkingDateServer(date, cal) || hour >= cal.cutoffHour) {
        startOnNextBusinessDay = true;
    }
    
    if (startOnNextBusinessDay) {
        let safety = 0;
        do {
            date.setDate(date.getDate() + 1);
            safety++;
        } while (isNonWorkingDateServer(date, cal) && safety < 365);
    }
    // El día siempre empieza desde las 00hs (día completo)
    date.setHours(0, 0, 0, 0);
    
    const actualStartDate = new Date(date);
    
    // Sumar días de preparación máximos (solo días hábiles según calendario configurado)
    let dateMax = new Date(actualStartDate);
    let daysToAdd = prepDaysMax;
    let safetyAdd = 0;
    while (daysToAdd > 0 && safetyAdd < 730) {
        safetyAdd++;
        dateMax.setDate(dateMax.getDate() + 1);
        if (!isNonWorkingDateServer(dateMax, cal)) {
            daysToAdd--;
        }
    }
    
    dateMax.setHours(23, 59, 0, 0);
    
    return {
        startDate: actualStartDate.toISOString(),
        estimatedReadyDate: dateMax.toISOString()
    };
}

function countBusinessDays(startDate, endDate) {
    let start = new Date(startDate);
    let end = new Date(endDate);
    if (start > end) return 0;
    
    const cal = getCalendarConfigServer();
    let count = 0;
    let temp = new Date(start);
    let safety = 0;
    while (temp <= end && safety < 1000) {
        safety++;
        if (!isNonWorkingDateServer(temp, cal)) {
            count++;
        }
        temp.setDate(temp.getDate() + 1);
    }
    return count;
}

function cleanExpiredOrders(orders) {
    // Regla desactivada: los pedidos confirmados ya no se eliminan automáticamente para conservar el historial de compras de los clientes.
    return { activeOrders: Array.isArray(orders) ? orders : [], expiredIds: [] };
}

function getSocialLinks() {
    try {
        const configPath = path.join(ROOT_DIR, 'js', 'data', 'site-config.js');
        if (fs.existsSync(configPath)) {
            const rawFile = fs.readFileSync(configPath, 'utf8');
            const getLink = (name) => {
                const regex = new RegExp(`['"]?${name}['"]?\\s*:\\s*['"]([^'"]+)['"]`);
                const match = rawFile.match(regex);
                return match ? match[1] : '';
            };
            return {
                instagram: getLink('instagram'),
                tiktok: getLink('tiktok'),
                facebook: getLink('facebook'),
                whatsapp: getLink('whatsapp')
            };
        }
    } catch (e) {
        console.error('⚠️ Error parsing site-config.js for socialLinks:', e);
    }
    return { instagram: '', tiktok: '', facebook: '', whatsapp: '' };
}

function generateClientPage(order) {
    const pedidosDir = path.join(ROOT_DIR, 'pedidos');
    if (!fs.existsSync(pedidosDir)) {
        fs.mkdirSync(pedidosDir, { recursive: true });
    }
    
    const filePath = path.join(pedidosDir, `${order.id}.html`);
    const socialLinks = getSocialLinks();
    const ordersConfig = getOrdersConfig();
    
    const htmlContent = `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <title>Seguimiento de Pedido #${order.id} | LA TARIMA</title>
    
    <!-- Fonts & Icons -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0" />
    
    <!-- CSS -->
    <link rel="stylesheet" href="../css/style.css?v=25">
    
    <style>
        :root {
            --primary-hsl: 25, 30%, 45%;
            --primary-color: hsl(var(--primary-hsl));
            --surface-color: #ffffff;
            --bg-color: #faf9f6;
            --text-main: #0f172a;
            --text-muted: #64748b;
            --border-color: #e2e8f0;
            --radius-lg: 24px;
            --radius-md: 16px;
            --shadow-sm: 0 4px 18px rgba(0, 0, 0, 0.015);
            --shadow-md: 0 10px 30px rgba(0, 0, 0, 0.04);
        }
        
        body {
            font-family: 'Outfit', sans-serif;
            background: var(--bg-color);
            color: var(--text-main);
            margin: 0;
            padding: 0;
            display: flex;
            flex-direction: column;
            min-height: 100vh;
            overflow-y: auto !important;
            height: auto !important;
        }
        
        body.in-iframe {
            background: transparent !important;
            min-height: auto;
            overflow-y: auto !important;
            height: auto !important;
            padding: 55px 16px 40px 16px !important;
            box-sizing: border-box;
        }
        
        body.in-iframe .client-header,
        body.in-iframe .client-footer {
            display: none !important;
        }
        
        body.in-iframe .main-container {
            margin: 0 auto !important;
            padding: 0 !important;
            max-width: 100% !important;
        }
        
        body.in-iframe .order-card {
            border: none !important;
            box-shadow: none !important;
            background: transparent !important;
            margin-bottom: 1rem !important;
        }
        
        body.in-iframe .order-header {
            padding: 0.75rem 0 !important;
            background: transparent !important;
            border-bottom: 1px dashed var(--border-color) !important;
        }
        
        body.in-iframe .order-body {
            padding: 1.25rem 0 !important;
        }
        
        body.in-iframe .conditions-card {
            border: 1px solid var(--border-color) !important;
            box-shadow: none !important;
            background: rgba(0, 0, 0, 0.02) !important;
            padding: 1.25rem !important;
        }
        
        .client-header {
            background: var(--surface-color);
            border-bottom: 1.5px solid var(--border-color);
            padding: 1rem 1.5rem;
            display: flex;
            justify-content: space-between;
            align-items: center;
            box-shadow: var(--shadow-sm);
        }
        
        .logo-container {
            display: flex;
            align-items: center;
            gap: 10px;
            text-decoration: none;
            color: var(--text-main);
        }
        
        .logo-img {
            height: 38px;
            width: auto;
        }
        
        .logo-text {
            font-weight: 800;
            font-size: 1.25rem;
            letter-spacing: -0.5px;
        }
        
        .main-container {
            max-width: 750px;
            width: 100%;
            margin: 2rem auto;
            padding: 0 16px;
            box-sizing: border-box;
            flex-grow: 1;
        }
        
        body.in-iframe .main-container {
            margin: 0 auto;
            padding: 10px 0;
        }
        
        .order-card {
            background: var(--surface-color);
            border-radius: var(--radius-lg);
            border: 1.5px solid var(--border-color);
            box-shadow: var(--shadow-md);
            overflow: hidden;
            margin-bottom: 1.5rem;
        }
        
        .order-header {
            padding: 1.75rem;
            border-bottom: 1.5px solid var(--border-color);
            background: linear-gradient(135deg, rgba(180, 132, 108, 0.05) 0%, rgba(180, 132, 108, 0.01) 100%);
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            flex-wrap: wrap;
            gap: 1rem;
        }
        
        .order-title-block h1 {
            margin: 0 0 0.25rem 0;
            font-size: 1.4rem;
            font-weight: 800;
        }
        
        .order-number {
            color: var(--text-muted);
            font-size: 0.88rem;
            font-weight: 500;
        }
        
        .status-badge {
            padding: 0.5rem 1rem;
            border-radius: 50px;
            font-size: 0.82rem;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        
        .status-pendiente {
            background: #fef3c7;
            color: #d97706;
            border: 1px solid #fde68a;
        }
        
        .status-listo {
            background: #dcfce7;
            color: #15803d;
            border: 1px solid #bbf7d0;
            animation: pulse-green 2s infinite;
        }
        
        .status-entregado {
            background: #f1f5f9;
            color: #475569;
            border: 1px solid #e2e8f0;
        }
        
        @keyframes pulse-green {
            0% { box-shadow: 0 0 0 0 rgba(21, 128, 61, 0.4); }
            70% { box-shadow: 0 0 0 10px rgba(21, 128, 61, 0); }
            100% { box-shadow: 0 0 0 0 rgba(21, 128, 61, 0); }
        }
        
        .order-body {
            padding: 1.75rem;
        }
        
        .product-section {
            display: flex;
            gap: 1.5rem;
            margin-bottom: 2rem;
            flex-wrap: wrap;
        }
        
        .product-image {
            width: 150px;
            height: 150px;
            border-radius: var(--radius-md);
            object-fit: cover;
            border: 1.5px solid var(--border-color);
            background: #f5f2ee;
            flex-shrink: 0;
        }
        
        .product-info {
            flex: 1;
            min-width: 250px;
        }
        
        .product-info h2 {
            margin: 0 0 0.5rem 0;
            font-size: 1.25rem;
            font-weight: 700;
            color: var(--primary-color);
        }
        
        .product-desc {
            font-size: 0.92rem;
            line-height: 1.5;
            color: var(--text-muted);
            margin: 0;
            white-space: pre-line;
        }
        
        .payment-banner {
            background: #f8fafc;
            border: 1.5px solid var(--border-color);
            border-radius: var(--radius-md);
            padding: 1.25rem;
            margin-bottom: 2rem;
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
            gap: 1rem;
        }
        
        .payment-item {
            display: flex;
            flex-direction: column;
        }
        
        .payment-label {
            font-size: 0.76rem;
            font-weight: 700;
            text-transform: uppercase;
            color: var(--text-muted);
            letter-spacing: 0.5px;
            margin-bottom: 4px;
        }
        
        .payment-value {
            font-size: 1.15rem;
            font-weight: 800;
        }
        
        .payment-value.saldo {
            color: #e11d48;
        }
        
        .payment-value.pagado {
            color: #16a34a;
        }
        
        .section-title {
            font-size: 1rem;
            font-weight: 700;
            color: var(--text-main);
            margin-bottom: 1rem;
            display: flex;
            align-items: center;
            gap: 8px;
            border-bottom: 1px solid var(--border-color);
            padding-bottom: 0.5rem;
        }
        
        .timeline {
            display: flex;
            flex-direction: column;
            gap: 0.75rem;
            margin-bottom: 2rem;
        }
        
        .timeline-item {
            display: flex;
            gap: 1rem;
            position: relative;
            transition: all 0.25s ease;
        }
        
        .timeline-item::after {
            content: '';
            position: absolute;
            left: 20px;
            top: 40px;
            bottom: -20px;
            width: 2px;
            background: var(--border-color);
            z-index: 1;
        }
        
        .timeline-item:last-child::after {
            display: none;
        }
        
        /* Dias ya pasados: compactos y tenues */
        .timeline-item.completed {
            opacity: 0.55;
        }
        .timeline-item.completed .timeline-icon-wrapper {
            width: 30px;
            height: 30px;
            font-size: 14px;
        }
        .timeline-item.completed .timeline-icon-wrapper .material-symbols-outlined {
            font-size: 15px;
        }
        .timeline-item.completed .timeline-title {
            font-size: 0.78rem;
            font-weight: 500;
        }
        .timeline-item.completed .timeline-desc {
            font-size: 0.73rem;
        }
        .timeline-item.completed::after {
            left: 14px;
        }
        
        .timeline-icon-wrapper {
            width: 42px;
            height: 42px;
            border-radius: 50%;
            background: #f1f5f9;
            border: 2px solid var(--border-color);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 2;
            flex-shrink: 0;
            color: var(--text-muted);
            transition: all 0.3s ease;
        }
        
        .timeline-item.completed .timeline-icon-wrapper {
            background: #dcfce7;
            border-color: #22c55e;
            color: #15803d;
        }
        
        .timeline-item.active .timeline-icon-wrapper {
            background: rgba(180, 132, 108, 0.15);
            border-color: var(--primary-color);
            color: var(--primary-color);
            box-shadow: 0 0 0 4px rgba(180, 132, 108, 0.2);
            animation: pulse-active 1.5s infinite;
        }
        
        @keyframes pulse-active {
            0% { transform: scale(1); }
            50% { transform: scale(1.05); }
            100% { transform: scale(1); }
        }
        
        .timeline-item.weekend .timeline-icon-wrapper {
            background: #f8fafc;
            border-color: #cbd5e1;
            color: #94a3b8;
            border-style: dashed;
        }
        
        /* Hito: Fin de Fabricación */
        .timeline-item.milestone-ready .timeline-icon-wrapper {
            width: 48px;
            height: 48px;
            background: linear-gradient(135deg, #fef3c7, #fde68a);
            border-color: #f59e0b;
            border-width: 2.5px;
            color: #92400e;
            box-shadow: 0 0 0 4px rgba(245, 158, 11, 0.15);
        }
        .timeline-item.milestone-ready .timeline-icon-wrapper .material-symbols-outlined {
            font-size: 22px;
        }
        .timeline-item.milestone-ready .timeline-title {
            font-size: 1rem;
            font-weight: 800;
            color: #92400e;
        }
        .timeline-item.milestone-ready .timeline-desc {
            color: #b45309;
            font-weight: 500;
        }
        .timeline-item.milestone-ready::after {
            background: linear-gradient(to bottom, #f59e0b, var(--border-color));
        }
        
        /* Hito: Retiro / Despacho */
        .timeline-item.milestone-pickup .timeline-icon-wrapper {
            width: 52px;
            height: 52px;
            background: linear-gradient(135deg, rgba(180,132,108,0.15), rgba(180,132,108,0.3));
            border-color: var(--primary-color);
            border-width: 2.5px;
            color: var(--primary-color);
            box-shadow: 0 0 0 5px rgba(180, 132, 108, 0.15);
        }
        .timeline-item.milestone-pickup .timeline-icon-wrapper .material-symbols-outlined {
            font-size: 24px;
        }
        .timeline-item.milestone-pickup .timeline-title {
            font-size: 1.05rem;
            font-weight: 800;
            color: var(--primary-color);
        }
        .timeline-item.milestone-pickup .timeline-desc {
            color: var(--primary-color);
            font-weight: 600;
            font-size: 0.88rem;
        }
        .timeline-item.milestone-pickup::after {
            display: none;
        }

        /* Boton para expandir la lista de dias */
        .timeline-expand-btn {
            display: flex;
            align-items: center;
            gap: 8px;
            background: none;
            border: 1.5px dashed var(--border-color);
            border-radius: 20px;
            padding: 6px 16px;
            font-size: 0.82rem;
            color: var(--text-muted);
            cursor: pointer;
            margin: 0 0 0 56px;
            transition: all 0.2s ease;
            font-family: 'Outfit', sans-serif;
        }
        .timeline-expand-btn:hover {
            border-color: var(--primary-color);
            color: var(--primary-color);
            background: rgba(180, 132, 108, 0.05);
        }
        .timeline-expand-btn .material-symbols-outlined {
            font-size: 16px;
            transition: transform 0.3s ease;
        }
        .timeline-expand-btn.expanded .material-symbols-outlined {
            transform: rotate(180deg);
        }
        
        .timeline-content {
            flex: 1;
            padding-top: 8px;
        }
        
        .timeline-title {
            font-size: 0.95rem;
            font-weight: 700;
            margin: 0 0 2px 0;
        }
        
        .timeline-item.weekend .timeline-title {
            color: var(--text-muted);
            font-weight: 500;
        }
        
        .timeline-desc {
            font-size: 0.82rem;
            color: var(--text-muted);
            margin: 0;
        }
        
        .conditions-card {
            background: #fafafa;
            border: 1.5px solid var(--border-color);
            border-radius: var(--radius-md);
            padding: 1.5rem;
            font-size: 0.86rem;
            color: #475569;
            line-height: 1.6;
        }
        
        .conditions-card h3 {
            margin: 0 0 0.75rem 0;
            color: var(--text-main);
            font-weight: 700;
            font-size: 0.95rem;
        }
        
        .conditions-card ul {
            margin: 0;
            padding-left: 1.25rem;
        }
        
        .conditions-card li {
            margin-bottom: 0.5rem;
        }
        
        .client-footer {
            background: var(--surface-color);
            border-top: 1.5px solid var(--border-color);
            padding: 2rem 1.5rem;
            text-align: center;
            margin-top: auto;
        }
        
        .social-icons {
            display: flex;
            justify-content: center;
            gap: 15px;
            margin-bottom: 1rem;
        }
        
        .social-btn {
            width: 40px;
            height: 40px;
            border-radius: 50%;
            background: #f1f5f9;
            display: flex;
            align-items: center;
            justify-content: center;
            color: var(--text-main);
            text-decoration: none;
            transition: all 0.2s ease;
        }
        
        .social-btn:hover {
            background: var(--primary-color);
            color: white;
            transform: translateY(-2px);
        }
        
        .footer-text {
            font-size: 0.82rem;
            color: var(--text-muted);
        }
        
        @media (max-width: 500px) {
            .product-section {
                flex-direction: column;
                align-items: center;
                text-align: center;
            }
            .product-image {
                width: 100%;
                max-width: 200px;
                height: 200px;
            }
        }
    </style>
</head>
<body>
    
    <script>
        (function () {
            if (window.self === window.top) {
                var q = window.location.search;
                var orderId = "${order.id}";
                var p = window.location.origin + window.location.pathname.replace(/\\/pedidos\\/[^\\/]+$/, "/?view=pedidos&id=" + orderId);
                window.location.replace(q ? p + "&" + q.substring(1) : p);
                return;
            }
            document.body.classList.add('in-iframe');
            
            if (window.parent && window.parent.document.body) {
                document.body.className = window.parent.document.body.className + ' in-iframe';
            }
        })();
    </script>

    <header class="client-header">
        <a href="../" class="logo-container">
            <img src="../img/logo_provisional.png" alt="La Tarima Logo" class="logo-img">
            <span class="logo-text">LA TARIMA</span>
        </a>
        <div style="font-size: 0.88rem; font-weight: 600; color: var(--primary-color);">Seguimiento de Pedido</div>
    </header>

    <main class="main-container">
        
        <div class="order-card">
            <div class="order-header" style="flex-direction: column; align-items: stretch; gap: 0.25rem; padding: 1.5rem 1.5rem 1.25rem 1.5rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; width: 100%;">
                    <h1 style="margin: 0; font-size: 1.4rem; font-weight: 800; color: var(--text-main);">${order.clientName}</h1>
                    <div id="order-status-badge" class="status-badge"></div>
                </div>
                <div style="font-size: 0.9rem; color: var(--text-muted); font-weight: 600; margin-top: 0.25rem;">
                    Orden #${order.id}
                </div>
                <div style="font-size: 0.85rem; color: var(--text-muted); margin-top: 0.1rem;">
                    Fecha: <span id="created-date-formatted"></span>
                </div>
            </div>
            
            <div class="order-body" style="padding: 1.5rem;">
                <h2 style="font-size: 1.3rem; font-weight: 800; margin: 0 0 1rem 0; color: var(--text-main);">${order.productName}</h2>
                
                <div style="margin-bottom: 1.25rem; display: flex; justify-content: center;">
                    <img src="../${order.image || 'img/logo_provisional.png'}" alt="Foto del Producto" style="width: 100%; max-width: 320px; height: auto; border-radius: var(--radius-md); border: 1.5px solid var(--border-color); object-fit: cover;" onerror="this.src='../img/logo_provisional.png'">
                </div>

                ${order.selectedFinish ? `
                <div style="font-size: 0.95rem; color: var(--text-main); margin-bottom: 0.5rem; display: block;">
                    <strong>Terminación:</strong> ${order.selectedFinish}
                </div>
                ` : ''}

                ${order.selectedMeasure ? `
                <div style="font-size: 0.95rem; color: var(--text-main); margin-bottom: 0.5rem; display: block;">
                    <strong>Medida:</strong> ${order.selectedMeasure}
                </div>
                ` : ''}

                <div style="font-size: 0.95rem; color: var(--text-main); margin-bottom: 1.75rem; line-height: 1.5; display: block;">
                    <strong>Descripción:</strong> <span style="color: var(--text-muted); font-style: italic;">${order.description || 'Sin descripción adicional.'}</span>
                </div>
                
                <div class="payment-banner">
                    <div class="payment-item">
                        <span class="payment-label">Total Pedido</span>
                        <span class="payment-value">$${Number(order.totalAmount || 0).toLocaleString('es-AR')}</span>
                    </div>
                    <div class="payment-item">
                        <span class="payment-label">Abonado</span>
                        <span class="payment-value pagado">$${Number(order.paidAmount || 0).toLocaleString('es-AR')}</span>
                    </div>
                    <div class="payment-item">
                        <span class="payment-label">Saldo Restante</span>
                        <span id="payment-saldo" class="payment-value"></span>
                    </div>
                </div>
                
                <div class="section-title">
                    <span class="material-symbols-outlined" style="font-size: 20px;">calendar_month</span>
                    Calendario de Fabricación
                </div>
                
                <div id="timeline-container" class="timeline"></div>
                
                <div style="background: rgba(180, 132, 108, 0.05); border: 1px solid rgba(180, 132, 108, 0.15); border-radius: var(--radius-md); padding: 1.25rem; margin-top: 1.5rem;">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <span class="material-symbols-outlined" style="font-size: 32px; color: var(--primary-color);">
                            ${order.deliveryMethod === 'envio' ? 'local_shipping' : 'storefront'}
                        </span>
                        <div style="flex: 1;">
                            <div style="font-weight: 700; font-size: 0.95rem; color: var(--text-main);">
                                ${order.deliveryMethod === 'envio' ? 'Método de Entrega: Envío a Domicilio' : 'Método de Entrega: Retira por Taller'}
                            </div>
                            <div style="font-size: 0.85rem; color: var(--text-muted); margin-top: 2px;">
                                ${order.deliveryMethod === 'envio' 
                                    ? (order.dispatchInfo && order.dispatchInfo.courier ? `Despachado por: <strong>${order.dispatchInfo.courierName || order.dispatchInfo.courier}</strong>` : 'Coordinaremos el envío una vez que el producto esté listo.')
                                    : 'Podrás retirar tu pedido por nuestro domicilio.'}
                            </div>
                        </div>
                    </div>

                    ${(function() {
                        if (order.deliveryMethod === 'retira') {
                            if (order.status !== 'listo' && order.status !== 'entregado') return '';
                            return `
                            <div style="margin-top: 1rem; padding: 1.25rem; background: rgba(16, 185, 129, 0.08); border: 1.5px solid rgba(16, 185, 129, 0.3); border-radius: var(--radius-md);">
                                <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;">
                                    <div style="display: flex; align-items: center; gap: 8px; font-weight: 800; color: #065f46; font-size: 1rem;">
                                        <span class="material-symbols-outlined" style="font-size: 26px; color: #10b981;">storefront</span>
                                        ${order.status === 'entregado' ? '¡Pedido Entregado en Taller! 🏁' : '¡Tu pedido ya está listo para retirar en el taller! 🏁'}
                                    </div>
                                    ${order.status === 'listo' ? `
                                    <a href="https://wa.me/5491167007723?text=${encodeURIComponent('¡Hola! Mi pedido #' + order.id + ' figura listo. Quisiera coordinar día y horario para retirarlo por el taller. 😊')}" target="_blank" rel="noopener noreferrer" style="background: #10b981; color: white; text-decoration: none; padding: 8px 18px; border-radius: 50px; font-size: 0.85rem; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 3px 10px rgba(16,185,129,0.3);">
                                        <span class="material-symbols-outlined" style="font-size: 18px;">chat</span> Coordinar Retiro por WhatsApp
                                    </a>` : ''}
                                </div>
                                <div style="font-size: 0.88rem; color: #047857; line-height: 1.5; margin-top: 0.5rem;">
                                    ${order.status === 'entregado' 
                                        ? 'Este pedido ya fue retirado por el taller. ¡Muchas gracias por tu compra en La Tarima!' 
                                        : 'Podés pasar a retirarlo coordinando previamente con nosotros por WhatsApp para asegurar nuestra presencia en el taller al momento de recibirte. ¡Te esperamos! 🌲'}
                                </div>
                            </div>
                            `;
                        }

                        if (order.deliveryMethod !== 'envio' || !order.dispatchInfo || !order.dispatchInfo.courier) return '';
                        
                        const d = order.dispatchInfo;
                        let trackingUrl = d.trackingUrl || d.url || '';
                        let courierLabel = d.courierName || d.courier;

                        if (d.courier === 'correo_argentino' || d.courier === 'correo-argentino') {
                            trackingUrl = trackingUrl || 'https://www.correoargentino.com.ar/formularios/e-commerce';
                            courierLabel = 'Correo Argentino';
                        } else if (d.courier === 'via_cargo' || d.courier === 'via_cargo') {
                            trackingUrl = trackingUrl || (d.trackingNumber ? `https://www.viacargo.com.ar/seguimiento?nroenvio=${encodeURIComponent(d.trackingNumber)}` : 'https://www.viacargo.com.ar/seguimiento');
                            courierLabel = 'Vía Cargo';
                        } else if (d.courier === 'andreani') {
                            trackingUrl = trackingUrl || (d.trackingNumber ? `https://www.andreani.com/#!/informacionEnvio/${encodeURIComponent(d.trackingNumber)}` : 'https://www.andreani.com');
                            courierLabel = 'Andreani';
                        } else if (d.courier === 'envio_personal' || d.courier === 'envio-personal') {
                            trackingUrl = trackingUrl || '';
                            courierLabel = 'Envío Personal / Cadetería';
                        } else {
                            trackingUrl = trackingUrl || '';
                            courierLabel = d.courierName || 'Empresa de Transporte';
                        }

                        if (!trackingUrl && !d.trackingNumber) return '';

                        return `
                        <div style="margin-top: 0.85rem; padding-top: 0.75rem; border-top: 1px dashed rgba(180, 132, 108, 0.25); display: flex; flex-direction: column; gap: 8px;">
                            ${d.trackingNumber ? `
                            <div style="font-size: 0.88rem; color: var(--text-main); display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                                <strong>N° de Guía / Tracking:</strong>
                                <span onclick="navigator.clipboard.writeText('${d.trackingNumber}'); const icon = this.querySelector('.material-symbols-outlined'); if(icon){ icon.textContent='check'; setTimeout(()=>icon.textContent='content_copy', 2000); }" title="Haz clic para copiar" style="font-family: monospace; font-weight: 700; background: rgba(0, 0, 0, 0.05); padding: 4px 10px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; border: 1px solid rgba(0,0,0,0.08); user-select: all;">
                                    ${d.trackingNumber}
                                    <span class="material-symbols-outlined" style="font-size: 16px; color: var(--primary-color);">content_copy</span>
                                </span>
                            </div>
                            ` : ''}
                            ${trackingUrl ? `
                            <a href="${trackingUrl}" target="_blank" rel="noopener noreferrer" class="btn-primary" onclick="if('${d.trackingNumber}' && navigator.clipboard){ navigator.clipboard.writeText('${d.trackingNumber}'); }" style="display: inline-flex; align-items: center; justify-content: center; gap: 8px; text-decoration: none; padding: 0.65rem 1.25rem; font-weight: 700; font-size: 0.9rem; margin-top: 4px; border-radius: var(--radius-sm);">
                                <span class="material-symbols-outlined" style="font-size: 20px;">open_in_new</span>
                                Seguir Pedido (${courierLabel})
                            </a>
                            ` : ''}
                        </div>
                        `;
                    })()}
                </div>
                
            </div>
        </div>
        
        <div class="conditions-card">
            <h3>Condiciones Generales del Pedido</h3>
            <ul>
                ${(ordersConfig.conditions || defaultOrdersConfig.conditions).map(c => `<li><strong>${c.title || ''}</strong> ${c.text || ''}</li>`).join('\n                ')}
            </ul>
        </div>
        
    </main>

    <footer class="client-footer">
        <div class="social-icons">
            ${socialLinks.instagram ? '<a href="' + socialLinks.instagram + '" target="_blank" class="social-btn"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg></a>' : ''}
            ${socialLinks.tiktok ? '<a href="' + socialLinks.tiktok + '" target="_blank" class="social-btn"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5"></path></svg></a>' : ''}
            ${socialLinks.facebook ? '<a href="' + socialLinks.facebook + '" target="_blank" class="social-btn"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path></svg></a>' : ''}
            ${socialLinks.whatsapp ? '<a href="https://wa.me/' + socialLinks.whatsapp.replace(/[^0-9]/g, '') + '" target="_blank" class="social-btn"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg></a>' : ''}
        </div>
        <div class="footer-text">
            &copy; 2026 La Tarima. Todos los derechos reservados.
        </div>
    </footer>

    <script>
        const orderData = ${JSON.stringify(order)};
        const ordersConfigData = ${JSON.stringify(ordersConfig)};
        
        document.addEventListener('DOMContentLoaded', () => {
            const createdDate = new Date(orderData.creationDate);
            document.getElementById('created-date-formatted').textContent = createdDate.toLocaleDateString('es-AR', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            }) + ' hs';
            
            const badgeEl = document.getElementById('order-status-badge');
            badgeEl.className = 'status-badge status-' + orderData.status;
            
            let statusText = 'Pendiente de Elaboración';
            let statusIcon = 'hourglass_empty';
            if (orderData.status === 'listo') {
                statusText = 'Listo para retirar / Enviar';
                statusIcon = 'check_circle';
            } else if (orderData.status === 'entregado') {
                statusText = 'Entregado';
                statusIcon = 'task_alt';
            }
            badgeEl.innerHTML = \`<span class="material-symbols-outlined" style="font-size: 16px;">\${statusIcon}</span> \${statusText}\`;
            
            const total = Number(orderData.totalAmount || 0);
            const paid = Number(orderData.paidAmount || 0);
            const saldo = total - paid;
            const saldoEl = document.getElementById('payment-saldo');
            saldoEl.textContent = '$' + saldo.toLocaleString('es-AR');
            if (saldo > 0) {
                saldoEl.className = 'payment-value saldo';
            } else {
                saldoEl.className = 'payment-value pagado';
            }
            
            renderTimeline();
        });
        
        function renderTimeline() {
            const container = document.getElementById('timeline-container');
            container.innerHTML = '';
            
            const start = new Date(orderData.startDate);
            const end = new Date(orderData.estimatedReadyDate);
            const today = new Date();
            
            const startZero = new Date(start); startZero.setHours(0,0,0,0);
            const endZero = new Date(end); endZero.setHours(0,0,0,0);
            const todayZero = new Date(today); todayZero.setHours(0,0,0,0);
            
            const calCfg = (ordersConfigData && ordersConfigData.calendar) || {};
            const calWorkingDays = Array.isArray(calCfg.workingDays) && calCfg.workingDays.length > 0 ? calCfg.workingDays.map(Number) : [1, 2, 3, 4, 5];
            const calHolidays = Array.isArray(calCfg.holidays) ? calCfg.holidays : [];
            const getNonWorkingInfoLocal = (dt) => {
                const y = dt.getFullYear();
                const m = String(dt.getMonth() + 1).padStart(2, '0');
                const dd = String(dt.getDate()).padStart(2, '0');
                const iso = \`\${y}-\${m}-\${dd}\`;
                const mmdd = \`\${m}-\${dd}\`;
                const hol = calHolidays.find(h => h && h.date && (h.date === iso || (h.recurring && h.date.slice(5, 10) === mmdd)));
                if (hol) return { isNonWorking: true, isHoliday: true, name: hol.name || 'Feriado', reason: \`Feriado / Taller cerrado (\${hol.name || 'No laborable'})\` };
                if (!calWorkingDays.includes(dt.getDay())) return { isNonWorking: true, isHoliday: false, name: '', reason: 'Día no laborable — El taller permanece cerrado 🌲' };
                return { isNonWorking: false, isHoliday: false, name: '', reason: '' };
            };

            let days = [];
            let temp = new Date(startZero);
            let safety = 0;
            while (temp <= endZero && safety < 120) {
                safety++;
                days.push(new Date(temp));
                temp.setDate(temp.getDate() + 1);
            }
            
            // Dia habil siguiente (retiro/despacho)
            let nextDay = new Date(endZero);
            nextDay.setDate(nextDay.getDate() + 1);
            let safetyNext = 0;
            while (getNonWorkingInfoLocal(nextDay).isNonWorking && safetyNext < 60) {
                safetyNext++;
                nextDay.setDate(nextDay.getDate() + 1);
            }
            const nextDayZero = new Date(nextDay);
            nextDayZero.setHours(0,0,0,0);
            days.push(nextDayZero);
            
            let businessDayCounter = 0;
            
            // Construir datos de cada dia
            const builtDays = days.map((d, idx) => {
                const nwInfo = getNonWorkingInfoLocal(d);
                const isWeekend = nwInfo.isNonWorking;
                const isToday   = d.getTime() === todayZero.getTime();
                const isLast    = idx === days.length - 1;
                const isReadyDay = idx === days.length - 2;
                const isFirst   = idx === 0;
                
                let isCompleted = false;
                if (orderData.status === 'listo' || orderData.status === 'entregado') {
                    isCompleted = !isLast;
                } else {
                    isCompleted = d < todayZero;
                }
                
                let itemClass = 'timeline-item';
                let iconText  = 'pending';
                
                if (isWeekend) {
                    itemClass += ' weekend';
                    iconText = 'hotel';
                } else {
                    if (isLast) {
                        itemClass += ' milestone-pickup';
                        if (orderData.status === 'listo' || orderData.status === 'entregado') {
                            itemClass += ' completed-milestone';
                            iconText = orderData.deliveryMethod === 'envio' ? 'local_shipping' : 'storefront';
                        } else {
                            iconText = orderData.deliveryMethod === 'envio' ? 'local_shipping' : 'storefront';
                        }
                    } else if (isReadyDay) {
                        itemClass += ' milestone-ready';
                        if (isCompleted) { itemClass += ' completed-milestone'; }
                        iconText = isCompleted ? 'verified' : 'flag';
                    } else {
                        businessDayCounter++;
                        if (isCompleted) {
                            itemClass += ' completed';
                            iconText = 'check';
                        } else if (isToday) {
                            itemClass += ' active';
                            iconText = 'construction';
                        } else {
                            iconText = 'schedule';
                        }
                    }
                }
                
                const weekday = d.toLocaleDateString('es-AR', { weekday: 'long' });
                const capitalizedWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1);
                const dateStr = d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' });
                
                let title = '';
                let desc  = '';
                
                if (isWeekend) {
                    title = nwInfo.isHoliday ? \`\${capitalizedWeekday} \&bull; \${dateStr} — Feriado\` : \`\${capitalizedWeekday} \&bull; \${dateStr}\`;
                    desc  = nwInfo.reason || 'Fines de semana el taller permanece cerrado 🌲';
                } else {
                    if (isFirst) {
                        title = \`\${capitalizedWeekday} \&bull; \${dateStr} — Inicio\`;
                        desc  = \`Día 1 de fabricación en taller 🛠️\`;
                    } else if (isReadyDay) {
                        const readyDescCfg = (ordersConfigData.milestones && ordersConfigData.milestones.readyDesc) || '¡Tu mueble ya está listo! ✅';
                        const isFinished = (orderData.status === 'listo' || orderData.status === 'entregado');
                        const maxDays = parseInt(orderData.maxDays || (ordersConfigData && ordersConfigData.defaultMaxDays) || 10, 10);
                        const isEarly = isFinished && businessDayCounter < maxDays;
                        const daysSaved = maxDays - businessDayCounter;
                        title = \`\${capitalizedWeekday} \&bull; \${dateStr} — \${(isEarly && daysSaved > 0) ? '¡Pedido Listo con Anticipación! ⚡' : 'Fin de Fabricación'}\`;
                        desc  = isFinished
                            ? ((isEarly && daysSaved > 0)
                                ? \`\${readyDescCfg} ⚡ ¡Finalizado con anticipación en solo \${businessDayCounter} días hábiles! (\${daysSaved} \${daysSaved === 1 ? 'día hábil' : 'días hábiles'} antes de lo pactado) 🎉\`
                                : \`\${readyDescCfg} (Finalizado en \${businessDayCounter} días hábiles)\`)
                            : \`Fecha estimada de finalización (Día \${businessDayCounter})\`;
                    } else if (isLast) {
                        const mCfg = ordersConfigData.milestones || {};
                        const isEnvio = orderData.deliveryMethod === 'envio';
                        const customTitle = isEnvio ? (mCfg.envioTitle || 'Despacho de Pedido') : (mCfg.retiraTitle || 'Retiro por Taller');
                        const customDesc  = isEnvio
                            ? (mCfg.envioDesc || 'Tu pedido se encuentra en proceso de despacho o en camino. Podés seguir su recorrido en el apartado de abajo ⬇️')
                            : (mCfg.retiraDesc || 'Ya podés retirar tu pedido por nuestro domicilio. Coordinaremos el día y horario con vos 🏁');
                        title = \`\${capitalizedWeekday} \&bull; \${dateStr} — \${customTitle}\`;
                        desc  = customDesc;
                    } else {
                        title = \`\${capitalizedWeekday} \&bull; \${dateStr}\`;
                        desc  = \`Día \${businessDayCounter} de elaboración\`;
                    }
                }
                
                if (isToday && !isWeekend && orderData.status === 'pendiente' && !isLast) {
                    desc += ' (¡Hoy estamos trabajando en tu pedido! 🛠️)';
                }
                
                return { d, itemClass, iconText, title, desc, isFirst, isLast, isReadyDay, isWeekend };
            });
            

            function createRow(dayData) {
                const row = document.createElement('div');
                row.className = dayData.itemClass;
                row.innerHTML = \`
                    <div class="timeline-icon-wrapper">
                        <span class="material-symbols-outlined">\${dayData.iconText}</span>
                    </div>
                    <div class="timeline-content">
                        <h4 class="timeline-title">\${dayData.title}</h4>
                        <p class="timeline-desc">\${dayData.desc}</p>
                    </div>
                \`;
                return row;
            }

            function makeExpandBtn(wrapperId, labelShow, labelHide) {
                const btn = document.createElement('button');
                btn.className = 'timeline-expand-btn';
                btn.innerHTML = \`<span class="material-symbols-outlined">expand_more</span> \${labelShow}\`;
                btn.addEventListener('click', function() {
                    const w = document.getElementById(wrapperId);
                    const isOpen = w.style.display !== 'none';
                    w.style.display = isOpen ? 'none' : 'block';
                    this.classList.toggle('expanded', !isOpen);
                    this.innerHTML = isOpen
                        ? \`<span class="material-symbols-outlined">expand_more</span> \${labelShow}\`
                        : \`<span class="material-symbols-outlined">expand_less</span> \${labelHide}\`;
                });
                return btn;
            }

            // Indices de referencia
            const milestoneReadyIdx  = builtDays.length - 2;
            const milestonePickupIdx = builtDays.length - 1;
            const todayIdx = builtDays.findIndex(bd => bd.d.getTime() === todayZero.getTime());

            // Si hoy esta fuera del rango, usar indice 0 como "hoy"
            const anchorToday    = todayIdx !== -1 ? todayIdx    : 0;
            const anchorTomorrow = todayIdx !== -1 ? todayIdx + 1 : 1;

            // Grupo 1: dias pasados (antes de hoy)
            const pastIndices   = builtDays.map((_,i) => i).filter(i => i < anchorToday && i !== milestoneReadyIdx && i !== milestonePickupIdx);
            // Grupo 2: dias del medio (despues de manana y antes de milestones)
            const middleIndices = builtDays.map((_,i) => i).filter(i => i > anchorTomorrow && i !== milestoneReadyIdx && i !== milestonePickupIdx);

            // ── Bloque de dias pasados ──
            if (pastIndices.length > 0) {
                const pastWrapper = document.createElement('div');
                pastWrapper.id = 'timeline-past';
                pastWrapper.style.display = 'none';
                pastIndices.forEach(i => pastWrapper.appendChild(createRow(builtDays[i])));
                container.appendChild(pastWrapper);
                container.appendChild(makeExpandBtn('timeline-past', 'Ver días anteriores', 'Ocultar días anteriores'));
            }

            // ── Hoy y mañana siempre visibles ──
            container.appendChild(createRow(builtDays[anchorToday]));
            if (anchorTomorrow < milestoneReadyIdx) {
                container.appendChild(createRow(builtDays[anchorTomorrow]));
            }

            // ── Dias del medio ──
            if (middleIndices.length > 0) {
                const middleWrapper = document.createElement('div');
                middleWrapper.id = 'timeline-middle';
                middleWrapper.style.display = 'none';
                middleIndices.forEach(i => middleWrapper.appendChild(createRow(builtDays[i])));
                container.appendChild(makeExpandBtn('timeline-middle', 'Ver detalle completo', 'Ocultar detalle'));
                container.appendChild(middleWrapper);
            }

            // ── Milestones siempre visibles ──
            container.appendChild(createRow(builtDays[milestoneReadyIdx]));
            container.appendChild(createRow(builtDays[milestonePickupIdx]));
        }
    </script>
</body>
</html>`;

    fs.writeFileSync(filePath, htmlContent, 'utf8');
    console.log(`✅ Página de seguimiento del cliente creada/actualizada: pedidos/\${order.id}.html`);
}

app.get('/api/orders', (req, res) => {
    try {
        if (!fs.existsSync(ordersDbPath)) {
            return res.json([]);
        }
        const fileContent = fs.readFileSync(ordersDbPath, 'utf8');
        const jsonStr = fileContent
            .replace(/^\s*const\s+ordersData\s*=\s*/, '')
            .replace(/;\s*$/, '')
            .trim();
        const orders = JSON.parse(jsonStr);
        
        const { activeOrders, expiredIds } = cleanExpiredOrders(orders);
        if (expiredIds.length > 0) {
            const updatedContent = 'const ordersData = ' + JSON.stringify(activeOrders, null, 4) + ';\n';
            fs.writeFileSync(ordersDbPath, updatedContent, 'utf8');
            console.log(`🧹 Base de datos de pedidos limpia: se eliminaron \${expiredIds.length} pedidos expirados.`);
        }
        
        res.json(activeOrders);
    } catch (error) {
        console.error('❌ Error leyendo pedidos:', error);
        res.status(500).json({ success: false, message: 'Error al obtener pedidos.' });
    }
});

app.post('/api/save-orders', (req, res) => {
    try {
        const { orders, modifiedOrder } = req.body;
        if (!Array.isArray(orders)) {
            return res.status(400).json({ success: false, message: 'El payload debe contener un array "orders".' });
        }
        
        const { activeOrders, expiredIds } = cleanExpiredOrders(orders);
        
        if (modifiedOrder) {
            const index = activeOrders.findIndex(o => o.id === modifiedOrder.id);
            if (index !== -1) {
                    const pMin = Number(modifiedOrder.prepDaysMin || modifiedOrder.prepDays || 10);
                    const pMax = Number(modifiedOrder.prepDaysMax || modifiedOrder.prepDays || pMin);
                    const dates = calculateEstimatedReadyDate(modifiedOrder.creationDate || new Date().toISOString(), pMin, pMax);
                    modifiedOrder.startDate = dates.startDate;
                    modifiedOrder.estimatedReadyDate = dates.estimatedReadyDate;
                activeOrders[index] = modifiedOrder;
            }
        }
        
        const fileContent = 'const ordersData = ' + JSON.stringify(activeOrders, null, 4) + ';\n';
        fs.writeFileSync(ordersDbPath, fileContent, 'utf8');
        console.log('✅ js/orders-data.js actualizado correctamente.');
        
        activeOrders.forEach(order => {
            generateClientPage(order);
        });
        
        const activeIds = activeOrders.map(o => o.id);
        const pedidosDir = path.join(ROOT_DIR, 'pedidos');
        if (fs.existsSync(pedidosDir)) {
            const files = fs.readdirSync(pedidosDir).filter(f => f.endsWith('.html') && f !== 'index.html' && f !== 'admin.html');
            files.forEach(file => {
                const id = file.replace('.html', '');
                if (!activeIds.includes(id)) {
                    const filePathToDelete = path.join(pedidosDir, file);
                    try {
                        fs.unlinkSync(filePathToDelete);
                        console.log(`🧹 Eliminado archivo huérfano: pedidos/\${file}`);
                    } catch (e) {
                        console.error(`Error eliminando archivo huérfano \${file}:`, e);
                    }
                }
            });
        }
        
        scheduleAutoBuild('save-orders');
        res.json({ success: true, message: 'Pedidos y páginas de seguimiento sincronizados con éxito.', orders: activeOrders });
    } catch (error) {
        console.error('❌ Error guardando pedidos:', error);
        res.status(500).json({ success: false, message: 'Error interno al guardar pedidos.' });
    }
});

app.get('/api/orders-config', (req, res) => {
    try {
        const config = getOrdersConfig();
        res.json(config);
    } catch (e) {
        console.error('❌ Error obteniendo orders-config:', e);
        res.status(500).json({ success: false, message: 'Error al obtener la configuración de pedidos.' });
    }
});

app.post('/api/save-orders-config', (req, res) => {
    try {
        const config = req.body;
        if (!config || typeof config !== 'object') {
            return res.status(400).json({ success: false, message: 'Payload de configuración inválido.' });
        }
        
        const fileContent = 'const ordersConfig = ' + JSON.stringify(config, null, 4) + ';\n';
        fs.writeFileSync(ordersConfigDbPath, fileContent, 'utf8');
        console.log('✅ js/orders-config.js actualizado correctamente.');
        
        // Regenerar todas las páginas de pedidos para aplicar las nuevas leyendas y términos
        if (fs.existsSync(ordersDbPath)) {
            const content = fs.readFileSync(ordersDbPath, 'utf8');
            const jsonStr = content.replace(/^\s*const\s+ordersData\s*=\s*/, '').replace(/;\s*$/, '').trim();
            try {
                const orders = JSON.parse(jsonStr);
                const { activeOrders } = cleanExpiredOrders(orders);
                activeOrders.forEach(order => generateClientPage(order));
            } catch(e) {}
        }
        
        res.json({ success: true, message: 'Configuración de leyendas y términos guardada con éxito.', config });
    } catch (e) {
        console.error('❌ Error guardando orders-config:', e);
        res.status(500).json({ success: false, message: 'Error al guardar la configuración.' });
    }
});

// Proxy local para imágenes externas en el Editor de Fotos (evita bloqueo CORS / Tainted Canvas al exportar WebP)
app.get('/api/proxy-image', async (req, res) => {
    try {
        const rawUrl = String(req.query.url || '').trim();
        if (!/^https?:\/\//i.test(rawUrl)) {
            return res.status(400).send('URL inválida');
        }
        const response = await fetch(rawUrl, {
            headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LaTarimaEditor/1.0)' }
        });
        if (!response.ok) {
            return res.status(response.status).send('No se pudo descargar la imagen');
        }
        const contentType = response.headers.get('content-type') || 'image/jpeg';
        if (!contentType.toLowerCase().startsWith('image/')) {
            return res.status(400).send('El recurso no es una imagen');
        }
        const arrayBuf = await response.arrayBuffer();
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.send(Buffer.from(arrayBuf));
    } catch (err) {
        console.error('❌ Error en /api/proxy-image:', err.message);
        res.status(502).send('Error al obtener imagen remota');
    }
});

// Fallback to index.html for SPA routing
app.get('*', (req, res) => {
    const cleanUrl = req.path.toLowerCase().replace(/\/$/, '');
    
    // 🔍 Detectar solicitudes de orden directa tipo /500102800 o /pedidos/500102800 o /web/500102800
    const urlSegments = req.path.split('/').filter(Boolean);
    if (urlSegments.length > 0) {
        const lastSeg = urlSegments[urlSegments.length - 1].replace('.html', '').trim();
        const orderDigits = lastSeg.replace(/[^0-9]/g, '');
        if (orderDigits.length >= 6 && /^\d+$/.test(orderDigits)) {
            return res.redirect(`/?view=pedidos&id=${orderDigits}`);
        }

        // 🔗 Detectar si el último segmento de la URL es un código corto Base36 (ej: /1.1D.0.1 o /1.A)
        const shortCodeRegex = /^[0-9a-z]{1,4}(\.[0-9a-z]{1,4})+$/i;
        if (shortCodeRegex.test(lastSeg)) {
            return res.redirect(`/?s=${lastSeg}`);
        }
    }
    
    // Rutas del catálogo mayorista sin .html visible
    if (cleanUrl === '/web/mayorista' || cleanUrl === '/mayorista' || cleanUrl === '/mayoristas') {
        const mayoristaPath = fs.existsSync(path.join(ROOT_DIR, 'apps', 'mayorista.html'))
            ? path.join(ROOT_DIR, 'apps', 'mayorista.html')
            : path.join(ROOT_DIR, 'mayorista.html');
        if (fs.existsSync(mayoristaPath)) {
            return res.sendFile(mayoristaPath);
        }
    }

    // Rutas del calculador de medidas sin .html visible
    if (cleanUrl === '/web/calcular' || cleanUrl === '/calcular' || cleanUrl === '/calculador') {
        const calcularPath = fs.existsSync(path.join(ROOT_DIR, 'apps', 'calcular.html'))
            ? path.join(ROOT_DIR, 'apps', 'calcular.html')
            : path.join(ROOT_DIR, 'calcular.html');
        if (fs.existsSync(calcularPath)) {
            return res.sendFile(calcularPath);
        }
    }

    // Mapeo automático de archivos HTML redirigidos a la carpeta apps/
    const appNameMap = {
        '/catalogo.html': 'catalogo.html',
        '/mayorista.html': 'mayorista.html',
        '/calcular.html': 'calcular.html',
        '/musica.html': 'musica.html',
        '/ayudin.html': 'ayudin.html'
    };
    if (appNameMap[cleanUrl]) {
        const appPath = path.join(ROOT_DIR, 'apps', appNameMap[cleanUrl]);
        if (fs.existsSync(appPath)) {
            return res.sendFile(appPath);
        }
    }
    
    // Ruta de Ayudín / Guías
    if (cleanUrl === '/web/ayudin' || cleanUrl === '/ayudin' || cleanUrl === '/help' || cleanUrl === '/herramientas') {
        const ayudinPath = path.join(ROOT_DIR, 'apps', 'ayudin.html');
        if (fs.existsSync(ayudinPath)) {
            return res.sendFile(ayudinPath);
        }
    }

    // Rutas de Pedidos y Admin de Pedidos
    if (cleanUrl === '/web/pedidos-admin' || cleanUrl === '/pedidos-admin') {
        const adminPedidosPath = path.join(ROOT_DIR, 'pedidos', 'admin.html');
        if (fs.existsSync(adminPedidosPath)) return res.sendFile(adminPedidosPath);
    }
    if (cleanUrl === '/web/pedidos' || cleanUrl === '/pedidos') {
        const indexPedidosPath = path.join(ROOT_DIR, 'pedidos', 'index.html');
        if (fs.existsSync(indexPedidosPath)) return res.sendFile(indexPedidosPath);
    }

    // Ruta del Editor de Fotos Masivo sin .html visible
    if (cleanUrl === '/web/edit' || cleanUrl === '/edit' || cleanUrl === '/editor' || cleanUrl === '/web/editor') {
        const editorPath = path.join(ROOT_DIR, 'apps', 'editor-fotos.html');
        if (fs.existsSync(editorPath)) {
            return res.sendFile(editorPath);
        }
    }
    
    // Si contiene parámetros de producto para Open Graph, sirve index con OG
    if (req.query.prod || req.query.product || req.query.p) {
        return serveIndexWithOG(req, res);
    }

    // Cualquier otra ruta no existente, redirige al inicio
    res.redirect('/');
});


const os = require('os');

// Obtener las IPs de red local para mostrarlas en la terminal
function getLocalIPs() {
    const interfaces = os.networkInterfaces();
    const addresses = [];
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                addresses.push(iface.address);
            }
        }
    }
    return addresses;
}

function regenerateAllClientPages() {
    try {
        if (fs.existsSync(ordersDbPath)) {
            const fileContent = fs.readFileSync(ordersDbPath, 'utf8');
            const jsonStr = fileContent
                .replace(/^\s*const\s+ordersData\s*=\s*/, '')
                .replace(/;\s*$/, '')
                .trim();
            const orders = JSON.parse(jsonStr);
            const { activeOrders } = cleanExpiredOrders(orders);
            activeOrders.forEach(order => {
                generateClientPage(order);
            });
            console.log(`✅ Regeneradas ${activeOrders.length} páginas de seguimiento de clientes.`);
        }
    } catch (e) {
        console.error('❌ Error regenerando páginas de seguimiento al arrancar:', e);
    }
}

// Manejo de rutas limpias SPA (/stock, /mayorista, /catalogo, /musica, /alquileres, /admin)
app.get(['/stock', '/mayorista', '/catalogo', '/musica', '/musica-taller', '/alquileres', '/admin'], (req, res) => {
    res.sendFile(path.join(ROOT_DIR, 'index.html'));
});

function generateSocialPreviewPages() {
    try {
        const pDir = path.join(ROOT_DIR, 'p');
        if (!fs.existsSync(pDir)) {
            fs.mkdirSync(pDir, { recursive: true });
        }

        const productsDbPath = path.join(ROOT_DIR, 'js', 'data', 'products-data.js');
        if (!fs.existsSync(productsDbPath)) return;

        const fileContent = fs.readFileSync(productsDbPath, 'utf8');
        const jsonStr = fileContent.replace(/^\s*const\s+productsData\s*=\s*/, '').replace(/;\s*$/, '').trim();
        const categories = JSON.parse(jsonStr);

        const validCodes = new Set();
        let count = 0;

        categories.forEach(cat => {
            if (cat.products && Array.isArray(cat.products)) {
                cat.products.forEach(p => {
                    if (!p || !p.id) return;
                    const code = p.shortId || p.id;
                    validCodes.add(`${code}.html`);

                    const title = p.title || 'La Tarima Decoración';
                    const desc = (p.description || '').replace(/"/g, '&quot;').substring(0, 160);
                    
                    let imgUrl = p.image || '';
                    if (Array.isArray(imgUrl)) imgUrl = imgUrl[0] || '';
                    if (imgUrl && !imgUrl.startsWith('http')) {
                        imgUrl = `https://latarimadecoracion.github.io/${imgUrl.replace(/^\/+/, '')}`;
                    }

                    const html = `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title} | LA TARIMA</title>
    <meta name="description" content="${desc}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="LA TARIMA DECORACIÓN">
    <meta property="og:title" content="${title} - LA TARIMA">
    <meta property="og:description" content="${desc}">
    <meta property="og:image" content="${imgUrl}">
    <meta property="og:image:secure_url" content="${imgUrl}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="791">
    <meta property="og:url" content="https://latarimadecoracion.github.io/p/${code}.html">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title} - LA TARIMA">
    <meta name="twitter:description" content="${desc}">
    <meta name="twitter:image" content="${imgUrl}">
    <script>
        (function() {
            var q = window.location.search;
            var target = "https://latarimadecoracion.github.io/?s=${code}";
            window.location.replace(q ? target + "&" + q.substring(1) : target);
        })();
    </script>
</head>
<body>
    <p>Redirigiendo a <a href="https://latarimadecoracion.github.io/?s=${code}">${title}</a>...</p>
</body>
</html>`;

                    fs.writeFileSync(path.join(pDir, `${code}.html`), html, 'utf8');
                    count++;
                });
            }
        });

        // 🧹 Limpieza automática de HTMLs obsoletos o borrados en p/
        const existingFiles = fs.readdirSync(pDir);
        let deletedCount = 0;
        existingFiles.forEach(file => {
            if (file.endsWith('.html') && file !== 'carrito.html' && !validCodes.has(file)) {
                try {
                    fs.unlinkSync(path.join(pDir, file));
                    deletedCount++;
                } catch (e) {}
            }
        });

        console.log(`✨ Vistas previas en /p/: ${count} activas | ${deletedCount} obsoletas eliminadas.`);
    } catch (e) {
        console.error('⚠️ Error procesando la carpeta /p/:', e.message);
    }
}

function cleanOrphanImages() {
    try {
        const usedImages = new Set();
        const addUsedImage = (imgStr) => {
            if (!imgStr || typeof imgStr !== 'string') return;
            usedImages.add(path.normalize(imgStr));
            if (imgStr.toLowerCase().endsWith('.webp') && !imgStr.toLowerCase().endsWith('_thumb.webp')) {
                const thumbStr = imgStr.replace(/\.webp$/i, '_thumb.webp');
                usedImages.add(path.normalize(thumbStr));
            }
        };

        // 1. Recopilar imágenes del catálogo (products-data.js)
        const productsDbPath = path.join(ROOT_DIR, 'js', 'data', 'products-data.js');
        if (fs.existsSync(productsDbPath)) {
            const content = fs.readFileSync(productsDbPath, 'utf8');
            const jsonStr = content.replace(/^\s*const\s+productsData\s*=\s*/, '').replace(/;\s*$/, '').trim();
            const categories = JSON.parse(jsonStr);

            categories.forEach(cat => {
                if (cat.image) addUsedImage(cat.image);
                if (cat.products && Array.isArray(cat.products)) {
                    cat.products.forEach(p => {
                        if (typeof p.image === 'string') addUsedImage(p.image);
                        else if (Array.isArray(p.image)) p.image.forEach(img => addUsedImage(img));
                        
                        if (p.acabados_groups && Array.isArray(p.acabados_groups)) {
                            p.acabados_groups.forEach(g => {
                                if (g.cover_image) addUsedImage(g.cover_image);
                                if (g.images_list && Array.isArray(g.images_list)) {
                                    g.images_list.forEach(img => addUsedImage(img));
                                }
                            });
                        }
                    });
                }
            });
        }

        // 1.b Escanear también los archivos individuales en data/products/ por seguridad
        const productsDir = path.join(ROOT_DIR, 'data', 'products');
        if (fs.existsSync(productsDir)) {
            const scanProductFiles = (dir) => {
                const entries = fs.readdirSync(dir, { withFileTypes: true });
                entries.forEach(entry => {
                    const full = path.join(dir, entry.name);
                    if (entry.isDirectory()) {
                        scanProductFiles(full);
                    } else if (entry.isFile() && entry.name.endsWith('.json')) {
                        try {
                            const p = JSON.parse(fs.readFileSync(full, 'utf8'));
                            if (typeof p.image === 'string') addUsedImage(p.image);
                            else if (Array.isArray(p.image)) p.image.forEach(img => addUsedImage(img));
                            if (p.acabados_groups && Array.isArray(p.acabados_groups)) {
                                p.acabados_groups.forEach(g => {
                                    if (g.cover_image) addUsedImage(g.cover_image);
                                    if (g.images_list && Array.isArray(g.images_list)) {
                                        g.images_list.forEach(img => addUsedImage(img));
                                    }
                                });
                            }
                        } catch (e) {}
                    }
                });
            };
            scanProductFiles(productsDir);
        }

        // 2. Recopilar imágenes de Ofertas (offers-data.js)
        const offersDbPath = path.join(ROOT_DIR, 'js', 'data', 'offers-data.js');
        if (fs.existsSync(offersDbPath)) {
            const content = fs.readFileSync(offersDbPath, 'utf8');
            const jsonStr = content.replace(/^\s*const\s+offersData\s*=\s*/, '').replace(/;\s*$/, '').trim();
            const offers = JSON.parse(jsonStr);
            offers.forEach(o => {
                if (o.image) addUsedImage(o.image);
                if (o.customCoverImage) addUsedImage(o.customCoverImage);
            });
        }

        // 3. Recopilar imágenes de Nosotros y Banners (site-config.js)
        const siteConfigDbPath = path.join(ROOT_DIR, 'js', 'data', 'site-config.js');
        if (fs.existsSync(siteConfigDbPath)) {
            const content = fs.readFileSync(siteConfigDbPath, 'utf8');
            const matchNosotros = content.match(/"image":\s*"([^"]+)"/g);
            if (matchNosotros) {
                matchNosotros.forEach(m => {
                    const imgPath = m.replace(/"image":\s*"/, '').replace(/"$/, '');
                    if (imgPath) addUsedImage(imgPath);
                });
            }
        }

        // Imágenes protegidas del sistema
        const protectedImages = [
            'img/logo_provisional.png',
            'img/Platinum.png',
            'img/logo-dark.png',
            'img/logo-light.png',
            'img/borrador/portada-imagen.webp',
            'favicon.ico',
            'LOGO.png'
        ];
        protectedImages.forEach(img => usedImages.add(path.normalize(img)));

        // Escanear carpetas físicas dentro de img/
        const imgDir = path.join(ROOT_DIR, 'img');
        if (!fs.existsSync(imgDir)) return;

        const trashDir = path.join(ROOT_DIR, '_dev', '_trash_img');
        if (!fs.existsSync(trashDir)) {
            fs.mkdirSync(trashDir, { recursive: true });
        }

        let movedCount = 0;

        function scanAndCleanDir(dirPath) {
            const items = fs.readdirSync(dirPath, { withFileTypes: true });
            items.forEach(item => {
                const fullPath = path.join(dirPath, item.name);
                if (item.isDirectory()) {
                    // Evitar escanear la carpeta borrador de sistema
                    if (item.name !== 'borrador') {
                        scanAndCleanDir(fullPath);
                    }
                } else if (item.isFile() && /\.(webp|jpg|jpeg|png)$/i.test(item.name)) {
                    const relativePath = path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/');
                    const normalizedRel = path.normalize(relativePath);

                    if (!usedImages.has(normalizedRel) && !usedImages.has(relativePath)) {
                        // Proteger imágenes recién subidas (menos de 2 horas)
                        try {
                            const stat = fs.statSync(fullPath);
                            if (Date.now() - stat.mtimeMs < 7200000) {
                                return; // Es una imagen recién subida, no mover
                            }
                        } catch (e) {}

                        // Mover imagen desusada a la papelera segura _trash_img
                        const destPath = path.join(trashDir, item.name);
                        try {
                            fs.renameSync(fullPath, destPath);
                            movedCount++;
                        } catch (err) {}
                    }
                }
            });
        }

        scanAndCleanDir(imgDir);
        if (movedCount > 0) {
            console.log(`📦 Papelera segura: Se movieron ${movedCount} imágenes huérfanas a _dev/_trash_img/`);
        }
    } catch (e) {
        console.error('⚠️ Error escaneando imágenes huérfanas:', e.message);
    }
}

// ============================================================================
// MÚSICA DEL TALLER — API local de playlist y subida de archivos de audio
// ============================================================================
const TALLER_MUSIC_DIR = path.join(ROOT_DIR, 'audio', 'taller');
const TALLER_PLAYLIST_PATH = path.join(TALLER_MUSIC_DIR, 'playlist.json');
const DEFAULT_TALLER_PLAYLIST = {
    title: 'Música del taller',
    subtitle: 'La playlist que suena en el taller de La Tarima mientras fabricamos tus muebles — edición Fiestas.',
    tracks: []
};

function readTallerPlaylist() {
    fs.ensureDirSync(TALLER_MUSIC_DIR);
    if (!fs.existsSync(TALLER_PLAYLIST_PATH)) {
        fs.writeJsonSync(TALLER_PLAYLIST_PATH, DEFAULT_TALLER_PLAYLIST, { spaces: 2 });
        return JSON.parse(JSON.stringify(DEFAULT_TALLER_PLAYLIST));
    }
    try {
        const parsed = fs.readJsonSync(TALLER_PLAYLIST_PATH);
        if (!parsed || typeof parsed !== 'object') return JSON.parse(JSON.stringify(DEFAULT_TALLER_PLAYLIST));
        if (!Array.isArray(parsed.tracks)) parsed.tracks = [];
        return parsed;
    } catch (e) {
        return JSON.parse(JSON.stringify(DEFAULT_TALLER_PLAYLIST));
    }
}

function writeTallerPlaylist(data) {
    fs.ensureDirSync(TALLER_MUSIC_DIR);
    fs.writeJsonSync(TALLER_PLAYLIST_PATH, data, { spaces: 2 });
}

const tallerAudioStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        fs.ensureDirSync(TALLER_MUSIC_DIR);
        cb(null, TALLER_MUSIC_DIR);
    },
    filename: function (req, file, cb) {
        const ext = (path.extname(file.originalname) || '.mp3').toLowerCase();
        const rawBase = path.basename(file.originalname, path.extname(file.originalname));
        const cleanBase = rawBase
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9_-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 60) || 'tema';
        cb(null, `${Date.now()}-${cleanBase}${ext}`);
    }
});

const ALLOWED_AUDIO_EXTS = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.webm']);
const tallerMusicUpload = multer({
    storage: tallerAudioStorage,
    limits: { fileSize: 40 * 1024 * 1024, files: 30 },
    fileFilter: (req, file, cb) => {
        const ext = (path.extname(file.originalname) || '').toLowerCase();
        if (ALLOWED_AUDIO_EXTS.has(ext) || (file.mimetype && file.mimetype.startsWith('audio/'))) {
            cb(null, true);
        } else {
            cb(new Error('Formato de audio no soportado. Usá MP3, WAV, OGG, M4A o AAC.'));
        }
    }
});

app.get('/api/taller-music', (req, res) => {
    try {
        const data = readTallerPlaylist();
        res.json({ ok: true, data });
    } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});

app.post('/api/taller-music/upload', (req, res) => {
    tallerMusicUpload.array('files', 30)(req, res, (err) => {
        if (err) {
            return res.status(400).json({ ok: false, error: err.message });
        }
        try {
            const uploadedFiles = req.files || [];
            if (uploadedFiles.length === 0) {
                return res.status(400).json({ ok: false, error: 'No se recibieron archivos de audio.' });
            }
            const data = readTallerPlaylist();
            const customTitle = (req.body.title || '').trim();
            const customArtist = (req.body.artist || '').trim();
            const customTag = (req.body.tag || 'Fiestas').trim() || 'Fiestas';
            const added = [];

            uploadedFiles.forEach((file, idx) => {
                // Decodificar nombre original UTF-8 si vino como latin1 desde multer
                let origName = file.originalname || file.filename;
                try {
                    const decoded = Buffer.from(origName, 'latin1').toString('utf8');
                    if (decoded && !decoded.includes('\uFFFD')) origName = decoded;
                } catch (_) {}

                const baseName = path.basename(origName, path.extname(origName))
                    .replace(/[_]+/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim();

                let parsedArtist = customArtist;
                let parsedTitle = (uploadedFiles.length === 1 && customTitle) ? customTitle : baseName;
                if (!parsedArtist && baseName.includes(' - ')) {
                    const parts = baseName.split(' - ');
                    parsedArtist = parts[0].trim();
                    if (!(uploadedFiles.length === 1 && customTitle)) {
                        parsedTitle = parts.slice(1).join(' - ').trim() || baseName;
                    }
                }

                const track = {
                    id: `tm_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
                    title: parsedTitle || 'Tema del taller',
                    artist: parsedArtist || 'Taller La Tarima',
                    tag: customTag,
                    src: `audio/taller/${file.filename}`,
                    sizeBytes: file.size || 0,
                    addedAt: new Date().toISOString()
                };
                data.tracks.push(track);
                added.push(track);
            });

            writeTallerPlaylist(data);
            res.json({ ok: true, added, data });
        } catch (saveErr) {
            res.status(500).json({ ok: false, error: saveErr.message });
        }
    });
});

app.post('/api/taller-music/save', (req, res) => {
    try {
        const body = req.body || {};
        const current = readTallerPlaylist();
        const updated = {
            title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : (current.title || DEFAULT_TALLER_PLAYLIST.title),
            subtitle: typeof body.subtitle === 'string' ? body.subtitle.trim() : (current.subtitle || DEFAULT_TALLER_PLAYLIST.subtitle),
            tracks: Array.isArray(body.tracks) ? body.tracks : current.tracks
        };
        writeTallerPlaylist(updated);

        // Si se indicó borrar archivos locales huérfanos dentro de audio/taller/
        if (Array.isArray(body.deleteFiles)) {
            body.deleteFiles.forEach((relSrc) => {
                if (typeof relSrc !== 'string' || !relSrc.startsWith('audio/taller/')) return;
                const fileName = path.basename(relSrc);
                const fullPath = path.join(TALLER_MUSIC_DIR, fileName);
                if (fullPath.startsWith(TALLER_MUSIC_DIR) && fileName !== 'playlist.json' && fs.existsSync(fullPath)) {
                    try { fs.unlinkSync(fullPath); } catch (_) {}
                }
            });
        }

        res.json({ ok: true, data: updated });
    } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});

// ============================================================================
// GLOSARIO DE PÁGINAS & ATAJOS URL (routes-config.js)
// ============================================================================
const ROUTES_CONFIG_PATH = path.join(ROOT_DIR, 'js', 'data', 'routes-config.js');

function readRoutesConfig() {
    try {
        if (!fs.existsSync(ROUTES_CONFIG_PATH)) return [];
        const raw = fs.readFileSync(ROUTES_CONFIG_PATH, 'utf8');
        const match = raw.match(/window\.routesConfig\s*=\s*(\[[\s\S]*\]);?\s*$/);
        if (!match) return [];
        return JSON.parse(match[1]);
    } catch (e) {
        try {
            // Fallback para formato JS con comillas simples
            const vm = require('vm');
            const sandbox = { window: {} };
            vm.runInNewContext(fs.readFileSync(ROUTES_CONFIG_PATH, 'utf8'), sandbox);
            return Array.isArray(sandbox.window.routesConfig) ? sandbox.window.routesConfig : [];
        } catch (err2) {
            console.warn('⚠️ Error leyendo routes-config.js:', err2.message);
            return [];
        }
    }
}

function writeRoutesConfig(routesArr) {
    const cleanArr = Array.isArray(routesArr) ? routesArr : [];
    const content = `// js/data/routes-config.js\n// Glosario maestro de páginas y atajos cortos (Short URLs) de La Tarima.\n// Editado automáticamente desde Panel Admin → Diseño → Glosario & Atajos URL.\nwindow.routesConfig = ${JSON.stringify(cleanArr, null, 4)};\n`;
    fs.ensureDirSync(path.dirname(ROUTES_CONFIG_PATH));
    fs.writeFileSync(ROUTES_CONFIG_PATH, content, 'utf8');
}

app.get('/api/routes-config', (req, res) => {
    try {
        res.json({ ok: true, routes: readRoutesConfig() });
    } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});

app.post('/api/save-routes-config', (req, res) => {
    try {
        const routes = req.body && Array.isArray(req.body.routes) ? req.body.routes : null;
        if (!routes) {
            return res.status(400).json({ ok: false, error: 'Se esperaba un array "routes".' });
        }
        writeRoutesConfig(routes);
        res.json({ ok: true, count: routes.length });
    } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});

// Resolver dinámicamente cualquier atajo corto configurado en routes-config.js (ej: /cat, /c, /promos)
app.get(/^\/(?!api\/|js\/|css\/|img\/|audio\/|partials\/|apps\/|p\/|FLUX\/).+/, (req, res, next) => {
    try {
        const cleanSlug = decodeURIComponent(req.path || '')
            .toLowerCase()
            .replace(/\.html$/i, '')
            .replace(/^\/+|\/+$/g, '')
            .replace(/^web\//, '');
        if (!cleanSlug || cleanSlug.includes('/')) return next();

        const routes = readRoutesConfig();
        const found = routes.find(r => r && Array.isArray(r.aliases) && r.aliases.some(a => String(a || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '') === cleanSlug));
        if (!found) return next();

        if (found.targetType === 'url' && found.target) {
            return res.redirect(302, found.target);
        }
        if (found.targetType === 'file' && found.target) {
            const rel = '/' + String(found.target).replace(/^\/+/, '');
            return res.redirect(302, rel);
        }
        // Vista interna SPA
        return res.sendFile(path.join(ROOT_DIR, 'index.html'));
    } catch (_) {
        return next();
    }
});

app.listen(PORT, '0.0.0.0', () => {
    bumpServiceWorkerVersion();
    regenerateAllClientPages();
    try {
        require('child_process').execSync('node _dev/update_seo.js', { cwd: ROOT_DIR, stdio: 'inherit' });
    } catch (e) {
        console.warn('⚠️ No se pudo ejecutar update_seo.js al iniciar:', e.message);
    }
    cleanOrphanImages();
    const ips = getLocalIPs();
    console.log(`
=============================================
🚀 Servidor Local de La Tarima encendido
=============================================
Accedé localmente en: http://localhost:${PORT}`);
    
    ips.forEach(ip => {
        console.log(`Accedé desde tu celular u otros dispositivos en: http://${ip}:${PORT}`);
    });
    
    console.log(`
Presioná Ctrl+C para apagar el servidor.
=============================================
    `);
});
