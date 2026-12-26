import { defaultTuning, TUNING_KEYS, TUNING_SPEC, type Tuning } from '../sim/tuning.ts';

const KEY = 'surf.tuning.v1';

export const loadTuning = (): Tuning => {
  const tuning = defaultTuning();
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return tuning;
    for (const k of TUNING_KEYS) {
      const value = (saved as Record<string, unknown>)[k];
      const [, low, high] = TUNING_SPEC[k];
      if (typeof value === 'number' && value >= low && value <= high) tuning[k] = value;
    }
  } catch {
    // Storage may be blocked. The defaults still work.
  }
  return tuning;
};

const save = (tuning: Tuning): void => {
  const base = defaultTuning();
  const changed = Object.fromEntries(TUNING_KEYS.filter((k) => tuning[k] !== base[k]).map((k) => [k, tuning[k]]));
  try {
    localStorage.setItem(KEY, JSON.stringify(changed));
  } catch {
    // Same as above.
  }
};

/** Builds one slider per tuning value. Changes apply to the ride in progress. */
export const buildPanel = (root: HTMLElement, tuning: Tuning): void => {
  const refresh: (() => void)[] = [];
  let group = '';
  for (const key of TUNING_KEYS) {
    const [, low, high, step, section, label] = TUNING_SPEC[key];
    if (section !== group) {
      group = section;
      const title = document.createElement('h2');
      title.textContent = section;
      root.append(title);
    }
    const row = document.createElement('label');
    const name = document.createElement('span');
    const value = document.createElement('output');
    const slider = document.createElement('input');
    name.textContent = label;
    Object.assign(slider, { type: 'range', id: `tune-${key}`, min: String(low), max: String(high), step: String(step) });
    const show = (): void => {
      slider.value = String(tuning[key]);
      value.textContent = String(tuning[key]);
      row.classList.toggle('changed', tuning[key] !== TUNING_SPEC[key][0]);
    };
    slider.addEventListener('input', () => {
      tuning[key] = Number(slider.value);
      save(tuning);
      show();
    });
    refresh.push(show);
    show();
    row.append(name, value, slider);
    root.append(row);
  }
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = 'Reset all';
  reset.addEventListener('click', () => {
    Object.assign(tuning, defaultTuning());
    save(tuning);
    for (const show of refresh) show();
  });
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.textContent = 'Copy values';
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(tuning, null, 2));
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Copy blocked';
    }
    setTimeout(() => {
      copy.textContent = 'Copy values';
    }, 1500);
  });
  root.append(reset, copy);
};
