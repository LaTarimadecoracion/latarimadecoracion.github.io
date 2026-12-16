/* =============================================================================
   js/admin-quotes.js
   Generador Profesional de Presupuestos para La Tarima 2.0
   Envío directo por WhatsApp, Email y exportación a PDF impreso
   ============================================================================= */

(function () {
    let currentQuote = {
        clientName: '',
        clientPhone: '',
        clientEmail: '',
        clientCuit: '',
        clientAddress: '',
        clientLocality: '',
        clientZip: '',
        validDays: 7,
        leadDays: '7 a 10',
        notes: '',
        items: [],
        shippingCost: 0,
        discountPercent: 0
    };

    const QUOTES_STORAGE_KEY = 'la_tarima_saved_quotes_v1';

    function getSavedQuotes() {
        try {
            const raw = localStorage.getItem(QUOTES_STORAGE_KEY);
            if (!raw) return [];
            let list = JSON.parse(raw);
            const now = Date.now();
            const maxAgeMs = 60 * 24 * 60 * 60 * 1000; // 60 días
            const filtered = list.filter(q => (now - (q.createdAt || now)) <= maxAgeMs);
            if (filtered.length !== list.length) {
                localStorage.setItem(QUOTES_STORAGE_KEY, JSON.stringify(filtered));
            }
            return filtered;
        } catch (e) {
            console.error('Error al obtener presupuestos:', e);
            return [];
        }
    }

    function saveCurrentQuoteToHistory(status = 'enviado') {
        if (currentQuote.items.length === 0) return null;
        try {
            const list = getSavedQuotes();
            const subtotal = currentQuote.items.reduce((acc, item) => acc + (item.qty * item.price), 0);
            const discountVal = Math.round(subtotal * (currentQuote.discountPercent / 100));
            const total = Math.max(0, subtotal - discountVal + Number(currentQuote.shippingCost));

            const newQuoteRecord = {
                id: 'P-' + Math.floor(100000 + Math.random() * 900000),
                createdAt: Date.now(),
                status: status,
                clientName: currentQuote.clientName || 'Cliente sin nombre',
                clientPhone: currentQuote.clientPhone || '',
                clientEmail: currentQuote.clientEmail || '',
                clientCuit: currentQuote.clientCuit || '',
                clientAddress: currentQuote.clientAddress || '',
                clientLocality: currentQuote.clientLocality || '',
                clientZip: currentQuote.clientZip || '',
                validDays: currentQuote.validDays,
                leadDays: currentQuote.leadDays || '7 a 10',
                notes: currentQuote.notes,
                items: JSON.parse(JSON.stringify(currentQuote.items)),
                shippingCost: currentQuote.shippingCost,
                discountPercent: currentQuote.discountPercent,
                totalAmount: total
            };

            list.unshift(newQuoteRecord);
            localStorage.setItem(QUOTES_STORAGE_KEY, JSON.stringify(list));
            renderAdminQuotes();
            return newQuoteRecord;
        } catch (e) {
            console.error('Error al guardar presupuesto en historial:', e);
            return null;
        }
    }

    function renderAdminQuotes() {
        const container = document.getElementById('admin-quotes-view');
        if (!container) return;

        const savedQuotes = getSavedQuotes();

        container.innerHTML = `
            <style id="admin-quotes-compact-css">
                #admin-quotes-view .aq-grid-main {
                    display: grid;
                    grid-template-columns: minmax(0, 1.65fr) minmax(290px, 1fr);
                    gap: 0.6rem;
                    align-items: start;
                }
                @media (max-width: 980px) {
                    #admin-quotes-view .aq-grid-main {
                        grid-template-columns: 1fr;
                    }
                }
                #admin-quotes-view .aq-card {
                    background: #ffffff;
                    border: 1px solid var(--admin-border-color);
                    border-radius: 10px;
                    padding: 0.6rem 0.75rem;
                }
                #admin-quotes-view .aq-head {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 6px;
                    padding-bottom: 0.35rem;
                    margin-bottom: 0.5rem;
                    border-bottom: 1px solid #f1f5f9;
                }
                #admin-quotes-view .aq-head h4 {
                    margin: 0;
                    font-size: 0.82rem;
                    font-weight: 800;
                    color: var(--admin-text-main);
                    display: flex;
                    align-items: center;
                    gap: 5px;
                }
                #admin-quotes-view .aq-head .material-symbols-outlined {
                    font-size: 17px;
                    color: var(--admin-accent);
                }
                #admin-quotes-view .form-group {
                    margin: 0;
                }
                #admin-quotes-view .form-group label {
                    display: block;
                    font-size: 0.69rem;
                    font-weight: 700;
                    color: #64748b;
                    margin-bottom: 2px;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                #admin-quotes-view .premium-input,
                #admin-quotes-view .premium-select {
                    padding: 0.28rem 0.45rem !important;
                    font-size: 0.78rem !important;
                    height: 30px !important;
                    min-height: 30px !important;
                    border-radius: 6px !important;
                }
                #admin-quotes-view textarea.premium-input {
                    height: auto !important;
                    min-height: 38px !important;
                    line-height: 1.25;
                }
                #admin-quotes-view .admin-table th,
                #admin-quotes-view .admin-table td {
                    padding: 0.32rem 0.45rem !important;
                    font-size: 0.76rem !important;
                }
                #admin-quotes-view .search-wrapper {
                    margin-bottom: 0.45rem !important;
                }
                #admin-quotes-view .search-wrapper input {
                    padding: 0.35rem 0.6rem 0.35rem 2rem !important;
                    font-size: 0.78rem !important;
                    height: 32px !important;
                }
                #admin-quotes-view .aq-act-btn {
                    border: none;
                    padding: 0.42rem 0.55rem;
                    border-radius: 7px;
                    font-weight: 700;
                    font-size: 0.76rem;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 5px;
                    white-space: nowrap;
                }
                #admin-quotes-view .aq-act-btn .material-symbols-outlined {
                    font-size: 16px;
                }
            </style>

            <div style="display: flex; flex-direction: column; gap: 0.6rem;">
                <div class="aq-grid-main">
                    <!-- COLUMNA IZQUIERDA: Cliente + Productos -->
                    <div style="display: flex; flex-direction: column; gap: 0.6rem; min-width: 0;">
                        <!-- Tarjeta 1: Datos del Cliente -->
                        <div class="aq-card">
                            <div class="aq-head">
                                <h4><span class="material-symbols-outlined">person</span> 1. Cliente</h4>
                                <div style="display: flex; align-items: center; gap: 4px;">
                                    <button type="button" id="btn-copy-client-data-request" class="btn-outline" style="padding: 2px 6px; color: var(--admin-accent); border-color: var(--admin-accent); display: inline-flex; align-items: center; gap: 3px; border-radius: 5px; font-size: 0.7rem;" title="Copiar Datos de Envío / Despacho">
                                        <span class="material-symbols-outlined" style="font-size: 14px;">content_copy</span> Envío
                                    </button>
                                    <button type="button" id="btn-copy-billing-data-request" class="btn-outline" style="padding: 2px 6px; color: #2563eb; border-color: #93c5fd; background: #eff6ff; display: inline-flex; align-items: center; gap: 3px; border-radius: 5px; font-size: 0.7rem;" title="Copiar Datos de Facturación (CUIT/IVA)">
                                        <span class="material-symbols-outlined" style="font-size: 14px;">receipt</span> Factura
                                    </button>
                                    <button type="button" id="btn-copy-bank-transfer-details" class="btn-outline" style="padding: 2px 6px; color: #16a34a; border-color: #86efac; background: #f0fdf4; display: inline-flex; align-items: center; gap: 3px; border-radius: 5px; font-size: 0.7rem;" title="Copiar Datos Bancarios (CBU / ALIAS)">
                                        <span class="material-symbols-outlined" style="font-size: 14px;">account_balance</span> CBU
                                    </button>
                                </div>
                            </div>
                            <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.45rem;">
                                <div class="form-group">
                                    <label for="quote-client-name">Cliente / Empresa *</label>
                                    <input type="text" id="quote-client-name" class="premium-input" placeholder="ej: Lucía Fernández" value="${currentQuote.clientName}">
                                </div>
                                <div class="form-group">
                                    <label for="quote-client-phone">WhatsApp (sin 0/15)</label>
                                    <input type="text" id="quote-client-phone" class="premium-input" placeholder="ej: 1167007723" value="${currentQuote.clientPhone}">
                                </div>
                                <div class="form-group">
                                    <label for="quote-client-cuit">DNI / CUIT</label>
                                    <input type="text" id="quote-client-cuit" class="premium-input" placeholder="ej: 20-35281538-2" value="${currentQuote.clientCuit || ''}">
                                </div>
                                <div class="form-group">
                                    <label for="quote-client-address">Dirección (Calle y N°)</label>
                                    <input type="text" id="quote-client-address" class="premium-input" placeholder="ej: Av. Rivadavia 12345" value="${currentQuote.clientAddress}">
                                </div>
                                <div class="form-group">
                                    <label for="quote-client-zip">CP (auto-flete)</label>
                                    <input type="text" id="quote-client-zip" class="premium-input" placeholder="ej: 1706" value="${currentQuote.clientZip}">
                                </div>
                                <div class="form-group">
                                    <label for="quote-client-locality">Localidad / Barrio</label>
                                    <input type="text" id="quote-client-locality" class="premium-input" placeholder="ej: Haedo" value="${currentQuote.clientLocality}">
                                </div>
                            </div>
                        </div>

                        <!-- Tarjeta 2: Agregar Productos e Ítems a medida -->
                        <div class="aq-card">
                            <div class="aq-head">
                                <h4><span class="material-symbols-outlined">add_shopping_cart</span> 2. Productos & A Medida</h4>
                                <button type="button" id="btn-quote-add-custom" class="btn-outline" style="font-size: 0.72rem; padding: 2px 8px; border-radius: 5px; font-weight: 700;">
                                    + Ítem A Medida
                                </button>
                            </div>

                            <!-- Buscador de Catálogo -->
                            <div class="search-wrapper" style="position: relative;">
                                <span class="material-symbols-outlined" style="font-size: 16px;">search</span>
                                <input type="text" id="quote-product-search" placeholder="Buscá un producto del catálogo (ej: Organizador, Estantería...)" autocomplete="off">
                                <div id="quote-search-results" style="display: none; position: absolute; top: 100%; left: 0; right: 0; background: white; border: 1px solid #cbd5e1; border-radius: 8px; box-shadow: 0 10px 25px rgba(0,0,0,0.15); max-height: 220px; overflow-y: auto; z-index: 100;"></div>
                            </div>

                            <!-- Tabla de Ítems Presupuestados -->
                            <div class="admin-table-wrapper">
                                <table class="admin-table">
                                    <thead>
                                        <tr>
                                            <th>Producto / Ítem</th>
                                            <th style="width: 56px; text-align: center;">Cant.</th>
                                            <th style="width: 96px; text-align: right;">Unit.</th>
                                            <th style="width: 90px; text-align: right;">Subtotal</th>
                                            <th style="width: 30px; text-align: center;"></th>
                                        </tr>
                                    </thead>
                                    <tbody id="quote-items-tbody">
                                        ${currentQuote.items.length === 0 ? `
                                            <tr>
                                                <td colspan="5" style="text-align: center; padding: 0.85rem !important; color: var(--admin-text-subtle); font-style: italic;">
                                                    Sin ítems aún. Buscá un producto o tocá "+ Ítem A Medida".
                                                </td>
                                            </tr>
                                        ` : currentQuote.items.map((item, idx) => {
                                            const sourceData = (window.sessionProducts && window.sessionProducts.length > 0) ? window.sessionProducts : (window.productsData || []);
                                            let product = null;
                                            sourceData.forEach(c => (c.products || []).forEach(p => { if (String(p.id) === String(item.productId)) product = p; }));

                                            let acabadosHTML = '';
                                            let medidasHTML = '';

                                            if (product) {
                                                if (product.acabados_groups && product.acabados_groups.length > 0) {
                                                    const opts = product.acabados_groups.map(g => {
                                                        const name = g.acabado_name || 'Natural';
                                                        return `<option value="${name}" ${name === item.acabado ? 'selected' : ''}>${name}</option>`;
                                                    }).join('');
                                                    acabadosHTML = `<select class="quote-acabado-select premium-select" data-index="${idx}" style="font-size: 0.72rem !important; padding: 1px 4px !important; height: 24px !important; min-height: 24px !important;">${opts}</select>`;

                                                    const curGroup = product.acabados_groups.find(g => (g.acabado_name || '').trim().toLowerCase() === (item.acabado || '').trim().toLowerCase()) || product.acabados_groups[0];
                                                    if (curGroup && curGroup.medidas_variants && curGroup.medidas_variants.length > 0) {
                                                        const mOpts = curGroup.medidas_variants.map(m => {
                                                            const mName = m.medida || 'Estándar';
                                                            return `<option value="${mName}" ${mName === item.medida ? 'selected' : ''}>${mName}</option>`;
                                                        }).join('');
                                                        medidasHTML = `<select class="quote-medida-select premium-select" data-index="${idx}" style="font-size: 0.72rem !important; padding: 1px 4px !important; height: 24px !important; min-height: 24px !important;">${mOpts}</select>`;
                                                    }
                                                } else if (product.medidas_variants && product.medidas_variants.length > 0) {
                                                    const mOpts = product.medidas_variants.map(m => {
                                                        const mName = m.medida || 'Estándar';
                                                        return `<option value="${mName}" ${mName === item.medida ? 'selected' : ''}>${mName}</option>`;
                                                    }).join('');
                                                    medidasHTML = `<select class="quote-medida-select premium-select" data-index="${idx}" style="font-size: 0.72rem !important; padding: 1px 4px !important; height: 24px !important; min-height: 24px !important;">${mOpts}</select>`;
                                                }
                                            }

                                            return `
                                            <tr>
                                                <td>
                                                    <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 3px;">
                                                        ${item.image ? `<img src="${item.image}" style="width: 26px; height: 26px; object-fit: cover; border-radius: 4px; border: 1px solid #e2e8f0; flex-shrink: 0;">` : ''}
                                                        <input type="text" class="quote-item-title premium-input" data-index="${idx}" value="${item.title}" style="font-weight: 700; height: 26px !important; min-height: 26px !important;">
                                                    </div>
                                                    <div style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap;">
                                                        ${acabadosHTML}
                                                        ${medidasHTML}
                                                        <input type="text" class="quote-item-desc premium-input" data-index="${idx}" value="${item.details || ''}" placeholder="Detalles extra..." style="font-size: 0.72rem !important; height: 24px !important; min-height: 24px !important; color: #64748b; flex: 1; min-width: 100px;">
                                                    </div>
                                                </td>
                                                <td style="text-align: center;">
                                                    <input type="number" min="1" class="quote-item-qty premium-input" data-index="${idx}" value="${item.qty}" style="text-align: center; font-weight: 800; padding: 0.2rem !important;">
                                                </td>
                                                <td style="text-align: right;">
                                                    <input type="number" min="0" class="quote-item-price premium-input" data-index="${idx}" value="${item.price}" style="text-align: right; font-weight: 700;">
                                                </td>
                                                <td style="text-align: right; font-weight: 800; color: var(--admin-text-main); white-space: nowrap;">
                                                    $${(item.qty * item.price).toLocaleString()}
                                                </td>
                                                <td style="text-align: center;">
                                                    <button type="button" class="btn-remove-quote-item" data-index="${idx}" style="background: none; border: none; color: #ef4444; cursor: pointer; font-size: 1.05rem; line-height: 1;" title="Eliminar ítem">&times;</button>
                                                </td>
                                            </tr>
                                            `;
                                        }).join("")}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    <!-- COLUMNA DERECHA: Envío/Condiciones + Resumen y Botones -->
                    <div style="display: flex; flex-direction: column; gap: 0.6rem; min-width: 0;">
                        <!-- Tarjeta 3: Envío, Descuentos y Validez -->
                        <div class="aq-card">
                            <div class="aq-head">
                                <h4><span class="material-symbols-outlined">local_shipping</span> 3. Envío, Descuento & Validez</h4>
                            </div>
                            <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.45rem;">
                                <div class="form-group">
                                    <label for="quote-shipping-cost">Envío ($)</label>
                                    <input type="number" min="0" id="quote-shipping-cost" class="premium-input" placeholder="0 = Gratis" value="${currentQuote.shippingCost}">
                                </div>
                                <div class="form-group">
                                    <label for="quote-discount-percent">Descuento (% OFF)</label>
                                    <input type="number" min="0" max="100" id="quote-discount-percent" class="premium-input" placeholder="ej: 10" value="${currentQuote.discountPercent}">
                                </div>
                                <div class="form-group">
                                    <label for="quote-valid-days">Validez</label>
                                    <select id="quote-valid-days" class="premium-select">
                                        <option value="3" ${currentQuote.validDays == 3 ? 'selected' : ''}>3 Días</option>
                                        <option value="7" ${currentQuote.validDays == 7 ? 'selected' : ''}>7 Días</option>
                                        <option value="15" ${currentQuote.validDays == 15 ? 'selected' : ''}>15 Días</option>
                                        <option value="30" ${currentQuote.validDays == 30 ? 'selected' : ''}>30 Días</option>
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label for="quote-lead-days">Elaboración</label>
                                    <select id="quote-lead-days" class="premium-select">
                                        <option value="Inmediata / Stock" ${currentQuote.leadDays === 'Inmediata / Stock' ? 'selected' : ''}>Inmediata (Stock)</option>
                                        <option value="3 a 5" ${currentQuote.leadDays === '3 a 5' ? 'selected' : ''}>3 a 5 días háb.</option>
                                        <option value="7 a 10" ${currentQuote.leadDays === '7 a 10' ? 'selected' : ''}>7 a 10 días háb.</option>
                                        <option value="10 a 15" ${currentQuote.leadDays === '10 a 15' ? 'selected' : ''}>10 a 15 días háb.</option>
                                        <option value="15 a 20" ${currentQuote.leadDays === '15 a 20' ? 'selected' : ''}>15 a 20 días háb.</option>
                                    </select>
                                </div>
                            </div>
                            <div class="form-group" style="margin-top: 0.45rem;">
                                <label for="quote-notes">Nota para el cliente</label>
                                <textarea id="quote-notes" class="premium-input" rows="1" placeholder="ej: Incluye colocación bonificada.">${currentQuote.notes}</textarea>
                            </div>
                        </div>

                        <!-- Tarjeta 4: Resumen y Botones de Envío -->
                        <div style="background: #0f172a; color: #ffffff; border-radius: 10px; padding: 0.7rem 0.85rem; box-shadow: 0 4px 12px rgba(0,0,0,0.16);">
                            <div style="border-bottom: 1px solid #334155; padding-bottom: 0.4rem; margin-bottom: 0.55rem; display: flex; align-items: center; justify-content: space-between;">
                                <span style="font-size: 0.72rem; font-weight: 900; letter-spacing: 0.8px; text-transform: uppercase; color: #38bdf8;">Resumen & Envío</span>
                                <span class="material-symbols-outlined" style="color: #38bdf8; font-size: 19px;">receipt_long</span>
                            </div>

                            <!-- Totales Calculados -->
                            <div id="quote-preview-totals"></div>

                            <!-- Botones de Acción Directa -->
                            <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin-top: 0.65rem;">
                                <button type="button" id="btn-send-quote-wa" class="aq-act-btn" style="grid-column: 1 / -1; background: #25d366; color: white; padding: 0.5rem; font-size: 0.82rem; font-weight: 800;">
                                    <span class="material-symbols-outlined">send</span> Enviar por WhatsApp
                                </button>
                                <button type="button" id="btn-send-billing-request-wa" class="aq-act-btn" style="background: #2563eb; color: white;" title="Solicitar datos de facturación por WhatsApp">
                                    <span class="material-symbols-outlined">receipt</span> Pedir Factura
                                </button>
                                <button type="button" id="btn-send-cbu-wa" class="aq-act-btn" style="background: #16a34a; color: white;">
                                    <span class="material-symbols-outlined">account_balance</span> Enviar CBU
                                </button>
                                <button type="button" id="btn-quote-export-flux" class="aq-act-btn" style="background: #eab308; color: #422006; font-weight: 800;" title="Generar planilla Excel / Etiqueta FLUX">
                                    <span class="material-symbols-outlined">local_shipping</span> Etiqueta FLUX
                                </button>
                                <button type="button" id="btn-send-quote-email" class="aq-act-btn" style="background: #0284c7; color: white;">
                                    <span class="material-symbols-outlined">mail</span> Email
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Tarjeta 5: Historial de Presupuestos Guardados (Últimos 60 Días) -->
                <div class="aq-card">
                    <div class="aq-head">
                        <h4>
                            <span class="material-symbols-outlined">history</span>
                            Historial (Últimos 60 Días)
                        </h4>
                        <span class="admin-badge" style="background: #f1f5f9; color: #475569; font-weight: 800; font-size: 0.7rem; padding: 2px 8px; border-radius: 20px;">
                            ${savedQuotes.length} Guardados
                        </span>
                    </div>

                    <div class="admin-table-wrapper">
                        <table class="admin-table">
                            <thead>
                                <tr>
                                    <th>Cód. / Fecha</th>
                                    <th>Cliente</th>
                                    <th>Productos / Ítems</th>
                                    <th style="text-align: right;">Total</th>
                                    <th style="text-align: center;">Acción</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${savedQuotes.length === 0 ? `
                                    <tr>
                                        <td colspan="5" style="text-align: center; padding: 0.85rem !important; color: var(--admin-text-subtle); font-style: italic;">
                                            No hay presupuestos guardados en los últimos 60 días.
                                        </td>
                                    </tr>
                                ` : savedQuotes.map(q => {
                                    const dateStr = new Date(q.createdAt).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
                                    const itemsSummary = q.items.map(i => `${i.title} (x${i.qty})`).join(', ');
                                    return `
                                        <tr>
                                            <td>
                                                <strong style="font-size: 0.82rem; color: #0284c7; display: block;">${q.id}</strong>
                                                <span style="font-size: 0.72rem; color: #64748b;">${dateStr}</span>
                                            </td>
                                            <td>
                                                <strong style="font-size: 0.85rem; color: #0f172a; display: block;">${q.clientName}</strong>
                                                <span style="font-size: 0.73rem; color: #64748b;">${q.clientPhone ? 'WA: ' + q.clientPhone : ''} ${q.clientLocality ? '• ' + q.clientLocality : ''}</span>
                                            </td>
                                            <td style="max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.8rem; color: #334155;" title="${itemsSummary}">
                                                ${itemsSummary}
                                            </td>
                                            <td style="text-align: right; font-weight: 800; font-size: 0.9rem; color: #16a34a;">
                                                $${Number(q.totalAmount || 0).toLocaleString()}
                                            </td>
                                            <td style="text-align: center; white-space: nowrap;">
                                                <button type="button" class="btn-convert-quote-order btn-outline" data-id="${q.id}" style="font-size: 0.75rem; padding: 0.35rem 0.65rem; color: #16a34a; border-color: #bbf7d0; background: #f0fdf4; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;" title="Cargar como Pedido en el Panel de Pedidos">
                                                    <span class="material-symbols-outlined" style="font-size: 16px;">add_task</span> Cargar Pedido
                                                </button>
                                                <button type="button" class="btn-load-quote-edit btn-outline" data-id="${q.id}" style="font-size: 0.75rem; padding: 0.35rem 0.5rem; color: #0284c7; border-color: #bae6fd; background: #f0f9ff; font-weight: 700; cursor: pointer;" title="Recargar en el editor de presupuestos">
                                                    <span class="material-symbols-outlined" style="font-size: 16px;">edit</span>
                                                </button>
                                            </td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        bindEvents();
        updateTotalsPreview();
    }

    function recalculateAutoShippingCost() {
        if (!currentQuote.clientZip || currentQuote.clientZip.length < 4 || typeof window.lookupPostalCode !== 'function') {
            return;
        }

        const cpRes = window.lookupPostalCode(currentQuote.clientZip);
        if (!cpRes) return;

        let totalLogisticaCost = 0;
        let totalFleteCost = 0;
        let hasLogisticaOption = false;
        let hasFleteOption = false;

        const sourceData = (window.sessionProducts && window.sessionProducts.length > 0) ? window.sessionProducts : (window.productsData || []);

        if (currentQuote.items && currentQuote.items.length > 0) {
            currentQuote.items.forEach(item => {
                const qty = parseInt(item.qty) || 1;
                let foundProduct = null;

                if (item.productId && sourceData) {
                    sourceData.forEach(cat => {
                        (cat.products || []).forEach(p => {
                            if (p && String(p.id) === String(item.productId)) foundProduct = p;
                        });
                    });
                }

                const shipConf = (foundProduct && foundProduct.shippingConfig) ? foundProduct.shippingConfig : {};

                // 1. EVALUAR LOGÍSTICA / COURIER PARA ESTE ÍTEM
                if (cpRes.logistica && cpRes.logistica.active !== false && shipConf.logisticaEnabled !== false) {
                    hasLogisticaOption = true;
                    const manualCost = parseFloat(shipConf.logisticaCost) || 0;
                    const sysCost = cpRes.logistica.cost || 0;
                    const baseCost = manualCost > 0 ? manualCost : sysCost;

                    const freeMin = parseInt(shipConf.logisticaFreeMinUnits) || 0;
                    const maxUnits = parseInt(shipConf.logisticaMaxUnits) || 0;

                    const isFreeByQty = (freeMin > 0 && qty >= freeMin);
                    if (!isFreeByQty) {
                        const packages = maxUnits > 0 ? Math.ceil(qty / maxUnits) : 1;
                        totalLogisticaCost += (baseCost * packages);
                    }
                }

                // 2. EVALUAR FLETE PARTICULAR PARA ESTE ÍTEM
                if (cpRes.flete && cpRes.flete.active !== false && shipConf.fleteEnabled !== false) {
                    hasFleteOption = true;
                    const manualCost = parseFloat(shipConf.fleteCost) || 0;
                    const sysCost = cpRes.flete.cost || 0;
                    const baseCost = manualCost > 0 ? manualCost : sysCost;

                    const freeMin = parseInt(shipConf.fleteFreeMinUnits) || 0;
                    const maxUnits = parseInt(shipConf.fleteMaxUnits) || 0;

                    const isFreeByQty = (freeMin > 0 && qty >= freeMin);
                    if (!isFreeByQty) {
                        const packages = maxUnits > 0 ? Math.ceil(qty / maxUnits) : 1;
                        totalFleteCost += (baseCost * packages);
                    }
                }
            });
        }

        // Seleccionar el MEJOR PRECIO entre las modalidades de envío disponibles
        let bestShippingCost = 0;
        if (hasLogisticaOption && hasFleteOption) {
            bestShippingCost = Math.min(totalLogisticaCost, totalFleteCost);
        } else if (hasLogisticaOption) {
            bestShippingCost = totalLogisticaCost;
        } else if (hasFleteOption) {
            bestShippingCost = totalFleteCost;
        } else if (cpRes.logistica && cpRes.logistica.cost) {
            bestShippingCost = cpRes.logistica.cost;
        }

        currentQuote.shippingCost = bestShippingCost;
        const shipInp = document.getElementById('quote-shipping-cost');
        if (shipInp) shipInp.value = bestShippingCost;
    }

    function updateTotalsPreview() {
        const subtotal = currentQuote.items.reduce((acc, item) => acc + (item.qty * item.price), 0);
        const discountVal = Math.round(subtotal * (currentQuote.discountPercent / 100));
        const total = Math.max(0, subtotal - discountVal + Number(currentQuote.shippingCost));

        const container = document.getElementById('quote-preview-totals');
        if (!container) return;

        const fmt = (val) => '$' + Number(val).toLocaleString();

        container.innerHTML = `
            <div style="display: flex; flex-direction: column; gap: 6px; font-size: 0.85rem; color: #94a3b8;">
                <div style="display: flex; justify-content: space-between;">
                    <span>Cliente:</span>
                    <strong style="color: #ffffff;">${currentQuote.clientName || 'Sin especificar'}</strong>
                </div>
                <div style="display: flex; justify-content: space-between;">
                    <span>Ítems acumulados:</span>
                    <strong style="color: #ffffff;">${currentQuote.items.reduce((a, b) => a + Number(b.qty), 0)} un.</strong>
                </div>
                <div style="display: flex; justify-content: space-between; border-top: 1px dashed #334155; padding-top: 6px; margin-top: 4px;">
                    <span>Subtotal Productos:</span>
                    <strong style="color: #ffffff;">${fmt(subtotal)}</strong>
                </div>
                ${currentQuote.discountPercent > 0 ? `
                    <div style="display: flex; justify-content: space-between; color: #4ade80;">
                        <span>Descuento (${currentQuote.discountPercent}% OFF):</span>
                        <strong>-${fmt(discountVal)}</strong>
                    </div>
                ` : ''}
                <div style="display: flex; justify-content: space-between;">
                    <span>Envío:</span>
                    <strong style="color: #ffffff;">${currentQuote.shippingCost > 0 ? fmt(currentQuote.shippingCost) : 'Gratis / A convenir'}</strong>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #38bdf8; padding-top: 8px; margin-top: 6px; font-size: 1.1rem; color: #ffffff;">
                    <strong style="font-weight: 800;">TOTAL PRESUPUESTADO:</strong>
                    <strong style="font-weight: 900; font-size: 1.3rem; color: #38bdf8;">${fmt(total)}</strong>
                </div>
            </div>
        `;
    }

    function bindEvents() {
        // Form inputs sync
        document.getElementById('quote-client-name')?.addEventListener('input', (e) => { currentQuote.clientName = e.target.value; updateTotalsPreview(); });
        document.getElementById('quote-client-phone')?.addEventListener('input', (e) => { currentQuote.clientPhone = e.target.value; });
        document.getElementById('quote-client-email')?.addEventListener('input', (e) => { currentQuote.clientEmail = e.target.value; });
        document.getElementById('quote-client-cuit')?.addEventListener('input', (e) => { currentQuote.clientCuit = e.target.value; });
        
        document.getElementById('quote-client-address')?.addEventListener('input', (e) => { currentQuote.clientAddress = e.target.value; });
        document.getElementById('quote-client-locality')?.addEventListener('input', (e) => { currentQuote.clientLocality = e.target.value; updateTotalsPreview(); });

        const zipInp = document.getElementById('quote-client-zip');
        const locInp = document.getElementById('quote-client-locality');
        const shipInp = document.getElementById('quote-shipping-cost');

        zipInp?.addEventListener('input', (e) => {
            const val = e.target.value.trim();
            currentQuote.clientZip = val;
            if (typeof window.lookupPostalCode === 'function' && val.length >= 4) {
                const res = window.lookupPostalCode(val);
                if (res && res.localidad) {
                    if (locInp) {
                        locInp.value = res.localidad;
                        currentQuote.clientLocality = res.localidad;
                    }
                    recalculateAutoShippingCost();
                }
            }
            updateTotalsPreview();
        });

        document.getElementById('quote-shipping-cost')?.addEventListener('input', (e) => { currentQuote.shippingCost = parseFloat(e.target.value) || 0; updateTotalsPreview(); });
        document.getElementById('quote-discount-percent')?.addEventListener('input', (e) => { currentQuote.discountPercent = parseFloat(e.target.value) || 0; updateTotalsPreview(); });
        document.getElementById('quote-valid-days')?.addEventListener('change', (e) => { currentQuote.validDays = parseInt(e.target.value); });
        document.getElementById('quote-lead-days')?.addEventListener('change', (e) => { currentQuote.leadDays = e.target.value; });
        document.getElementById('quote-notes')?.addEventListener('input', (e) => { currentQuote.notes = e.target.value; });

        // Copiar Pedido de Datos al Cliente
        document.getElementById('btn-copy-client-data-request')?.addEventListener('click', () => {
            const requestText = `¡Hola! 👋 Para poder armarte la ficha del pedido y coordinar el despacho/envío de forma directa, ¿podrías pasarnos por acá los siguientes datos?

📌 Nombre y Apellido / Empresa:
📌 DNI:
📌 Teléfono de contacto:
📌 Dirección de entrega (Calle y N°):
📌 Piso / Dpto / Timbre (si aplica):
📌 Localidad / Barrio:
📌 Código Postal:
📌 Observaciones (ej. entrecalles, timbre, horario de entrega):

¡Muchas gracias!`;

            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(requestText).then(() => {
                    if (typeof showAdminToast === 'function') {
                        showAdminToast('📋 ¡Texto copiado! Pegalo en el chat de WhatsApp con el cliente.');
                    } else {
                        alert('📋 ¡Texto de pedido de datos copiado! Pegalo en el chat con el cliente.');
                    }
                }).catch(() => {
                    prompt('Copiar texto de solicitud de datos:', requestText);
                });
            } else {
                prompt('Copiar texto de solicitud de datos:', requestText);
            }
        });

        // Copiar y/o Enviar Solicitud de Datos de Facturación
        const sendBillingDataHandler = (directSend = false) => {
            const billingText = `📄 Solicitud de Datos para Facturación:
Para poder confeccionar la factura correspondiente a tu compra, ¿podrías indicarnos los siguientes datos?

📌 CUIT / CUIL / DNI:
📌 Razón Social / Nombre Completo:
📌 Condición frente al IVA (ej: Consumidor Final, Monotributo, Resp. Inscripto):
📌 Domicilio Fiscal:
📌 Email para envío del comprobante:

¡Muchas gracias! 🪵✨`;

            if (directSend && currentQuote.clientPhone) {
                let cleanPhone = String(currentQuote.clientPhone).replace(/\D/g, '');
                if (cleanPhone.length === 10) cleanPhone = '549' + cleanPhone;
                const encodedMsg = encodeURIComponent(billingText);
                window.open(`https://wa.me/${cleanPhone}?text=${encodedMsg}`, '_blank');
                if (typeof showAdminToast === 'function') {
                    showAdminToast('💬 Abriendo WhatsApp con solicitud de datos de facturación...');
                }
                return;
            }

            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(billingText).then(() => {
                    if (typeof showAdminToast === 'function') {
                        showAdminToast('📄 ¡Datos de facturación copiados! Pegalos en WhatsApp con el cliente.');
                    } else {
                        alert('📄 ¡Datos de facturación copiados! Pegalos en WhatsApp.');
                    }
                }).catch(() => {
                    prompt('Copiar solicitud de datos de facturación:', billingText);
                });
            } else {
                prompt('Copiar solicitud de datos de facturación:', billingText);
            }
        };

        document.getElementById('btn-copy-billing-data-request')?.addEventListener('click', () => sendBillingDataHandler(false));
        document.getElementById('btn-send-billing-request-wa')?.addEventListener('click', () => sendBillingDataHandler(true));

        // Copiar Datos Bancarios para Transferencia
        document.getElementById('btn-copy-bank-transfer-details')?.addEventListener('click', () => {
            const transfer = window.sessionPaymentConfig?.transfer || {};
            
            const bankLines = [];
            bankLines.push('🏦 Datos para Transferencia Bancaria Directa:');
            if (transfer.bank) bankLines.push(`• Banco: ${transfer.bank}`);
            if (transfer.alias) bankLines.push(`• ALIAS: ${transfer.alias}`);
            if (transfer.cbu) bankLines.push(`• CBU: ${transfer.cbu}`);
            if (transfer.titular) bankLines.push(`• Titular: ${transfer.titular}`);
            if (transfer.cuit) bankLines.push(`• CUIT: ${transfer.cuit}`);
            bankLines.push('\nPor favor, una vez realizada la transferencia envianos el comprobante por acá. ¡Muchas gracias! 🪵✨');

            const transferText = bankLines.join('\n');

            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(transferText).then(() => {
                    if (typeof showAdminToast === 'function') {
                        showAdminToast('🏦 ¡Datos bancarios copiados! Pegalos en el chat con el cliente.');
                    } else {
                        alert('🏦 ¡Datos bancarios copiados! Pegalos en el chat con el cliente.');
                    }
                }).catch(() => {
                    prompt('Copiar datos bancarios:', transferText);
                });
            } else {
                prompt('Copiar datos bancarios:', transferText);
            }
        });

        // Reset
        document.getElementById('btn-quote-reset')?.addEventListener('click', () => {
            if (confirm('¿Limpiar los datos del presupuesto actual?')) {
                currentQuote = { clientName: '', clientPhone: '', clientEmail: '', clientAddress: '', clientLocality: '', clientZip: '', validDays: 7, leadDays: '7 a 10', notes: '', items: [], shippingCost: 0, discountPercent: 0 };
                renderAdminQuotes();
            }
        });

        // Add custom item
        document.getElementById('btn-quote-add-custom')?.addEventListener('click', () => {
            currentQuote.items.push({ title: 'Trabajo a medida / Personalizado', details: '', qty: 1, price: 15000 });
            renderAdminQuotes();
        });

        // Search product (Combos / Offers style product picker con algoritmo inteligente)
        const searchInput = document.getElementById('quote-product-search');
        const resultsDiv = document.getElementById('quote-search-results');

        function normalizeSearchStr(str) {
            return (str || '')
                .toLowerCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .trim();
        }

        searchInput?.addEventListener('input', (e) => {
            const rawQuery = e.target.value;
            const normalizedQuery = normalizeSearchStr(rawQuery);
            if (!normalizedQuery) { resultsDiv.style.display = 'none'; return; }

            const queryWords = normalizedQuery.split(/\s+/).filter(w => w.length > 0);
            let matches = [];
            const sourceData = (window.sessionProducts && window.sessionProducts.length > 0) ? window.sessionProducts : (window.productsData || []);

            if (sourceData) {
                sourceData.forEach(cat => {
                    (cat.products || []).forEach(p => {
                        if (!p || !p.title) return;
                        const normTitle = normalizeSearchStr(p.title);
                        const normCat = normalizeSearchStr(cat.name);
                        const normDesc = normalizeSearchStr(p.description || '');

                        const fullText = `${normTitle} ${normCat} ${normDesc}`;
                        
                        // Coincidencia inteligente: todas las palabras ingresadas deben coincidir en el producto
                        const allWordsMatch = queryWords.every(word => fullText.includes(word));

                        if (allWordsMatch) {
                            matches.push({ product: p, catName: cat.name });
                        }
                    });
                });
            }

            if (matches.length === 0) {
                resultsDiv.innerHTML = `<div style="padding: 10px; font-size: 0.82rem; color: #64748b; text-align: center;">No se encontraron productos</div>`;
            } else {
                resultsDiv.innerHTML = matches.slice(0, 10).map((m, idx) => {
                    const imgUrl = Array.isArray(m.product.image) ? m.product.image[0] : (m.product.image || 'img/logo_provisional.png');
                    return `
                        <div class="quote-search-item" data-match-index="${idx}" style="padding: 8px 12px; cursor: pointer; border-bottom: 1px solid #f1f5f9; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 48px; box-sizing: border-box;">
                            <div style="display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0;">
                                <img src="${imgUrl}" style="width: 38px; height: 38px; object-fit: cover; border-radius: 6px; border: 1px solid #e2e8f0; flex-shrink: 0; background: #f8fafc;">
                                <div style="flex: 1; min-width: 0; overflow: hidden;">
                                    <strong style="font-size: 0.84rem; color: #0f172a; display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.2;">${m.product.title}</strong>
                                    <span style="font-size: 0.72rem; color: #64748b; display: block; line-height: 1.2; margin-top: 2px;">${m.catName}</span>
                                </div>
                            </div>
                            <div style="font-size: 0.78rem; font-weight: 700; color: #16a34a; background: #f0fdf4; border: 1px solid #bbf7d0; padding: 4px 10px; border-radius: 6px; flex-shrink: 0; display: inline-flex; align-items: center; gap: 4px;">
                                ➕ Agregar
                            </div>
                        </div>
                    `;
                }).join("");

                resultsDiv.querySelectorAll('.quote-search-item').forEach(el => {
                    el.addEventListener('click', () => {
                        const matchIdx = parseInt(el.getAttribute('data-match-index'));
                        const selectedMatch = matches[matchIdx];
                        if (selectedMatch) {
                            addProductToQuote(selectedMatch.product);
                        }
                        searchInput.value = '';
                        resultsDiv.style.display = 'none';
                    });
                });
            }
            resultsDiv.style.display = 'block';
        });

        // Event listeners for quote items
        bindQuoteItemEvents();

        // Listeners for saved quotes history
        document.querySelectorAll('.btn-convert-quote-order').forEach(btn => {
            btn.addEventListener('click', () => {
                const qid = btn.getAttribute('data-id');
                const list = getSavedQuotes();
                const quoteRecord = list.find(q => q.id === qid);
                if (quoteRecord) {
                    convertQuoteToOrder(quoteRecord);
                }
            });
        });

        document.querySelectorAll('.btn-load-quote-edit').forEach(btn => {
            btn.addEventListener('click', () => {
                const qid = btn.getAttribute('data-id');
                const list = getSavedQuotes();
                const quoteRecord = list.find(q => q.id === qid);
                if (quoteRecord) {
                    currentQuote = {
                        clientName: quoteRecord.clientName || '',
                        clientPhone: quoteRecord.clientPhone || '',
                        clientEmail: quoteRecord.clientEmail || '',
                        clientLocality: quoteRecord.clientLocality || '',
                        validDays: quoteRecord.validDays || 7,
                        leadDays: quoteRecord.leadDays || '7 a 10',
                        notes: quoteRecord.notes || '',
                        items: JSON.parse(JSON.stringify(quoteRecord.items || [])),
                        shippingCost: quoteRecord.shippingCost || 0,
                        discountPercent: quoteRecord.discountPercent || 0
                    };
                    renderAdminQuotes();
                }
            });
        });
    }

    function convertQuoteToOrder(quoteRecord) {
        if (!quoteRecord) return;

        // Formatear la orden para pasar a la vista de Pedidos
        const itemsSummary = (quoteRecord.items || []).map(i => `${i.title} (x${i.qty})${i.details ? ' [' + i.details + ']' : ''}`).join(', ');
        const firstItem = (quoteRecord.items && quoteRecord.items.length === 1) ? quoteRecord.items[0] : null;

        // Calcular peso total estimado sumando cada item x cantidad
        const totalWeight = (quoteRecord.items || []).reduce((sum, item) => {
            const w = parseFloat(item.weight) || 1;
            const q = parseInt(item.qty) || 1;
            return sum + (w * q);
        }, 0);

        const cuitStr = quoteRecord.clientCuit ? ` | CUIT/DNI: ${quoteRecord.clientCuit}` : '';
        const orderId = quoteRecord.id ? quoteRecord.id.replace(/\D/g, '') : Math.floor(100000000 + Math.random() * 900000000).toString();

        const orderData = {
            id: orderId,
            clientName: quoteRecord.clientName || 'Cliente',
            clientPhone: quoteRecord.clientPhone || '',
            productType: (firstItem && firstItem.productId) ? 'catalog' : 'custom',
            productId: firstItem ? (firstItem.productId || '') : '',
            productName: firstItem ? firstItem.title : (itemsSummary || 'Presupuesto Convertido'),
            selectedFinish: firstItem ? (firstItem.acabado || '') : '',
            selectedMeasure: firstItem ? (firstItem.medida || '') : '',
            description: `Presupuesto ${quoteRecord.id}${cuitStr}. ${quoteRecord.notes ? 'Notas: ' + quoteRecord.notes : ''}`,
            totalAmount: quoteRecord.totalAmount || 0,
            address: quoteRecord.clientAddress || '',
            locality: quoteRecord.clientLocality || '',
            zipCode: quoteRecord.clientZip || '',
            estimatedWeight: Math.round(totalWeight * 10) / 10 || 1,
            observations: (quoteRecord.clientCuit ? `CUIT/DNI: ${quoteRecord.clientCuit}. ` : '') + (quoteRecord.notes || ''),
            deliveryMethod: (quoteRecord.clientAddress || quoteRecord.clientZip) ? 'envio' : 'retira',
            dispatchInfo: {
                courier: 'flux',
                courierName: 'Logística FLUX',
                trackingNumber: orderId,
                trackingUrl: ''
            },
            image: firstItem ? (firstItem.image || '') : '',
            paidStatus: 'nada',
            status: 'pendiente'
        };

        // Si existe iframe de pedidos o función global para abrir modal de pedido
        if (typeof window.navigateToView === 'function') {
            window.navigateToView('view-pedidos-admin');
            
            const tryOpen = (attempts = 0) => {
                const iframe = document.querySelector('#view-pedidos-admin iframe');
                if (iframe && iframe.contentWindow && typeof iframe.contentWindow.openModal === 'function') {
                    iframe.contentWindow.openModal(orderData);
                } else if (typeof window.openModal === 'function') {
                    window.openModal(orderData);
                } else if (attempts < 15) {
                    setTimeout(() => tryOpen(attempts + 1), 150);
                }
            };
            setTimeout(() => tryOpen(0), 100);
        }
    }

    function resolveQuoteProductPrice(product, acabadoName, medidaName) {
        if (!product) return 0;
        let foundPrice = 0;
        if (product.acabados_groups && product.acabados_groups.length > 0) {
            let group = null;
            if (acabadoName) {
                group = product.acabados_groups.find(g => (g.acabado_name || '').trim().toLowerCase() === (acabadoName || '').trim().toLowerCase());
            }
            if (!group) group = product.acabados_groups[0];
            if (group && group.medidas_variants && group.medidas_variants.length > 0) {
                let variant = null;
                if (medidaName) {
                    variant = group.medidas_variants.find(m => (m.medida || '').trim().toLowerCase() === (medidaName || '').trim().toLowerCase());
                }
                if (!variant) variant = group.medidas_variants[0];
                if (variant && variant.price !== undefined) foundPrice = parseFloat(variant.price) || 0;
            }
        }
        if (foundPrice === 0 && product.medidas_variants && product.medidas_variants.length > 0) {
            let variant = null;
            if (medidaName) {
                variant = product.medidas_variants.find(m => (m.medida || '').trim().toLowerCase() === (medidaName || '').trim().toLowerCase());
            }
            if (!variant) variant = product.medidas_variants[0];
            if (variant && variant.price !== undefined) foundPrice = parseFloat(variant.price) || 0;
        }
        if (foundPrice === 0) {
            foundPrice = parseFloat(product.price || product.precio) || 0;
        }
        return foundPrice;
    }

    function addProductToQuote(product) {
        let defaultAcabado = '';
        let defaultMedida = '';
        let defaultImage = Array.isArray(product.image) ? product.image[0] : (product.image || 'img/logo_provisional.png');

        if (product.acabados_groups && product.acabados_groups.length > 0) {
            const firstG = product.acabados_groups[0];
            defaultAcabado = firstG.acabado_name || 'Natural';
            if (firstG.cover_image) defaultImage = firstG.cover_image;
            if (firstG.medidas_variants && firstG.medidas_variants.length > 0) {
                defaultMedida = firstG.medidas_variants[0].medida || 'Estándar';
            }
        } else if (product.medidas_variants && product.medidas_variants.length > 0) {
            defaultMedida = product.medidas_variants[0].medida || 'Estándar';
        }

        const price = resolveQuoteProductPrice(product, defaultAcabado, defaultMedida);

        let detailsParts = [];
        if (defaultAcabado) detailsParts.push(`Acabado: ${defaultAcabado}`);
        if (defaultMedida) detailsParts.push(`Medida: ${defaultMedida}`);

        currentQuote.items.push({
            productId: product.id,
            title: product.title,
            acabado: defaultAcabado,
            medida: defaultMedida,
            details: detailsParts.join(' | '),
            qty: 1,
            price: price,
            weight: parseFloat(product.estimatedWeight) || 1,
            image: defaultImage
        });

        recalculateAutoShippingCost();
        renderAdminQuotes();
    }

    function bindQuoteItemEvents() {
        document.querySelectorAll('.quote-item-title').forEach(inp => {
            inp.addEventListener('input', (e) => { currentQuote.items[inp.dataset.index].title = e.target.value; });
        });
        document.querySelectorAll('.quote-item-desc').forEach(inp => {
            inp.addEventListener('input', (e) => { currentQuote.items[inp.dataset.index].details = e.target.value; });
        });
        document.querySelectorAll('.quote-item-qty').forEach(inp => {
            inp.addEventListener('input', (e) => {
                currentQuote.items[inp.dataset.index].qty = parseInt(e.target.value) || 1;
                recalculateAutoShippingCost();
                renderAdminQuotes();
            });
        });
        document.querySelectorAll('.quote-item-price').forEach(inp => {
            inp.addEventListener('input', (e) => {
                currentQuote.items[inp.dataset.index].price = parseFloat(e.target.value) || 0;
                renderAdminQuotes();
            });
        });
        document.querySelectorAll('.btn-remove-quote-item').forEach(btn => {
            btn.addEventListener('click', () => {
                currentQuote.items.splice(btn.dataset.index, 1);
                recalculateAutoShippingCost();
                renderAdminQuotes();
            });
        });

        // Dropdown Acabado listener
        document.querySelectorAll('.quote-acabado-select').forEach(sel => {
            sel.addEventListener('change', (e) => {
                const idx = parseInt(sel.dataset.index);
                const item = currentQuote.items[idx];
                if (!item) return;

                item.acabado = e.target.value;
                const sourceData = (window.sessionProducts && window.sessionProducts.length > 0) ? window.sessionProducts : (window.productsData || []);
                let product = null;
                sourceData.forEach(c => (c.products || []).forEach(p => { if (String(p.id) === String(item.productId)) product = p; }));

                if (product) {
                    const newPrice = resolveQuoteProductPrice(product, item.acabado, item.medida);
                    if (newPrice > 0) item.price = newPrice;
                    let parts = [];
                    if (item.acabado) parts.push(`Acabado: ${item.acabado}`);
                    if (item.medida) parts.push(`Medida: ${item.medida}`);
                    item.details = parts.join(' | ');
                }
                renderAdminQuotes();
            });
        });

        // Dropdown Medida listener
        document.querySelectorAll('.quote-medida-select').forEach(sel => {
            sel.addEventListener('change', (e) => {
                const idx = parseInt(sel.dataset.index);
                const item = currentQuote.items[idx];
                if (!item) return;

                item.medida = e.target.value;
                const sourceData = (window.sessionProducts && window.sessionProducts.length > 0) ? window.sessionProducts : (window.productsData || []);
                let product = null;
                sourceData.forEach(c => (c.products || []).forEach(p => { if (String(p.id) === String(item.productId)) product = p; }));

                if (product) {
                    const newPrice = resolveQuoteProductPrice(product, item.acabado, item.medida);
                    if (newPrice > 0) item.price = newPrice;
                    let parts = [];
                    if (item.acabado) parts.push(`Acabado: ${item.acabado}`);
                    if (item.medida) parts.push(`Medida: ${item.medida}`);
                    item.details = parts.join(' | ');
                }
                renderAdminQuotes();
            });
        });

        // Actions
        document.getElementById('btn-send-quote-wa')?.addEventListener('click', () => {
            saveCurrentQuoteToHistory('enviado');
            sendWhatsAppQuote();
        });
        document.getElementById('btn-send-cbu-wa')?.addEventListener('click', () => {
            sendCBUViaWhatsApp();
        });
        document.getElementById('btn-quote-export-flux')?.addEventListener('click', () => {
            exportFluxFromQuote(currentQuote);
        });
        document.getElementById('btn-send-quote-email')?.addEventListener('click', () => {
            saveCurrentQuoteToHistory('enviado');
            sendEmailQuote();
        });
    }

    function exportFluxFromQuote(quoteData) {
        if (!quoteData || (quoteData.items && quoteData.items.length === 0)) {
            alert('Agregá al menos 1 producto para generar la etiqueta FLUX.');
            return;
        }

        const subtotal = (quoteData.items || []).reduce((acc, item) => acc + (item.qty * item.price), 0);
        const discountVal = Math.round(subtotal * ((quoteData.discountPercent || 0) / 100));
        const total = Math.max(0, subtotal - discountVal + Number(quoteData.shippingCost || 0));

        const totalWeight = (quoteData.items || []).reduce((sum, item) => {
            const w = parseFloat(item.weight) || 1;
            const q = parseInt(item.qty) || 1;
            return sum + (w * q);
        }, 0);

        const trackingNum = quoteData.id || ('P-' + Math.floor(100000 + Math.random() * 900000));
        const dateStr = new Date().toLocaleDateString('es-AR');
        const declaredVal = total || 0;
        const weightVal = Math.round(totalWeight * 10) / 10 || 1;
        const destName = quoteData.clientName || 'Cliente';
        const phone = quoteData.clientPhone || '';
        const address = quoteData.clientAddress || '';
        const locality = quoteData.clientLocality || '';
        const zipCode = quoteData.clientZip || '';

        const itemsSummary = (quoteData.items || []).map(i => `${i.title} (x${i.qty})${i.details ? ' [' + i.details + ']' : ''}`).join(', ');
        const obs = (quoteData.clientCuit ? `CUIT/DNI: ${quoteData.clientCuit}. ` : '') + (quoteData.notes ? quoteData.notes + ' - ' : '') + itemsSummary;

        const headers = [
            'Numero de tracking',
            'Fecha de venta',
            'Valor declarado',
            'Peso declarado',
            'Destinatario',
            'Teléfono de contacto',
            'Dirección',
            'Localidad',
            'Código postal',
            'Observaciones',
            '4 campo de cobranzas',
            '1 Logistica Inversa'
        ];

        const row = [
            trackingNum,
            dateStr,
            declaredVal,
            weightVal,
            destName,
            phone,
            address,
            locality,
            zipCode,
            obs,
            '',
            ''
        ];

        const now = new Date();
        const timestamp = now.getFullYear() +
            String(now.getMonth() + 1).padStart(2, '0') +
            String(now.getDate()).padStart(2, '0') +
            String(now.getHours()).padStart(2, '0') +
            String(now.getMinutes()).padStart(2, '0');

        const fileName = `modelo_subida_enviosNoFLex_${trackingNum}_${timestamp}.xls`;

        if (typeof XLSX !== 'undefined') {
            const worksheet = XLSX.utils.aoa_to_sheet([headers, row]);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Simple');
            XLSX.writeFile(workbook, fileName, { bookType: 'biff8' });
        } else {
            let excelContent = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head>
<body><table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>
<tr>${row.map(c => `<td>${String(c)}</td>`).join('')}</tr>
</tbody></table></body></html>`;

            const blob = new Blob([excelContent], { type: 'application/vnd.ms-excel;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        }

        if (typeof showAdminToast === 'function') {
            showAdminToast(`📦 Planilla FLUX del presupuesto #${trackingNum} descargada.`);
        } else {
            alert(`📦 Planilla FLUX del presupuesto #${trackingNum} descargada.`);
        }
    }

    function sendCBUViaWhatsApp() {
        const transfer = window.sessionPaymentConfig?.transfer || {};
        
        const bankLines = [];
        bankLines.push('🏦 Datos para Transferencia Bancaria Directa:');
        if (transfer.bank) bankLines.push(`• Banco: ${transfer.bank}`);
        if (transfer.alias) bankLines.push(`• ALIAS: ${transfer.alias}`);
        if (transfer.cbu) bankLines.push(`• CBU: ${transfer.cbu}`);
        if (transfer.titular) bankLines.push(`• Titular: ${transfer.titular}`);
        if (transfer.cuit) bankLines.push(`• CUIT: ${transfer.cuit}`);
        bankLines.push('\nPor favor, una vez realizada la transferencia envianos el comprobante por acá. ¡Muchas gracias! 🪵✨');

        const msg = bankLines.join('\n');

        let cleanPhone = (currentQuote.clientPhone || '').replace(/\D/g, '');
        if (cleanPhone.startsWith('549')) {
            cleanPhone = cleanPhone.substring(3);
        } else if (cleanPhone.startsWith('54')) {
            cleanPhone = cleanPhone.substring(2);
        }
        if (cleanPhone.startsWith('0')) {
            cleanPhone = cleanPhone.substring(1);
        }
        if (cleanPhone.startsWith('15') && cleanPhone.length === 12) {
            cleanPhone = cleanPhone.substring(2);
        }
        
        const finalPhone = cleanPhone ? `549${cleanPhone}` : '';
        const waUrl = finalPhone ? `https://wa.me/${finalPhone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
        window.open(waUrl, '_blank');
    }

    function sendWhatsAppQuote() {
        if (currentQuote.items.length === 0) {
            alert('Agregá al menos 1 producto para armar el presupuesto.');
            return;
        }

        const subtotal = currentQuote.items.reduce((acc, item) => acc + (item.qty * item.price), 0);
        const discountVal = Math.round(subtotal * (currentQuote.discountPercent / 100));
        const total = Math.max(0, subtotal - discountVal + Number(currentQuote.shippingCost));
        const fmt = (val) => '$' + Number(val).toLocaleString();

        let msg = `*PRESUPUESTO ESTIMADO - LA TARIMA*\n`;
        if (currentQuote.clientName) msg += `Cliente: *${currentQuote.clientName}*\n`;
        msg += `------------------------------------\n`;

        currentQuote.items.forEach(it => {
            msg += `• *${it.title}* x${it.qty}\n`;
            if (it.details) msg += `   - ${it.details}\n`;
            msg += `   - Subtotal: *${fmt(it.qty * it.price)}*\n`;
        });

        msg += `------------------------------------\n`;
        msg += `Subtotal Productos: *${fmt(subtotal)}*\n`;
        if (currentQuote.discountPercent > 0) {
            msg += `Descuento (${currentQuote.discountPercent}% OFF): *-${fmt(discountVal)}*\n`;
        }
        msg += `Envío (${currentQuote.clientLocality || 'A convenir'}): *${currentQuote.shippingCost > 0 ? fmt(currentQuote.shippingCost) : 'Gratis / A convenir'}*\n`;
        msg += `*TOTAL FINAL: ${fmt(total)}*\n`;
        msg += `------------------------------------\n`;
        msg += `* Precios expresados sin impuestos.\n`;
        msg += `* Modalidad de pago: Transferencia bancaria.\n`;
        msg += `* Presupuesto válido por ${currentQuote.validDays} días.\n`;
        if (currentQuote.leadDays) {
            msg += `* Tiempo estimado de elaboración: ${currentQuote.leadDays === 'Inmediata / Stock' ? 'Entrega Inmediata (Stock)' : currentQuote.leadDays + ' días hábiles'}.\n`;
        }
        if (currentQuote.notes) msg += `* Nota: ${currentQuote.notes}\n`;
        msg += `\n¿Te gustaría confirmarlo o realizar alguna modificación?`;

        let cleanPhone = (currentQuote.clientPhone || '').replace(/\D/g, '');
        if (cleanPhone.startsWith('549')) {
            cleanPhone = cleanPhone.substring(3);
        } else if (cleanPhone.startsWith('54')) {
            cleanPhone = cleanPhone.substring(2);
        }
        if (cleanPhone.startsWith('0')) {
            cleanPhone = cleanPhone.substring(1);
        }
        if (cleanPhone.startsWith('15') && cleanPhone.length === 12) {
            cleanPhone = cleanPhone.substring(2);
        }
        
        const finalPhone = cleanPhone ? `549${cleanPhone}` : '';
        const waUrl = finalPhone ? `https://wa.me/${finalPhone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
        window.open(waUrl, '_blank');
    }

    function sendEmailQuote() {
        if (!currentQuote.clientEmail) {
            alert('Ingresá el correo electrónico del cliente arriba.');
            return;
        }
        const subject = encodeURIComponent(`Presupuesto La Tarima - ${currentQuote.clientName || 'Cliente'}`);
        const body = encodeURIComponent(`Hola ${currentQuote.clientName || ''},\n\nAdjuntamos el presupuesto cotizado.\n\nValidez: ${currentQuote.validDays} días.\n\nSaludos,\nEquipo La Tarima`);
        window.location.href = `mailto:${currentQuote.clientEmail}?subject=${subject}&body=${body}`;
    }

    function printPDFQuote() {
        window.print();
    }

    window.renderAdminQuotes = renderAdminQuotes;
    window.convertQuoteToOrder = convertQuoteToOrder;
})();
