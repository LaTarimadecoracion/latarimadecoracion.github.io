// js/admin/importer/admin-ml-importer.js
// --- MÓDULO AUTÓNOMO DE IMPORTACIÓN DESDE MERCADO LIBRE ---
// Totalmente aislado e independiente de los demás módulos

(function() {
    'use strict';

    let currentImportData = null;
    let isProcessing = false;
    let activePreviewToken = 0;

    // Estado temporal en memoria de categorías mientras se trabaja en el importador
    // (NO usa localStorage: sobrevive entre importaciones seguidas y se resetea al cambiar de pestaña/página o recargar)
    let workingPrimaryCatId = 'Borrador';
    let workingExtraCatIds = [];

    function escAttr(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function getSelectableCategories() {
        return (window.sessionProducts || []).filter(c =>
            c && c.id && !String(c.id).endsWith('-todos') && c.id !== 'Borrador'
        );
    }

    function getRubroLabel(rubroId) {
        const key = rubroId || 'carpinteria';
        const found = (window.rubros || []).find(r => r && r.id === key);
        if (found && found.name) return found.name;
        return key.charAt(0).toUpperCase() + key.slice(1);
    }

    function groupCategoriesByRubro(catList) {
        const groups = new Map();
        catList.forEach(c => {
            const rubroKey = c.rubro || 'carpinteria';
            if (!groups.has(rubroKey)) groups.set(rubroKey, []);
            groups.get(rubroKey).push(c);
        });
        return groups;
    }

    function syncWorkingCategoryState() {
        const validIds = new Set(getSelectableCategories().map(c => c.id));
        if (workingPrimaryCatId !== 'Borrador' && !validIds.has(workingPrimaryCatId)) {
            workingPrimaryCatId = 'Borrador';
        }
        workingExtraCatIds = Array.from(new Set(workingExtraCatIds))
            .filter(id => validIds.has(id) && id !== workingPrimaryCatId && id !== 'Borrador');
    }

    // Umbral mínimo para considerar una foto "grande" (descarta miniaturas, íconos y muestras)
    const MIN_LARGE_MAX_SIDE = 500;
    const MIN_LARGE_MIN_SIDE = 250;

    // Sufijos de miniatura / baja resolución conocidos en Mercado Libre
    const ML_THUMB_SUFFIX_RE = /-(?:I|S|T|R|Q|N|V|W|E|G|C|Y|AB|AC|AD|B|M|P)\.(?:webp|jpe?g|png)(?:\?.*)?$/i;
    const ML_LARGE_SUFFIX_RE = /-(?:O|F|L|Z)\.(?:webp|jpe?g|png)(?:\?.*)?$/i;

    function extractMlAssetId(url) {
        const m = String(url || '').match(/(\d{5,}-[A-Z]{2,4}\d+_\d{4,8})/i);
        return m ? m[1].toUpperCase() : null;
    }

    function normalizeMlImageUrl(rawUrl) {
        let u = String(rawUrl || '').trim()
            .replace(/\\u002F/gi, '/')
            .replace(/\\\//g, '/')
            .replace(/&amp;/gi, '&')
            .replace(/["'<>)\]]+$/, '');
        if (!/^https?:\/\//i.test(u)) return '';
        if (u.includes('frontend-assets') || u.includes('ui-navigation') || u.includes('/org-img/') || u.includes('/resources/')) {
            return '';
        }
        return u;
    }

    function upgradeMlUrlToHighRes(url) {
        const clean = normalizeMlImageUrl(url);
        if (!clean) return '';
        if (!clean.includes('mlstatic.com')) return clean;
        const assetId = extractMlAssetId(clean);
        if (assetId) {
            // Formato oficial de máxima resolución de galería ML
            const extMatch = clean.match(/\.(webp|jpe?g|png)(?:\?.*)?$/i);
            const ext = extMatch ? extMatch[1].toLowerCase() : 'webp';
            return `https://http2.mlstatic.com/D_NQ_NP_2X_${assetId}-F.${ext}`;
        }
        return clean.replace(/-[A-Z]{1,2}\.(webp|jpe?g|png)(\?.*)?$/i, '-O.$1');
    }

    function dedupeMlUrls(urlList, upgradeToHighRes = true) {
        const seenKeys = new Set();
        const result = [];
        for (const raw of (urlList || [])) {
            const clean = normalizeMlImageUrl(raw);
            if (!clean) continue;
            const finalUrl = upgradeToHighRes ? upgradeMlUrlToHighRes(clean) : clean;
            const assetId = extractMlAssetId(finalUrl);
            const key = assetId ? `ml:${assetId}` : finalUrl.split('?')[0];
            if (!seenKeys.has(key)) {
                seenKeys.add(key);
                result.push(finalUrl);
            }
        }
        return result;
    }

    /**
     * Extrae SOLO las imágenes grandes de la galería principal del producto en el HTML de Mercado Libre.
     * Ignora miniaturas (-R, -I, -S, -T, -Q, -V, -AB, D_Q_NP_), carruseles de otros productos y badges.
     */
    function extractLargeMlPicturesFromHtml(rawHtml) {
        const html = String(rawHtml || '').replace(/\\u002F/gi, '/').replace(/\\\//g, '/');
        const mainGalleryUrls = [];

        // 1. PRIORIDAD MÁXIMA: atributo data-zoom (Mercado Libre SOLO lo pone en las fotos grandes de la galería principal)
        const zoomRe = /data-zoom=["'](https:\/\/http2\.mlstatic\.com\/[^"']+)["']/gi;
        let m;
        while ((m = zoomRe.exec(html)) !== null) {
            mainGalleryUrls.push(m[1]);
        }

        // 2. PRIORIDAD 2: bloque JSON "gallery":{"pictures":[...]} o "pictures":[{"id":"..."}] del producto principal
        if (mainGalleryUrls.length === 0) {
            const galleryBlockMatch = html.match(/"gallery"\s*:\s*\{[\s\S]{0,12000}?"pictures"\s*:\s*\[([\s\S]{0,15000}?)\]/i);
            if (galleryBlockMatch && galleryBlockMatch[1]) {
                const block = galleryBlockMatch[1];
                const idRe = /"id"\s*:\s*"(\d{5,}-[A-Z]{2,4}\d+_\d{4,8})"/gi;
                while ((m = idRe.exec(block)) !== null) {
                    mainGalleryUrls.push(`https://http2.mlstatic.com/D_NQ_NP_2X_${m[1]}-F.webp`);
                }
                if (mainGalleryUrls.length === 0) {
                    const urlRe = /https:\/\/http2\.mlstatic\.com\/D_NQ_NP_[^\s"'<>\)]+/gi;
                    while ((m = urlRe.exec(block)) !== null) {
                        if (!ML_THUMB_SUFFIX_RE.test(m[0])) mainGalleryUrls.push(m[0]);
                    }
                }
            }
        }

        // 3. PRIORIDAD 3: etiquetas <img> exclusivas de la figura principal (ui-pdp-gallery__figure__image)
        if (mainGalleryUrls.length === 0) {
            const figRe = /<img[^>]+ui-pdp-gallery__figure__image[^>]+>/gi;
            while ((m = figRe.exec(html)) !== null) {
                const tag = m[0];
                const srcM = tag.match(/(?:data-zoom|src)=["'](https:\/\/http2\.mlstatic\.com\/[^"']+)["']/i);
                if (srcM && srcM[1] && !ML_THUMB_SUFFIX_RE.test(srcM[1])) {
                    mainGalleryUrls.push(srcM[1]);
                }
            }
        }

        // 4. PRIORIDAD 4: JSON-LD "@type":"Product" -> "image"
        if (mainGalleryUrls.length === 0) {
            const ldRe = /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi;
            while ((m = ldRe.exec(html)) !== null) {
                try {
                    const obj = JSON.parse(m[1]);
                    const items = Array.isArray(obj) ? obj : (Array.isArray(obj['@graph']) ? obj['@graph'] : [obj]);
                    items.forEach(it => {
                        if (it && it['@type'] === 'Product' && it.image) {
                            const imgs = Array.isArray(it.image) ? it.image : [it.image];
                            imgs.forEach(u => { if (typeof u === 'string') mainGalleryUrls.push(u); });
                        }
                    });
                } catch (_) {}
            }
        }

        if (mainGalleryUrls.length > 0) {
            return dedupeMlUrls(mainGalleryUrls, true);
        }

        // 5. FALLBACK (si pegó un fragmento sin estructura de galería):
        // Tomar únicamente URLs grandes (-O, -F, -L, 2X_) y descartar TODA miniatura conocida
        const rawMatches = html.match(/https:\/\/http2\.mlstatic\.com\/D_NQ_NP_[^\s"'<>\)]+/gi) || [];
        const largeOnly = rawMatches.filter(u => {
            if (/D_Q_NP_/i.test(u)) return false;
            if (ML_THUMB_SUFFIX_RE.test(u)) return false;
            return ML_LARGE_SUFFIX_RE.test(u) || /D_NQ_NP_2X_/i.test(u);
        });
        return dedupeMlUrls(largeOnly, true);
    }

    // Mide las dimensiones reales (en píxeles) de cada imagen remota en el navegador
    function probeImageDimensions(url) {
        return new Promise((resolve) => {
            const img = new Image();
            let done = false;
            const finish = (res) => {
                if (done) return;
                done = true;
                resolve(res);
            };
            const timer = setTimeout(() => finish({ url, width: 0, height: 0, ok: false }), 7000);
            img.onload = () => {
                clearTimeout(timer);
                finish({ url, width: img.naturalWidth || 0, height: img.naturalHeight || 0, ok: true });
            };
            img.onerror = () => {
                clearTimeout(timer);
                finish({ url, width: 0, height: 0, ok: false });
            };
            img.referrerPolicy = 'no-referrer';
            img.src = url;
        });
    }

    async function filterLargeImagesByRealSize(urls) {
        const deduped = dedupeMlUrls(urls, false);
        if (deduped.length === 0) return { large: [], discardedSmall: 0 };

        const probed = await Promise.all(deduped.map(probeImageDimensions));
        const large = [];
        let discardedSmall = 0;

        probed.forEach(item => {
            if (!item.ok) {
                // Si el navegador no pudo medirla (ej. bloqueo temporal), descartar si tiene sufijo de miniatura
                if (!ML_THUMB_SUFFIX_RE.test(item.url) && !/D_Q_NP_/i.test(item.url)) {
                    large.push({ url: item.url, width: 0, height: 0 });
                } else {
                    discardedSmall++;
                }
                return;
            }
            const maxSide = Math.max(item.width, item.height);
            const minSide = Math.min(item.width, item.height);
            if (maxSide >= MIN_LARGE_MAX_SIDE && minSide >= MIN_LARGE_MIN_SIDE) {
                large.push({ url: item.url, width: item.width, height: item.height });
            } else {
                discardedSmall++;
            }
        });

        return { large, discardedSmall };
    }

    function renderMlExtraCategoriesUI() {
        syncWorkingCategoryState();

        const cats = getSelectableCategories();
        const catById = new Map(cats.map(c => [c.id, c]));
        const chipsEl = document.getElementById('ml-view-extra-cats-chips');
        const pickerEl = document.getElementById('ml-view-extra-cat-picker');
        const checklistEl = document.getElementById('ml-view-extra-cats-checklist');
        const resetBtn = document.getElementById('btn-ml-reset-categories');

        if (resetBtn) {
            const hasSelection = workingPrimaryCatId !== 'Borrador' || workingExtraCatIds.length > 0;
            resetBtn.style.display = hasSelection ? 'inline-block' : 'none';
        }

        if (chipsEl) {
            if (workingExtraCatIds.length === 0) {
                chipsEl.innerHTML = `<span style="font-size: 0.74rem; color: #94A3B8; font-style: italic;">Ninguna subcategoría adicional seleccionada</span>`;
            } else {
                chipsEl.innerHTML = workingExtraCatIds.map(id => {
                    const cat = catById.get(id);
                    const label = cat ? (cat.name || id) : id;
                    return `
                        <span style="display: inline-flex; align-items: center; gap: 5px; background: #EFF6FF; color: #1D4ED8; border: 1px solid #BFDBFE; border-radius: 999px; padding: 2px 9px; font-size: 0.75rem; font-weight: 700;">
                            <span>${escAttr(label)}</span>
                            <button type="button" class="btn-ml-remove-extra-cat" data-cat-id="${escAttr(id)}" title="Quitar" style="background: none; border: none; color: #1E40AF; cursor: pointer; font-weight: 900; padding: 0 2px; line-height: 1; font-size: 0.9rem;">×</button>
                        </span>
                    `;
                }).join('');
            }
        }

        if (pickerEl) {
            const extraSet = new Set(workingExtraCatIds);
            const available = cats.filter(c => c.id !== workingPrimaryCatId && !extraSet.has(c.id));
            const grouped = groupCategoriesByRubro(available);
            let optsHtml = `<option value="">+ Agregar otra subcategoría...</option>`;
            grouped.forEach((groupCats, rubroKey) => {
                optsHtml += `<optgroup label="${escAttr(getRubroLabel(rubroKey))}">`;
                groupCats.forEach(c => {
                    optsHtml += `<option value="${escAttr(c.id)}">${escAttr(c.name || c.id)}</option>`;
                });
                optsHtml += `</optgroup>`;
            });
            pickerEl.innerHTML = optsHtml;
            pickerEl.value = '';
        }

        if (checklistEl) {
            const extraSet = new Set(workingExtraCatIds);
            const grouped = groupCategoriesByRubro(cats);
            let listHtml = '';
            grouped.forEach((groupCats, rubroKey) => {
                listHtml += `<div style="font-size: 0.68rem; font-weight: 800; color: #64748B; text-transform: uppercase; letter-spacing: 0.4px; margin-top: 4px;">${escAttr(getRubroLabel(rubroKey))}</div>`;
                groupCats.forEach(c => {
                    const isPrimary = c.id === workingPrimaryCatId;
                    const isChecked = isPrimary || extraSet.has(c.id);
                    listHtml += `
                        <label style="display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 3px 6px; border-radius: 6px; cursor: ${isPrimary ? 'default' : 'pointer'}; background: ${isPrimary ? '#F1F5F9' : 'transparent'}; font-size: 0.8rem; color: #1E293B; margin: 0;">
                            <span style="display: inline-flex; align-items: center; gap: 7px;">
                                <input type="checkbox" class="ml-extra-cat-cb" value="${escAttr(c.id)}" ${isChecked ? 'checked' : ''} ${isPrimary ? 'disabled' : ''} style="width: 15px; height: 15px; cursor: ${isPrimary ? 'default' : 'pointer'};">
                                <span>${escAttr(c.name || c.id)}</span>
                            </span>
                            ${isPrimary ? '<span style="font-size: 0.68rem; font-weight: 700; color: #475569;">Principal</span>' : ''}
                        </label>
                    `;
                });
            });
            checklistEl.innerHTML = listHtml || `<span style="font-size: 0.76rem; color: #94A3B8;">No hay categorías disponibles.</span>`;
        }
    }

    function bindMlCategoryControlsOnce() {
        const primarySelect = document.getElementById('ml-view-target-category');
        if (!primarySelect || primarySelect.dataset.mlCatBound === 'true') return;
        primarySelect.dataset.mlCatBound = 'true';

        primarySelect.addEventListener('change', () => {
            workingPrimaryCatId = primarySelect.value || 'Borrador';
            workingExtraCatIds = workingExtraCatIds.filter(id => id !== workingPrimaryCatId);
            renderMlExtraCategoriesUI();
        });

        const picker = document.getElementById('ml-view-extra-cat-picker');
        if (picker) {
            picker.addEventListener('change', () => {
                const picked = picker.value;
                if (picked && picked !== 'Borrador' && picked !== workingPrimaryCatId && !workingExtraCatIds.includes(picked)) {
                    workingExtraCatIds.push(picked);
                }
                renderMlExtraCategoriesUI();
            });
        }

        const chips = document.getElementById('ml-view-extra-cats-chips');
        if (chips) {
            chips.addEventListener('click', (e) => {
                const delBtn = e.target.closest('.btn-ml-remove-extra-cat');
                if (!delBtn) return;
                const catId = delBtn.dataset.catId;
                workingExtraCatIds = workingExtraCatIds.filter(id => id !== catId);
                renderMlExtraCategoriesUI();
            });
        }

        const checklist = document.getElementById('ml-view-extra-cats-checklist');
        if (checklist) {
            checklist.addEventListener('change', (e) => {
                const cb = e.target.closest('.ml-extra-cat-cb');
                if (!cb || cb.disabled) return;
                const id = cb.value;
                if (cb.checked) {
                    if (!workingExtraCatIds.includes(id) && id !== workingPrimaryCatId) {
                        workingExtraCatIds.push(id);
                    }
                } else {
                    workingExtraCatIds = workingExtraCatIds.filter(x => x !== id);
                }
                renderMlExtraCategoriesUI();
            });
        }

        const toggleBtn = document.getElementById('btn-ml-toggle-extra-checklist');
        if (toggleBtn && checklist) {
            toggleBtn.addEventListener('click', () => {
                const isOpen = checklist.style.display === 'flex';
                checklist.style.display = isOpen ? 'none' : 'flex';
                toggleBtn.textContent = isOpen ? 'Lista múltiple' : 'Ocultar lista';
            });
        }

        const resetBtn = document.getElementById('btn-ml-reset-categories');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                window.resetMlWorkingCategories();
            });
        }
    }

    // Resetear categorías de trabajo al salir o cambiar de página
    window.resetMlWorkingCategories = function() {
        workingPrimaryCatId = 'Borrador';
        workingExtraCatIds = [];

        const select = document.getElementById('ml-view-target-category');
        if (select) select.value = 'Borrador';

        const checklist = document.getElementById('ml-view-extra-cats-checklist');
        const toggleBtn = document.getElementById('btn-ml-toggle-extra-checklist');
        if (checklist) checklist.style.display = 'none';
        if (toggleBtn) toggleBtn.textContent = 'Lista múltiple';

        renderMlExtraCategoriesUI();
    };

    // Inicializar selector de categorías al cargar o abrir la pestaña
    window.populateMlTargetCategories = function() {
        const select = document.getElementById('ml-view-target-category');
        if (!select) return;

        syncWorkingCategoryState();
        const grouped = groupCategoriesByRubro(getSelectableCategories());

        let html = '<option value="Borrador">📝 Borrador (Oculto - Por defecto)</option>';
        grouped.forEach((groupCats, rubroKey) => {
            html += `<optgroup label="${escAttr(getRubroLabel(rubroKey))}">`;
            groupCats.forEach(c => {
                html += `<option value="${escAttr(c.id)}">${escAttr(c.name || c.id)}</option>`;
            });
            html += `</optgroup>`;
        });

        select.innerHTML = html;
        select.value = workingPrimaryCatId || 'Borrador';
        bindMlCategoryControlsOnce();
        renderMlExtraCategoriesUI();
    };

    // Cambio de pestañas en la vista dedicada
    window.switchMlViewTab = function(tab) {
        const btnUrl = document.getElementById('btn-ml-tab-url');
        const btnHtml = document.getElementById('btn-ml-tab-html');
        const btnManual = document.getElementById('btn-ml-tab-manual');

        const panelUrl = document.getElementById('ml-view-subpanel-url');
        const panelHtml = document.getElementById('ml-view-subpanel-html');
        const panelManual = document.getElementById('ml-view-subpanel-manual');

        const resetBtn = (btn) => {
            if (!btn) return;
            btn.classList.remove('active');
            btn.style.background = 'transparent';
            btn.style.color = '#475569';
        };

        resetBtn(btnUrl);
        resetBtn(btnHtml);
        resetBtn(btnManual);

        if (panelUrl) panelUrl.style.display = 'none';
        if (panelHtml) panelHtml.style.display = 'none';
        if (panelManual) panelManual.style.display = 'none';

        if (tab === 'url') {
            if (btnUrl) {
                btnUrl.classList.add('active');
                btnUrl.style.background = '#2D3277';
                btnUrl.style.color = '#FFFFFF';
            }
            if (panelUrl) panelUrl.style.display = 'flex';
        } else if (tab === 'html') {
            if (btnHtml) {
                btnHtml.classList.add('active');
                btnHtml.style.background = '#2563EB';
                btnHtml.style.color = '#FFFFFF';
            }
            if (panelHtml) panelHtml.style.display = 'flex';
        } else {
            if (btnManual) {
                btnManual.classList.add('active');
                btnManual.style.background = '#10B981';
                btnManual.style.color = '#FFFFFF';
            }
            if (panelManual) panelManual.style.display = 'flex';
        }
    };

    // Parser directo de Código Fuente HTML copiado desde el navegador
    window.parseHtmlSourceMl = function() {
        const rawHtml = document.getElementById('ml-view-input-html')?.value.trim() || '';
        if (!rawHtml) {
            setStatus('Por favor pegá el código fuente HTML de la página de Mercado Libre.', 'error');
            return;
        }

        // 1. Extraer Título
        let title = '';
        const titleMatch = rawHtml.match(/<title>([^<]+)<\/title>/i);
        if (titleMatch) {
            title = titleMatch[1].replace(/\|.*$/i, '').replace(/Mercado Libre.*$/i, '').trim();
        }
        if (!title) {
            const h1Match = rawHtml.match(/<h1[^>]*>([^<]+)<\/h1>/i);
            if (h1Match) title = h1Match[1].trim();
        }

        // 2. Extraer Precio
        let price = 0;
        const priceMatch = rawHtml.match(/andes-money-amount__fraction[^>]*>([0-9.]+)</i) ||
                           rawHtml.match(/"price"\s*:\s*([0-9.]+)/i);
        if (priceMatch) {
            price = parseFloat(priceMatch[1].replace(/\./g, '')) || 0;
        }

        // 3. Extraer ÚNICAMENTE las imágenes grandes de la galería principal (sin miniaturas ni relacionados)
        const cleanPictures = extractLargeMlPicturesFromHtml(rawHtml);

        // 4. Extraer Descripción
        let description = '';
        const descMatch = rawHtml.match(/class="ui-pdp-description__content"[^>]*>([\s\S]*?)<\/div>/i) ||
                          rawHtml.match(/class="ui-pdp-description"[^>]*>([\s\S]*?)<\/div>/i);
        if (descMatch) {
            description = descMatch[1]
                .replace(/<br\s*\/?>/gi, '\n')
                .replace(/<\/p>/gi, '\n\n')
                .replace(/<[^>]+>/g, '')
                .trim();
        }

        // 5. Detectar enlace original e ID MLA/MLAU si están en el HTML
        let permalink = '';
        const canonicalMatch = rawHtml.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i);
        if (canonicalMatch) permalink = canonicalMatch[1];

        let mlId = '';
        if (window.TarimaIdRegistry) {
            const fromPermalink = window.TarimaIdRegistry.extractExternalFromLink(permalink);
            if (fromPermalink) mlId = fromPermalink.id;
        }
        if (!mlId) {
            const idMatch = rawHtml.match(/\b(ML[A-Z]U\d{5,})\b/i) || rawHtml.match(/\b(ML[A-Z])[-_]?(\d{5,})\b/i);
            if (idMatch) mlId = idMatch[2] ? `${idMatch[1].toUpperCase()}${idMatch[2]}` : idMatch[1].toUpperCase();
        }

        currentImportData = {
            title: title || 'Producto Mercado Libre',
            price: price,
            description: description,
            permalink: permalink,
            mlId: mlId,
            pictures: cleanPictures
        };

        updatePreviewUI(currentImportData);
        setStatus(`🔍 <b>Verificando dimensiones reales...</b> Título: "${currentImportData.title}", Precio: $${price.toLocaleString('es-AR')}. Filtrando miniaturas automáticamente...`, 'info');
    };

    // Mensajes de estado
    function setStatus(msg, type = 'info') {
        const box = document.getElementById('ml-view-status');
        if (!box) return;

        if (!msg) {
            box.style.display = 'none';
            return;
        }

        box.style.display = 'block';
        if (type === 'error') {
            box.style.background = '#FEF2F2';
            box.style.color = '#991B1B';
            box.style.border = '1px solid #FCA5A5';
        } else if (type === 'success') {
            box.style.background = '#F0FDF4';
            box.style.color = '#166534';
            box.style.border = '1px solid #86EFAC';
        } else {
            box.style.background = '#EFF6FF';
            box.style.color = '#1E40AF';
            box.style.border = '1px solid #BFDBFE';
        }
        box.innerHTML = msg;
    }

    // Escanear por URL o MLA
    window.fetchMlProductDataFromView = async function() {
        if (isProcessing) return;
        const inputUrl = document.getElementById('ml-view-input-url')?.value.trim();
        if (!inputUrl) {
            setStatus('Por favor ingresá un link o código de publicación.', 'error');
            return;
        }

        const btn = document.getElementById('btn-view-fetch-ml');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = `<span class="material-symbols-outlined spin" style="font-size: 18px;">sync</span> <span>Leyendo...</span>`;
        }

        setStatus('Consultando publicación en Mercado Libre...', 'info');
        isProcessing = true;

        try {
            const res = await fetch('/api/scrape-ml-product', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: inputUrl })
            });

            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || 'No se pudo obtener la publicación automáticamente.');
            }

            currentImportData = data.product;
            updatePreviewUI(currentImportData);
            if (data.isPartial) {
                setStatus(`ℹ️ <b>Datos reconocidos desde el enlace:</b> ${data.message}`, 'info');
            } else {
                setStatus('✅ ¡Publicación escaneada con éxito!', 'success');
            }
        } catch (err) {
            console.warn('[ML Importer]', err.message);
            setStatus(`⚠️ ${err.message}`, 'error');
        } finally {
            isProcessing = false;
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `<span class="material-symbols-outlined" style="font-size: 19px;">bolt</span> <span>Escanear</span>`;
            }
        }
    };

    // Analizar texto pegado
    window.parseManualMlTextFromView = function() {
        const rawText = document.getElementById('ml-view-input-text')?.value.trim() || '';
        const rawImages = document.getElementById('ml-view-input-images')?.value.trim() || '';
        const manualLink = document.getElementById('ml-view-input-link')?.value.trim() || '';

        if (!rawText && !manualLink && !rawImages) {
            setStatus('Por favor pegá el texto, fotos o link del producto.', 'error');
            return;
        }

        const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
        let titleCandidate = lines[0] || 'Producto Mercado Libre';

        // Detectar si la primera línea es tipo "Nuevo | +100 vendidos" y tomar la siguiente
        if (titleCandidate.toLowerCase().includes('vendido') || titleCandidate.toLowerCase().includes('nuevo |')) {
            titleCandidate = lines[1] || titleCandidate;
        }

        // Detectar precio tipo $ 50.000 o 50000
        const priceMatch = rawText.match(/\$\s*([0-9.]+)/) || rawText.match(/precio\s*:\s*([0-9.]+)/i);
        let extractedPrice = 0;
        if (priceMatch) {
            extractedPrice = parseFloat(priceMatch[1].replace(/\./g, '')) || 0;
        }

        // Extraer fotos grandes desde el textarea de imágenes o del mismo texto (ignorando miniaturas)
        const combinedText = `${rawImages}\n${rawText}`;
        const imgUrls = combinedText.match(/https?:\/\/[^\s"'<>]+\.(webp|jpg|jpeg|png)(\?[^\s"'<>]*)?/gi) || [];
        const mlStaticUrls = combinedText.match(/https:\/\/http2\.mlstatic\.com\/D_NQ_NP_[^\s"'<>)]+/gi) || [];
        const nonThumbUrls = [...imgUrls, ...mlStaticUrls].filter(u => !ML_THUMB_SUFFIX_RE.test(u) && !/D_Q_NP_/i.test(u));
        const foundPictures = dedupeMlUrls(nonThumbUrls, true);

        currentImportData = {
            title: titleCandidate,
            price: extractedPrice,
            description: rawText,
            permalink: manualLink,
            pictures: foundPictures
        };

        updatePreviewUI(currentImportData);
        setStatus(`🔍 Verificando tamaño real de ${foundPictures.length} foto(s)...`, 'info');
    };

    // Renderizar la tira de miniaturas grandes con tamaño en px y botón quitar (×)
    function renderFilteredPreviewGallery(photoItems, discardedSmall = 0) {
        const imgEl = document.getElementById('ml-view-prev-img');
        const countEl = document.getElementById('ml-view-prev-photos-count');
        const thumbsEl = document.getElementById('ml-view-prev-thumbnails');

        if (currentImportData) {
            currentImportData.pictures = photoItems.map(p => p.url);
            currentImportData._photoMeta = photoItems;
        }

        if (countEl) {
            if (photoItems.length > 0) {
                const discNote = discardedSmall > 0 ? ` · ${discardedSmall} miniatura(s) descartada(s)` : '';
                countEl.textContent = `✅ ${photoItems.length} foto(s) grande(s) lista(s)${discNote}`;
            } else {
                countEl.textContent = discardedSmall > 0
                    ? `⚠️ 0 fotos grandes (se descartaron ${discardedSmall} miniaturas pequeñas)`
                    : `0 fotos remotas (podés agregarlas en el editor)`;
            }
        }

        if (imgEl) {
            imgEl.src = photoItems[0]?.url || 'img/logo_provisional.png';
        }

        if (thumbsEl) {
            thumbsEl.innerHTML = '';
            photoItems.forEach((item, idx) => {
                const wrap = document.createElement('div');
                wrap.style.cssText = 'position: relative; flex-shrink: 0; width: 64px; height: 64px; border-radius: 8px; overflow: hidden; border: 2px solid ' + (idx === 0 ? '#2563EB' : '#CBD5E1') + '; background: #FFF; cursor: pointer;';
                wrap.title = idx === 0 ? 'Portada principal' : 'Clic para elegir como portada';

                const thumb = document.createElement('img');
                thumb.src = item.url;
                thumb.referrerPolicy = 'no-referrer';
                thumb.style.cssText = 'width: 100%; height: 100%; object-fit: cover; display: block;';
                thumb.addEventListener('click', () => {
                    if (idx === 0) return;
                    const reordered = [...photoItems];
                    const [picked] = reordered.splice(idx, 1);
                    reordered.unshift(picked);
                    renderFilteredPreviewGallery(reordered, discardedSmall);
                });
                wrap.appendChild(thumb);

                if (item.width && item.height) {
                    const dimBadge = document.createElement('span');
                    dimBadge.textContent = `${item.width}×${item.height}`;
                    dimBadge.style.cssText = 'position: absolute; left: 2px; bottom: 2px; background: rgba(15,23,42,0.78); color: #fff; font-size: 9px; font-weight: 700; padding: 1px 4px; border-radius: 4px; line-height: 1.2; pointer-events: none;';
                    wrap.appendChild(dimBadge);
                }

                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.textContent = '×';
                delBtn.title = 'Quitar esta foto';
                delBtn.style.cssText = 'position: absolute; top: 2px; right: 2px; width: 18px; height: 18px; border-radius: 50%; border: none; background: rgba(220,38,38,0.92); color: #fff; font-size: 13px; font-weight: 900; line-height: 1; cursor: pointer; display: flex; align-items: center; justify-content: center; padding: 0;';
                delBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const remaining = photoItems.filter((_, i) => i !== idx);
                    renderFilteredPreviewGallery(remaining, discardedSmall);
                });
                wrap.appendChild(delBtn);

                thumbsEl.appendChild(wrap);
            });
        }
    }

    // Actualizar tarjeta de previsualización (con filtrado real por dimensiones en píxeles)
    async function updatePreviewUI(prod) {
        if (!prod) return;
        const myToken = ++activePreviewToken;

        const card = document.getElementById('ml-view-preview-card');
        const badge = document.getElementById('ml-view-badge-status');
        const btnSave = document.getElementById('btn-ml-save-direct');
        const btnEditor = document.getElementById('btn-ml-open-in-editor');

        const titleIn = document.getElementById('ml-view-prev-title-input');
        const priceIn = document.getElementById('ml-view-prev-price-input');
        const descIn = document.getElementById('ml-view-prev-desc');
        const countEl = document.getElementById('ml-view-prev-photos-count');
        const thumbsEl = document.getElementById('ml-view-prev-thumbnails');

        if (card) {
            card.style.opacity = '1';
            card.style.pointerEvents = 'auto';
            card.style.border = '1.5px solid #86EFAC';
            card.style.display = 'block';
        }
        if (badge) {
            if (prod.isPartial) {
                badge.textContent = 'Datos Parciales (Completar)';
                badge.style.background = '#FEF3C7';
                badge.style.color = '#B45309';
            } else {
                badge.textContent = 'Listo para Guardar';
                badge.style.background = '#DCFCE7';
                badge.style.color = '#15803D';
            }
        }
        if (btnSave) btnSave.disabled = false;
        if (btnEditor) btnEditor.disabled = false;

        if (titleIn) titleIn.value = prod.title || '';
        if (priceIn) priceIn.value = prod.price || 0;
        if (descIn) descIn.value = prod.description || '';

        const rawPhotos = Array.isArray(prod.pictures) ? prod.pictures : [];
        if (rawPhotos.length === 0) {
            renderFilteredPreviewGallery([], 0);
            return;
        }

        if (countEl) countEl.textContent = `⏳ Filtrando miniaturas y verificando ${rawPhotos.length} foto(s)...`;
        if (thumbsEl) thumbsEl.innerHTML = '';

        const { large, discardedSmall } = await filterLargeImagesByRealSize(rawPhotos);
        if (myToken !== activePreviewToken) return; // Llegó otro escaneo más reciente

        renderFilteredPreviewGallery(large, discardedSmall);

        const priceNum = Number(prod.price) || 0;
        const discText = discardedSmall > 0 ? ` (se descartaron automáticamente ${discardedSmall} miniaturas pequeñas)` : '';

        // Verificar en la Base de IDs si este MLA ya existe en el catálogo WEB (evitar duplicados)
        let detectedMlId = prod.mlId || '';
        if (!detectedMlId && window.TarimaIdRegistry) {
            const ext = window.TarimaIdRegistry.extractExternalFromLink(prod.permalink || '');
            if (ext) detectedMlId = ext.id;
        }
        let dupAlertHtml = '';
        let statusType = 'success';
        if (detectedMlId && window.TarimaIdRegistry) {
            const dupCheck = window.TarimaIdRegistry.resolveId(`ml:${detectedMlId}`);
            if (dupCheck.found && dupCheck.matches.length > 0) {
                const m = dupCheck.matches[0];
                statusType = 'error';
                dupAlertHtml = `<div style="margin-top:8px; padding:8px 10px; background:#fef2f2; border:1.5px solid #fca5a5; border-radius:8px; color:#991b1b; font-size:0.82rem;">⚠️ <b>¡ATENCIÓN — ID YA VINCULADO!</b> El código <code>${detectedMlId}</code> ya pertenece al producto <b>ID WEB #${m.webId}</b> ("${m.title}"${m.medida ? ' · ' + m.medida : ''}). Revisalo antes de guardar para no duplicar.</div>`;
            }
        }
        const idTag = detectedMlId ? ` · ID ML: <code>${detectedMlId}</code>` : '';

        setStatus(
            `🎉 <b>¡Extracción Lista!</b> "${prod.title || 'Producto'}", Precio: $${priceNum.toLocaleString('es-AR')} — <b>${large.length} foto(s) grande(s)</b>${discText}${idTag}.${dupAlertHtml}`,
            statusType
        );
    }

    function collectWorkingProductCategories() {
        syncWorkingCategoryState();
        const selectEl = document.getElementById('ml-view-target-category');
        const targetCatId = (selectEl && selectEl.value) ? selectEl.value : (workingPrimaryCatId || 'Borrador');
        workingPrimaryCatId = targetCatId;

        const extraIds = workingExtraCatIds.filter(id => id && id !== targetCatId && id !== 'Borrador');
        const realIds = Array.from(new Set([
            ...(targetCatId !== 'Borrador' ? [targetCatId] : []),
            ...extraIds
        ]));

        const todosSet = new Set();
        realIds.forEach(cid => {
            const cat = (window.sessionProducts || []).find(c => c.id === cid);
            const rubro = cat?.rubro || 'carpinteria';
            todosSet.add(`${rubro}-todos`);
        });

        const productCategories = targetCatId === 'Borrador'
            ? Array.from(new Set(['Borrador', ...realIds, ...todosSet]))
            : Array.from(new Set([targetCatId, ...realIds, ...todosSet]));

        return {
            targetCatId,
            extraIds,
            realIds,
            productCategories
        };
    }

    // ── Opciones rápidas de publicación (Envíos, Oferta directa y Ofertas por cantidad) ──
    window.addMlDiscountTierRow = function(minUnits, discountPercent, shippingDiscountPercent) {
        const container = document.getElementById('ml-qty-discounts-container');
        if (!container) return;

        const existingCount = container.querySelectorAll('.ml-discount-tier-row').length;
        const defMin = (minUnits !== undefined && minUnits !== null)
            ? minUnits
            : (existingCount === 0 ? 3 : (existingCount === 1 ? 6 : (existingCount * 3 + 3)));
        const defDisc = (discountPercent !== undefined && discountPercent !== null)
            ? discountPercent
            : (existingCount === 0 ? 10 : (existingCount === 1 ? 15 : 20));
        const defShip = (shippingDiscountPercent !== undefined && shippingDiscountPercent !== null)
            ? shippingDiscountPercent
            : 0;

        const row = document.createElement('div');
        row.className = 'ml-discount-tier-row';
        row.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr 1fr auto; gap: 6px; align-items: center; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 7px; padding: 6px 8px; font-size: 0.76rem;';
        row.innerHTML = `
            <div>
                <label style="display: block; font-size: 0.66rem; color: #64748B; font-weight: 600;">Desde (uds)</label>
                <input type="number" class="ml-tier-units" min="1" value="${defMin}" style="width: 100%; box-sizing: border-box; padding: 3px 5px; border: 1px solid #CBD5E1; border-radius: 5px; font-size: 0.78rem; font-weight: 700;">
            </div>
            <div>
                <label style="display: block; font-size: 0.66rem; color: #DC2626; font-weight: 600;">% OFF prod.</label>
                <input type="number" class="ml-tier-percent" min="0" max="90" value="${defDisc}" style="width: 100%; box-sizing: border-box; padding: 3px 5px; border: 1px solid #CBD5E1; border-radius: 5px; font-size: 0.78rem; font-weight: 700; color: #DC2626;">
            </div>
            <div>
                <label style="display: block; font-size: 0.66rem; color: #0284C7; font-weight: 600;">% OFF envío</label>
                <input type="number" class="ml-tier-ship-percent" min="0" max="100" value="${defShip}" style="width: 100%; box-sizing: border-box; padding: 3px 5px; border: 1px solid #CBD5E1; border-radius: 5px; font-size: 0.78rem; font-weight: 700; color: #0284C7;">
            </div>
            <button type="button" class="ml-tier-remove" title="Eliminar escala" style="background: none; border: none; color: #EF4444; font-size: 1.15rem; cursor: pointer; padding: 0 4px; line-height: 1; margin-top: 10px;">&times;</button>
        `;
        row.querySelector('.ml-tier-remove')?.addEventListener('click', () => row.remove());
        container.appendChild(row);
    };

    function collectMlPublicationOptions() {
        const isFreeShipping = !!document.getElementById('ml-ship-is-free')?.checked;
        const logEnabledEl = document.getElementById('ml-ship-log-enabled');
        const logisticaEnabled = logEnabledEl ? !!logEnabledEl.checked : true;
        const logFreeMin = parseInt(document.getElementById('ml-ship-log-free-min')?.value, 10);
        const logMaxUnits = parseInt(document.getElementById('ml-ship-log-max-units')?.value, 10);

        const fleteEnabledEl = document.getElementById('ml-ship-flete-enabled');
        const fleteEnabled = fleteEnabledEl ? !!fleteEnabledEl.checked : true;
        const fleteFreeMin = parseInt(document.getElementById('ml-ship-flete-free-min')?.value, 10);

        const shippingConfig = {
            logisticaEnabled,
            logisticaCost: 0,
            logisticaMaxUnits: (!isNaN(logMaxUnits) && logMaxUnits > 0) ? logMaxUnits : undefined,
            logisticaFreeMinUnits: (!isNaN(logFreeMin) && logFreeMin > 0) ? logFreeMin : undefined,
            fleteEnabled,
            fleteCost: 0,
            fleteFreeMinUnits: (!isNaN(fleteFreeMin) && fleteFreeMin > 0) ? fleteFreeMin : undefined,
            otroEnabled: false,
            otroLabel: 'A convenir',
            otroCost: 0,
            isFreeShipping
        };

        const directOfferPct = Math.max(0, Math.min(90, parseFloat(document.getElementById('ml-offer-discount-pct')?.value) || 0));

        const rows = [...(document.getElementById('ml-qty-discounts-container')?.querySelectorAll('.ml-discount-tier-row') || [])];
        const quantityDiscounts = rows.map(r => {
            const minUnits = parseInt(r.querySelector('.ml-tier-units')?.value, 10) || 0;
            const discountPercent = parseFloat(r.querySelector('.ml-tier-percent')?.value) || 0;
            const shippingDiscountPercent = parseFloat(r.querySelector('.ml-tier-ship-percent')?.value) || 0;
            return { minUnits, discountPercent, shippingDiscountPercent };
        }).filter(d => d.minUnits >= 1 && (d.discountPercent > 0 || d.shippingDiscountPercent > 0));

        if (directOfferPct > 0 && !quantityDiscounts.some(d => d.minUnits === 1)) {
            quantityDiscounts.unshift({
                minUnits: 1,
                discountPercent: directOfferPct,
                shippingDiscountPercent: 0
            });
        }
        quantityDiscounts.sort((a, b) => a.minUnits - b.minUnits);

        return {
            shippingConfig,
            directOfferPct,
            quantityDiscounts
        };
    }

    function resetMlQuickPubOptions() {
        const isFree = document.getElementById('ml-ship-is-free');
        const logEn = document.getElementById('ml-ship-log-enabled');
        const logFreeMin = document.getElementById('ml-ship-log-free-min');
        const logMaxU = document.getElementById('ml-ship-log-max-units');
        const fltEn = document.getElementById('ml-ship-flete-enabled');
        const fltFreeMin = document.getElementById('ml-ship-flete-free-min');
        const offerPct = document.getElementById('ml-offer-discount-pct');
        const qtyCont = document.getElementById('ml-qty-discounts-container');

        if (isFree) isFree.checked = false;
        if (logEn) logEn.checked = true;
        if (logFreeMin) logFreeMin.value = '';
        if (logMaxU) logMaxU.value = '';
        if (fltEn) fltEn.checked = true;
        if (fltFreeMin) fltFreeMin.value = '';
        if (offerPct) offerPct.value = '';
        if (qtyCont) qtyCont.innerHTML = '';
    }

    // Resetear formulario (mantiene categoría principal, subcategorías y opciones rápidas mientras trabajás, salvo que resetCategories=true)
    window.resetMlImporterView = function(resetCategories = false, options = {}) {
        currentImportData = null;
        const htmlInput = document.getElementById('ml-view-input-html');
        const card = document.getElementById('ml-view-preview-card');
        const badge = document.getElementById('ml-view-badge-status');
        const btnSave = document.getElementById('btn-ml-save-direct');
        const btnEditor = document.getElementById('btn-ml-open-in-editor');
        const titleIn = document.getElementById('ml-view-prev-title-input');
        const priceIn = document.getElementById('ml-view-prev-price-input');
        const descIn = document.getElementById('ml-view-prev-desc');
        const imgEl = document.getElementById('ml-view-prev-img');
        const countEl = document.getElementById('ml-view-prev-photos-count');
        const thumbsEl = document.getElementById('ml-view-prev-thumbnails');

        if (htmlInput) htmlInput.value = '';
        if (titleIn) titleIn.value = '';
        if (priceIn) priceIn.value = '';
        if (descIn) descIn.value = '';
        if (imgEl) imgEl.src = 'img/logo_provisional.png';
        if (countEl) countEl.textContent = '0 fotos listas para descargar';
        if (thumbsEl) thumbsEl.innerHTML = '';

        if (card) {
            card.style.opacity = '0.6';
            card.style.pointerEvents = 'none';
            card.style.border = '1px dashed #CBD5E1';
        }
        if (badge) {
            badge.textContent = 'Esperando datos';
            badge.style.background = '#F1F5F9';
            badge.style.color = '#64748B';
        }
        if (btnSave) btnSave.disabled = true;
        if (btnEditor) btnEditor.disabled = true;

        if (resetCategories === true) {
            window.resetMlWorkingCategories();
            resetMlQuickPubOptions();
        }
        if (!options.keepStatus) {
            setStatus('');
        }
    };

    // Guardar directamente en la tienda
    window.saveMlProductDirectly = async function() {
        if (!currentImportData || isProcessing) return;

        const { targetCatId, extraIds, productCategories } = collectWorkingProductCategories();
        if (!targetCatId) {
            alert('Por favor elegí una categoría de destino.');
            return;
        }

        const titleVal = document.getElementById('ml-view-prev-title-input')?.value.trim() || currentImportData.title;
        const priceVal = parseFloat(document.getElementById('ml-view-prev-price-input')?.value) || currentImportData.price || 0;
        const descVal = document.getElementById('ml-view-prev-desc')?.value.trim() || currentImportData.description || '';
        const pubOpts = collectMlPublicationOptions();

        const btnSave = document.getElementById('btn-ml-save-direct');
        if (btnSave) {
            btnSave.disabled = true;
            btnSave.innerHTML = `<span class="material-symbols-outlined spin" style="font-size: 20px;">sync</span> <span>Descargando fotos y guardando...</span>`;
        }
        isProcessing = true;
        setStatus('Procesando imágenes en WebP y guardando en las categorías seleccionadas...', 'info');

        try {
            // 1. Descargar y optimizar imágenes si vinieron (en img/<rubro>/categorias/<categoria>/<producto>/)
            let localImages = [];
            const photos = currentImportData.pictures || [];
            if (photos.length > 0) {
                const targetCatObj = (window.sessionProducts || []).find(c => c && c.id === targetCatId);
                const catNameForImg = (targetCatObj && targetCatObj.name) ? targetCatObj.name : targetCatId;
                let rubroForImg = 'carpinteria';
                if (targetCatId === 'cat-21-mu7q9i7y' || targetCatId === 'electricidad-todos') rubroForImg = 'electricidad';
                else if (targetCatId === 'cat-23-mu93q76a' || targetCatId === 'herrajes-todos') rubroForImg = 'herrajes';
                else if (String(targetCatId).startsWith('pintureria')) rubroForImg = 'pintureria';

                const dlRes = await fetch('/api/download-remote-images', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        title: titleVal,
                        rubro: rubroForImg,
                        category: catNameForImg,
                        images: photos
                    })
                });
                const dlData = await dlRes.json();
                if (dlData.success && Array.isArray(dlData.savedImages)) {
                    localImages = dlData.savedImages;
                }
            }

            const coverImage = localImages[0] || photos[0] || 'img/logo_provisional.png';

            // 2. Construir objeto de producto estándar (incluyendo principal + subcategorías adicionales + todos)
            let mlIdToSave = currentImportData.mlId || '';
            if (!mlIdToSave && window.TarimaIdRegistry) {
                const ext = window.TarimaIdRegistry.extractExternalFromLink(currentImportData.permalink || '');
                if (ext) mlIdToSave = ext.id;
            }
            const extIdsObj = mlIdToSave ? { ml: [mlIdToSave] } : undefined;

            const newProd = {
                id: String(Date.now()),
                title: titleVal,
                description: descVal,
                image: coverImage,
                order: 0,
                visible: targetCatId !== 'Borrador',
                primaryCatId: targetCatId,
                categories: productCategories,
                external_ids: extIdsObj,
                shippingConfig: pubOpts.shippingConfig,
                ...(pubOpts.directOfferPct > 0 ? { discountPercent: pubOpts.directOfferPct } : {}),
                ...(pubOpts.quantityDiscounts.length > 0 ? { quantityDiscounts: pubOpts.quantityDiscounts } : {}),
                createdAt: Date.now(),
                last_modified: Date.now(),
                lastPublicChangeAt: Date.now(),
                lastPublicChangeType: 'created',
                acabados_groups: [
                    {
                        acabado_name: 'Estándar',
                        cover_image: coverImage,
                        images_list: localImages.length > 0 ? localImages : photos,
                        medidas_variants: [
                            {
                                medida: 'Estándar',
                                price: priceVal,
                                cost_price: Math.round(priceVal * 0.5),
                                link: currentImportData.permalink || '',
                                linkLabel: currentImportData.permalink ? 'Ver en Mercado Libre' : '',
                                external_ids: extIdsObj,
                                iconType: 'local_shipping',
                                stock: 5,
                                showPrice: true,
                                highlight: false,
                                default: true,
                                hidden: false
                            }
                        ]
                    }
                ]
            };
            // Generar shortId único de La Tarima por defecto también desde el Importador ML
            (function assignImporterShortId(prod) {
                const used = new Set();
                (window.sessionProducts || []).forEach(c => (c.products || []).forEach(p => {
                    if (p && p.shortId) used.add(String(p.shortId).trim().toUpperCase());
                }));
                let seq = 140;
                let cand = seq.toString(36).toUpperCase();
                while (used.has(cand)) { seq++; cand = seq.toString(36).toUpperCase(); }
                prod.shortId = cand;
            })(newProd);
            if (window.ProductAudit && typeof window.ProductAudit.stampCreated === 'function') {
                window.ProductAudit.stampCreated(newProd, 'Importador ML', newProd.createdAt);
            }

            // 3. Insertar en todas las categorías elegidas de sessionProducts (principal, adicionales y -todos)
            productCategories.forEach(cid => {
                const catObj = (window.sessionProducts || []).find(c => c.id === cid);
                if (!catObj) return;
                if (!catObj.products) catObj.products = [];
                if (!catObj.products.some(p => p && String(p.id) === String(newProd.id))) {
                    catObj.products.unshift(newProd);
                }
            });

            // 4. Guardar producto individual en el servidor
            let saved = false;
            try {
                const singleRes = await fetch('/api/save-product-single', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(newProd)
                });
                if (singleRes.ok) {
                    const data = await singleRes.json();
                    if (data.success) saved = true;
                }
            } catch (e) {
                console.warn(e);
            }

            if (!saved && typeof window.saveProductsToServer === 'function') {
                await window.saveProductsToServer();
            }

            // 5. Respaldar en localStorage
            try {
                localStorage.setItem('sessionProducts', JSON.stringify(window.sessionProducts));
            } catch (e) {}

            const totalCatsCount = 1 + extraIds.length;
            const extraNote = extraIds.length > 0 ? ` (+${extraIds.length} subcategoría${extraIds.length > 1 ? 's' : ''})` : '';
            window.resetMlImporterView(false, { keepStatus: true });
            setStatus(`🎉 ¡Producto <b>"${titleVal}"</b> guardado en ${totalCatsCount} categoría(s)${extraNote}! Ya podés pegar el siguiente.`, 'success');
            if (typeof window.showToast === 'function') {
                window.showToast('✅ Producto importado correctamente.', 'success');
            }
        } catch (err) {
            console.error(err);
            setStatus(`❌ Error al guardar producto: ${err.message}`, 'error');
        } finally {
            isProcessing = false;
            if (btnSave) {
                btnSave.disabled = false;
                btnSave.innerHTML = `<span class="material-symbols-outlined" style="font-size: 20px;">save</span> <span>Guardar Directamente en la Web</span>`;
            }
        }
    };

    // Abrir en el editor tradicional para quien quiera editar antes
    window.sendMlProductToEditor = async function() {
        if (!currentImportData) return;

        const titleVal = document.getElementById('ml-view-prev-title-input')?.value.trim() || currentImportData.title;
        const priceVal = parseFloat(document.getElementById('ml-view-prev-price-input')?.value) || currentImportData.price || 0;
        const descVal = document.getElementById('ml-view-prev-desc')?.value.trim() || currentImportData.description || '';
        const pubOpts = collectMlPublicationOptions();

        const { targetCatId, extraIds, productCategories } = collectWorkingProductCategories();
        let catIdx = 0;
        if (targetCatId && window.sessionProducts) {
            const preferredCatId = targetCatId !== 'Borrador' ? targetCatId : (extraIds[0] || targetCatId);
            const foundIdx = window.sessionProducts.findIndex(c => c.id === preferredCatId);
            if (foundIdx !== -1) catIdx = foundIdx;
        }

        // 1. Asegurar que el modal de producto esté disponible y se abra
        const prodModal = document.getElementById('admin-product-modal');
        if (typeof window.openProductForm === 'function') {
            window.openProductForm(catIdx, null);
        } else if (prodModal) {
            prodModal.style.display = 'flex';
        }

        // 2. Llenar los campos y categorías múltiples en el modal de producto
        setTimeout(() => {
            const inTitle = document.getElementById('admin-title');
            const inDesc = document.getElementById('admin-description');
            if (inTitle) inTitle.value = titleVal;
            if (inDesc) inDesc.value = descVal;

            const checkboxesContainer = document.getElementById('product-categories-checkboxes');
            if (checkboxesContainer) {
                const selectedSet = new Set(productCategories);
                checkboxesContainer.querySelectorAll('.cat-checkbox').forEach(cb => {
                    cb.checked = selectedSet.has(cb.value);
                });
                const preferredPrimary = targetCatId !== 'Borrador' ? targetCatId : (extraIds[0] || null);
                if (preferredPrimary) {
                    checkboxesContainer.querySelectorAll('.cat-primary-radio').forEach(radio => {
                        if (radio.value === preferredPrimary) {
                            radio.checked = true;
                            radio.dispatchEvent(new Event('change'));
                        }
                    });
                }
            }

            if (typeof window.createAcabadoGroupUI === 'function') {
                const groupsContainer = document.getElementById('admin-acabados-groups');
                if (groupsContainer) groupsContainer.innerHTML = '';

                window.createAcabadoGroupUI({
                    acabado_name: 'Estándar',
                    cover_image: currentImportData.pictures?.[0] || '',
                    images_list: currentImportData.pictures || [],
                    medidas_variants: [
                        {
                            medida: 'Estándar',
                            price: priceVal,
                            cost_price: Math.round(priceVal * 0.5),
                            link: currentImportData.permalink || '',
                            linkLabel: currentImportData.permalink ? 'Ver en Mercado Libre' : '',
                            iconType: 'local_shipping',
                            stock: 5,
                            showPrice: true,
                            highlight: false,
                            default: true,
                            hidden: false
                        }
                    ]
                });
            }

            // Transferir opciones rápidas de Envíos y Ofertas al Editor de Producto Completo
            const sc = pubOpts.shippingConfig;
            const setCheck = (id, val) => {
                const el = document.getElementById(id);
                if (el) el.checked = !!val;
            };
            const setVal = (id, val) => {
                const el = document.getElementById(id);
                if (el) el.value = (val !== undefined && val !== null) ? val : '';
            };
            setCheck('product-ship-is-free', sc.isFreeShipping);
            setCheck('product-ship-logistica-enabled', sc.logisticaEnabled);
            setVal('product-ship-logistica-free-min-units', sc.logisticaFreeMinUnits);
            setVal('product-ship-logistica-max-units', sc.logisticaMaxUnits);
            const logGrp = document.getElementById('product-ship-logistica-group');
            if (logGrp) logGrp.style.display = sc.logisticaEnabled ? 'grid' : 'none';

            setCheck('product-ship-flete-enabled', sc.fleteEnabled);
            setVal('product-ship-flete-free-min-units', sc.fleteFreeMinUnits);
            const fltGrp = document.getElementById('product-ship-flete-group');
            if (fltGrp) fltGrp.style.display = sc.fleteEnabled ? 'grid' : 'none';

            if (pubOpts.directOfferPct > 0) {
                const firstGroupDisc = document.querySelector('#admin-acabados-groups .group-acabado-discount');
                if (firstGroupDisc) {
                    firstGroupDisc.value = pubOpts.directOfferPct;
                    firstGroupDisc.dispatchEvent(new Event('input', { bubbles: true }));
                }
            }

            const discCont = document.getElementById('product-discounts-container');
            if (discCont && typeof window.createDiscountTierRow === 'function' && pubOpts.quantityDiscounts.length > 0) {
                discCont.innerHTML = '';
                pubOpts.quantityDiscounts.forEach(d => {
                    discCont.appendChild(window.createDiscountTierRow(d.minUnits, d.discountPercent, d.shippingDiscountPercent));
                });
            }

            if (prodModal) {
                prodModal.style.display = 'flex';
                prodModal.scrollIntoView({ behavior: 'smooth' });
            }
        }, 120);
    };

})();
