export function shopPlaceLabel(terminal: string, place: string): string {
  if (!place || place === terminal) return terminal;
  if (place.startsWith(terminal)) return place;
  if (terminal.startsWith(place)) return terminal;
  return `${terminal} · ${place}`;
}
