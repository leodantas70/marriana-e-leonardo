const gallery = $('#gallery');
const galleryStatus = $('#gallery-status');
const morePhotos = $('#more-photos');
const refreshPhotos = $('#refresh-photos');
const viewAllPhotos = $('#view-all-photos');
const openUpload = $('#open-photo-upload');
const uploadDialog = $('#photo-upload');
const viewer = $('#photo-viewer');
const viewerImage = $('#full-photo');
const viewerError = $('#photo-viewer-error');
const filesInput = $('#photo-files');
const uploadStatus = $('#upload-status');
const uploadSubmit = $('#upload-submit');
const displayedPhotos = new Set();
let nextPage = '';
let galleryRequest = 0;
let pendingFiles = [];
let uploading = false;

function isAlbumPhoto(photo) {
  return photo?.id && /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//i.test(photo.baseUrl);
}

function renderPhoto(photo) {
  if (!isAlbumPhoto(photo) || displayedPhotos.has(photo.id)) return;
  displayedPhotos.add(photo.id);
  const label = `Foto ${displayedPhotos.size} do casamento`;
  const card = element('li');
  const button = element('button', 'photo-tile');
  button.type = 'button';
  const thumbnail = element('img');
  thumbnail.alt = label;
  thumbnail.loading = 'lazy';
  thumbnail.decoding = 'async';
  thumbnail.src = `${photo.baseUrl}=w480-h480-c`;
  button.append(thumbnail);
  button.addEventListener('click', () => {
    viewerError.hidden = true;
    viewerImage.alt = label;
    viewerImage.hidden = false;
    viewerImage.src = `${photo.baseUrl}=w1600-h1600`;
    viewer.showModal();
  });
  card.append(button);
  gallery.append(card);
}

function requestPhotoPage(pageToken, signal) {
  const url = new URL(googleApiUrl);
  url.searchParams.set('action', 'photos');
  if (pageToken) url.searchParams.set('pageToken', pageToken);
  return signal ? requestPresentationData(url, signal) : requestApi(url);
}

async function loadPhotos(reset) {
  const request = ++galleryRequest;
  gallery.setAttribute('aria-busy', 'true');
  refreshPhotos.disabled = true;
  morePhotos.disabled = true;
  galleryStatus.classList.remove('error');
  galleryStatus.textContent = 'Carregando fotos…';
  try {
    const data = await requestPhotoPage(reset ? '' : nextPage);
    if (request !== galleryRequest) return;
    if (reset) {
      gallery.replaceChildren();
      displayedPhotos.clear();
    }
    data.photos.forEach(renderPhoto);
    nextPage = data.nextPageToken || '';
    morePhotos.hidden = !nextPage;
    viewAllPhotos.disabled = !displayedPhotos.size && !nextPage;
    openUpload.hidden = !data.uploadsEnabled;
    galleryStatus.textContent = displayedPhotos.size ? '' : 'O álbum ainda está vazio.';
  } catch (error) {
    if (request !== galleryRequest) return;
    galleryStatus.classList.add('error');
    galleryStatus.textContent = error.message;
  } finally {
    if (request === galleryRequest) {
      gallery.removeAttribute('aria-busy');
      refreshPhotos.disabled = false;
      morePhotos.disabled = false;
    }
  }
}

async function loadPhotoPresentation(signal) {
  const photos = new Map();
  const pages = new Set();
  let pageToken = '';
  do {
    const page = await requestPhotoPage(pageToken, signal);
    for (const photo of page.photos) if (isAlbumPhoto(photo)) photos.set(photo.id, photo);
    pageToken = page.nextPageToken || '';
    if (pages.has(pageToken)) throw new Error('Não foi possível carregar todas as fotos do álbum.');
    pages.add(pageToken);
  } while (pageToken);
  return [...photos.values()];
}

createPresentation({
  trigger: viewAllPhotos,
  title: 'Fotos do casamento',
  load: loadPhotoPresentation,
  duration: () => 5000,
  refreshAfter: 50 * 60 * 1000,
  render(photo, index) {
    const image = element('img', 'presentation-photo');
    image.alt = 'Foto ' + (index + 1) + ' do casamento';
    image.decoding = 'async';
    image.src = photo.baseUrl + '=w2560-h2160';
    image.addEventListener('error', () => {
      image.replaceWith(element('p', 'presentation-status', 'Não foi possível carregar esta foto.'));
    });
    return image;
  },
});

function encodeFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result.split(',')[1]));
    reader.addEventListener('error', () => reject(new Error('Não foi possível ler a foto selecionada.')));
    reader.readAsDataURL(file);
  });
}

openUpload.addEventListener('click', () => uploadDialog.showModal());
filesInput.addEventListener('change', () => {
  pendingFiles = [...filesInput.files];
  uploadStatus.textContent = '';
  uploadStatus.classList.remove('error');
  uploadSubmit.textContent = 'Enviar fotos';
});
viewerImage.addEventListener('error', () => {
  viewerImage.hidden = true;
  viewerError.hidden = false;
});
viewer.addEventListener('close', () => viewerImage.removeAttribute('src'));
refreshPhotos.addEventListener('click', () => loadPhotos(true));
morePhotos.addEventListener('click', () => loadPhotos(false));

$('#photo-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (uploading || !pendingFiles.length) return;
  uploading = true;
  filesInput.disabled = true;
  $('#photo-consent').disabled = true;
  uploadSubmit.disabled = true;
  uploadStatus.classList.remove('error');
  const failed = [];
  let sent = 0;
  let firstError = '';
  for (const [index, file] of pendingFiles.entries()) {
    uploadStatus.textContent = `Enviando foto ${index + 1} de ${pendingFiles.length}…`;
    try {
      if (!file.size || file.size > 12 * 1024 * 1024) throw new Error('Escolha uma foto de até 12 MB.');
      await postGoogle('uploadPhoto', { content: await encodeFile(file), consent: true }, 90000);
      sent++;
    } catch (error) {
      failed.push(file);
      firstError ||= error.message;
    }
  }
  pendingFiles = failed;
  uploading = false;
  filesInput.disabled = false;
  $('#photo-consent').disabled = false;
  uploadSubmit.disabled = false;
  if (failed.length) {
    uploadStatus.classList.add('error');
    uploadStatus.textContent = `${sent} de ${sent + failed.length} foto(s) enviada(s). ${firstError}`;
    uploadSubmit.textContent = 'Tentar novamente';
  } else {
    event.target.reset();
    uploadStatus.textContent = sent === 1 ? 'Foto enviada!' : `${sent} fotos enviadas!`;
    uploadSubmit.textContent = 'Enviar fotos';
  }
  if (sent) loadPhotos(true);
});

if (googleApiUrl) {
  refreshPhotos.hidden = false;
  loadPhotos(true);
}
