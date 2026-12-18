/**
 * Módulo nativo: Música del taller (La Tarima)
 * - Playlist + Reproductor de audio integrado en la tienda
 * - Mini-reproductor flotante persistente al navegar otras secciones
 * - Gestión de temas (subir MP3, agregar link, editar, reordenar, borrar) solo para Admins
 */
(function () {
    'use strict';

    const PLAYLIST_STATIC_URL = 'audio/taller/playlist.json';
    const API_GET_URL = '/api/taller-music';
    const API_UPLOAD_URL = '/api/taller-music/upload';
    const API_SAVE_URL = '/api/taller-music/save';

    const state = {
        loaded: false,
        title: 'Música del taller',
        subtitle: 'La playlist que suena en el taller de La Tarima mientras fabricamos tus muebles — edición Fiestas.',
        tracks: [],
        currentIndex: -1,
        isPlaying: false,
        shuffle: false,
        repeat: false,
        searchQuery: '',
        activeTag: 'Todos',
        miniDismissed: false,
        activePanel: null // 'upload' | 'url' | null
    };

    const audio = new Audio();
    audio.preload = 'metadata';

    function isAdminUser() {
        const isClientPreview = typeof window.isClientPreviewActive === 'function' && window.isClientPreviewActive();
        if (isClientPreview) return false;
        if (!window.AdminAuth) return false;
        const user = typeof window.AdminAuth.getCurrentUser === 'function' ? window.AdminAuth.getCurrentUser() : null;
        return Boolean(
            (user && (user.role === 'superadmin' || user.role === 'colaborador')) ||
            (typeof window.AdminAuth.hasPermission === 'function' && window.AdminAuth.hasPermission('catalog')) ||
            (typeof window.AdminAuth.isAuthenticated === 'function' && window.AdminAuth.isAuthenticated())
        );
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatTime(sec) {
        if (!isFinite(sec) || sec < 0) return '0:00';
        const mins = Math.floor(sec / 60);
        const secs = Math.floor(sec % 60);
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }

    function notify(msg) {
        if (typeof window.showAdminToast === 'function') {
            window.showAdminToast(msg);
        } else if (typeof window.showToast === 'function') {
            window.showToast(msg);
        } else {
            console.log('[TallerMusic]', msg);
        }
    }

    function isInTallerView() {
        const view = document.getElementById('view-musica-taller');
        return Boolean(view && view.classList.contains('active'));
    }

    async function fetchPlaylist(force = false) {
        if (state.loaded && !force) return;
        let data = null;
        // 1. Intentar API local primero (cuando corre el servidor local)
        try {
            const res = await fetch(`${API_GET_URL}?t=${Date.now()}`);
            if (res.ok) {
                const json = await res.json();
                if (json && json.ok && json.data) data = json.data;
            }
        } catch (_) {}

        // 2. Fallback estático (GitHub Pages / hosting estático)
        if (!data) {
            try {
                const res = await fetch(`${PLAYLIST_STATIC_URL}?t=${Date.now()}`);
                if (res.ok) {
                    data = await res.json();
                }
            } catch (_) {}
        }

        if (data && typeof data === 'object') {
            if (data.title) state.title = data.title;
            if (typeof data.subtitle === 'string') state.subtitle = data.subtitle;
            state.tracks = Array.isArray(data.tracks) ? data.tracks : [];
        }
        state.loaded = true;

        if (state.currentIndex === -1 && state.tracks.length > 0) {
            state.currentIndex = 0;
            loadTrackIntoAudio(0, false);
        } else if (state.currentIndex >= state.tracks.length) {
            state.currentIndex = state.tracks.length > 0 ? 0 : -1;
        }
        renderAll();
    }

    async function persistPlaylist(deleteFiles = []) {
        const res = await fetch(API_SAVE_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                title: state.title,
                subtitle: state.subtitle,
                tracks: state.tracks,
                deleteFiles
            })
        });
        if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            throw new Error(errJson.error || 'Necesitás tener encendido el servidor local (iniciar.bat) para guardar cambios.');
        }
        const json = await res.json();
        if (json && json.data && Array.isArray(json.data.tracks)) {
            state.tracks = json.data.tracks;
        }
        return json;
    }

    function loadTrackIntoAudio(index, autoPlay = false) {
        if (index < 0 || index >= state.tracks.length) return;
        state.currentIndex = index;
        state.miniDismissed = false;
        const track = state.tracks[index];
        if (!track || !track.src) return;
        if (audio.getAttribute('data-track-id') !== String(track.id || track.src)) {
            audio.src = track.src;
            audio.setAttribute('data-track-id', String(track.id || track.src));
            audio.load();
        }
        if (autoPlay) {
            const playPromise = audio.play();
            if (playPromise && typeof playPromise.catch === 'function') {
                playPromise.catch((err) => {
                    console.warn('[TallerMusic] Error reproduciendo:', err);
                    notify('⚠️ No se pudo reproducir este archivo de audio.');
                });
            }
        }
        updatePlayerUI();
        renderTrackList();
        syncMiniPlayerVisibility();
    }

    function togglePlayPause() {
        if (state.tracks.length === 0) {
            notify('Todavía no hay canciones cargadas en la lista.');
            return;
        }
        if (state.currentIndex < 0 || !audio.src) {
            loadTrackIntoAudio(0, true);
            return;
        }
        if (audio.paused) {
            state.miniDismissed = false;
            audio.play().catch(() => notify('⚠️ Tocá de nuevo para reproducir.'));
        } else {
            audio.pause();
        }
    }

    function playNext() {
        if (state.tracks.length === 0) return;
        let nextIdx;
        if (state.shuffle && state.tracks.length > 1) {
            do {
                nextIdx = Math.floor(Math.random() * state.tracks.length);
            } while (nextIdx === state.currentIndex);
        } else {
            nextIdx = (state.currentIndex + 1) % state.tracks.length;
        }
        loadTrackIntoAudio(nextIdx, true);
    }

    function playPrev() {
        if (state.tracks.length === 0) return;
        if (audio.currentTime > 3) {
            audio.currentTime = 0;
            return;
        }
        const prevIdx = (state.currentIndex - 1 + state.tracks.length) % state.tracks.length;
        loadTrackIntoAudio(prevIdx, true);
    }

    function stopAndDismissMini() {
        audio.pause();
        audio.currentTime = 0;
        state.isPlaying = false;
        state.miniDismissed = true;
        updatePlayerUI();
        renderTrackList();
        syncMiniPlayerVisibility();
    }

    function syncMiniPlayerVisibility() {
        const mini = document.getElementById('taller-mini-player');
        if (!mini) return;
        const hasTrack = state.currentIndex >= 0 && state.tracks[state.currentIndex];
        const hasStarted = state.isPlaying || (audio.currentTime > 0 && !audio.ended);
        const shouldShow = Boolean(hasTrack && hasStarted && !state.miniDismissed && !isInTallerView());
        mini.classList.toggle('visible', shouldShow);
    }

    function updatePlayerUI() {
        const track = state.currentIndex >= 0 ? state.tracks[state.currentIndex] : null;
        const playing = !audio.paused && !audio.ended && Boolean(audio.src);
        state.isPlaying = playing;

        // Player principal
        const disc = document.getElementById('tm-disc');
        const tagEl = document.getElementById('tm-now-tag');
        const titleEl = document.getElementById('tm-now-title');
        const artistEl = document.getElementById('tm-now-artist');
        const playIcon = document.getElementById('tm-play-icon');
        const shuffleBtn = document.getElementById('tm-btn-shuffle');
        const repeatBtn = document.getElementById('tm-btn-repeat');

        if (disc) disc.classList.toggle('playing', playing);
        if (tagEl) tagEl.textContent = track ? (track.tag || 'Taller') : 'Playlist del Taller';
        if (titleEl) titleEl.textContent = track ? track.title : 'Elegí una canción';
        if (artistEl) artistEl.textContent = track ? (track.artist || 'Taller La Tarima') : 'Sumá tus temas favoritos para las fiestas';
        if (playIcon) playIcon.textContent = playing ? 'pause' : 'play_arrow';
        if (shuffleBtn) shuffleBtn.classList.toggle('active', state.shuffle);
        if (repeatBtn) repeatBtn.classList.toggle('active', state.repeat);

        // Mini-reproductor flotante
        const miniDisc = document.getElementById('tm-mini-disc');
        const miniTitle = document.getElementById('tm-mini-title');
        const miniArtist = document.getElementById('tm-mini-artist');
        const miniPlayIcon = document.getElementById('tm-mini-play-icon');

        if (miniDisc) miniDisc.classList.toggle('playing', playing);
        if (miniTitle) miniTitle.textContent = track ? track.title : 'Música del taller';
        if (miniArtist) miniArtist.textContent = track ? (track.artist || 'Taller La Tarima') : '';
        if (miniPlayIcon) miniPlayIcon.textContent = playing ? 'pause' : 'play_arrow';

        syncMiniPlayerVisibility();
    }

    function updateProgressUI() {
        const cur = audio.currentTime || 0;
        const dur = isFinite(audio.duration) ? audio.duration : 0;
        const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;

        const seek = document.getElementById('tm-seek-bar');
        const curEl = document.getElementById('tm-time-current');
        const durEl = document.getElementById('tm-time-duration');
        const miniFill = document.getElementById('tm-mini-progress-fill');

        if (seek && !seek.dataset.dragging) seek.value = String(pct);
        if (curEl) curEl.textContent = formatTime(cur);
        if (durEl) durEl.textContent = formatTime(dur);
        if (miniFill) miniFill.style.width = `${pct}%`;
    }

    function syncAdminControls() {
        const actions = document.getElementById('tm-admin-actions');
        const isAdm = isAdminUser();
        if (actions) actions.style.display = isAdm ? 'flex' : 'none';
        if (!isAdm) {
            closeAdminPanels();
        }
        renderTrackList();
    }

    function openAdminPanel(panelName) {
        state.activePanel = state.activePanel === panelName ? null : panelName;
        const uploadPanel = document.getElementById('tm-upload-panel');
        const urlPanel = document.getElementById('tm-url-panel');
        if (uploadPanel) uploadPanel.classList.toggle('open', state.activePanel === 'upload');
        if (urlPanel) urlPanel.classList.toggle('open', state.activePanel === 'url');
    }

    function closeAdminPanels() {
        state.activePanel = null;
        document.getElementById('tm-upload-panel')?.classList.remove('open');
        document.getElementById('tm-url-panel')?.classList.remove('open');
    }

    function renderTagChips() {
        const container = document.getElementById('tm-tags-bar');
        if (!container) return;
        const tagsSet = new Set(['Todos']);
        state.tracks.forEach(t => {
            if (t && t.tag && t.tag.trim()) tagsSet.add(t.tag.trim());
        });
        const tags = Array.from(tagsSet);
        if (!tags.includes(state.activeTag)) state.activeTag = 'Todos';

        container.innerHTML = tags.map(tag => `
            <button type="button" class="tm-tag-chip ${state.activeTag === tag ? 'active' : ''}" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>
        `).join('');

        container.querySelectorAll('.tm-tag-chip').forEach(btn => {
            btn.addEventListener('click', () => {
                state.activeTag = btn.getAttribute('data-tag') || 'Todos';
                renderTagChips();
                renderTrackList();
            });
        });
    }

    function renderTrackList() {
        const listEl = document.getElementById('tm-track-list');
        const countEl = document.getElementById('tm-count-pill');
        if (!listEl) return;

        const q = state.searchQuery.trim().toLowerCase();
        const isAdm = isAdminUser();

        const filtered = state.tracks
            .map((track, originalIndex) => ({ track, originalIndex }))
            .filter(({ track }) => {
                if (!track) return false;
                if (state.activeTag !== 'Todos' && (track.tag || '').trim() !== state.activeTag) return false;
                if (q) {
                    const hay = `${track.title || ''} ${track.artist || ''} ${track.tag || ''}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                return true;
            });

        if (countEl) {
            countEl.textContent = `${state.tracks.length} ${state.tracks.length === 1 ? 'tema' : 'temas'}`;
        }

        if (filtered.length === 0) {
            listEl.innerHTML = `
                <div class="tm-empty-state">
                    <span class="material-symbols-outlined">library_music</span>
                    <div style="font-weight:800; color:#334155; margin-bottom:4px;">
                        ${state.tracks.length === 0 ? 'Todavía no hay canciones en la lista' : 'No encontramos temas con ese filtro'}
                    </div>
                    <div style="font-size:0.84rem;">
                        ${state.tracks.length === 0 && isAdm
                            ? 'Tocá <strong>"Subir audios (.mp3)"</strong> arriba para cargar la música del taller.'
                            : 'Pronto vamos a sumar toda la música de las fiestas del taller.'}
                    </div>
                </div>
            `;
            return;
        }

        listEl.innerHTML = filtered.map(({ track, originalIndex }, displayIdx) => {
            const isActive = originalIndex === state.currentIndex;
            const isNowPlaying = isActive && state.isPlaying;
            const numHtml = isNowPlaying
                ? '<span class="tm-eq"><span></span><span></span><span></span></span>'
                : (isActive ? '<span class="material-symbols-outlined" style="font-size:18px;">play_arrow</span>' : (displayIdx + 1));

            const adminHtml = isAdm ? `
                <div class="tm-track-admin-btns" onclick="event.stopPropagation();">
                    <button type="button" class="tm-icon-mini-btn" data-action="up" data-idx="${originalIndex}" title="Subir en la lista" ${originalIndex === 0 ? 'disabled style="opacity:0.4;cursor:default;"' : ''}>
                        <span class="material-symbols-outlined" style="font-size:16px;">arrow_upward</span>
                    </button>
                    <button type="button" class="tm-icon-mini-btn" data-action="down" data-idx="${originalIndex}" title="Bajar en la lista" ${originalIndex === state.tracks.length - 1 ? 'disabled style="opacity:0.4;cursor:default;"' : ''}>
                        <span class="material-symbols-outlined" style="font-size:16px;">arrow_downward</span>
                    </button>
                    <button type="button" class="tm-icon-mini-btn" data-action="edit" data-idx="${originalIndex}" title="Editar título / artista">
                        <span class="material-symbols-outlined" style="font-size:16px;">edit</span>
                    </button>
                    <button type="button" class="tm-icon-mini-btn danger" data-action="delete" data-idx="${originalIndex}" title="Eliminar tema">
                        <span class="material-symbols-outlined" style="font-size:16px;">delete</span>
                    </button>
                </div>
            ` : '';

            return `
                <div class="tm-track-item ${isActive ? 'active' : ''}" data-idx="${originalIndex}">
                    <div class="tm-track-num">${numHtml}</div>
                    <div class="tm-track-info">
                        <div class="tm-track-title">${escapeHtml(track.title)}</div>
                        <div class="tm-track-meta">
                            <span>${escapeHtml(track.artist || 'Taller La Tarima')}</span>
                            ${track.tag ? `<span class="tm-track-tag-mini">${escapeHtml(track.tag)}</span>` : ''}
                        </div>
                    </div>
                    ${adminHtml}
                </div>
            `;
        }).join('');

        listEl.querySelectorAll('.tm-track-item').forEach(row => {
            row.addEventListener('click', () => {
                const idx = parseInt(row.getAttribute('data-idx'), 10);
                if (idx === state.currentIndex) {
                    togglePlayPause();
                } else {
                    loadTrackIntoAudio(idx, true);
                }
            });
        });

        if (isAdm) {
            listEl.querySelectorAll('.tm-icon-mini-btn').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    const action = btn.getAttribute('data-action');
                    const idx = parseInt(btn.getAttribute('data-idx'), 10);
                    if (isNaN(idx) || !state.tracks[idx]) return;

                    if (action === 'up' && idx > 0) {
                        await reorderTrack(idx, idx - 1);
                    } else if (action === 'down' && idx < state.tracks.length - 1) {
                        await reorderTrack(idx, idx + 1);
                    } else if (action === 'edit') {
                        await editTrackPrompt(idx);
                    } else if (action === 'delete') {
                        await deleteTrack(idx);
                    }
                });
            });
        }
    }

    async function reorderTrack(fromIdx, toIdx) {
        const activeId = state.currentIndex >= 0 && state.tracks[state.currentIndex] ? state.tracks[state.currentIndex].id : null;
        const [moved] = state.tracks.splice(fromIdx, 1);
        state.tracks.splice(toIdx, 0, moved);
        if (activeId) {
            state.currentIndex = state.tracks.findIndex(t => t.id === activeId);
        }
        renderTrackList();
        try {
            await persistPlaylist();
            notify('🎵 Orden actualizado');
        } catch (err) {
            notify('⚠️ ' + err.message);
        }
    }

    async function editTrackPrompt(idx) {
        const track = state.tracks[idx];
        if (!track) return;
        const newTitle = window.prompt('Título de la canción:', track.title || '');
        if (newTitle === null) return;
        const newArtist = window.prompt('Artista / Banda:', track.artist || '');
        if (newArtist === null) return;
        const newTag = window.prompt('Categoría / Etiqueta (ej. Fiestas, Cumbia, Cuarteto, Rock, Clásicos):', track.tag || 'Fiestas');
        if (newTag === null) return;

        track.title = newTitle.trim() || track.title;
        track.artist = newArtist.trim() || 'Taller La Tarima';
        track.tag = newTag.trim() || 'Fiestas';

        try {
            await persistPlaylist();
            renderAll();
            notify('✅ Tema actualizado');
        } catch (err) {
            notify('⚠️ ' + err.message);
        }
    }

    async function deleteTrack(idx) {
        const track = state.tracks[idx];
        if (!track) return;
        const ok = window.confirm(`¿Eliminar "${track.title}" de Música del taller?`);
        if (!ok) return;

        const wasCurrent = idx === state.currentIndex;
        const removedSrc = track.src;
        state.tracks.splice(idx, 1);

        if (wasCurrent) {
            audio.pause();
            audio.removeAttribute('src');
            audio.removeAttribute('data-track-id');
            state.isPlaying = false;
            state.currentIndex = state.tracks.length > 0 ? Math.min(idx, state.tracks.length - 1) : -1;
            if (state.currentIndex >= 0) loadTrackIntoAudio(state.currentIndex, false);
        } else if (idx < state.currentIndex) {
            state.currentIndex--;
        }

        try {
            const filesToDelete = (removedSrc && removedSrc.startsWith('audio/taller/')) ? [removedSrc] : [];
            await persistPlaylist(filesToDelete);
            renderAll();
            notify('🗑️ Tema eliminado');
        } catch (err) {
            notify('⚠️ ' + err.message);
        }
    }

    async function handleFilesUpload(fileList) {
        if (!fileList || fileList.length === 0) return;
        const statusEl = document.getElementById('tm-upload-status');
        const titleInput = document.getElementById('tm-upload-title');
        const artistInput = document.getElementById('tm-upload-artist');
        const tagInput = document.getElementById('tm-upload-tag');

        const formData = new FormData();
        Array.from(fileList).forEach(f => formData.append('files', f));
        if (titleInput && titleInput.value.trim()) formData.append('title', titleInput.value.trim());
        if (artistInput && artistInput.value.trim()) formData.append('artist', artistInput.value.trim());
        if (tagInput && tagInput.value.trim()) formData.append('tag', tagInput.value.trim());

        if (statusEl) statusEl.textContent = `Subiendo ${fileList.length} archivo(s)...`;
        try {
            const res = await fetch(API_UPLOAD_URL, { method: 'POST', body: formData });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || !json.ok) {
                throw new Error(json.error || 'Error subiendo audio. Verificá que esté abierto el servidor local.');
            }
            state.tracks = Array.isArray(json.data?.tracks) ? json.data.tracks : state.tracks;
            if (state.currentIndex === -1 && state.tracks.length > 0) {
                loadTrackIntoAudio(0, false);
            }
            if (titleInput) titleInput.value = '';
            if (artistInput) artistInput.value = '';
            if (statusEl) statusEl.textContent = `✅ Se agregaron ${json.added?.length || fileList.length} tema(s).`;
            renderAll();
            notify(`🎵 ${json.added?.length || fileList.length} tema(s) subidos al taller`);
        } catch (err) {
            if (statusEl) statusEl.textContent = `❌ ${err.message}`;
            notify('⚠️ ' + err.message);
        }
    }

    async function handleAddByUrl(e) {
        e.preventDefault();
        const urlEl = document.getElementById('tm-url-src');
        const titleEl = document.getElementById('tm-url-title');
        const artistEl = document.getElementById('tm-url-artist');
        const tagEl = document.getElementById('tm-url-tag');

        const src = (urlEl?.value || '').trim();
        const title = (titleEl?.value || '').trim();
        const artist = (artistEl?.value || '').trim() || 'Taller La Tarima';
        const tag = (tagEl?.value || 'Fiestas').trim() || 'Fiestas';

        if (!src || !title) {
            notify('Completá el título y el link directo del audio (.mp3).');
            return;
        }

        state.tracks.push({
            id: `tm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            title,
            artist,
            tag,
            src,
            addedAt: new Date().toISOString()
        });

        try {
            await persistPlaylist();
            if (state.currentIndex === -1) loadTrackIntoAudio(0, false);
            if (urlEl) urlEl.value = '';
            if (titleEl) titleEl.value = '';
            if (artistEl) artistEl.value = '';
            closeAdminPanels();
            renderAll();
            notify('✅ Tema agregado por link');
        } catch (err) {
            state.tracks.pop();
            notify('⚠️ ' + err.message);
        }
    }

    function renderAll() {
        renderTagChips();
        renderTrackList();
        updatePlayerUI();
        updateProgressUI();
    }

    function ensureMiniPlayerDOM() {
        if (document.getElementById('taller-mini-player')) return;
        const wrap = document.createElement('div');
        wrap.id = 'taller-mini-player';
        wrap.className = 'taller-mini-player';
        wrap.setAttribute('role', 'region');
        wrap.setAttribute('aria-label', 'Reproductor de Música del taller');
        wrap.innerHTML = `
            <div class="tm-mini-progress-track">
                <div id="tm-mini-progress-fill" class="tm-mini-progress-fill"></div>
            </div>
            <div class="tm-mini-body">
                <div id="tm-mini-disc" class="tm-mini-disc" title="Ir a Música del taller">
                    <span class="material-symbols-outlined" style="font-size: 18px; color: #ffffff;">music_note</span>
                </div>
                <div id="tm-mini-info" class="tm-mini-info" title="Ir a Música del taller">
                    <div id="tm-mini-title" class="tm-mini-title">Música del taller</div>
                    <div id="tm-mini-artist" class="tm-mini-artist">Taller La Tarima</div>
                </div>
                <div class="tm-mini-controls">
                    <button type="button" id="tm-mini-prev" class="tm-mini-btn" title="Anterior" aria-label="Anterior">
                        <span class="material-symbols-outlined" style="font-size: 18px;">skip_previous</span>
                    </button>
                    <button type="button" id="tm-mini-play" class="tm-mini-btn play" title="Reproducir / Pausar" aria-label="Reproducir o pausar">
                        <span id="tm-mini-play-icon" class="material-symbols-outlined" style="font-size: 19px;">play_arrow</span>
                    </button>
                    <button type="button" id="tm-mini-next" class="tm-mini-btn" title="Siguiente" aria-label="Siguiente">
                        <span class="material-symbols-outlined" style="font-size: 18px;">skip_next</span>
                    </button>
                    <button type="button" id="tm-mini-close" class="tm-mini-btn" title="Detener y cerrar" aria-label="Detener y cerrar">
                        <span class="material-symbols-outlined" style="font-size: 17px;">close</span>
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(wrap);
    }

    function bindEventsOnce() {
        ensureMiniPlayerDOM();
        if (window._tallerMusicBound) return;
        window._tallerMusicBound = true;

        // Eventos del elemento Audio
        audio.addEventListener('play', () => { updatePlayerUI(); renderTrackList(); });
        audio.addEventListener('pause', () => { updatePlayerUI(); renderTrackList(); });
        audio.addEventListener('timeupdate', updateProgressUI);
        audio.addEventListener('loadedmetadata', updateProgressUI);
        audio.addEventListener('ended', () => {
            if (state.repeat) {
                audio.currentTime = 0;
                audio.play().catch(() => {});
            } else {
                playNext();
            }
        });

        // Controles principales
        document.getElementById('tm-btn-play')?.addEventListener('click', togglePlayPause);
        document.getElementById('tm-btn-next')?.addEventListener('click', playNext);
        document.getElementById('tm-btn-prev')?.addEventListener('click', playPrev);
        document.getElementById('tm-btn-shuffle')?.addEventListener('click', () => {
            state.shuffle = !state.shuffle;
            updatePlayerUI();
        });
        document.getElementById('tm-btn-repeat')?.addEventListener('click', () => {
            state.repeat = !state.repeat;
            updatePlayerUI();
        });

        const seek = document.getElementById('tm-seek-bar');
        if (seek) {
            seek.addEventListener('input', () => {
                seek.dataset.dragging = '1';
                if (isFinite(audio.duration) && audio.duration > 0) {
                    const targetTime = (parseFloat(seek.value) / 100) * audio.duration;
                    const curEl = document.getElementById('tm-time-current');
                    if (curEl) curEl.textContent = formatTime(targetTime);
                }
            });
            seek.addEventListener('change', () => {
                delete seek.dataset.dragging;
                if (isFinite(audio.duration) && audio.duration > 0) {
                    audio.currentTime = (parseFloat(seek.value) / 100) * audio.duration;
                }
            });
        }

        const volSlider = document.getElementById('tm-volume-slider');
        const volBtn = document.getElementById('tm-volume-btn');
        const volIcon = document.getElementById('tm-volume-icon');
        if (volSlider) {
            volSlider.addEventListener('input', () => {
                audio.volume = parseFloat(volSlider.value);
                audio.muted = audio.volume === 0;
                if (volIcon) volIcon.textContent = audio.muted ? 'volume_off' : (audio.volume < 0.5 ? 'volume_down' : 'volume_up');
            });
        }
        if (volBtn) {
            volBtn.addEventListener('click', () => {
                audio.muted = !audio.muted;
                if (volIcon) volIcon.textContent = audio.muted ? 'volume_off' : (audio.volume < 0.5 ? 'volume_down' : 'volume_up');
            });
        }

        // Buscador
        document.getElementById('tm-search-input')?.addEventListener('input', (e) => {
            state.searchQuery = e.target.value || '';
            renderTrackList();
        });

        // Botones Admin
        document.getElementById('tm-btn-open-upload')?.addEventListener('click', () => openAdminPanel('upload'));
        document.getElementById('tm-btn-open-url')?.addEventListener('click', () => openAdminPanel('url'));
        document.getElementById('tm-close-upload')?.addEventListener('click', closeAdminPanels);
        document.getElementById('tm-close-url')?.addEventListener('click', closeAdminPanels);
        document.getElementById('tm-url-form')?.addEventListener('submit', handleAddByUrl);

        // Dropzone + file input
        const dropzone = document.getElementById('tm-dropzone');
        const fileInput = document.getElementById('tm-file-input');
        if (dropzone && fileInput) {
            dropzone.addEventListener('click', () => fileInput.click());
            fileInput.addEventListener('change', () => {
                if (fileInput.files && fileInput.files.length > 0) {
                    handleFilesUpload(fileInput.files);
                    fileInput.value = '';
                }
            });
            dropzone.addEventListener('dragover', (e) => {
                e.preventDefault();
                dropzone.classList.add('dragover');
            });
            dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
            dropzone.addEventListener('drop', (e) => {
                e.preventDefault();
                dropzone.classList.remove('dragover');
                if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleFilesUpload(e.dataTransfer.files);
                }
            });
        }

        // Mini-reproductor flotante
        document.getElementById('tm-mini-play')?.addEventListener('click', (e) => { e.stopPropagation(); togglePlayPause(); });
        document.getElementById('tm-mini-prev')?.addEventListener('click', (e) => { e.stopPropagation(); playPrev(); });
        document.getElementById('tm-mini-next')?.addEventListener('click', (e) => { e.stopPropagation(); playNext(); });
        document.getElementById('tm-mini-close')?.addEventListener('click', (e) => { e.stopPropagation(); stopAndDismissMini(); });
        const openSectionFromMini = () => {
            if (typeof window.navigateToView === 'function') {
                window.navigateToView('view-musica-taller');
            }
        };
        document.getElementById('tm-mini-disc')?.addEventListener('click', openSectionFromMini);
        document.getElementById('tm-mini-info')?.addEventListener('click', openSectionFromMini);

        // Reaccionar a cambios de sesión Admin / Vista Cliente
        window.addEventListener('latarima:auth-changed', syncAdminControls);
    }

    window.TallerMusic = {
        onEnterView: async function () {
            bindEventsOnce();
            syncAdminControls();
            await fetchPlaylist(false);
            syncMiniPlayerVisibility();
        },
        onLeaveView: function () {
            syncMiniPlayerVisibility();
        },
        refresh: async function () {
            bindEventsOnce();
            syncAdminControls();
            await fetchPlaylist(true);
        },
        syncAdminControls
    };

    document.addEventListener('DOMContentLoaded', () => {
        bindEventsOnce();
    });
})();
