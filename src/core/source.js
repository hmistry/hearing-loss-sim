// The line under the sound tiles: what is loaded and how long it is.
export function describeSource(name, seconds) {
  const whole = Math.floor(seconds);
  return `${name}, ${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
