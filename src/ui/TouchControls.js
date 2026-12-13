// Multi-touch sensorli boshqaruv (Android / mobil brauzer)
const HOLD_ACTIONS = new Set(['left', 'right', 'forward', 'back', 'nitro', 'handbrake']);

export class TouchControls {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('touch-controls');
    this.held = new Map(); // touch.identifier -> { action, el }
    this.counts = Object.create(null);
    this.mouseHeld = null;
    this.enabled = false;

    if (!this.root) return;
    this.bind();
    this.applyVisibility();
    window.addEventListener('resize', () => this.applyVisibility());
    window.addEventListener('orientationchange', () => this.applyVisibility());
  }

  applyVisibility() {
    const coarse =
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      (window.matchMedia && window.matchMedia('(hover: none)').matches);
    this.enabled = coarse || window.innerWidth < 900;
    document.body.classList.toggle('touch-on', this.enabled);
  }

  findButton(clientX, clientY) {
    const el = document.elementFromPoint(clientX, clientY);
    if (!el) return null;
    return el.closest('[data-touch], [data-tap]');
  }

  bind() {
    const root = this.root;

    root.addEventListener(
      'touchstart',
      (e) => {
        for (const t of e.changedTouches) {
          const el = this.findButton(t.clientX, t.clientY);
          if (!el) continue;
          if (e.cancelable) e.preventDefault();
          if (this.held.has(t.identifier)) continue;

          const tap = el.dataset.tap;
          if (tap) {
            el.classList.add('pressed');
            clearTimeout(el._tapTimer);
            el._tapTimer = setTimeout(() => el.classList.remove('pressed'), 160);
            this.onTap(tap);
            continue;
          }
          const action = el.dataset.touch;
          if (!HOLD_ACTIONS.has(action)) continue;
          this.held.set(t.identifier, { action, el });
          this.press(action, el);
        }
      },
      { passive: false }
    );

    root.addEventListener(
      'touchmove',
      (e) => {
        // Sahifa siljishi va zoom bo'lmasin
        if (e.cancelable) e.preventDefault();
      },
      { passive: false }
    );

    const endHandler = (e) => {
      for (const t of e.changedTouches) {
        const rec = this.held.get(t.identifier);
        if (!rec) continue;
        this.held.delete(t.identifier);
        this.release(rec.action, rec.el);
      }
    };
    root.addEventListener('touchend', endHandler, { passive: false });
    root.addEventListener('touchcancel', endHandler, { passive: false });

    // Sichqoncha bilan sinash uchun zaxira yo'l (desktop)
    root.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      const el = e.target.closest('[data-touch], [data-tap]');
      if (!el) return;
      e.preventDefault();
      const tap = el.dataset.tap;
      if (tap) {
        el.classList.add('pressed');
        clearTimeout(el._tapTimer);
        el._tapTimer = setTimeout(() => el.classList.remove('pressed'), 160);
        this.onTap(tap);
        return;
      }
      const action = el.dataset.touch;
      if (!HOLD_ACTIONS.has(action)) return;
      this.mouseHeld = { action, el };
      this.press(action, el);
    });

    const mouseUp = () => {
      if (!this.mouseHeld) return;
      this.release(this.mouseHeld.action, this.mouseHeld.el);
      this.mouseHeld = null;
    };
    window.addEventListener('pointerup', mouseUp);
    window.addEventListener('pointercancel', mouseUp);
    root.addEventListener('pointerleave', mouseUp);

    // Kontekst menyusi va ikki marta bosish zoomi
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  onTap(tap) {
    if (!this.game) return;
    this.game.audio.init();
    this.game.audio.ui();
    if (tap === 'camera') this.game.cycleCamera();
    else if (tap === 'pause') {
      if (this.game.state === 'playing') this.game.pause();
      else if (this.game.state === 'paused') this.game.resume();
    }
  }

  press(action, el) {
    this.counts[action] = (this.counts[action] || 0) + 1;
    if (this.counts[action] === 1) this.game.input.setTouch(action, true);
    el.classList.add('pressed');
  }

  release(action, el) {
    this.counts[action] = Math.max(0, (this.counts[action] || 0) - 1);
    if (this.counts[action] === 0) this.game.input.setTouch(action, false);
    el.classList.remove('pressed');
  }

  releaseAll() {
    for (const rec of this.held.values()) this.release(rec.action, rec.el);
    this.held.clear();
    if (this.mouseHeld) {
      this.release(this.mouseHeld.action, this.mouseHeld.el);
      this.mouseHeld = null;
    }
    for (const k of Object.keys(this.counts)) this.counts[k] = 0;
    if (this.game) this.game.input.clearTouch();
  }
}
