const MODERATION_TEMPORARY = 'A verificação de conteúdo está indisponível no momento. Tente enviar novamente mais tarde.';
const PHOTO_LIMITS = { sexual_activity: 0.6, sexual_display: 0.6, erotica: 0.6, very_suggestive: 0.95 };

function requestModeration_(path, fields) {
  const settings = settings_();
  const apiUser = settings.getProperty('SIGHTENGINE_API_USER');
  const apiSecret = settings.getProperty('SIGHTENGINE_API_SECRET');
  if (!apiUser || !apiSecret) throw new RequestError(MODERATION_TEMPORARY);
  let status;
  let data;
  try {
    const response = UrlFetchApp.fetch('https://api.sightengine.com/1.0' + path, {
      method: 'post',
      payload: { ...fields, api_user: apiUser, api_secret: apiSecret },
      muteHttpExceptions: true,
      followRedirects: false,
    });
    status = response.getResponseCode();
    data = JSON.parse(response.getContentText());
  } catch {
    // O corpo da resposta pode incluir o conteúdo enviado.
  }
  if (status === 200 && data?.status === 'success') return data;
  // A cota diária ou mensal esgotada libera o envio sem análise até a renovação.
  if (status === 400 && data?.status === 'failure' && data.error?.type === 'usage_limit' && [30, 32].includes(data.error.code)) {
    return null;
  }
  console.error('Falha na moderação Sightengine' + (status ? ' (HTTP ' + status + ')' : '') + '.');
  throw new RequestError(MODERATION_TEMPORARY);
}

function requireApprovedMessage_(data) {
  const response = requestModeration_('/text/check.json', {
    text: data.name + '\n' + data.message,
    mode: 'rules',
    categories: 'profanity',
    lang: 'pt',
  });
  if (response === null) return;
  const matches = response.profanity?.matches;
  if (!Array.isArray(matches)) throw new RequestError(MODERATION_TEMPORARY);
  if (matches.length) {
    throw new RequestError('Recado bloqueado por linguagem ofensiva. Revise o nome e o texto antes de enviar.', 'MESSAGE_REJECTED');
  }
}

function requireApprovedPhoto_(bytes) {
  const response = requestModeration_('/check.json', {
    models: 'nudity-2.1',
    media: Utilities.newBlob(bytes, 'image/jpeg', 'casamento.jpg'),
  });
  if (response === null) return;
  const { nudity } = response;
  const scores = Object.keys(PHOTO_LIMITS).map(name => nudity?.[name]);
  if (!scores.every(score => Number.isFinite(score) && score >= 0 && score <= 1)) {
    throw new RequestError(MODERATION_TEMPORARY);
  }
  if (Object.entries(PHOTO_LIMITS).some(([name, limit]) => nudity[name] >= limit)) {
    throw new RequestError('Foto reprovada por possível nudez ou conteúdo sexual.', 'PHOTO_REJECTED');
  }
}
