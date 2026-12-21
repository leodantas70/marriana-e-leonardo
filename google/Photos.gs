const PHOTOS_API = 'https://photoslibrary.googleapis.com/v1';

// Execute no editor com a conta que será dona do álbum.
function configurarAlbum() {
  return withLock_(() => {
    const settings = settings_();
    const current = settings.getProperty('PHOTOS_ALBUM_ID');
    if (current) return current;
    const album = photosJson_('/albums', { album: { title: 'Casamento de Marianna e Leonardo' } });
    if (!album.id) throw new Error('O Google Fotos não retornou o ID do álbum.');
    settings.setProperty('PHOTOS_ALBUM_ID', album.id);
    return album.id;
  });
}

function photoSettings_() {
  const settings = settings_();
  const albumId = settings.getProperty('PHOTOS_ALBUM_ID');
  if (!albumId) throw new RequestError('O álbum será disponibilizado em breve.');
  return { albumId, uploadsEnabled: settings.getProperty('PHOTO_UPLOADS_ENABLED') !== 'false' };
}

function photosFetch_(path, options) {
  const response = UrlFetchApp.fetch(PHOTOS_API + path, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${ScriptApp.getOAuthToken()}` },
    muteHttpExceptions: true,
  });
  const code = response.getResponseCode();
  if (code < 200 || code >= 300) {
    console.error(`Falha na API do Google Fotos (${code}).`);
    throw new RequestError(code === 429
      ? 'O Google Fotos atingiu o limite de solicitações. Aguarde e tente novamente.'
      : 'O Google Fotos está indisponível no momento. Tente novamente mais tarde.');
  }
  return response.getContentText();
}

function photosJson_(path, data) {
  return JSON.parse(photosFetch_(path, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(data),
  }));
}

function listPhotos_(pageToken) {
  const { albumId, uploadsEnabled } = photoSettings_();
  if (pageToken && pageToken.length > 4096) throw new RequestError('Página inválida. Atualize a galeria.');
  const data = photosJson_('/mediaItems:search', { albumId, pageSize: 36, pageToken: pageToken || undefined });
  return {
    uploadsEnabled,
    photos: (data.mediaItems || [])
      .filter(item => item.mimeType?.startsWith('image/') && item.id && item.baseUrl)
      .map(({ id, baseUrl }) => ({ id, baseUrl })),
    nextPageToken: data.nextPageToken || '',
  };
}

function imageFormat_(bytes) {
  const prefix = bytes.slice(0, 32).map(byte => byte & 255);
  const header = String.fromCharCode(...prefix);
  if (prefix[0] === 255 && prefix[1] === 216 && prefix[2] === 255) return ['image/jpeg', 'jpg'];
  if (header.startsWith('\x89PNG\r\n\x1a\n')) return ['image/png', 'png'];
  if (header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') return ['image/webp', 'webp'];
  if (header.slice(4, 8) === 'ftyp' && /heic|heix|hevc|hevx/.test(header.slice(8))) return ['image/heic', 'heic'];
  throw new RequestError('Escolha uma foto no formato JPG, PNG, WebP ou HEIC.');
}

function limitUploads_() {
  const cache = CacheService.getScriptCache();
  const key = 'photo-uploads-' + Math.floor(Date.now() / 3600000);
  const count = Number(cache.get(key) || 0);
  if (count >= 120) throw new RequestError('O limite de envios desta hora foi atingido. Tente novamente mais tarde.');
  cache.put(key, String(count + 1), 3600);
}

function uploadPhoto_(data) {
  const { albumId, uploadsEnabled } = photoSettings_();
  if (!uploadsEnabled) throw new RequestError('Os envios de fotos estão pausados.');
  if (data?.consent !== true) throw new RequestError('Autorize o armazenamento e a exibição da foto para enviar.');
  const content = data.content;
  if (typeof content !== 'string' || !content || content.length > 4 * Math.ceil(MAX_PHOTO_BYTES / 3) ||
      content.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(content)) {
    throw new RequestError('A foto está inválida ou excede 12 MB.');
  }
  const bytes = Utilities.base64Decode(content);
  if (bytes.length > MAX_PHOTO_BYTES) throw new RequestError('Escolha uma foto de até 12 MB.');
  const [mimeType, extension] = imageFormat_(bytes);
  withLock_(limitUploads_);
  const uploadToken = photosFetch_('/uploads', {
    method: 'post',
    contentType: 'application/octet-stream',
    headers: { 'X-Goog-Upload-Protocol': 'raw', 'X-Goog-Upload-Content-Type': mimeType },
    payload: bytes,
  });
  return withLock_(() => {
    const result = photosJson_('/mediaItems:batchCreate', {
      albumId,
      newMediaItems: [{ simpleMediaItem: { uploadToken, fileName: `casamento.${extension}` } }],
    }).newMediaItemResults?.[0];
    if (result?.status?.code || !result?.mediaItem?.id) {
      throw new RequestError('O Google Fotos não conseguiu adicionar a foto ao álbum. Tente novamente.');
    }
    return { id: result.mediaItem.id };
  });
}
