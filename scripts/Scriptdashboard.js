document.addEventListener('DOMContentLoaded', function () {
    const currentUser = localStorage.getItem('currentUser');
    const logoutBtn = document.getElementById('logout-btn');
    const searchForm = document.getElementById('artist-search-form');
    const queryInput = document.getElementById('artist-query');
    const resultsContainer = document.getElementById('artist-results');
    const detailContainer = document.getElementById('artist-detail');
    const statusElement = document.getElementById('search-status');
    const API_URL = 'https://api.deezer.com';
    const PROXIES = [
        { prefix: 'https://api.allorigins.win/raw?url=', encode: true },
        { prefix: 'https://thingproxy.freeboard.io/fetch/', encode: false }
    ];
    let currentAudio = null;
    let currentPreviewButton = null;
    let playbackTimer = null;

    if (!currentUser) {
        window.location.href = 'index.html';
        return;
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', function (e) {
            e.preventDefault();
            localStorage.removeItem('currentUser');
            localStorage.removeItem('sessionToken');
            localStorage.removeItem('tempRecoveryCode');
            localStorage.removeItem('tempRecoveryUser');
            window.location.href = 'index.html';
        });
    }

    function setStatus(message, type = 'info') {
        if (type === 'loading') {
            statusElement.innerHTML = message;
            showSpinner();
        } else {
            statusElement.textContent = message;
            hideSpinner();
        }
        statusElement.className = 'search-status ' + type;
    }

    function showSpinner() {
        const overlay = document.getElementById('spinner-overlay');
        if (overlay) overlay.style.display = 'flex';
    }

    function hideSpinner() {
        const overlay = document.getElementById('spinner-overlay');
        if (overlay) overlay.style.display = 'none';
    }

    function parseProxyJson(response) {
        return response.text().then(function (text) {
            try {
                const parsed = JSON.parse(text);
                if (parsed && parsed.contents && typeof parsed.contents === 'string') {
                    return JSON.parse(parsed.contents);
                }
                return parsed;
            } catch (error) {
                throw new Error('La respuesta del servidor no tiene el formato esperado.');
            }
        });
    }

    function buildProxyUrl(url, proxy) {
        return proxy.encode ? proxy.prefix + encodeURIComponent(url) : proxy.prefix + url;
    }

    function fetchJsonp(url) {
        return new Promise(function (resolve, reject) {
            const callbackName = 'deezerJsonpCallback_' + Math.random().toString(36).slice(2);
            const script = document.createElement('script');
            window[callbackName] = function (data) {
                delete window[callbackName];
                document.head.removeChild(script);
                resolve(data);
            };
            script.onerror = function () {
                delete window[callbackName];
                if (script.parentNode) {
                    document.head.removeChild(script);
                }
                reject(new Error('JSONP no pudo cargar la respuesta de Deezer.'));
            };
            script.src = url + (url.indexOf('?') === -1 ? '?' : '&') + 'output=jsonp&callback=' + callbackName;
            document.head.appendChild(script);
        });
    }

    function tryFetchWithProxies(url, proxyIndex) {
        if (proxyIndex >= PROXIES.length) {
            return fetchJsonp(url);
        }

        const proxyUrl = buildProxyUrl(url, PROXIES[proxyIndex]);
        return fetch(proxyUrl).then(function (response) {
            if (!response.ok) {
                throw new Error('Error de red al conectar con Deezer. Proxy: ' + PROXIES[proxyIndex].prefix);
            }
            return parseProxyJson(response);
        }).catch(function () {
            return tryFetchWithProxies(url, proxyIndex + 1);
        });
    }

    function safeFetch(url) {
        // Como las peticiones a la API de Deezer siempre darán CORS en el navegador,
        // llamamos directamente a tu función JSONP para que sea instantáneo.
        return fetchJsonp(url)
            .catch(function (error) {
                console.warn("JSONP falló, intentando proxies de respaldo...", error);
                // Si por alguna razón extraña JSONP falla, usamos los proxies como respaldo
                return tryFetchWithProxies(url, 0);
        });
    }

    function clearAudio() {
        if (playbackTimer) {
            window.clearInterval(playbackTimer);
            playbackTimer = null;
        }
        if (currentAudio) {
            currentAudio.pause();
            currentAudio = null;
        }
        if (currentPreviewButton) {
            currentPreviewButton.textContent = 'Reproducir';
            currentPreviewButton = null;
        }
        updatePlayerUI();
    }

    function togglePlayback() {
        const playerButton = detailContainer.querySelector('#player-playpause');
        if (!currentAudio) {
            return;
        }
        if (currentAudio.paused) {
            currentAudio.play();
            if (playerButton) playerButton.textContent = 'Pausar';
        } else {
            currentAudio.pause();
            if (playerButton) playerButton.textContent = 'Reproducir';
        }
    }

    function formatTime(seconds) {
        const minutes = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return minutes + ':' + String(secs).padStart(2, '0');
    }

    function updatePlayerUI() {
        const progressFill = detailContainer.querySelector('#player-progress-fill');
        const timeLabel = detailContainer.querySelector('#player-time');
        const playerButton = detailContainer.querySelector('#player-playpause');
        const playerArea = detailContainer.querySelector('#player-area');
        if (!playerArea) {
            return;
        }
        playerArea.classList.toggle('hidden', !currentAudio);
        if (!currentAudio) {
            if (playerButton) playerButton.textContent = 'Reproducir';
            if (progressFill) progressFill.style.width = '0%';
            if (timeLabel) timeLabel.textContent = '0:00 / 0:00';
            return;
        }
        const duration = Number.isFinite(currentAudio.duration) ? currentAudio.duration : 30;
        const current = Number.isFinite(currentAudio.currentTime) ? currentAudio.currentTime : 0;
        const percent = duration > 0 ? (current / duration) * 100 : 0;
        if (progressFill) progressFill.style.width = percent + '%';
        if (timeLabel) timeLabel.textContent = formatTime(current) + ' / ' + formatTime(duration);
        if (playerButton) playerButton.textContent = currentAudio.paused ? 'Reproducir' : 'Pausar';
    }

    function showPlayer(trackTitle) {
        const playerArea = detailContainer.querySelector('#player-area');
        if (!playerArea) {
            return;
        }
        playerArea.innerHTML =
            '<div class="player-info">' +
            '<strong>' + trackTitle + '</strong>' +
            '<span id="player-time">0:00 / 0:00</span>' +
            '</div>' +
            '<div class="player-bar">' +
            '<button id="player-playpause" type="button">Pausar</button>' +
            '<div class="player-progress" id="player-progress-bar">' +
            '<span class="player-progress-fill" id="player-progress-fill"></span>' +
            '</div>' +
            '</div>';
        playerArea.classList.remove('hidden');
    }

    detailContainer.addEventListener('click', function (event) {
        var favToggle = event.target.closest('.fav-toggle-btn');
        if (favToggle) {
            var albumData = {
                id: favToggle.dataset.albumId,
                title: favToggle.dataset.albumTitle,
                cover_medium: favToggle.dataset.albumCover,
                artist_name: favToggle.dataset.artistName,
                release_date: favToggle.dataset.releaseDate,
                nb_tracks: parseInt(favToggle.dataset.nbTracks, 10) || 0
            };
            toggleFavorite(albumData);
            var nowFav = isFavorite(albumData.id);
            favToggle.textContent = nowFav ? '❤️ Favorito' : '🤍 Agregar a favoritos';
            favToggle.classList.toggle('is-fav', nowFav);
            return;
        }

        var backButton = event.target.closest('#albums-back');
        if (backButton) {
            var albumGrid = detailContainer.querySelector('.albums-grid');
            if (albumGrid) {
                albumGrid.classList.remove('hidden');
            }
            backButton.classList.add('hidden');
            var albumTracksSection = detailContainer.querySelector('#album-tracks');
            if (albumTracksSection) {
                albumTracksSection.innerHTML = '';
            }
            clearAudio();
            setStatus('Vuelve a la lista de álbumes para ver otra selección.', 'info');
            return;
        }

        var albumButton = event.target.closest('.album-tracks-button');
        if (albumButton) {
            var albumId = albumButton.dataset.albumId;
            if (!albumId) {
                setStatus('ID de álbum inválido.', 'error');
                return;
            }
            loadAlbumTracks(albumId);
            return;
        }

        var progressBar = event.target.closest('#player-progress-bar');
        if (progressBar && currentAudio) {
            var rect = progressBar.getBoundingClientRect();
            var clickX = event.clientX - rect.left;
            var ratio = Math.max(0, Math.min(1, clickX / rect.width));
            currentAudio.currentTime = currentAudio.duration * ratio;
            updatePlayerUI();
            return;
        }

        var playerButton = event.target.closest('#player-playpause');
        if (playerButton) {
            togglePlayback();
            return;
        }

        var previewButton = event.target.closest('button[data-preview]');
        if (previewButton) {
            var previewUrl = previewButton.dataset.preview;
            var trackTitle = previewButton.dataset.trackTitle || 'Track';
            if (!previewUrl) {
                alert('Este track no tiene preview disponible.');
                return;
            }
            if (currentPreviewButton && currentPreviewButton !== previewButton) {
                currentPreviewButton.textContent = 'Reproducir';
            }
            if (currentAudio && currentAudio.src === previewUrl) {
                togglePlayback();
                currentPreviewButton = previewButton;
                return;
            }
            clearAudio();
            currentPreviewButton = previewButton;
            currentAudio = new Audio(previewUrl);
            currentAudio.play();
            previewButton.textContent = 'Pausar';
            showPlayer(trackTitle);
            playbackTimer = window.setInterval(updatePlayerUI, 250);
            currentAudio.ontimeupdate = updatePlayerUI;
            currentAudio.onended = function () {
                if (currentPreviewButton) {
                    currentPreviewButton.textContent = 'Reproducir';
                }
                clearAudio();
                updatePlayerUI();
            };
            setStatus('Reproduciendo: ' + trackTitle, 'info');
            return;
        }
    });

    function renderEmptyState(message) {
        resultsContainer.innerHTML = '';
        detailContainer.innerHTML = '<div class="empty-state">' + message + '</div>';
        setStatus(message, 'warning');
    }

    function renderArtists(artists) {
        if (!Array.isArray(artists) || artists.length === 0) {
            renderEmptyState('No se encontró ningún artista con ese nombre. Prueba con otro término.');
            return;
        }

        setStatus('Artistas encontrados. Selecciona uno para ver su detalle.', 'info');
        resultsContainer.innerHTML = artists.map(function (artist) {
            return (
                '<article class="artist-card" data-artist-id="' + artist.id + '">' +
                '<img class="artist-photo" src="' + artist.picture_medium + '" alt="' + artist.name + '">' +
                '<h3>' + artist.name + '</h3>' +
                '<div class="artist-meta">' +
                '<span>Fans: ' + (artist.nb_fan || 'N/A') + '</span>' +
                '<span>ID: ' + artist.id + '</span>' +
                '</div>' +
                '</article>'
            );
        }).join('');

        const cards = resultsContainer.querySelectorAll('.artist-card');
        cards.forEach(function (card) {
            card.addEventListener('click', function () {
                const artistId = card.dataset.artistId;
                loadArtistDetail(artistId);
            });
        });
    }

    function renderArtistDetail(artist, albums) {
        const artistImage = artist.picture_big || artist.picture_medium || '';
        const artistName = artist.name || 'Artista desconocido';
        const albumCards = Array.isArray(albums) && albums.length > 0 ? albums.map(function (album) {
            var trackCount = album.nb_tracks != null
                ? album.nb_tracks + ' canciones'
                : (album.tracklist ? 'Tracklist disponible' : 'Información de canciones no disponible');
            var fav = isFavorite(album.id);
            var favLabel = fav ? '❤️ Favorito' : '🤍 Agregar a favoritos';
            var favClass = fav ? 'fav-toggle-btn is-fav' : 'fav-toggle-btn';
            var safeTitle = (album.title || '').replace(/"/g, '&quot;');
            var safeCover = (album.cover_medium || '').replace(/"/g, '&quot;');
            var safeArtist = artistName.replace(/"/g, '&quot;');
            return (
                '<article class="album-card">' +
                '<img src="' + album.cover_medium + '" alt="' + album.title + '">' +
                '<div>' +
                '<h4>' + album.title + '</h4>' +
                '<p>' + (album.release_date || 'Fecha no disponible') + '</p>' +
                '<p>' + trackCount + '</p>' +
                '<button type="button" class="album-tracks-button" data-album-id="' + album.id + '">Ver canciones</button>' +
                '<button type="button" class="' + favClass + '"' +
                ' data-album-id="' + album.id + '"' +
                ' data-album-title="' + safeTitle + '"' +
                ' data-album-cover="' + safeCover + '"' +
                ' data-artist-name="' + safeArtist + '"' +
                ' data-release-date="' + (album.release_date || '') + '"' +
                ' data-nb-tracks="' + (album.nb_tracks || 0) + '"' +
                '>' + favLabel + '</button>' +
                '</div>' +
                '</article>'
            );
        }).join('') : '<div class="empty-state">No se encontraron álbumes para este artista.</div>';

        detailContainer.innerHTML = (
            '<div class="artist-header">' +
            '<img src="' + artistImage + '" alt="' + artistName + '">' +
            '<div>' +
            '<h2>' + artistName + '</h2>' +
            '<p>' + (artist.nb_fan ? artist.nb_fan.toLocaleString('es-ES') + ' fans' : 'Fans no disponibles') + '</p>' +
            '<p>Tipo: ' + (artist.type || 'Artista') + '</p>' +
            '<p>Popularidad: ' + (artist.radio ? 'Activo en radio' : 'No activo en radio') + '</p>' +
            '</div>' +
            '</div>' +
            '<button id="albums-back" class="albums-back-button hidden" type="button">← Volver a la lista de álbumes</button>' +
            '<div class="albums-grid">' + albumCards + '</div>' +
            '<section id="album-tracks" class="album-tracks"></section>'
        );
    }

    function renderAlbumTracks(album, tracks) {
    var searchInput = document.getElementById('search-input') || 
                      document.getElementById('artist-input') ||
                      document.querySelector('input[type="text"]') ||
                      document.querySelector('input[type="search"]');
    if (searchInput) {
        searchInput.value = '';
    }

   
    const emptyStateDiv = detailContainer.querySelector('.detail-empty');
    if (emptyStateDiv) {
        emptyStateDiv.remove();
    }

    const oldArtistHeader = detailContainer.querySelector('.artist-header') || 
                            detailContainer.querySelector('.artist-profile') ||
                            detailContainer.querySelector('.artist-info-card');
    if (oldArtistHeader) {
        oldArtistHeader.remove();
    }

    const albumBackButton = detailContainer.querySelector('#albums-back');
    if (albumBackButton) {
        albumBackButton.classList.add('hidden');
        albumBackButton.style.display = 'none';
    }

    const albumGrid = detailContainer.querySelector('.albums-grid');
    if (albumGrid) {
        albumGrid.classList.add('hidden');
        albumGrid.style.display = 'none';
    }

    let albumTracksSection = detailContainer.querySelector('#album-tracks');
    if (!albumTracksSection) {
        const newTracksSection = document.createElement('div');
        newTracksSection.id = 'album-tracks';
        detailContainer.appendChild(newTracksSection);
        albumTracksSection = newTracksSection;
    }

    const albumTracks = Array.isArray(tracks) && tracks.length > 0 ? tracks.map(function (track, index) {
        return (
            '<div class="track-row">' +
            '<div>' +
            '<strong>' + (index + 1) + '. ' + track.title + '</strong>' +
            '<span>' + (track.duration ? Math.floor(track.duration / 60) + ':' + String(track.duration % 60).padStart(2, '0') : 'Duración no disponible') + '</span>' +
            '</div>' +
            '<button type="button" data-preview="' + (track.preview || '') + '" data-track-title="' + (track.title.replace(/"/g, '&quot;')) + '">' + (track.preview ? 'Reproducir' : 'Sin preview') + '</button>' +
            '</div>'
        );
    }).join('') : '<div class="empty-state">No hay canciones disponibles en este álbum.</div>';

    albumTracksSection.innerHTML = (
        '<div class="album-detail-header">' +
        '<div>' +
        '<h3>Álbum: ' + album.title + (album.artist ? ' — ' + album.artist.name : '') + '</h3>' +
        '<p>' + (album.release_date || 'Fecha no disponible') + '</p>' +
        '</div>' +
        '</div>' +
        '<div id="player-area" class="player-area hidden"></div>' +
        '<div class="tracks-list">' + albumTracks + '</div>'
    );
}
    function loadAlbumTracks(albumId) {
    if (!albumId) {
        setStatus('ID de álbum inválido.', 'error');
        return;
    }

    // 1. Limpiar la sección de la izquierda (resultados de búsqueda anteriores)
    var searchResultsContainer = document.getElementById('artist-results') || document.querySelector('.artist-results-list');
    if (searchResultsContainer) {
        searchResultsContainer.innerHTML = ''; // Limpiamos la lista de artistas viejos
    }
    var searchInput = document.querySelector('input[type="text"]') || document.getElementById('artist-input');
    if (searchInput) {
        searchInput.value = ''; // Vaciamos el input de texto
    }

    if (detailContainer) {
        detailContainer.style.display = 'block'; 
        detailContainer.classList.remove('hidden'); 
    }

    var placeholder = detailContainer.querySelector('.detail-empty') || document.getElementById('artist-detail-placeholder');
    if (placeholder) {
        placeholder.style.display = 'none';
    }

    const albumTracksSection = detailContainer ? detailContainer.querySelector('#album-tracks') : null;
    if (albumTracksSection) {
        albumTracksSection.innerHTML = '<p class="detail-loading">Cargando canciones del álbum…</p>';
        setStatus('Cargando canciones del álbum…', 'loading');
    }

    safeFetch(API_URL + '/album/' + albumId + '/tracks')
        .then(function (data) {
            if (!data || !Array.isArray(data.data)) {
                renderEmptyState('No se pudieron cargar las canciones del álbum.');
                return;
            }
            safeFetch(API_URL + '/album/' + albumId)
                .then(function (albumInfo) {
                    if (albumInfo.artist && albumInfo.artist.id) {
                        safeFetch(API_URL + '/artist/' + albumInfo.artist.id)
                            .then(function (fullArtistInfo) {
                                renderArtists([fullArtistInfo]);
                            })
                            .catch(function () {
                                renderArtists([albumInfo.artist]);
                            });
                    }
                    renderAlbumTracks(albumInfo, data.data);
                    setStatus('Listado de canciones cargado.', 'info');
                })
                .catch(function () {
                    renderAlbumTracks({ title: 'Álbum', release_date: '' }, data.data);
                });
        })
        .catch(function (error) {
            console.error(error);
            setStatus('Error al cargar las canciones. Intenta de nuevo.', 'error');
        });
}

    function loadArtistDetail(artistId) {
        if (!artistId) {
            setStatus('ID de artista inválido.', 'error');
            return;
        }

        detailContainer.innerHTML = '<p class="detail-loading">Cargando información del artista…</p>';
        setStatus('Cargando información del artista…', 'loading');
        clearAudio();

        Promise.all([
            safeFetch(API_URL + '/artist/' + artistId),
            safeFetch(API_URL + '/artist/' + artistId + '/albums')
        ])
            .then(function (results) {
                const artistData = results[0];
                const albumData = results[1];
                const albums = Array.isArray(albumData.data) ? albumData.data : [];
                renderArtistDetail(artistData, albums);
                setStatus('Detalle del artista cargado.', 'info');
            })
            .catch(function (error) {
                console.error(error);
                renderEmptyState('No se pudo cargar el detalle del artista. Intenta nuevamente.');
            });
    }

    searchForm.addEventListener('submit', function (event) {
        event.preventDefault();
        const query = queryInput.value.trim();
        if (!query) {
            setStatus('Por favor ingresa el nombre de un artista para buscar.', 'warning');
            return;
        }

        setStatus('Buscando artistas en Deezer…', 'loading');
        resultsContainer.innerHTML = '';
        detailContainer.innerHTML = '<p class="detail-loading">Selecciona un artista para ver sus detalles.</p>';
        clearAudio();

        safeFetch(API_URL + '/search/artist?q=' + encodeURIComponent(query))
            .then(function (data) {
                if (!data || !Array.isArray(data.data) || data.data.length === 0) {
                    renderEmptyState('No hay artistas que coincidan con "' + query + '".');
                    return;
                }
                renderArtists(data.data);
            })
            .catch(function (error) {
                console.error(error);
                renderEmptyState('No se pudo completar la búsqueda. Revisa tu conexión o inténtalo más tarde.');
            });
    });

    // ===== MÓDULO MIS ÁLBUMES =====

    var searchShell = document.getElementById('search-shell');
    var favoritesShell = document.getElementById('favorites-shell');
    var tabSearch = document.getElementById('tab-search');
    var tabFavorites = document.getElementById('tab-favorites');
    var ratingFilter = document.getElementById('rating-filter');
    var favoritesGrid = document.getElementById('favorites-grid');
    var favoritesCount = document.getElementById('favorites-count');

    // --- Persistencia de favoritos en localStorage ---

    function getFavoritesKey() {
        return 'favorites_' + currentUser;
    }

    function getFavorites() {
        try {
            var data = localStorage.getItem(getFavoritesKey());
            return data ? JSON.parse(data) : {};
        } catch (e) {
            return {};
        }
    }

    function saveFavorites(favorites) {
        localStorage.setItem(getFavoritesKey(), JSON.stringify(favorites));
    }

    function isFavorite(albumId) {
        var favorites = getFavorites();
        return favorites.hasOwnProperty(String(albumId));
    }

    function toggleFavorite(albumData) {
        var favorites = getFavorites();
        var key = String(albumData.id);
        if (favorites[key]) {
            delete favorites[key];
        } else {
            favorites[key] = {
                id: albumData.id,
                title: albumData.title,
                cover_medium: albumData.cover_medium,
                artist_name: albumData.artist_name,
                release_date: albumData.release_date,
                nb_tracks: albumData.nb_tracks,
                rating: 0
            };
        }
        saveFavorites(favorites);
    }

    function setRating(albumId, rating) {
        var favorites = getFavorites();
        var key = String(albumId);
        if (favorites[key]) {
            favorites[key].rating = rating;
            saveFavorites(favorites);
        }
    }

    // --- Navegación por pestañas ---

    function showSearchView() {
        searchShell.style.display = '';
        favoritesShell.style.display = 'none';
        tabSearch.classList.add('active');
        tabFavorites.classList.remove('active');
    }

    function showFavoritesView() {
        searchShell.style.display = 'none';
        favoritesShell.style.display = '';
        tabSearch.classList.remove('active');
        tabFavorites.classList.add('active');
        clearAudio();
        renderFavorites();
    }

    if (tabSearch) {
        tabSearch.addEventListener('click', showSearchView);
    }
    if (tabFavorites) {
        tabFavorites.addEventListener('click', showFavoritesView);
    }

    // --- Renderizado de favoritos ---

    function buildStars(albumId, currentRating) {
        var html = '<div class="star-rating" data-album-id="' + albumId + '">';
        for (var i = 1; i <= 5; i++) {
            var filledClass = i <= currentRating ? ' filled' : '';
            html += '<span class="star' + filledClass + '" data-rating="' + i + '" data-album-id="' + albumId + '">★</span>';
        }
        html += '</div>';
        return html;
    }

    function renderFavorites() {
        var filterValue = ratingFilter ? parseInt(ratingFilter.value, 10) : 0;
        var favorites = getFavorites();
        var keys = Object.keys(favorites);

        // Filtrar por calificación
        var filtered = keys.filter(function (key) {
            if (filterValue === 0) return true;
            return (favorites[key].rating || 0) >= filterValue;
        });

        // Contador
        if (favoritesCount) {
            if (keys.length === 0) {
                favoritesCount.textContent = '';
            } else if (filtered.length === keys.length) {
                favoritesCount.textContent = keys.length + ' álbum' + (keys.length !== 1 ? 'es' : '') + ' en tu colección.';
            } else {
                favoritesCount.textContent = 'Mostrando ' + filtered.length + ' de ' + keys.length + ' álbum' + (keys.length !== 1 ? 'es' : '') + '.';
            }
        }

        // Estado vacío
        if (filtered.length === 0) {
            if (keys.length === 0) {
                favoritesGrid.innerHTML =
                    '<div class="favorites-empty">' +
                    '<div class="empty-icon">💿</div>' +
                    '<p>Aún no tienes álbumes favoritos. Busca un artista y agrega álbumes a tu colección con el botón 🤍.</p>' +
                    '</div>';
            } else {
                favoritesGrid.innerHTML =
                    '<div class="favorites-empty">' +
                    '<div class="empty-icon">🔍</div>' +
                    '<p>No hay álbumes que coincidan con el filtro seleccionado. Intenta con otra calificación.</p>' +
                    '</div>';
            }
            return;
        }

        // Generar cards
        var html = filtered.map(function (key) {
            var album = favorites[key];
            var rating = album.rating || 0;
            return (
                '<article class="fav-card">' +
                '<img class="fav-card-cover" src="' + (album.cover_medium || '') + '" alt="' + (album.title || '') + '">' +
                '<div class="fav-card-body">' +
                '<h4>' + (album.title || 'Sin título') + '</h4>' +
                '<p class="fav-artist">' + (album.artist_name || 'Artista desconocido') + '</p>' +
                '<p class="fav-meta">' + (album.release_date || 'Fecha no disponible') + ' · ' + (album.nb_tracks || 0) + ' canciones</p>' +
                '<div class="fav-card-actions">' +
                buildStars(album.id, rating) +
                '<button type="button" class="fav-remove-btn" data-remove-id="' + album.id + '">Quitar ✕</button>' +
                '</div>' +
                //nuevo boton para escuchar canciones del album
                '<button type="button" class="fav-listen-btn" data-album-id="' + album.id + '" style="width: 100%; margin-top: 10px; border: none; background: rgba(56, 189, 248, 0.15); color: #38bdf8; padding: 8px; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 0.9rem; transition: background 0.2s;">' +
                '▶ Escuchar Álbum' +
                '</button>' +
                '</div>' +
                '</article>'
            );
        }).join('');

        favoritesGrid.innerHTML = html;
    }

    // --- Eventos delegados para la sección de favoritos ---

    if (favoritesShell) {
        favoritesShell.addEventListener('click', function (event) {
            // Click en estrella
            var star = event.target.closest('.star');
            if (star) {
                var albumId = star.dataset.albumId;
                var rating = parseInt(star.dataset.rating, 10);
                setRating(albumId, rating);
                renderFavorites();
                return;
            }

            // Click en quitar favorito
            var removeBtn = event.target.closest('.fav-remove-btn');
            if (removeBtn) {
                var removeId = removeBtn.dataset.removeId;
                var favorites = getFavorites();
                delete favorites[String(removeId)];
                saveFavorites(favorites);
                renderFavorites();
                return;
            }
            //Escuchar album favorito
            var listenBtn = event.target.closest('.fav-listen-btn');
            if (listenBtn) {
                var albumId = listenBtn.dataset.albumId;
                if (albumId) {
                    console.log('Intentando cargar canciones del álbum con ID:', albumId);
                    var tabSearch = document.querySelector('.nav-tab[data-tab="search"]') || 
                    document.getElementById('tab-search');
                    if (tabSearch) {
                        tabSearch.click();
                    }
                    loadAlbumTracks(albumId);
                }   
                return;
            }  
        });

        // Hover en estrellas (preview visual)
        favoritesShell.addEventListener('mouseover', function (event) {
            var star = event.target.closest('.star');
            if (!star) return;
            var container = star.closest('.star-rating');
            if (!container) return;
            var hoverRating = parseInt(star.dataset.rating, 10);
            var stars = container.querySelectorAll('.star');
            stars.forEach(function (s) {
                var r = parseInt(s.dataset.rating, 10);
                s.classList.toggle('hovered', r <= hoverRating);
            });
        });

        favoritesShell.addEventListener('mouseout', function (event) {
            var star = event.target.closest('.star');
            if (!star) return;
            var container = star.closest('.star-rating');
            if (!container) return;
            var stars = container.querySelectorAll('.star');
            stars.forEach(function (s) {
                s.classList.remove('hovered');
            });
        });
    }

    // --- Filtrado dinámico ---

    if (ratingFilter) {
        ratingFilter.addEventListener('change', function () {
            renderFavorites();
        });
    }
});
