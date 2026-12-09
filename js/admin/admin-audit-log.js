// js/admin/admin-audit-log.js
// --- VISOR DEL HISTORIAL & LOG GLOBAL DE ACTIVIDAD DEL ADMIN ---

(function () {
    'use strict';

    let cachedEntries = [];
    let listenersBound = false;

    const MODULE_STYLES = {
        'Productos': { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
        'Pagos': { bg: '#f0fdf4', color: '#15803d', border: '#bbf7d0' },
        'Envíos': { bg: '#ecfeff', color: '#0e7490', border: '#a5f3fc' },
        'Taller': { bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
        'Ofertas': { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' },
        'Diseño & Sitio': { bg: '#f5f3ff', color: '#6d28d9', border: '#ddd6fe' },
        'Usuarios': { bg: '#fdf4ff', color: '#a21caf', border: '#f5d0fe' },
        'Publicación': { bg: '#0f172a', color: '#4ade80', border: '#334155' }
    };

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function getTodayDateStr() {
        const d = new Date();
        const pad = n => String(n).padStart(2, '0');
        return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
    }

    function populateUserFilter(entries) {
        const sel = document.getElementById('audit-log-filter-user');
        if (!sel) return;
        const prev = sel.value || 'all';
        const users = Array.from(new Set(entries.map(e => (e.user && e.user.nombre) ? e.user.nombre : 'Admin Local'))).sort();
        sel.innerHTML = '<option value="all">Todos los usuarios</option>' +
            users.map(u => `<option value="${esc(u)}">${esc(u)}</option>`).join('');
        if (users.includes(prev)) sel.value = prev;
    }

    function renderStats(entries) {
        const bar = document.getElementById('audit-log-stats-bar');
        if (!bar) return;
        const today = getTodayDateStr();
        const todayCount = entries.filter(e => e.date === today).length;
        const uniqueUsers = new Set(entries.map(e => e.user?.nombre || 'Admin Local')).size;
        const lastEntry = entries[0];

        bar.innerHTML = `
            <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:0.7rem 0.9rem;">
                <div style="font-size:0.72rem;font-weight:700;color:#64748b;text-transform:uppercase;">Total registros</div>
                <div style="font-size:1.3rem;font-weight:900;color:#0f172a;margin-top:2px;">${entries.length}</div>
            </div>
            <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:0.7rem 0.9rem;">
                <div style="font-size:0.72rem;font-weight:700;color:#64748b;text-transform:uppercase;">Actividad hoy</div>
                <div style="font-size:1.3rem;font-weight:900;color:#0f766e;margin-top:2px;">${todayCount}</div>
            </div>
            <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:0.7rem 0.9rem;">
                <div style="font-size:0.72rem;font-weight:700;color:#64748b;text-transform:uppercase;">Usuarios registrados</div>
                <div style="font-size:1.3rem;font-weight:900;color:#1d4ed8;margin-top:2px;">${uniqueUsers}</div>
            </div>
            <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:0.7rem 0.9rem;">
                <div style="font-size:0.72rem;font-weight:700;color:#64748b;text-transform:uppercase;">Último movimiento</div>
                <div style="font-size:0.86rem;font-weight:800;color:#334155;margin-top:5px;">${lastEntry ? `${esc(lastEntry.date)} · ${esc(lastEntry.time)}` : 'Sin registros'}</div>
            </div>
        `;
    }

    function renderFilteredList() {
        const container = document.getElementById('audit-log-list-container');
        if (!container) return;

        const q = (document.getElementById('audit-log-search')?.value || '').trim().toLowerCase();
        const modFilter = document.getElementById('audit-log-filter-module')?.value || 'all';
        const userFilter = document.getElementById('audit-log-filter-user')?.value || 'all';

        const filtered = cachedEntries.filter(e => {
            if (modFilter !== 'all' && e.module !== modFilter) return false;
            const uName = (e.user && e.user.nombre) ? e.user.nombre : 'Admin Local';
            if (userFilter !== 'all' && uName !== userFilter) return false;
            if (q) {
                const hay = [
                    e.module, e.action, e.target, uName, e.user?.email, e.date, e.time,
                    ...(Array.isArray(e.details) ? e.details : [])
                ].join(' ').toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (filtered.length === 0) {
            container.innerHTML = `
                <div style="padding: 2.5rem 1rem; text-align: center; color: #64748b; font-size: 0.9rem;">
                    <span class="material-symbols-outlined" style="font-size: 38px; opacity: 0.35; display: block; margin-bottom: 6px;">history_toggle_off</span>
                    ${cachedEntries.length === 0
                        ? 'Todavía no hay movimientos registrados. A partir de ahora cada cambio en productos o configuraciones aparecerá aquí automáticamente.'
                        : 'No hay registros que coincidan con los filtros seleccionados.'}
                </div>
            `;
            return;
        }

        container.innerHTML = filtered.slice(0, 250).map(e => {
            const st = MODULE_STYLES[e.module] || { bg: '#f1f5f9', color: '#334155', border: '#cbd5e1' };
            const uName = e.user?.nombre || 'Admin Local';
            const uRole = e.user?.role || '';
            const details = Array.isArray(e.details) ? e.details : [];

            return `
                <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 0.85rem 1.05rem; border-bottom: 1px solid #f1f5f9; flex-wrap: wrap;">
                    <div style="flex: 1; min-width: 240px;">
                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 4px;">
                            <span style="background: ${st.bg}; color: ${st.color}; border: 1px solid ${st.border}; font-size: 0.7rem; font-weight: 800; padding: 2px 8px; border-radius: 999px;">
                                ${esc(e.module || 'General')}
                            </span>
                            <span style="font-size: 0.88rem; font-weight: 800; color: #0f172a;">
                                ${esc(e.action || 'Modificación')}
                            </span>
                            ${e.target ? `<span style="font-size: 0.84rem; font-weight: 600; color: #475569;">· ${esc(e.target)}</span>` : ''}
                        </div>
                        ${details.length > 0 ? `
                            <div style="display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px;">
                                ${details.map(d => `<span style="background: #f8fafc; border: 1px solid #e2e8f0; color: #334155; font-size: 0.72rem; font-weight: 600; padding: 1px 7px; border-radius: 6px;">${esc(d)}</span>`).join('')}
                            </div>
                        ` : ''}
                    </div>
                    <div style="text-align: right; flex-shrink: 0; font-size: 0.78rem;">
                        <div style="font-weight: 700; color: #0f172a;">
                            ${esc(uName)}${uRole ? ` <span style="font-weight:500;color:#64748b;">(${esc(uRole)})</span>` : ''}
                        </div>
                        <div style="font-family: ui-monospace, SFMono-Regular, monospace; font-size: 0.74rem; color: #64748b; margin-top: 2px;">
                            ${esc(e.date || '')} · ${esc(e.time || '')}
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    function exportCsv() {
        if (!cachedEntries.length) {
            alert('No hay registros para exportar.');
            return;
        }
        const header = ['Fecha', 'Hora', 'Usuario', 'Rol', 'Email', 'Modulo', 'Accion', 'Elemento', 'Detalles'];
        const rows = cachedEntries.map(e => [
            e.date || '',
            e.time || '',
            e.user?.nombre || '',
            e.user?.role || '',
            e.user?.email || '',
            e.module || '',
            e.action || '',
            e.target || '',
            Array.isArray(e.details) ? e.details.join(' | ') : ''
        ].map(v => '"' + String(v).replace(/"/g, '""') + '"').join(','));

        const csv = '\uFEFF' + [header.join(','), ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `historial-admin-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function bindEvents() {
        if (listenersBound) return;
        listenersBound = true;

        document.getElementById('audit-log-search')?.addEventListener('input', renderFilteredList);
        document.getElementById('audit-log-filter-module')?.addEventListener('change', renderFilteredList);
        document.getElementById('audit-log-filter-user')?.addEventListener('change', renderFilteredList);
        document.getElementById('btn-audit-log-refresh')?.addEventListener('click', () => window.renderAdminAuditLog());
        document.getElementById('btn-audit-log-export')?.addEventListener('click', exportCsv);
        document.getElementById('btn-audit-log-clear')?.addEventListener('click', async () => {
            if (!confirm('¿Seguro que querés limpiar todo el historial de actividad? Esta acción no se puede deshacer.')) return;
            if (window.AdminAuditLog && typeof window.AdminAuditLog.clear === 'function') {
                await window.AdminAuditLog.clear();
            }
            window.renderAdminAuditLog();
        });

        window.addEventListener('latarima:audit-log-updated', () => {
            const viewEl = document.getElementById('admin-audit-log-view');
            if (viewEl && viewEl.style.display !== 'none') {
                window.renderAdminAuditLog();
            }
        });
    }

    window.renderAdminAuditLog = async function () {
        bindEvents();
        const clearBtn = document.getElementById('btn-audit-log-clear');
        if (clearBtn) {
            const u = (window.AdminAuth && typeof window.AdminAuth.getCurrentUser === 'function')
                ? window.AdminAuth.getCurrentUser()
                : null;
            clearBtn.style.display = (u && u.role === 'superadmin') ? 'inline-flex' : 'none';
        }

        if (window.AdminAuditLog && typeof window.AdminAuditLog.getAll === 'function') {
            cachedEntries = await window.AdminAuditLog.getAll();
        } else {
            cachedEntries = [];
        }
        renderStats(cachedEntries);
        populateUserFilter(cachedEntries);
        renderFilteredList();
    };
})();
