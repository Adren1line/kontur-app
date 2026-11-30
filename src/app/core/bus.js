/**
 * core/bus.js
 *
 * bus — the event bus of the kernel: blocks announce what happened (emit) and other blocks react (on) without importing
 * each other. Listeners are called synchronously in the order of subscription; a listener that throws is logged with
 * console.error and does not stop the others.
 */
/** @type {Map<string, Set<Function>>} listeners by event name */
const handlers = new Map();

/**
 * Event bus of the kernel.
 * @namespace bus
 */
export const bus = {
  /**
   * Subscribes fn to the event.
   * @param {string} name event name
   * @param {(data?:any)=>void} fn listener
   * @returns {()=>void} function that unsubscribes this listener
   */
  on(name, fn) {
    let s = handlers.get(name);
    if (!s) handlers.set(name, (s = new Set()));
    s.add(fn);
    return () => bus.off(name, fn);
  },
  /**
   * Removes the listener; unknown name or listener is ignored.
   * @param {string} name event name
   * @param {Function} fn listener given to on()
   */
  off(name, fn) {
    const s = handlers.get(name);
    if (!s) return;
    s.delete(fn);
    if (!s.size) handlers.delete(name);
  },
  /**
   * Calls the listeners of the event synchronously. The list is copied first, so listeners may subscribe or
   * unsubscribe while the event runs.
   * @param {string} name event name
   * @param {any} [data] payload given to every listener
   */
  emit(name, data) {
    const s = handlers.get(name);
    if (!s) return;
    for (const fn of [...s]) {
      try {
        fn(data);
      } catch (err) {
        console.error('bus: listener of "' + name + '" failed', err);
      }
    }
  },
  /**
   * Subscribes fn for one call only.
   * @param {string} name event name
   * @param {(data?:any)=>void} fn listener
   * @returns {()=>void} function that cancels the subscription before it fires
   */
  once(name, fn) {
    const off = bus.on(name, data => {
      off();
      fn(data);
    });
    return off;
  }
};

