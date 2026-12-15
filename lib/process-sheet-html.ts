import type { ProcessSheetDocument, SheetBlock, SheetTable } from './process-sheet';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderTable(table: SheetTable): string {
  const caption = table.title ? `<p class="table-title">${escapeHtml(table.title)}</p>` : '';
  return `${caption}<table class="grid">
        <thead><tr>${table.columns.map((column) => `<th>${escapeHtml(column)}</th>`).join('')}</tr></thead>
        <tbody>${table.rows
          .map(
            (row) =>
              `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`,
          )
          .join('')}</tbody>
      </table>`;
}

function renderBlock(block: SheetBlock): string {
  const fields = block.fields
    ? `<table class="fields">${block.fields
        .map(
          (field) =>
            `<tr><th>${escapeHtml(field.label)}</th><td>${escapeHtml(field.value)}</td></tr>`,
        )
        .join('')}</table>`
    : '';
  const note = block.note ? `<p class="note">${escapeHtml(block.note)}</p>` : '';
  const tables = (block.tables ?? []).map(renderTable).join('');
  const footer = block.footer?.length
    ? `<table class="fields">${block.footer
        .map(
          (field) =>
            `<tr><th>${escapeHtml(field.label)}</th><td>${escapeHtml(field.value)}</td></tr>`,
        )
        .join('')}</table>`
    : '';
  return `<section>
    <h2>${escapeHtml(block.title)}</h2>
    ${note}
    ${fields}
    ${tables}
    ${footer}
  </section>`;
}

/** 供系统打印成 PDF 的版式。用户拿到的文件是 PDF，不是 HTML。 */
export function renderProcessSheetHtml(sheet: ProcessSheetDocument): string {
  const sample = sheet.sampleNote
    ? `<p class="sample">${escapeHtml(sheet.sampleNote)}</p>`
    : '';
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(sheet.title)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 12mm 16mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      color: #1c2430;
      font-family: "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif;
      font-size: 11px;
      line-height: 1.45;
    }
    h1 { margin: 0; font-size: 20px; letter-spacing: 0.5px; }
    h2 {
      margin: 0 0 8px;
      padding-bottom: 4px;
      border-bottom: 1.5px solid #1c2430;
      font-size: 13px;
    }
    header { margin-bottom: 16px; }
    .meta { margin-top: 6px; color: #526170; }
    .sample {
      margin: 8px 0 0;
      color: #8a5a00;
    }
    section { margin-top: 16px; }
    tr { break-inside: avoid; }
    thead { display: table-header-group; }
    .note { margin: 0 0 6px; color: #526170; }
    .table-title {
      margin: 10px 0 0;
      color: #3d4c5c;
      font-size: 11px;
      font-weight: 600;
    }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th, td {
      border: 1px solid #c5ced6;
      padding: 5px 7px;
      text-align: left;
      vertical-align: top;
      white-space: pre-line;
    }
    th { background: #eef3f7; font-weight: 600; }
    table.fields th { width: 34%; background: #f6f8fa; color: #3d4c5c; font-weight: 500; }
    td.missing, th.missing { color: #8b97a3; }
    footer {
      margin-top: 18px;
      color: #6b7785;
      font-size: 10px;
    }
  </style>
</head>
<body>
  <header>
    <h1>${escapeHtml(sheet.title)}</h1>
    ${sample}
    <p class="meta">状态 ${escapeHtml(sheet.status)} · 开始于 ${escapeHtml(sheet.startedAt)} · 导出时间 ${escapeHtml(sheet.exportedAt)}</p>
  </header>
  ${sheet.blocks.map(renderBlock).join('')}
  <footer>本表只收录已填写的换油过程记录。燃油信息暂不列入。</footer>
</body>
</html>`;
}
