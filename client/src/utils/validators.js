/** Each validator returns an i18n key (string) when invalid, or '' when valid. */
export const v = {
  required: (x) => (String(x ?? '').trim() ? '' : 'vRequired'),
  email: (x) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(x || '')) ? '' : 'vEmail'),
  phone: (x) => (/^\d{7,15}$/.test(String(x || '')) ? '' : 'vPhone'),
  password: (x) => (String(x || '').length >= 8 ? '' : 'vPassword'),
  nationalId: (x) => (!x || /^\d{14}$/.test(String(x)) ? '' : 'vNationalId'),
  price: (x) => (Number(x) > 0 && Number(x) <= 10000000000 ? '' : 'vPrice'),
  minLen: (n) => (x) => (String(x || '').trim().length >= n ? '' : 'vTitle'),
  int: (max) => (x) => (x === '' || x === null || x === undefined || (Number.isInteger(Number(x)) && Number(x) >= 0 && Number(x) <= max) ? '' : 'vInt'),
};

/** rules: { field: [validator, ...] } -> { field: i18nKey } (only invalid fields) */
export function validate(values, rules) {
  const out = {};
  for (const [field, fns] of Object.entries(rules)) {
    for (const fn of fns) {
      const msg = fn(values[field]);
      if (msg) { out[field] = msg; break; }
    }
  }
  return out;
}

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE = 5 * 1024 * 1024;
export const VIDEO_TYPES = ['video/mp4'];
export const MAX_VIDEO = 100 * 1024 * 1024;
