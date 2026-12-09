export const BANDS = [125, 250, 500, 750, 1000, 1500, 2000, 3000, 4000, 6000, 8000];
// TDH-39, dB SPL at 0 dB HL, in BANDS order.
export const RETSPL = [45, 25.5, 11.5, 7.5, 7, 6.5, 9, 10, 9.5, 15.5, 13];
// A signal of 0 dBFS RMS is 100 dB SPL.
export const FS_SPL = 100;

// Thresholds in dB HL, in BANDS order.
export const PRESETS = {
  normal: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  mild: [25, 25, 25, 30, 30, 35, 35, 40, 40, 45, 45],
  moderate: [40, 40, 40, 45, 45, 50, 50, 55, 60, 60, 65],
  severe: [60, 65, 70, 70, 75, 75, 80, 80, 85, 90, 90],
  age: [10, 10, 10, 10, 15, 20, 30, 45, 55, 65, 70],
  noise: [5, 5, 5, 10, 10, 10, 15, 40, 60, 40, 20],
};
