// Feature detection only: browser names and device strings do not imply support.
export function createFullscreenAdapter(doc, element) {
  const active = () => doc.fullscreenElement || doc.webkitFullscreenElement || null;
  const method = () => {
    if (doc.fullscreenEnabled && typeof element.requestFullscreen === 'function') return element.requestFullscreen;
    if (doc.webkitFullscreenEnabled && typeof element.webkitRequestFullscreen === 'function') return element.webkitRequestFullscreen;
    return null;
  };
  const changes = ['fullscreenchange', 'webkitfullscreenchange'];
  const errors = ['fullscreenerror', 'webkitfullscreenerror'];
  const subscribe = listener => {
    changes.forEach(name => doc.addEventListener(name, listener));
    return () => changes.forEach(name => doc.removeEventListener(name, listener));
  };
  const request = () => {
    const fn = method();
    if (!fn) return Promise.resolve({ ok: false, reason: 'unsupported' });
    return new Promise(resolve => {
      let settled = false;
      const finish = result => {
        if (settled) return;
        settled = true; clearTimeout(timer);
        changes.forEach(name => doc.removeEventListener(name, changed));
        errors.forEach(name => doc.removeEventListener(name, failed));
        resolve(result);
      };
      const changed = () => { if (active() === element) finish({ ok: true }); };
      const failed = () => finish({ ok: false, reason: 'denied' });
      const timer = setTimeout(() => finish(active() === element ? { ok: true } : { ok: false, reason: 'timeout' }), 2500);
      changes.forEach(name => doc.addEventListener(name, changed));
      errors.forEach(name => doc.addEventListener(name, failed));
      try {
        // The actual request runs synchronously inside the click's activation.
        const result = fn === element.requestFullscreen ? fn.call(element, { navigationUI: 'hide' }) : fn.call(element);
        if (result && typeof result.then === 'function') result.then(() => finish({ ok: true }), failed);
        else changed();
      } catch { failed(); }
    });
  };
  const exit = async () => {
    const fn = doc.exitFullscreen || doc.webkitExitFullscreen;
    if (!active()) return true;
    if (typeof fn !== 'function') return false;
    try { await fn.call(doc); return true; } catch { return false; }
  };
  return { canEnter: () => !!method(), active, request, exit, subscribe };
}
