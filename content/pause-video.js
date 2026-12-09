// Injected into YouTube tabs to pause and keep paused.
// YouTube's player can restart playback after an initial pause, so play
// events are intercepted and re-paused for a short window. The script can be
// injected into the same tab more than once (for example after a discarded
// tab reloads), so a repeat injection only reopens the window instead of
// adding another listener.
(function pauseVideos() {
  const KEEP_PAUSED_MS = 5000;
  const RETRY_MS = 300;

  let ctl = window.__ytTabCruncherPause;
  if (!ctl) {
    ctl = { endTime: 0, interval: null };
    window.__ytTabCruncherPause = ctl;
    document.addEventListener('play', (e) => {
      if (Date.now() < ctl.endTime && e.target instanceof HTMLMediaElement) {
        e.target.pause();
      }
    }, true);
  }

  function pauseAll() {
    document.querySelectorAll('video').forEach((v) => {
      if (!v.paused) v.pause();
    });
  }

  // Initial pause, then retry for elements not yet in the DOM
  ctl.endTime = Date.now() + KEEP_PAUSED_MS;
  pauseAll();
  clearInterval(ctl.interval);
  ctl.interval = setInterval(() => {
    pauseAll();
    if (Date.now() >= ctl.endTime) {
      clearInterval(ctl.interval);
      ctl.interval = null;
    }
  }, RETRY_MS);
})();
