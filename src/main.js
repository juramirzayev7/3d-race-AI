import './styles/main.css';
import { Game } from './Game.js';

const canvas = document.getElementById('game-canvas');
const loader = document.getElementById('loader');

function fail(message) {
  if (loader) {
    loader.classList.remove('hidden');
    loader.innerHTML = `<div style="text-align:center;max-width:520px;line-height:1.6">
      <strong style="display:block;margin-bottom:8px;color:#ff6b8a">O'yin ishga tushmadi</strong>
      <span style="color:#9fb3c8;font-size:12px">${message}</span></div>`;
  }
  console.error(message);
}

try {
  const game = new Game(canvas);
  window.__game = game;

  // Birinchi kadrlar chizilgach yuklash ekranini yopish
  let frames = 0;
  const check = () => {
    frames++;
    if (frames > 2) {
      loader.classList.add('hidden');
    } else {
      requestAnimationFrame(check);
    }
  };
  requestAnimationFrame(check);
} catch (err) {
  console.error(err);
  fail(`Brauzer xatosi: ${err && err.message ? err.message : err}. WebGL qo'llab-quvvatlanishini tekshiring.`);
}

window.addEventListener('error', (e) => {
  if (!loader || loader.classList.contains('hidden')) return;
  fail(e.message);
});
