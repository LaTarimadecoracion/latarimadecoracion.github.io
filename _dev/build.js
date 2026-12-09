// minify-local.js
const fs = require('fs-extra');
const path = require('path');
const { minify } = require('terser');
const CleanCSS = require('clean-css');

const cleanCSS = new CleanCSS({ compatibility: '*', inline: false });

async function build() {
    const srcDir = path.join(__dirname, '..');
    const distDir = path.join(srcDir, 'docs');

    // Escanear música para generar list.json actualizado
    const scanMusica = require('./scan-musica');
    try {
        console.log('🎵 Escaneando carpeta de música...');
        scanMusica(srcDir);
    } catch (err) {
        console.error('❌ Error escaneando música:', err);
    }

    // Generar archivos SEO y URLs cortas en /p
    try {
        console.log('🔍 Generando archivos de previsualización SEO y URLs cortas en /p...');
        require('./update_seo');
    } catch (err) {
        console.error('❌ Error generando archivos SEO:', err);
    }

    // Generar archivo meta-catalog.csv actualizado para Facebook
    try {
        console.log('📊 Generando catálogo actualizado para Meta/Facebook (meta-catalog.csv)...');
        require('./generate-meta-catalog');
    } catch (err) {
        console.error('❌ Error generando meta-catalog.csv:', err);
    }

    // Generar catálogo para Tiendanube en tnube/
    try {
        console.log('🛒 Generando catálogo actualizado para Tiendanube (tnube/productos-para-importar.csv)...');
        require('./generate-tiendanube-catalog');
    } catch (err) {
        console.error('❌ Error generando catálogo de Tiendanube:', err);
    }

    console.log('📂 Sincronizando carpeta docs...');
    try { const { scanAndGenerateThumbs } = require('./generate-thumbs'); await scanAndGenerateThumbs(path.join(srcDir, 'img')); } catch (err) { console.error('❌ Error generando miniaturas:', err); }
    fs.ensureDirSync(distDir);
    const safeWriteFileSync = (targetPath, data) => {
        if (fs.existsSync(targetPath)) {
            try { fs.unlinkSync(targetPath); } catch (e) {}
        }
        fs.writeFileSync(targetPath, data, 'utf8');
    };


    const smartCopySync = (src, dest) => {
        fs.copySync(src, dest, {
            overwrite: true,
            errorOnExist: false,
            filter: (srcPath, destPath) => {
                try {
                    const srcStat = fs.statSync(srcPath);
                    if (srcStat.isDirectory()) return true;
                    if (!fs.existsSync(destPath)) return true;
                    const destStat = fs.statSync(destPath);
                    return srcStat.mtimeMs > destStat.mtimeMs || srcStat.size !== destStat.size;
                } catch (e) {
                    return true;
                }
            }
        });
    };

    // 1. Copiar carpetas estáticas que no requieren minificación y limpiar huérfanos en docs/img
    const removeOrphans = (srcD, destD) => {
        if (!fs.existsSync(destD)) return;
        const items = fs.readdirSync(destD, { withFileTypes: true });
        for (const item of items) {
            const srcP = path.join(srcD, item.name);
            const destP = path.join(destD, item.name);
            if (item.isDirectory()) {
                if (!fs.existsSync(srcP)) {
                    fs.removeSync(destP);
                } else {
                    removeOrphans(srcP, destP);
                    // Eliminar carpeta si quedó vacía
                    if (fs.readdirSync(destP).length === 0) {
                        fs.removeSync(destP);
                    }
                }
            } else {
                if (!fs.existsSync(srcP)) {
                    fs.removeSync(destP);
                }
            }
        }
    };
    const foldersToCopy = ['data', 'img', 'GASTOS', 'p', 'audio', 'Musica', 'asist', 'pedidos', 'apps', 'partials'];
    for (const folder of foldersToCopy) {
        const folderSrc = path.join(srcDir, folder);
        const folderDest = path.join(distDir, folder);
        if (fs.existsSync(folderSrc)) {
            console.log(`📂 Sincronizando carpeta ${folder}...`);
            if (['img', 'partials', 'data', 'p', 'pedidos', 'apps', 'asist', 'audio', 'Musica'].includes(folder)) {
                // Borrar archivos en docs/ que ya no existen en la raíz
                removeOrphans(folderSrc, folderDest);
            }
            smartCopySync(folderSrc, folderDest);
        }
    }

    // 1b. Sanitización de seguridad: eliminar costos privados (cost_price) y auditoría interna (audit) de docs/data/products
    console.log('🔒 Sanitizando archivos públicos en docs/ (eliminando cost_price y audit)...');
    const sanitizePublicCosts = (dir) => {
        if (!fs.existsSync(dir)) return;
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                sanitizePublicCosts(fullPath);
            } else if (entry.name.endsWith('.json') && entry.name.startsWith('p-')) {
                try {
                    const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
                    let modified = false;
                    if (Array.isArray(data.acabados_groups)) {
                        data.acabados_groups.forEach(g => {
                            if (Array.isArray(g.medidas_variants)) {
                                g.medidas_variants.forEach(v => {
                                    if (v.cost_price !== undefined) {
                                        delete v.cost_price;
                                        modified = true;
                                    }
                                });
                            }
                        });
                    }
                    if (data.cost_price !== undefined) {
                        delete data.cost_price;
                        modified = true;
                    }
                    if (data.audit !== undefined) {
                        delete data.audit;
                        modified = true;
                    }
                    if (modified) {
                        fs.writeFileSync(fullPath, JSON.stringify(data, null, 2), 'utf8');
                    }
                } catch (e) {}
            }
        }
    };
    sanitizePublicCosts(path.join(distDir, 'data', 'products'));
    const publicAuditLogPath = path.join(distDir, 'data', 'admin-audit-log.json');
    if (fs.existsSync(publicAuditLogPath)) {
        fs.removeSync(publicAuditLogPath);
    }

    // 2. Copiar archivos raíz sueltos (incluyendo verificación de Google Search Console google*.html)
    const BUILD_VERSION = Date.now();
    const NEW_SW_CACHE = `tarima-cache-v60-${BUILD_VERSION}`;
    const googleVerifyFiles = fs.readdirSync(srcDir).filter(f => /^google[a-z0-9]+\.html$/i.test(f));
    const rootFiles = ['favicon.ico', 'favicon-48.png', 'favicon-192.png', 'favicon-512.png', 'manifest.json', 'robots.txt', 'sitemap.xml', 'sw.js', ...googleVerifyFiles];
    for (const file of rootFiles) {
        const fileSrc = path.join(srcDir, file);
        if (fs.existsSync(fileSrc)) {
            if (file === 'sw.js') {
                console.log(`⚙️ Actualizando versión (${NEW_SW_CACHE}) y minificando sw.js...`);
                let content = fs.readFileSync(fileSrc, 'utf8');
                content = content.replace(/const\s+CACHE_NAME\s*=\s*['"][^'"]+['"];?/, `const CACHE_NAME = '${NEW_SW_CACHE}';`);
                safeWriteFileSync(fileSrc, content);
                const minified = await minify(content, { mangle: false });
                safeWriteFileSync(path.join(distDir, file), minified.code);
            } else {
                console.log(`📄 Copiando ${file}...`);
                fs.copySync(fileSrc, path.join(distDir, file));
            }
        }
    }

    // 3. Minificar HTMLs raíz (index.html, 404.html) y estampar ?v=<BUILD_VERSION> en JS/CSS locales
    const rootHtmlFiles = ['index.html', '404.html'];
    for (const html of rootHtmlFiles) {
        const htmlSrc = path.join(srcDir, html);
        if (fs.existsSync(htmlSrc)) {
            console.log(`📄 Copiando y actualizando caché de assets en ${html}...`);
            let content = fs.readFileSync(htmlSrc, 'utf8');
            if (html === 'index.html') {
                // Actualizar ?v=<BUILD_VERSION> también en el index.html raíz (GitHub Pages sirve desde /)
                const stampedRoot = content.replace(
                    /((?:src|href)=["'])((?:js|css)\/[^"'?]+)(?:\?[^"']*)?(["'])/gi,
                    `$1$2?v=${BUILD_VERSION}$3`
                );
                safeWriteFileSync(htmlSrc, stampedRoot);
                content = stampedRoot;
            }
            content = content.replace(/<!--[\s\S]*?-->/g, '');
            safeWriteFileSync(path.join(distDir, html), content);
        }
    }

    // 4. Procesar y Minificar CSS
    console.log('🎨 Procesando hojas de estilo CSS...');
    const cssSrcDir = path.join(srcDir, 'css');
    const cssDistDir = path.join(distDir, 'css');
    fs.ensureDirSync(cssDistDir);

    if (fs.existsSync(cssSrcDir)) {
        const cssFiles = fs.readdirSync(cssSrcDir).filter(f => f.endsWith('.css'));
        for (const file of cssFiles) {
            const filePath = path.join(cssSrcDir, file);
            const content = fs.readFileSync(filePath, 'utf8');
            const minified = cleanCSS.minify(content);
            if (minified.errors.length) {
                console.error(`❌ Error en CSS ${file}:`, minified.errors);
            }
            safeWriteFileSync(path.join(cssDistDir, file), minified.styles);
            console.log(`   ⚡ CSS Minificado: ${file}`);
        }
    }

    // 5. Procesar y Minificar JS (Mangle: False) recursivamente
    console.log('⚡ Procesando archivos de lógica JS...');
    const jsSrcDir = path.join(srcDir, 'js');
    const jsDistDir = path.join(distDir, 'js');
    fs.ensureDirSync(jsDistDir);

    const processJsDirectory = async (currentSrc, currentDist) => {
        fs.ensureDirSync(currentDist);
        const entries = fs.readdirSync(currentSrc, { withFileTypes: true });
        for (const entry of entries) {
            const srcPath = path.join(currentSrc, entry.name);
            const distPath = path.join(currentDist, entry.name);

            if (entry.isDirectory()) {
                await processJsDirectory(srcPath, distPath);
            } else if (entry.name.endsWith('.js')) {
                let content = fs.readFileSync(srcPath, 'utf8');
                if (entry.name === 'products-data.js') {
                    // Sanitizar cost_price y audit (privados de admin) en copias públicas de products-data.js
                    content = content.replace(/"cost_price"\s*:\s*[^,\n\r}\]]+,?/g, '');
                    // Eliminar bloques "audit": { ... } con balanceo de llaves seguro
                    let out = '';
                    let pos = 0;
                    const keyRe = /"audit"\s*:\s*\{/g;
                    let m;
                    while ((m = keyRe.exec(content)) !== null) {
                        out += content.slice(pos, m.index);
                        let i = m.index + m[0].length - 1; // índice de '{'
                        let depth = 0;
                        let inStr = false;
                        let esc = false;
                        for (; i < content.length; i++) {
                            const ch = content[i];
                            if (inStr) {
                                if (esc) { esc = false; }
                                else if (ch === '\\') { esc = true; }
                                else if (ch === '"') { inStr = false; }
                            } else {
                                if (ch === '"') inStr = true;
                                else if (ch === '{') depth++;
                                else if (ch === '}') {
                                    depth--;
                                    if (depth === 0) { i++; break; }
                                }
                            }
                        }
                        while (i < content.length && /[\s,]/.test(content[i])) i++;
                        pos = i;
                        keyRe.lastIndex = pos;
                    }
                    out += content.slice(pos);
                    content = out.replace(/,(\s*[}\]])/g, '$1');
                }
                try {
                    const minified = await minify(content, {
                        mangle: false,
                        compress: { passes: 2 }
                    });
                    safeWriteFileSync(distPath, minified.code);
                    const relName = path.relative(jsSrcDir, srcPath).replace(/\\/g, '/');
                    console.log(`   ⚡ JS Minificado: ${relName}`);
                } catch (err) {
                    console.error(`   ❌ Error minificando JS ${entry.name}:`, err.message);
                    fs.copySync(srcPath, distPath);
                }
            } else if (entry.name.endsWith('.json')) {
                fs.copySync(srcPath, distPath);
            }
        }
    };

    if (fs.existsSync(jsSrcDir)) {
        // Limpiar archivos/carpetas huérfanas en docs/js que ya no existen en js/
        removeOrphans(jsSrcDir, jsDistDir);
        await processJsDirectory(jsSrcDir, jsDistDir);
    }

    // 6. Crear el archivo iniciar.bat de conveniencia en la carpeta docs
    console.log('📄 Generando iniciar.bat en la carpeta docs...');
    const batContent = `@echo off\r\ntitle Servidor de Produccion (Minificado) - LA TARIMA\r\necho =========================================================\r\necho Iniciando Servidor local para la carpeta MINIFICADA (docs)\r\necho =========================================================\r\necho.\r\necho TIP: Para probar la version final optimizada:\r\necho 1. Abrir en tu navegador: http://localhost:7500\r\necho 2. Para cerrar el servidor, presiona Ctrl+C en esta ventana.\r\necho.\r\necho =========================================================\r\necho.\r\n\r\n:: Abre el navegador local en el puerto 7500\r\nstart http://localhost:7500\r\n\r\n:: Inicia el servidor express en una sola linea de comando Node\r\nnode -e "const express = require('express'); const path = require('path'); const app = express(); app.use(express.static('.')); app.get('*', (req, res) => res.sendFile(path.resolve('./index.html'))); app.listen(7500, () => console.log('>>> Servidor web listo en el puerto 7500.'));"\r\n`;
    fs.writeFileSync(path.join(distDir, 'iniciar.bat'), batContent, 'utf8');

    console.log('\n🎉 ¡CONSTRUCCIÓN LOCAL COMPLETADA EN CARPETA /docs/!');
}

build().catch(console.error);
