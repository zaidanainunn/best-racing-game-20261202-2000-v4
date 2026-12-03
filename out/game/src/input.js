// input.js — one job: keyboard + mouse state, normalised.
// Single letters are lowercased on both down and up, so a key can never
// stick (the classic 'W' vs 'w' bug). No DOM reads outside listeners.
export function makeInput() {
  const keys = new Set();
  const state = {
    steer: 0, // -1 left, 1 right, from keys or pointer
    accel: false,
    brake: false,
    nitroPressed: false,
    ersHeld: false,
    anyPressed: false,
    pointerX: null,
  };
  function norm(code) {
    // KeyW -> 'w'; single letters lowercase on both edges.
    if (code.startsWith('Key')) return code.slice(3).toLowerCase();
    return code;
  }
  function onDown(e) {
    const k = norm(e.code);
    keys.add(k);
    state.anyPressed = true;
    if (k === ' ') state.nitroPressed = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.ersHeld = true;
    refresh();
  }
  function onUp(e) {
    const k = norm(e.code);
    keys.delete(k);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.ersHeld = false;
    refresh();
  }
  function refresh() {
    const left = keys.has('arrowleft') || keys.has('a');
    const right = keys.has('arrowright') || keys.has('d');
    state.steer = (right ? 1 : 0) - (left ? 1 : 0);
    state.accel = keys.has('arrowup') || keys.has('w');
    state.brake = keys.has('arrowdown') || keys.has('s');
  }
  function onPointer(e) {
    state.pointerX = e.clientX;
  }
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  window.addEventListener('pointermove', onPointer);
  window.addEventListener('pointerdown', () => { state.anyPressed = true; });
  return {
    state,
    consumeNitro() {
      const pressed = state.nitroPressed;
      state.nitroPressed = false;
      return pressed;
    },
    destroy() {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('pointermove', onPointer);
    },
  };
}
