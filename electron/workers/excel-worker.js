// electron/workers/excel-worker.js
/**
 * 엑셀 '읽기(Find) + 드라이런/커밋(Update)' 워커
 * - spec/colors.json, spec/offsets.json, spec/labels.json 사용
 * - sanitizeXlsx 로 댓글/VML 제거한 임시파일을 읽어 ExcelJS 파싱 오류 회피
 * - ExcelJS 4.3.0 권장
 */

const { parentPort } = require('worker_threads');
const path = require('path');
const fs = require('fs');
const Excel = require('exceljs');
const { sanitizeXlsx } = require('../utils/sanitizeXlsx');

// --------------------- spec 로드 ---------------------
function loadJSON(p) {
  const full = path.resolve(process.cwd(), p);
  return JSON.parse(fs.readFileSync(full, 'utf-8'));
}
const colorsSpec = loadJSON('spec/colors.json');
const offsetsSpec = loadJSON('spec/offsets.json');
const labelsSpec  = loadJSON('spec/labels.json'); // { canonical: [...], aliases: {라벨:[별칭,...]} }

// 상태→ARGB 역맵
const statusToArgb = (() => {
  const m = {};
  for (const [argb, status] of Object.entries(colorsSpec.argbMap)) {
    if (!m[status]) m[status] = argb;
  }
  return m; // { "최신": "FFE2EFDA", "1년 경과":"FFDDEBF7", "1년 이상 경과":"FFFFFFFF" }
})();

// --------------------- 공통 유틸 ---------------------
function normBizNo(s) {
  return (s ?? '').toString().replace(/[^\d]/g, '');
}
function toPlainText(v) {
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v.text) return String(v.text);
    if (Object.prototype.hasOwnProperty.call(v, 'result') && v.result != null) return String(v.result);
    if (v.richText) return v.richText.map(x => x.text).join('');
    if (v.formula && v.result != null) return String(v.result);
    if (v.sharedFormula) return '';
  }
  return String(v);
}
function readArgbOrTheme(cell) {
  const fill = cell?.fill || cell?.style?.fill;
  const fg = fill?.fgColor || {};
  if (typeof fg.theme !== 'undefined') {
    return { theme: fg.theme, argb: null };
  }
  const argb = (fg.argb || '').toUpperCase();
  return { theme: undefined, argb };
}
function statusFromCell(cell) {
  const { theme, argb } = readArgbOrTheme(cell);

  if (colorsSpec.transparentAsWhite && argb) {
    const set = colorsSpec.transparentCodes.map(s => s.toUpperCase());
    if (set.includes(argb)) {
      return colorsSpec.argbMap['FFFFFFFF'] || '1년 이상 경과';
    }
  }
  if (typeof theme !== 'undefined') {
    const s = colorsSpec.themeMap[String(theme)];
    if (s) return s;
  }
  if (argb) {
    const s = colorsSpec.argbMap[argb];
    if (s) return s;
  }
  return '1년 이상 경과';
}
function canonicalizeMergedCell(ws, cell) {
  try {
    if (cell && cell.isMerged && cell.master) {
      return ws.getCell(cell.master.address);
    }
  } catch (_) {}
  return cell;
}
function applyFill(cell, status) {
  // 상태 → ARGB
  const argb = statusToArgb[status] || statusToArgb['1년 이상 경과'] || 'FFFFFFFF';
  if (status === '1년 이상 경과') {
    // 무색
    cell.fill = undefined;
  } else {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } };
  }
}
/** Excel 읽기(파일→워크북): readFile 실패 시 스트림으로 재시도 */
async function loadWorkbook(excelPath) {
  try {
    const wb = new Excel.Workbook();
    await wb.xlsx.readFile(excelPath);
    return wb;
  } catch (e) {}
  const wb2 = new Excel.Workbook();
  await new Promise((resolve, reject) => {
    try {
      const stream = fs.createReadStream(excelPath);
      stream.on('error', reject);
      wb2.xlsx.read(stream).then(resolve).catch(reject);
    } catch (err) { reject(err); }
  });
  return wb2;
}

// --------------------- 앵커 & 셀 찾기 ---------------------
async function openWorkbookSanitized(originalPath) {
  if (!originalPath || !fs.existsSync(originalPath)) {
    throw new Error('엑셀 파일을 찾을 수 없습니다.');
  }
  const ext = path.extname(originalPath).toLowerCase();
  if (ext !== '.xlsx' && ext !== '.xlsm') {
    throw new Error('지원하지 않는 엑셀 형식입니다(.xlsx/.xlsm만 지원).');
  }
  const { sanitizedPath } = sanitizeXlsx(originalPath);
  const wb = await loadWorkbook(sanitizedPath);
  return { wb, sanitizedPath };
}

function findAnchor(wb, bizNoRaw) {
  const target = normBizNo(bizNoRaw);
  if (!target) throw new Error('유효한 사업자번호가 아닙니다.');

  let anchor = null;
  outer:
  for (const ws of wb.worksheets) {
    const top = ws?.dimensions?.top ?? 1;
    const bottom = ws?.dimensions?.bottom ?? Math.max(1, ws.rowCount || 1);
    const left = ws?.dimensions?.left ?? 1;
    const right = ws?.dimensions?.right ?? Math.max(1, ws.columnCount || 1);
    for (let r = top; r <= bottom; r++) {
      const row = ws.getRow(r);
      for (let c = left; c <= right; c++) {
        const cell = canonicalizeMergedCell(ws, row.getCell(c));
        const v = normBizNo(toPlainText(cell?.value));
        if (v && v === target) {
          anchor = { ws, sheetName: ws.name, row: r, col: c, address: cell.address };
          break outer;
        }
      }
    }
  }
  if (!anchor) throw new Error('사업자번호를 찾지 못했습니다.');
  return anchor;
}

function getCellByLabel(anchor, label) {
  // offsets.json: orientation === 'vertical' 가정 → 같은 col, dr만 적용
  const dr = offsetsSpec.fields[label];
  if (typeof dr !== 'number') return null;
  const rr = anchor.row + dr;
  const cc = anchor.col;
  if (rr < 1) return null;
  const rowObj = anchor.ws.getRow(rr);
  const cellObj = rowObj?.getCell?.(cc);
  const cell = canonicalizeMergedCell(anchor.ws, cellObj);
  return cell;
}

function mapToCanonicalLabel(inputLabel) {
  if (!inputLabel) return null;
  // 정확히 일치하면 통과
  if (offsetsSpec.fields[inputLabel] !== undefined) return inputLabel;

  // aliases 의 별칭으로 매핑
  for (const [canon, arr] of Object.entries(labelsSpec.aliases || {})) {
    if (canon === inputLabel) return canon;
    if (Array.isArray(arr) && arr.includes(inputLabel)) return canon;
  }
  return null;
}

// --------------------- 기능: find ---------------------
async function findCompanyData({ excelPath, bizNo }) {
  const { wb } = await openWorkbookSanitized(excelPath);
  const anchor = findAnchor(wb, bizNo);

  const fieldsOut = {};
  for (const label of Object.keys(offsetsSpec.fields)) {
    const cell = getCellByLabel(anchor, label);
    const value = toPlainText(cell?.value);
    const status = statusFromCell(cell);
    const address = cell?.address || '';
    fieldsOut[label] = { value, color: status, address };
  }
  return {
    found: true,
    sheetName: anchor.sheetName,
    anchor: { row: anchor.row, col: anchor.col, address: anchor.address },
    fields: fieldsOut,
  };
}

// --------------------- 기능: dryRunUpdate ---------------------
async function dryRunUpdate({ excelPath, bizNo, update = {}, dbType }) {
  const { wb } = await openWorkbookSanitized(excelPath);
  const anchor = findAnchor(wb, bizNo);

  const diff = [];
  for (const [rawLabel, afterValueRaw] of Object.entries(update)) {
    const label = mapToCanonicalLabel(rawLabel);
    if (!label) continue; // 미정의 라벨은 스킵

    const cell = getCellByLabel(anchor, label);
    if (!cell) continue;

    const beforeValue = toPlainText(cell.value);
    const beforeColor = statusFromCell(cell);

    // 입력 미기재 → 스킵
    const afterValue = (afterValueRaw ?? '').toString();
    if (afterValue === '' || afterValue === beforeValue) continue;

    // 규칙: 갱신 셀은 "최신(초록)"으로 표시
    const afterColor = '최신';

    diff.push({
      label,
      address: cell.address,
      beforeValue,
      beforeColor,
      afterValue,
      afterColor,
    });
  }

  return {
    sheetName: anchor.sheetName,
    anchor: { row: anchor.row, col: anchor.col, address: anchor.address },
    diff, // 바뀌는 항목만
  };
}

// --------------------- 기능: commitUpdate ---------------------
async function commitUpdate({ excelPath, diff = [] }) {
  if (!excelPath || !fs.existsSync(excelPath)) {
    throw new Error('엑셀 파일을 찾을 수 없습니다.');
  }
  // sanitize 해서 로딩 → 원본 경로로 저장 (주석은 저장 시점에 제거된 상태가 유지될 수 있음)
  const { wb } = await openWorkbookSanitized(excelPath);

  // 시트 이름은 diff.address가 절대 주소라 직접 ws 탐색 필요.
  // 여기서는 앵커 기준이 아니라 address로 접근하므로 모든 시트 순회 없이 getCell(address)가 필요 → exceljs는 ws 기준이므로,
  // 간단히: 모든 워크시트에서 address가 존재하면 적용(보통 동일 주소는 하나만 의미있게 매칭)
  const byAddress = {};
  for (const ws of wb.worksheets) {
    byAddress[ws.name] = ws;
  }

  // address 파싱 헬퍼
  const addrToRowCol = (addr) => {
    // ex) "C10" → { col: 'C', row: 10 }
    const m = /^([A-Z]+)(\d+)$/.exec(addr || '');
    if (!m) return null;
    const colLetters = m[1];
    const rowNum = parseInt(m[2], 10);
    // ExcelJS는 주소 문자열로 바로 getCell 가능
    return { colLetters, rowNum };
  };

  // 실제 적용
  for (const item of diff) {
    const { address, afterValue, afterColor } = item;
    if (!address) continue;

    for (const ws of wb.worksheets) {
      const cell = ws.getCell(address);
      if (!cell) continue;

      // 값 쓰기
      cell.value = afterValue;

      // 색 채우기
      applyFill(cell, afterColor);
    }
  }

  await wb.xlsx.writeFile(excelPath);
  return { ok: true, savedPath: excelPath };
}

// --------------------- 워커 메시지 루프 ---------------------
parentPort.on('message', async (msg) => {
  try {
    if (!msg || typeof msg !== 'object') {
      parentPort.postMessage({ type: 'error', error: 'Invalid worker message' });
      return;
    }
    if (msg.type === 'find') {
      const payload = await findCompanyData(msg.payload || {});
      parentPort.postMessage({ type: 'done', payload });
      return;
    }
    if (msg.type === 'dryRunUpdate') {
      const payload = await dryRunUpdate(msg.payload || {});
      parentPort.postMessage({ type: 'done', payload });
      return;
    }
    if (msg.type === 'commitUpdate') {
      const payload = await commitUpdate(msg.payload || {});
      parentPort.postMessage({ type: 'done', payload });
      return;
    }
    parentPort.postMessage({ type: 'error', error: 'Unknown message type' });
  } catch (e) {
    parentPort.postMessage({ type: 'error', error: (e && e.message) || String(e) });
  }
});
