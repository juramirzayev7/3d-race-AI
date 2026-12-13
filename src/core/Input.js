// Klaviatura va sensorli boshqaruv
const KEYMAP = {
  KeyW: 'forward', ArrowUp: 'forward',
  KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'handbrake',
  ShiftLeft: 'nitro', ShiftRight: 'nitro',
  KeyC: 'camera',
  KeyR: 'restart',
  Escape: 'pause',
  Enter: 'confirm',
  KeyM: 'mute',
};

const BLOCK = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const FIELDS = ['forward', 'back', 'left', 'right', 'handbrake', 'nitro'];

export class Input {
  constructor() {
    // Klaviatura holati
    this.state = { forward: false, back: false, left: false, right: false, handbrake: false, nitro: false };
    // Sensor tugmalar holati (multi-touch)
    this.touch = { forward: false, back: false, left: false, right: false, handbrake: false, nitro: false };
    // Birlashtirilgan holat — o'yin faqat shuni o'qiydi
    this.active = { ...this.state };
    this.pressed = new Set();
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handleBlur = this.handleBlur.bind(this);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  handleKeyDown(e) {
    const action = KEYMAP[e.code];
    if (!action) return;
    if (BLOCK.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (action in this.state) this.state[action] = true;
    this.pressed.add(action);
    this.sync();
  }

  handleKeyUp(e) {
    const action = KEYMAP[e.code];
    if (!action) return;
    if (action in this.state) this.state[action] = false;
    this.sync();
  }

  setTouch(action, on) {
    if (!(action in this.touch)) return;
    this.touch[action] = on;
    this.sync();
  }

  clearTouch() {
    for (const k of FIELDS) this.touch[k] = false;
    this.sync();
  }

  sync() {
    for (const k of FIELDS) this.active[k] = this.state[k] || this.touch[k];
  }

  handleBlur() {
    for (const k of Object.keys(this.state)) this.state[k] = false;
    for (const k of FIELDS) this.touch[k] = false;
    this.pressed.clear();
    this.sync();
  }

  wasPressed(action) {
    if (this.pressed.has(action)) {
      this.pressed.delete(action);
      return true;
    }
    return false;
  }

  endFrame() {
    this.pressed.clear();
  }

  axis() {
    return (this.active.right ? 1 : 0) - (this.active.left ? 1 : 0);
  }

  reset() {
    this.handleBlur();
  }
}
