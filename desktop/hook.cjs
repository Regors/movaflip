// One keyboard hook for everything that listens: correction while typing and
// double Ctrl. It runs while at least one of them is on.
function shared(hook) {
  let users = 0
  return {
    on: (name, listener) => hook.on(name, listener),
    start() { if (users++ === 0) hook.start() },
    stop() { if (users > 0 && --users === 0) hook.stop() },
    get running() { return users > 0 }
  }
}

module.exports = {shared}
