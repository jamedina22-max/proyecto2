document.addEventListener('DOMContentLoaded', function() {
    const currentUser = localStorage.getItem('currentUser');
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
        return response.text().then(function(text) {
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
        return new Promise(function(resolve, reject) {
            const callbackName = 'deezerJsonpCallback_' + Math.random().toString(36).slice(2);
            const script = document.createElement('script');
            window[callbackName] = function(data) {
                delete window[callbackName];
                document.head.removeChild(script);
                resolve(data);
            };
            script.onerror = function() {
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
        return fetch(proxyUrl).then(function(response) {
            if (!response.ok) {
                throw new Error('Error de red al conectar con Deezer. Proxy: ' + PROXIES[proxyIndex].prefix);
            }
            return parseProxyJson(response);
        }).catch(function() {
            return tryFetchWithProxies(url, proxyIndex + 1);
        });
    }

    function safeFetch(url) {
        return fetch(url)
            .then(function(response) {
                if (!response.ok) {
                    throw new Error('Error de red al conectar con Deezer.');
                }
                return response.json();
            })
            .catch(function() {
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

    detailContainer.addEventListener('click', function(event) {
        const backButton = event.target.closest('#albums-back');
        if (backButton) {
            const albumGrid = detailContainer.querySelector('.albums-grid');
            if (albumGrid) {
                albumGrid.classList.remove('hidden');
            }
            backButton.classList.add('hidden');
            const albumTracksSection = detailContainer.querySelector('#album-tracks');
            if (albumTracksSection) {
                albumTracksSection.innerHTML = '';
            }
            clearAudio();
            setStatus('Vuelve a la lista de álbumes para ver otra selección.', 'info');
            return;
        }

        const albumButton = event.target.closest('.album-tracks-button');
        if (albumButton) {
            const albumId = albumButton.dataset.albumId;
            if (!albumId) {
                setStatus('ID de álbum inválido.', 'error');
                return;
            }
            loadAlbumTracks(albumId);
            return;
        }

        const progressBar = event.target.closest('#player-progress-bar');
        if (progressBar && currentAudio) {
            const rect = progressBar.getBoundingClientRect();
            const clickX = event.clientX - rect.left;
            const ratio = Math.max(0, Math.min(1, clickX / rect.width));
            currentAudio.currentTime = currentAudio.duration * ratio;
            updatePlayerUI();
            return;
        }

        const playerButton = event.target.closest('#player-playpause');
        if (playerButton) {
            togglePlayback();
            return;
        }

        const previewButton = event.target.closest('button[data-preview]');
        if (previewButton) {
            const previewUrl = previewButton.dataset.preview;
            const trackTitle = previewButton.dataset.trackTitle || 'Track';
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
            currentAudio.onended = function() {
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
        resultsContainer.innerHTML = artists.map(function(artist) {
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
        cards.forEach(function(card) {
            card.addEventListener('click', function() {
                const artistId = card.dataset.artistId;
                loadArtistDetail(artistId);
            });
        });
    }

    function renderArtistDetail(artist, albums) {
        const artistImage = artist.picture_big || artist.picture_medium || '';
        const albumCards = Array.isArray(albums) && albums.length > 0 ? albums.map(function(album) {
            const trackCount = album.nb_tracks != null
                ? album.nb_tracks + ' canciones'
                : (album.tracklist ? 'Tracklist disponible' : 'Información de canciones no disponible');
            return (
                '<article class="album-card">' +
                    '<img src="' + album.cover_medium + '" alt="' + album.title + '">' +
                    '<div>' +
                        '<h4>' + album.title + '</h4>' +
                        '<p>' + (album.release_date || 'Fecha no disponible') + '</p>' +
                        '<p>' + trackCount + '</p>' +
                        '<button type="button" class="album-tracks-button" data-album-id="' + album.id + '">Ver canciones</button>' +
                    '</div>' +
                '</article>'
            );
        }).join('') : '<div class="empty-state">No se encontraron álbumes para este artista.</div>';

        detailContainer.innerHTML = (
            '<div class="artist-header">' +
                '<img src="' + artistImage + '" alt="' + artist.name + '">' +
                '<div>' +
                    '<h2>' + artist.name + '</h2>' +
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
        const albumTracks = Array.isArray(tracks) && tracks.length > 0 ? tracks.map(function(track, index) {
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

        const albumTracksSection = detailContainer.querySelector('#album-tracks');
        const albumBackButton = detailContainer.querySelector('#albums-back');
        const albumGrid = detailContainer.querySelector('.albums-grid');
        if (albumGrid) {
            albumGrid.classList.add('hidden');
        }
        if (albumBackButton) {
            albumBackButton.classList.remove('hidden');
        }

        if (albumTracksSection) {
            albumTracksSection.innerHTML = (
                '<div class="album-detail-header">' +
                    '<div>' +
                        '<h3>Álbum: ' + album.title + '</h3>' +
                        '<p>' + (album.release_date || 'Fecha no disponible') + '</p>' +
                    '</div>' +
                '</div>' +
                '<div id="player-area" class="player-area hidden"></div>' +
                '<div class="tracks-list">' + albumTracks + '</div>'
            );
        }
    }

    function loadAlbumTracks(albumId) {
        if (!albumId) {
            setStatus('ID de álbum inválido.', 'error');
            return;
        }

        const albumTracksSection = detailContainer.querySelector('#album-tracks');
        if (albumTracksSection) {
            albumTracksSection.innerHTML = '<p class="detail-loading">Cargando canciones del álbum…</p>';
            setStatus('Cargando canciones del álbum…', 'loading');
        }

        safeFetch(API_URL + '/album/' + albumId + '/tracks')
            .then(function(data) {
                if (!data || !Array.isArray(data.data)) {
                    renderEmptyState('No se pudieron cargar las canciones del álbum.');
                    return;
                }
                safeFetch(API_URL + '/album/' + albumId)
                    .then(function(albumInfo) {
                        renderAlbumTracks(albumInfo, data.data);
                        setStatus('Listado de canciones cargado.', 'info');
                    })
                    .catch(function() {
                        renderAlbumTracks({ title: 'Álbum', release_date: '' }, data.data);
                    });
            })
            .catch(function(error) {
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
        .then(function(results) {
            const artistData = results[0];
            const albumData = results[1];
            const albums = Array.isArray(albumData.data) ? albumData.data : [];
            renderArtistDetail(artistData, albums);
            setStatus('Detalle del artista cargado.', 'info');
        })
        .catch(function(error) {
            console.error(error);
            renderEmptyState('No se pudo cargar el detalle del artista. Intenta nuevamente.');
        });
    }

    searchForm.addEventListener('submit', function(event) {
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
            .then(function(data) {
                if (!data || !Array.isArray(data.data) || data.data.length === 0) {
                    renderEmptyState('No hay artistas que coincidan con "' + query + '".');
                    return;
                }
                renderArtists(data.data);
            })
            .catch(function(error) {
                console.error(error);
                renderEmptyState('No se pudo completar la búsqueda. Revisa tu conexión o inténtalo más tarde.');
            });
    });
});