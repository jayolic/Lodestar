function mainWindowHotkeyAction(state) {
  if (state?.exists && state.visible && !state.minimized) return "minimize";
  return "show";
}

module.exports = { mainWindowHotkeyAction };
