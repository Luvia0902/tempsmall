import { BookScene } from './scene/BookScene';

const container = document.getElementById('app')!;
const hud = document.getElementById('hud');
const walkHint = document.getElementById('walk-hint');
const touchStick = document.getElementById('touch-stick');
const resetBtn = document.getElementById('btn-reset-view');
const followBtn = document.getElementById('btn-follow-monk');

// Support ?clean=1 URL parameter for pure 2048x1152 verification captures without HUD buttons
const params = new URLSearchParams(window.location.search);
if (params.get('clean') === '1') {
  hud?.classList.add('hidden');
  walkHint?.classList.add('hidden');
  touchStick?.classList.add('hidden');
}

const bookScene = new BookScene(container);

if (resetBtn) {
  resetBtn.addEventListener('click', () => {
    bookScene.resetCamera();
  });
}

if (followBtn) {
  const syncFollowBtn = (following: boolean) => {
    followBtn.classList.toggle('is-active', following);
    followBtn.textContent = following ? '跟隨中' : '跟隨小僧';
  };
  bookScene.onFollowChange = syncFollowBtn;
  followBtn.addEventListener('click', () => {
    syncFollowBtn(bookScene.toggleFollowMode());
  });
}

// Mobile virtual joystick for smooth one-thumb exploration
if (touchStick) {
  const knob = touchStick.querySelector<HTMLElement>('.knob');
  const maxR = 30;
  let activeId: number | null = null;
  let originX = 0;
  let originY = 0;

  const updateStick = (clientX: number, clientY: number) => {
    const dx = clientX - originX;
    const dy = clientY - originY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;
    if (knob) knob.style.transform = `translate3d(${ox}px, ${oy}px, 0)`;
    bookScene.character.setTouchInput(ox / maxR, -oy / maxR);
  };

  const resetStick = () => {
    activeId = null;
    if (knob) knob.style.transform = 'translate3d(0, 0, 0)';
    bookScene.character.setTouchInput(0, 0);
  };

  touchStick.addEventListener('pointerdown', e => {
    e.stopPropagation();
    activeId = e.pointerId;
    const rect = touchStick.getBoundingClientRect();
    originX = rect.left + rect.width * 0.5;
    originY = rect.top + rect.height * 0.5;
    touchStick.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  });

  touchStick.addEventListener('pointermove', e => {
    if (activeId !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  });

  touchStick.addEventListener('pointerup', e => {
    if (activeId !== e.pointerId) return;
    resetStick();
  });

  touchStick.addEventListener('pointercancel', resetStick);
}

// Expose handle for debugging / automated verification screenshots
(window as unknown as { __bookScene?: BookScene }).__bookScene = bookScene;
