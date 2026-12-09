// _dev/fix-image-margins.js
// Recorta franjas laterales artificiales (blanco #FFFFFF o crema #F5F2EE) y halos WebP de 1-2px
// en fotos legacy de altura 791px, protegiendo fotos de estudio con fondo uniforme en los 4 lados.

const fs = require('fs');
const path = require('path');
const sharp = require('./node_modules/sharp');
sharp.cache(false);
const { generateThumbForFile } = require('./generate-thumbs');

const ROOT_DIR = path.join(__dirname, '..');
const IMG_DIR = path.join(ROOT_DIR, 'img');

function walkImages(dir, list = []) {
    if (!fs.existsSync(dir)) return list;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) {
            walkImages(p, list);
        } else if (/\.(webp|jpe?g|png)$/i.test(e.name) && !e.name.toLowerCase().endsWith('_thumb.webp')) {
            list.push(p);
        }
    }
    return list;
}

async function run() {
    const files = walkImages(IMG_DIR);
    let fixed = 0;
    let skippedStudio = 0;
    let errors = 0;

    console.log(`🔍 Escaneando ${files.length} imágenes en img/ (blanco + crema #F5F2EE + halos)...`);

    for (const f of files) {
        try {
            const inputBuf = fs.readFileSync(f);
            const meta = await sharp(inputBuf).metadata();
            // Solo fotos afectadas por el antiguo pipeline (altura 791px)
            if (meta.height !== 791 || meta.width > 1200 || meta.width < 500) continue;

            const { data, info } = await sharp(inputBuf)
                .ensureAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true });

            const w = info.width;
            const h = info.height;
            const c = info.channels;

            // Detecta si una columna es una franja artificial clara uniforme (blanco #FFF o crema #F5F2EE)
            const isLightMarginCol = (x) => {
                let lightCount = 0;
                let total = 0;
                const r0 = data[(Math.floor(h / 2) * w + x) * c];
                const g0 = data[(Math.floor(h / 2) * w + x) * c + 1];
                const b0 = data[(Math.floor(h / 2) * w + x) * c + 2];
                if (r0 < 232 || g0 < 228 || b0 < 220) return false;
                for (let y = 0; y < h; y += 4) {
                    const idx = (y * w + x) * c;
                    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
                    const isClose = Math.abs(r - r0) <= 14 && Math.abs(g - g0) <= 14 && Math.abs(b - b0) <= 14;
                    const isLight = r >= 232 && g >= 228 && b >= 220;
                    if (isClose && isLight) lightCount++;
                    total++;
                }
                return (lightCount / total) >= 0.96;
            };

            const isLightMarginRow = (y) => {
                let lightCount = 0;
                let total = 0;
                for (let x = 25; x < w - 25; x += 8) {
                    const idx = (y * w + x) * c;
                    if (data[idx] >= 235 && data[idx + 1] >= 230 && data[idx + 2] >= 224) lightCount++;
                    total++;
                }
                return total > 0 && (lightCount / total) >= 0.96;
            };

            let left = 0;
            while (left < 380 && isLightMarginCol(left)) left++;
            let right = 0;
            while (right < 380 && isLightMarginCol(w - 1 - right)) right++;

            if (left >= 1 || right >= 1) {
                const topLight = isLightMarginRow(2);
                const botLight = isLightMarginRow(h - 3);
                if (topLight && botLight) {
                    skippedStudio++;
                    continue;
                }

                // Solo recortar si ambos lados tienen margen simétrico o halo finito (<= 6px)
                const isSymmetric = left >= 1 && right >= 1 && Math.abs(left - right) <= 10;
                const isThinHalo = left <= 5 && right <= 5;
                if (!isSymmetric && !isThinHalo) continue;

                const trimLeft = left > 0 ? Math.min(left + 2, Math.floor(w / 3)) : 0;
                const trimRight = right > 0 ? Math.min(right + 2, Math.floor(w / 3)) : 0;
                const newWidth = w - trimLeft - trimRight;
                if (newWidth < 400 || (trimLeft === 0 && trimRight === 0)) continue;

                const ext = path.extname(f).toLowerCase();
                let pipeline = sharp(inputBuf).extract({
                    left: trimLeft,
                    top: 0,
                    width: newWidth,
                    height: h
                });

                if (ext === '.webp') pipeline = pipeline.webp({ quality: 88 });
                else if (ext === '.jpg' || ext === '.jpeg') pipeline = pipeline.jpeg({ quality: 88 });
                else if (ext === '.png') pipeline = pipeline.png();

                const outBuf = await pipeline.toBuffer();
                let wrote = false;
                for (let attempt = 0; attempt < 3 && !wrote; attempt++) {
                    try {
                        fs.writeFileSync(f, outBuf);
                        wrote = true;
                    } catch (wErr) {
                        if (attempt === 2) throw wErr;
                        await new Promise(r => setTimeout(r, 200));
                    }
                }
                await generateThumbForFile(f, true);
                fixed++;
            }
        } catch (err) {
            errors++;
            console.warn(`⚠️ Error procesando ${f}:`, err.message);
        }
    }

    console.log(`✅ Pasada 2 completada: ${fixed} fotos corregidas y miniaturas regeneradas | ${skippedStudio} fotos de estudio protegidas | ${errors} errores.`);
}

run();
