// dsh-focus-island — deterministic timer queue for the integration smokes.
//
// The client now schedules deadline-driven `setTimeout`s instead of two
// permanent `setInterval`s. These tests must be able to say "ten minutes pass"
// without waiting ten minutes or depending on wall-clock speed, so they run the
// bundle against this queue and advance a virtual clock explicitly:
//
//   const timers = createVirtualTimers(clock)
//   advance(10 * 60 * 1000)   // moves clock.value and fires every due timer
//
// Timers scheduled inside a due callback are picked up in the same pass, in
// chronological order, exactly like a real event loop with a silent thread.

/**
 * Create a fake `setTimeout`/`clearTimeout` pair bound to `clock.value`.
 *
 * @param {{ value: number }} clock Shared virtual millisecond clock; the test
 *   points `Date.now` (and any injected `now`) at `clock.value`.
 * @returns {{ setTimeout: Function, clearTimeout: Function, advance: Function, runDue: Function, pending: Function, delays: Function }}
 */
export function createVirtualTimers(clock) {
  const timers = new Map()
  let sequence = 0

  function runDue() {
    for (;;) {
      let chosen = null
      let at = Infinity
      for (const [id, timer] of timers) {
        if (timer.at < at) {
          at = timer.at
          chosen = id
        }
      }
      if (chosen === null || at > clock.value) break
      const timer = timers.get(chosen)
      timers.delete(chosen)
      timer.fn()
    }
  }

  return {
    setTimeout(fn, delay) {
      const id = ++sequence
      const ms = Math.max(0, Number(delay) || 0)
      timers.set(id, { fn, at: clock.value + ms, delay: ms })
      return id
    },
    clearTimeout(id) {
      timers.delete(id)
    },
    /** Move the clock forward and drain every timer that becomes due. */
    advance(ms) {
      clock.value += Math.max(0, Number(ms) || 0)
      runDue()
    },
    runDue,
    pending() {
      return timers.size
    },
    /** Delays of the timers still waiting, relative to the current clock. */
    delays() {
      return Array.from(timers.values(), (timer) => timer.at - clock.value).sort((a, b) => a - b)
    },
    /** Drop every pending timer (used between boots in one test file). */
    reset() {
      timers.clear()
    },
  }
}
