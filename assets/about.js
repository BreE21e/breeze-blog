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
    if (reduceMotion.matches || event.target.closest('header, h1, span, a') || foam.childElementCount > 52) return;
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
  // Reveal the text as the bubbles clear, relative to the actual video frame.
  const revealAt = .3;
  // The entry clip ends on frame 119 of the 120 fps loop. Only the first
  // handoff starts at frame 120. Subsequent repetitions use the whole loop.
  const loopEntryTime = 1;
  let entering = Boolean(root.dataset.dive);
  let waitTimer;

  function revealProfile() {
    delete root.dataset.dive;
  }

  function showLoop() {
    dive.hidden = true;
  }

  function afterSplash(_, frameInfo) {
    if (!entering) return;
    if (frameInfo.mediaTime < revealAt) {
      dive.requestVideoFrameCallback(afterSplash);
      return;
    }
    revealProfile();
  }

  function finishDive() {
    if (!entering) return;
    entering = false;
    clearTimeout(waitTimer);
    revealProfile();
    dive.pause();
    if (!dive.ended || film.error) showLoop();
    syncBackground();
  }

  function syncBackground() {
    if (reduceMotion.matches || document.hidden) {
      film.pause();
      dive.pause();
      cancelAnimationFrame(frame);
      frame = 0;
      if (reduceMotion.matches) {
        entering = false;
        clearTimeout(waitTimer);
        revealProfile();
        showLoop();
        sea.style.transform = '';
      }
      return;
    }

    if (!entering) {
      if (film.paused) film.play().catch(showLoop);
    } else if (dive.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
      dive.play().catch(() => {
        if (!document.hidden) finishDive();
      });
    }
  }

  function startAfterPaint() {
    // Let the first composite finish before advancing the short 120 fps clip.
    // A busy first paint may span several display refreshes on a cold start.
    const deadline = performance.now() + 100;
    function checkFrame(previous) {
      requestAnimationFrame(now => {
        if (!entering) return;
        if (now - previous <= 20 || now >= deadline) syncBackground();
        else checkFrame(now);
      });
    }
    requestAnimationFrame(checkFrame);
  }

  film.addEventListener('playing', showLoop, { once: true });
  if (entering) {
    dive.hidden = false;
    dive.addEventListener('canplay', () => {
      if (!entering) return;
      // Cue the matching frame behind the splash, before playback starts.
      film.addEventListener('loadedmetadata', () => {
        if (entering || dive.ended) film.currentTime = loopEntryTime;
      }, { once: true });
      film.preload = 'auto';
      film.load();
      startAfterPaint();
    }, { once: true });
    dive.addEventListener('playing', () => {
      if (!entering) return;
      clearTimeout(waitTimer);
      root.dataset.dive = 'splash';
      if (dive.requestVideoFrameCallback) dive.requestVideoFrameCallback(afterSplash);
      else setTimeout(revealProfile, revealAt * 1000);
    }, { once: true });
    dive.addEventListener('ended', finishDive);
    dive.addEventListener('error', finishDive);
    document.addEventListener('keydown', event => {
      if (root.dataset.dive && (event.key === 'Escape' || event.key === 'Tab')) finishDive();
    });
    waitTimer = setTimeout(finishDive, 1200);
    dive.preload = 'auto';
    dive.load();
  } else {
    syncBackground();
  }
  reduceMotion.addEventListener('change', syncBackground);
  document.addEventListener('visibilitychange', syncBackground);
})();
