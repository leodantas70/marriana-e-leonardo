function requestPresentationData(url, signal) {
  const requestSignal = AbortSignal.any?.([signal, AbortSignal.timeout(20000)]) || signal;
  return requestApi(url, { signal: requestSignal });
}

function waitForPresentationPhoto(image) {
  return new Promise(resolve => {
    const timeout = setTimeout(resolve, 4000);
    function finish() {
      clearTimeout(timeout);
      resolve();
    }
    image.decode().then(finish, finish);
  });
}

function createPresentation({ trigger, title, load, render, duration, refreshAfter }) {
  const dialog = element('dialog', 'presentation-dialog');
  dialog.setAttribute('aria-labelledby', 'presentation-title');
  dialog.innerHTML = `
    <div class="presentation-screen">
      <header class="presentation-header">
        <h2 id="presentation-title"></h2>
        <button class="button" type="button" data-presentation-close autofocus>Sair</button>
      </header>
      <div class="presentation-stage" tabindex="0" role="region" aria-label="Conteúdo da apresentação">
        <p class="presentation-status" role="status"></p>
        <div class="presentation-slide" hidden></div>
      </div>
      <div class="presentation-controls" hidden>
        <button class="button" type="button" aria-label="Anterior" data-presentation-previous>‹</button>
        <button class="button" type="button" data-presentation-toggle>Pausar</button>
        <button class="button" type="button" aria-label="Próximo" data-presentation-next>›</button>
        <span class="presentation-position"></span>
      </div>
    </div>
  `;
  $('#presentation-title', dialog).textContent = title;
  document.body.append(dialog);
  const screen = $('.presentation-screen', dialog);
  const stage = $('.presentation-stage', dialog);
  const slide = $('.presentation-slide', dialog);
  const status = $('.presentation-status', dialog);
  const controls = $('.presentation-controls', dialog);
  const position = $('.presentation-position', dialog);
  const toggle = $('[data-presentation-toggle]', dialog);
  let current;
  let nativeFullscreen = false;

  function scheduleAdvance(run) {
    clearTimeout(run.advanceTimer);
    if (run.playing && !run.pendingFrame && !document.hidden && run.items.length > 1) {
      run.advanceTimer = setTimeout(() => move(1), duration(run.items[run.index]));
    }
  }

  async function showSlide(run) {
    clearTimeout(run.advanceTimer);
    const frame = element('div', 'presentation-frame');
    const content = render(run.items[run.index], run.index);
    frame.append(content);
    run.pendingFrame = frame;
    if (content instanceof HTMLImageElement && !content.complete && typeof content.decode === 'function') {
      await waitForPresentationPhoto(content);
    }
    if (current !== run || run.pendingFrame !== frame) return;
    run.pendingFrame = null;

    const previous = slide.lastElementChild;
    status.hidden = true;
    slide.hidden = false;
    controls.hidden = run.items.length < 2;
    slide.replaceChildren(frame);
    if (typeof frame.animate === 'function') {
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const timing = { duration: reduced ? 180 : 480, easing: 'ease-in-out' };
      if (previous) {
        previous.classList.add('presentation-frame-outgoing');
        previous.setAttribute('aria-hidden', 'true');
        slide.prepend(previous);
        previous.animate([{ opacity: 1 }, { opacity: 0 }], { ...timing, fill: 'forwards' })
          .finished.then(() => previous.remove(), () => previous.remove());
      }
      frame.animate(
        reduced
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'translateY(0)' }],
        timing,
      );
    }
    position.textContent = (run.index + 1) + ' de ' + run.items.length;
    stage.scrollTop = 0;
    scheduleAdvance(run);
  }

  function move(offset) {
    if (!current || current.items.length < 2) return;
    current.index = (current.index + offset + current.items.length) % current.items.length;
    showSlide(current);
  }

  async function loadSlides(run) {
    try {
      const items = await load(run.abort.signal);
      if (current !== run) return;
      const previousCount = run.items.length;
      const selected = run.items[run.index];
      const retainedIndex = selected
        ? items.findIndex(item => selected.id ? item.id === selected.id : item.name === selected.name && item.message === selected.message)
        : -1;
      run.items = items;
      run.index = retainedIndex >= 0 ? retainedIndex : 0;
      if (items.length) {
        if (retainedIndex < 0 || selected.baseUrl !== items[run.index].baseUrl) {
          showSlide(run);
        } else {
          controls.hidden = items.length < 2;
          position.textContent = (run.index + 1) + ' de ' + items.length;
          if (previousCount < 2 && items.length > 1) scheduleAdvance(run);
        }
      } else {
        clearTimeout(run.advanceTimer);
        run.pendingFrame = null;
        controls.hidden = true;
        status.hidden = false;
        slide.hidden = true;
        slide.replaceChildren();
        status.textContent = 'Ainda não há conteúdo para apresentar.';
      }
      run.refreshTimer = setTimeout(() => loadSlides(run), refreshAfter);
    } catch (error) {
      if (current !== run) return;
      if (!run.items.length) status.textContent = error.message;
      run.refreshTimer = setTimeout(() => loadSlides(run), 60000);
    }
  }

  function leaveFullscreen() {
    if (document.fullscreenElement === screen) document.exitFullscreen().catch(() => {});
  }

  trigger.addEventListener('click', () => {
    if (current) return;
    const run = { abort: new AbortController(), items: [], index: 0, playing: true };
    current = run;
    status.hidden = false;
    status.textContent = 'Carregando apresentação…';
    controls.hidden = true;
    slide.hidden = true;
    slide.replaceChildren();
    toggle.textContent = 'Pausar';
    dialog.showModal();
    if (!document.fullscreenElement) {
      screen.requestFullscreen?.().then(() => {
        if (!dialog.open) leaveFullscreen();
      }).catch(() => {});
    }
    loadSlides(run);
  });

  dialog.addEventListener('close', () => {
    if (!current) return;
    current.abort.abort();
    clearTimeout(current.advanceTimer);
    clearTimeout(current.refreshTimer);
    current = null;
    nativeFullscreen = false;
    leaveFullscreen();
    slide.replaceChildren();
    trigger.focus();
  });
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement === screen) nativeFullscreen = true;
    else if (nativeFullscreen && dialog.open) dialog.close();
  });
  document.addEventListener('visibilitychange', () => {
    if (current) scheduleAdvance(current);
  });
  $('[data-presentation-close]', dialog).addEventListener('click', () => dialog.close());
  $('[data-presentation-previous]', dialog).addEventListener('click', () => move(-1));
  $('[data-presentation-next]', dialog).addEventListener('click', () => move(1));
  toggle.addEventListener('click', () => {
    current.playing = !current.playing;
    toggle.textContent = current.playing ? 'Pausar' : 'Continuar';
    scheduleAdvance(current);
  });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  });
}
