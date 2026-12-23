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
const uploadContent = $('#photo-upload-content');
const uploadSuccess = $('#photo-upload-success');
const displayedPhotos = new Set();
let nextPage = '';
let galleryRequest = 0;
let pendingFiles = [];
let uploading = false;
const MAX_SELECTED_BYTES = 12 * 1024 * 1024;
const MAX_ANALYZED_BYTES = 12_000_000;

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

function toJpeg(canvas, quality) {
  return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
}

async function preparePhoto(file) {
  if (!file.size || file.size > MAX_SELECTED_BYTES) throw new Error('Escolha uma foto de até 12 MB.');
  const url = URL.createObjectURL(file);
  const image = new Image();
  const canvas = element('canvas');
  try {
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error('Não foi possível abrir a foto neste navegador. Converta o arquivo para JPG e tente novamente.');
    }
    const ratio = Math.min(1, 4096 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Não foi possível preparar a foto neste navegador.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    let jpeg = await toJpeg(canvas, 0.92);
    if (jpeg?.size > MAX_ANALYZED_BYTES) jpeg = await toJpeg(canvas, 0.7);
    if (!jpeg?.size || jpeg.size > MAX_ANALYZED_BYTES) {
      throw new Error('Não foi possível preparar a foto. Escolha um arquivo menor e tente novamente.');
    }
    return await encodeFile(jpeg);
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 1;
    canvas.height = 1;
  }
}

openUpload.addEventListener('click', () => {
  if (!uploadSuccess.hidden) {
    uploadContent.hidden = false;
    uploadSuccess.hidden = true;
    uploadStatus.textContent = '';
    uploadDialog.setAttribute('aria-labelledby', 'upload-title');
  }
  uploadDialog.showModal();
});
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
  let rejected = 0;
  let firstError = '';
  for (const [index, file] of pendingFiles.entries()) {
    uploadStatus.textContent = `Verificando e enviando foto ${index + 1} de ${pendingFiles.length}…`;
    try {
      await postGoogle('uploadPhoto', { content: await preparePhoto(file), consent: true }, 90000);
      sent++;
    } catch (error) {
      if (error.code === 'PHOTO_REJECTED') {
        rejected++;
      } else {
        failed.push(file);
        firstError ||= error.message;
      }
    }
  }
  pendingFiles = failed;
  uploading = false;
  filesInput.disabled = false;
  $('#photo-consent').disabled = false;
  uploadSubmit.disabled = false;
  if (rejected || failed.length) {
    uploadStatus.classList.add('error');
    const results = [];
    if (sent) results.push(sent === 1
      ? '1 foto enviada. Obrigado por compartilhar esse momento com a gente!'
      : `${sent} fotos enviadas. Obrigado por compartilhar esses momentos com a gente!`);
    if (rejected) results.push(rejected === 1
      ? 'Foto reprovada por possível nudez ou conteúdo sexual.'
      : `${rejected} fotos reprovadas por possível nudez ou conteúdo sexual.`);
    if (failed.length) results.push(firstError);
    uploadStatus.textContent = results.join(' ');
    uploadSubmit.textContent = failed.length ? 'Tentar novamente' : 'Enviar fotos';
    if (!failed.length) event.target.reset();
  } else {
    event.target.reset();
    uploadStatus.textContent = '';
    uploadSubmit.textContent = 'Enviar fotos';
    $('#photo-upload-success-count').textContent = sent === 1
      ? 'Sua foto foi enviada com sucesso e agora faz parte do nosso álbum.'
      : `Suas ${sent} fotos foram enviadas com sucesso e agora fazem parte do nosso álbum.`;
    uploadContent.hidden = true;
    uploadSuccess.hidden = false;
    uploadDialog.setAttribute('aria-labelledby', 'photo-upload-success-heading');
    if (uploadDialog.open) {
      uploadSuccess.focus();
      uploadDialog.scrollTop = 0;
    }
  }
  if (sent) loadPhotos(true);
});

if (googleApiUrl) {
  refreshPhotos.hidden = false;
  loadPhotos(true);
}
