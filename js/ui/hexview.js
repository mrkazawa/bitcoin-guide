// Colour-coded hex viewer: hex on top, field table below, hover links both.
import { h } from './dom.js?v=55669ac1';
import { bytesToHex } from '../lib/bytes.js?v=55669ac1';

// fields: [{ key, label, start, end, value, group, info }]
export function hexView(bytes, fields, { showTable = true, formatValue, compact = false } = {}) {
  const hexEl = h('div.hex');
  const table = h('div.fields');
  const spans = new Map(), rows = new Map();
  let pinned = null;

  const highlight = (key, on) => {
    spans.get(key)?.classList.toggle('hl', on);
    rows.get(key)?.classList.toggle('hl', on);
  };
  const pin = (key) => {
    if (pinned && pinned !== key) highlight(pinned, false);
    pinned = pinned === key ? null : key;
    if (pinned) highlight(pinned, true);
  };

  for (const f of fields) {
    const raw = bytesToHex(bytes.subarray(f.start, f.end));
    const span = h(`span.f.f-${f.group}`, { title: f.label }, raw || '');
    if (!raw) span.hidden = true;
    span.addEventListener('mouseenter', () => { highlight(f.key, true); if (showTable) rows.get(f.key)?.scrollIntoView({ block: 'nearest' }); });
    span.addEventListener('mouseleave', () => pinned !== f.key && highlight(f.key, false));
    span.addEventListener('click', () => pin(f.key));
    spans.set(f.key, span);
    hexEl.append(span);

    if (showTable) {
      let shown = formatValue ? formatValue(f) : defaultValue(f, raw);
      const row = h(`div.fr.f-${f.group}`,
        h('div.fl', f.label, h('span', { style: { color: 'var(--muted)', fontWeight: 400, fontSize: '14px', marginLeft: '6px' } }, `${f.end - f.start}B`)),
        h('div.fv', shown),
        f.info && h('div.fi', f.info),
      );
      row.addEventListener('mouseenter', () => highlight(f.key, true));
      row.addEventListener('mouseleave', () => pinned !== f.key && highlight(f.key, false));
      row.addEventListener('click', () => pin(f.key));
      rows.set(f.key, row);
      table.append(row);
    }
  }
  const root = h('div.hexview', hexEl, showTable && !compact && table);
  root.highlight = highlight;
  root.spans = spans;
  return root;
}

function defaultValue(f, raw) {
  if (typeof f.value === 'number') {
    if (f.key.endsWith('value')) return `${f.value.toLocaleString('en-US')} sats = ${(f.value / 1e8).toLocaleString('en-US', { maximumFractionDigits: 8 })} BTC`;
    if (f.key === 'time') return `${f.value} → ${new Date(f.value * 1000).toUTCString()}`;
    if (f.key === 'bits' || f.key.endsWith('seq')) return `0x${f.value.toString(16).padStart(8, '0')} (${f.value})`;
    return `${f.value}  (raw ${raw})`;
  }
  if (typeof f.value === 'string' && f.value.length > 140) return f.value.slice(0, 64) + '…' + f.value.slice(-16);
  return f.value === '' ? '(empty)' : String(f.value);
}

export const LEGEND = [
  ['version', 'Version'], ['segwit', 'Marker/flag'], ['count', 'Counts'], ['input', 'Input'],
  ['output', 'Output'], ['script', 'Script'], ['witness', 'Witness'], ['locktime', 'Locktime'],
];
export function legend(groups) {
  return h('div.row.tight', { style: { marginBottom: '12px' } },
    LEGEND.filter(([g]) => !groups || groups.includes(g)).map(([g, l]) => h(`span.chip.f-${g}`, { style: { color: 'var(--fc)', borderColor: 'color-mix(in srgb, var(--fc) 35%, transparent)' } }, l)));
}
