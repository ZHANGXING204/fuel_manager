const COLUMN_LABELS = [
  { key: 'name', label: '分析项目' },
  { key: 'spec', label: '质量指标' },
  { key: 'value', label: '检测结果' },
  { key: 'method', label: '试验方法' },
];

function compactText(text) {
  return String(text || '').replace(/\s+/g, '');
}

function centerX(box) {
  return box.left + box.width / 2;
}

function centerY(box) {
  return box.top + box.height / 2;
}

function rightOf(box) {
  return box.left + box.width;
}

function bottomOf(box) {
  return box.top + box.height;
}

function sameRow(anchor, part) {
  return Math.abs(centerY(part) - centerY(anchor)) <= Math.max(anchor.height, part.height, 10) * 0.85;
}

function findLabelBox(boxes, label) {
  const sorted = [...boxes].sort((a, b) => centerY(a) - centerY(b) || a.left - b.left);
  for (let i = 0; i < sorted.length; i += 1) {
    const anchor = sorted[i];
    const row = sorted.filter((part) => sameRow(anchor, part)).sort((a, b) => a.left - b.left);
    const start = row.indexOf(anchor);
    if (start < 0) continue;
    let text = '';
    const left = anchor.left;
    const top = anchor.top;
    let farRight = rightOf(anchor);
    let farBottom = bottomOf(anchor);
    for (let j = start; j < row.length && j < start + 8; j += 1) {
      const part = row[j];
      if (j > start && part.left > farRight + Math.max(anchor.height, 18)) break;
      text += compactText(part.text);
      farRight = Math.max(farRight, rightOf(part));
      farBottom = Math.max(farBottom, bottomOf(part));
      if (text.includes(label) && text.length <= label.length + 2) {
        return { text: label, left, top, width: farRight - left, height: farBottom - top };
      }
      if (text.length > label.length + 2 && !label.startsWith(text)) break;
    }
  }
  return null;
}

function resolveHeaders(boxes) {
  const headers = {};
  COLUMN_LABELS.forEach((column) => {
    const found = findLabelBox(boxes, column.label);
    if (found) headers[column.key] = found;
  });
  if (!headers.spec) headers.spec = findLabelBox(boxes, '指标') || findLabelBox(boxes, '质量');
  if (!headers.value) headers.value = findLabelBox(boxes, '结果');
  if (!headers.method) headers.method = findLabelBox(boxes, '方法') || findLabelBox(boxes, '试验');
  if (headers.spec && !headers.name) {
    headers.name = {
      text: '分析项目',
      left: 0,
      top: headers.spec.top,
      width: Math.max(12, headers.spec.left - 8),
      height: headers.spec.height,
    };
  }
  return headers;
}

function columnIntervals(headers) {
  const name = headers.name;
  const spec = headers.spec;
  const value = headers.value;
  const method = headers.method;
  if (!name || !value) return [];
  if (!spec) {
    const gapStart = rightOf(name);
    const gapEnd = value.left;
    const nameEnd = gapStart + Math.max(0, gapEnd - gapStart) * 0.5;
    const valueEnd = method ? (rightOf(value) + method.left) / 2 : rightOf(value) + Math.max(value.width, 48);
    const valueStart = value.left - Math.max(12, value.width * 0.25);
    return [
      { key: 'name', start: Number.NEGATIVE_INFINITY, end: nameEnd },
      { key: 'value', start: valueStart, end: valueEnd },
    ];
  }
  const present = COLUMN_LABELS.flatMap(({ key }) => (headers[key] ? [key] : []));
  return present.map((key, index) => {
    const box = headers[key];
    const prev = index > 0 ? headers[present[index - 1]] : null;
    const next = index < present.length - 1 ? headers[present[index + 1]] : null;
    return {
      key,
      start: prev ? (rightOf(prev) + box.left) / 2 : Number.NEGATIVE_INFINITY,
      end: next ? (rightOf(box) + next.left) / 2 : Number.POSITIVE_INFINITY,
    };
  });
}

function columnAt(x, intervals) {
  const hit = intervals.find((interval) => x >= interval.start && x < interval.end);
  return hit ? hit.key : null;
}

function clusterRows(boxes) {
  const sorted = [...boxes].sort((a, b) => centerY(a) - centerY(b) || a.left - b.left);
  const rows = [];
  sorted.forEach((box) => {
    const row = rows[rows.length - 1];
    if (!row) {
      rows.push([box]);
      return;
    }
    const anchor = row.reduce((sum, item) => sum + centerY(item), 0) / row.length;
    const height = Math.max(box.height, ...row.map((item) => item.height), 1);
    if (Math.abs(centerY(box) - anchor) > height * 0.55) rows.push([box]);
    else row.push(box);
  });
  return rows;
}

function joinText(parts) {
  return parts
    .slice()
    .sort((a, b) => a.left - b.left)
    .map((part) => compactText(part.text))
    .join('');
}

function isDash(value) {
  return /^[-—–－]+$/.test(value);
}

function extractCertificateFields(boxes) {
  const usable = boxes.filter((box) => compactText(box.text).length > 0 && box.width > 0 && box.height > 0);
  const headers = resolveHeaders(usable);
  const intervals = columnIntervals(headers);
  if (!headers.name || !headers.value || intervals.length === 0) return [];
  const headerBottom = Math.max(
    ...COLUMN_LABELS.map((column) => headers[column.key]).filter(Boolean).map((box) => bottomOf(box)),
  );
  const body = usable.filter((box) => centerY(box) > headerBottom);
  const stopped = [];
  for (const row of clusterRows(body)) {
    const grouped = { name: [], spec: [], value: [], method: [] };
    row.forEach((box) => {
      const key = columnAt(centerX(box), intervals);
      if (key) grouped[key].push(box);
    });
    const name = joinText(grouped.name);
    const value = joinText(grouped.value);
    if (name.includes('以下空白')) break;
    if (!name || !value || isDash(value)) continue;
    if (COLUMN_LABELS.some((column) => column.label === name)) continue;
    stopped.push({ name, value });
  }
  return stopped;
}

function boxesFromOcr(data) {
  const pieces = data.symbols?.length ? data.symbols : (data.words || []);
  return pieces
    .filter((piece) => compactText(piece.text))
    .map((piece) => ({
      text: piece.text,
      left: piece.bbox.x0,
      top: piece.bbox.y0,
      width: Math.max(0, piece.bbox.x1 - piece.bbox.x0),
      height: Math.max(0, piece.bbox.y1 - piece.bbox.y0),
    }));
}
