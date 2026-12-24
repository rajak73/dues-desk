// Writes a small Excel file for the tests. A cell is text, a number, or { v: number, f: number format }.
import { deflateRawSync } from 'node:zlib';
const safe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export function zip(files) {
  const parts = [], list = []; let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const n = Buffer.from(name), raw = Buffer.from(body), data = deflateRawSync(raw); const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42); parts.push(h, n, data); list.push(c, n); at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(list), e = Buffer.alloc(22), n = Object.keys(files).length; e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(n, 8); e.writeUInt16LE(n, 10); e.writeUInt32LE(dir.length, 12); e.writeUInt32LE(at, 16); return new Uint8Array(Buffer.concat([...parts, dir, e]));
}
export function book(rows) {
  const formats = [...new Set(rows.flat().filter((c) => c?.f).map((c) => c.f))]; const col = (i) => String.fromCharCode(65 + i);
  const xml = rows.map((r, i) => `<row r="${i + 1}">${r.map((c, j) => { const at = `r="${col(j)}${i + 1}"`; if (c === '' || c === null) return ''; if (c?.f) return `<c ${at} s="${formats.indexOf(c.f) + 1}"><v>${c.v}</v></c>`; return typeof c === 'number' ? `<c ${at}><v>${c}</v></c>` : `<c ${at} t="inlineStr"><is><t>${safe(c)}</t></is></c>`; }).join('')}</row>`).join('');
  return zip({ 'xl/styles.xml': `<styleSheet><numFmts>${formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${safe(f)}"/>`).join('')}</numFmts><cellStyleXfs><xf numFmtId="0"/></cellStyleXfs><cellXfs><xf numFmtId="0"/>${formats.map((_, i) => `<xf numFmtId="${164 + i}"/>`).join('')}</cellXfs></styleSheet>`, 'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${xml}</sheetData></worksheet>` });
}
