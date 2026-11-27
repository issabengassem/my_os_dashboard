// The embedded graph has its own animation loop. A hidden dashboard view
// does not change the frame's document.visibilityState.
if (window.parent !== window) {
  const requestFrame = window.requestAnimationFrame.bind(window);
  const cancelFrame = window.cancelAnimationFrame.bind(window);
  const callbacks = new Map();
  let visible = false;
  let nextId = 0;
  let scheduledFrame;

  function schedule() {
    if (!visible || scheduledFrame !== undefined || !callbacks.size) return;
    scheduledFrame = requestFrame(timestamp => {
      scheduledFrame = undefined;
      for (const id of [...callbacks.keys()]) {
        const callback = callbacks.get(id);
        callbacks.delete(id);
        if (callback) {
          try { callback(timestamp); }
          catch (error) { setTimeout(() => { throw error; }, 0); }
        }
      }
      schedule();
    });
  }

  window.requestAnimationFrame = callback => {
    const id = ++nextId;
    callbacks.set(id, callback);
    schedule();
    return id;
  };
  window.cancelAnimationFrame = id => { callbacks.delete(id); };

  window.setBrainVisibility = enabled => {
    visible = enabled === true;
    if (!visible && scheduledFrame !== undefined) {
      cancelFrame(scheduledFrame);
      scheduledFrame = undefined;
    }
    schedule();
  };
}
