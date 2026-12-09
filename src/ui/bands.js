// A band's short name: 250 or 1k, from the band_k copy. Shared by the chart axis, the band labels and the aria text.
export const bandName = (copy, hz) => (hz < 1000 ? `${hz}` : copy.audiogram.band_k.replace('{n}', hz / 1000));
