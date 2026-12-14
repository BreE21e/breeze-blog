(() => {
  "use strict";
  const stage = document.querySelector('.stage');
  const sea = document.querySelector('.sea');
  const film = sea.querySelector('.tide');
  const dive = sea.querySelector('.dive-film');
  const foam = document.querySelector('.foam');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function bubble(x, size, duration, delay) {
    const dot = document.createElement('i');
    dot.className = 'bubble';
    dot.style.left = x + '%';
    dot.style.top = '101%';
    dot.style.width = size + 'px';
    dot.style.setProperty('--alpha', .22 + Math.random() * .39);
    dot.style.animationDuration = duration + 's';
    dot.style.animationDelay = delay + 's';
    foam.append(dot);
    return dot;
  }
  const streams = [6, 29, 35, 41, 42, 45, 47, 48, 51, 75, 80, 83, 85, 87, 91, 92, 95, 98];
  streams.forEach((x, index) => {
    const duration = 10 + (index % 7) * 1.7;
    const size = [3, 6, 4, 11, 5, 3][index % 6];
    bubble(x, size, duration, -duration * ((index * .61 + .08) % 1));
  });

  let frame = 0, lastUpdate = 0;
  let currentX = 0, currentY = 0, aimX = 0, aimY = 0;
  function move(time) {
    const ease = 1 - Math.exp(-Math.min(time - lastUpdate, 24) / 125);
    lastUpdate = time;
    currentX += (aimX - currentX) * ease;
    currentY += (aimY - currentY) * ease;
    sea.style.transform = 'translate3d(' + currentX + 'px,' + currentY + 'px,0)';
    foam.style.transform = 'translate3d(' + (-currentX * 1.8) + 'px,' + (-currentY * 1.8) + 'px,0)';
    frame = Math.hypot(aimX - currentX, aimY - currentY) > .03 ? requestAnimationFrame(move) : 0;
  }
  function pan(x, y) {
    if (reduceMotion.matches) return;
    aimX = x;
    aimY = y;
    if (!frame) frame = requestAnimationFrame(move);
  }
  stage.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse') {
      pan((innerWidth / 2 - event.clientX) * .013, (innerHeight / 2 - event.clientY) * .016);
    }
  });
  stage.addEventListener('pointerleave', () => pan(0, 0));
  stage.addEventListener('click', event => {
    if (reduceMotion.matches || event.target.closest('header, h1, span, a, button') || foam.childElementCount > 52) return;
    const x = event.clientX / innerWidth * 100;
    for (let i = 0; i < 5; i++) {
      const dot = bubble(x + Math.random() * 3 - 1.5, 4 + Math.random() * 10, 6 + Math.random() * 3, i * .11);
      dot.style.top = event.pageY + 'px';
      dot.style.animationIterationCount = '1';
      dot.style.animationFillMode = 'backwards';
      dot.addEventListener('animationend', () => dot.remove(), { once: true });
    }
  });

  const root = document.documentElement;
  const resume = document.querySelector('.resume-video');
  let compact = root.classList.contains('compact-video');
  let active = dive;
  let revealTimer;

  function revealProfile() {
    clearTimeout(revealTimer);
    delete root.dataset.dive;
  }

  function loadSource(video) {
    if (video.src && !video.error) return;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = compact ? video.dataset.mobile : video.dataset.src;
  }

  // Desktop ends on loop frame 119 at 120 fps. The mobile loop is already
  // cut at this seam so a phone never has to seek before its first frame.
  film.addEventListener('loadedmetadata', () => {
    if (!compact) film.currentTime = 1;
  });

  function onFrame(time) {
    if (active !== dive) return;
    if (time >= .3 && root.dataset.dive) revealProfile();
    // Give the splash exclusive network and decoder time on initial load.
    if (time >= .7 && !film.src) loadSource(film);
  }

  function afterSplash(_, info) {
    onFrame(info.mediaTime);
    if (active === dive && info.mediaTime < .7) dive.requestVideoFrameCallback(afterSplash);
  }

  function offerRetry() {
    revealProfile();
    dive.hidden = true;
    resume.hidden = false;
  }

  function playActive() {
    if (document.hidden || reduceMotion.matches) return;
    const video = active;
    resume.hidden = true;
    if (video === dive) dive.hidden = false;
    loadSource(video);
    video.play().catch(error => {
      if (document.hidden || reduceMotion.matches || active !== video || error.name === 'AbortError') return;
      if (!compact && (error.name === 'NotSupportedError' || video.error)) {
        compact = true;
        video.removeAttribute('src');
        if (video === dive) film.removeAttribute('src');
        playActive();
        return;
      }
      // Low power mode can require a real tap even for muted inline video.
      offerRetry();
    });
  }

  // A network error after playback started cannot reject the original play promise.
  for (const video of [dive, film]) {
    video.addEventListener('error', () => {
      if (active === video && !reduceMotion.matches) offerRetry();
    });
  }

  function startLoop() {
    if (active !== dive) return;
    revealProfile();
    active = film;
    dive.pause();
    playActive();
  }

  dive.addEventListener('timeupdate', () => onFrame(dive.currentTime));
  dive.addEventListener('ended', startLoop);
  film.addEventListener('playing', () => {
    // Hold the last underwater frame until the loop has a frame to show.
    dive.hidden = true;
  });
  resume.addEventListener('click', playActive);
  document.addEventListener('keydown', event => {
    if (!root.dataset.dive) return;
    if (event.key === 'Escape') startLoop();
    if (event.key === 'Tab') revealProfile();
  });

  function syncPlayback() {
    if (document.hidden || reduceMotion.matches) {
      active.pause();
      cancelAnimationFrame(frame);
      frame = 0;
      if (reduceMotion.matches) {
        revealProfile();
        dive.hidden = true;
        resume.hidden = true;
        sea.style.transform = '';
      }
      return;
    }
    if (active.paused && resume.hidden) playActive();
  }

  if (root.dataset.dive) {
    root.dataset.dive = 'pending';
    // A slow connection may delay the profile, never discard the intro.
    revealTimer = setTimeout(revealProfile, 3500);
  }
  if (dive.requestVideoFrameCallback) dive.requestVideoFrameCallback(afterSplash);
  reduceMotion.addEventListener('change', syncPlayback);
  document.addEventListener('visibilitychange', syncPlayback);
  window.addEventListener('pageshow', event => {
    if (event.persisted) syncPlayback();
  });
  syncPlayback();
})();
