import { readFile, writeFile, mkdir, readdir, cp, rm, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { deflateSync, deflateRawSync, gzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';

const codeRoot = fileURLToPath(new URL('../', import.meta.url));
const projectRoot = path.dirname(codeRoot), frontend = path.join(codeRoot, 'frontend');
const distRoot = path.join(codeRoot, 'dist'), extensionRoot = path.join(distRoot, 'extension');
const flags = new Set(process.argv.slice(2));
const exists = async filename => access(filename).then(() => true, () => false);

const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function crc32(buffer) {
  let value = 0xffffffff;
  for (const byte of buffer) value = crcTable[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const tag = Buffer.from(type), length = Buffer.alloc(4), checksum = Buffer.alloc(4);
  length.writeUInt32BE(data.length); checksum.writeUInt32BE(crc32(Buffer.concat([tag, data])));
  return Buffer.concat([length, tag, data, checksum]);
}
function renderIcon(size) {
  const scale = 4, pixels = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let count = 0, red = 0, green = 0, blue = 0;
      for (let sampleY = 0; sampleY < scale; sampleY++) for (let sampleX = 0; sampleX < scale; sampleX++) {
        const px = (x + (sampleX + 0.5) / scale) / size * 128, py = (y + (sampleY + 0.5) / scale) / size * 128;
        const dx = Math.max(Math.abs(px - 64) - 30, 0), dy = Math.max(Math.abs(py - 64) - 30, 0);
        if (dx * dx + dy * dy > 28 * 28) continue;
        count++;
        const sx = (px - 64) / 0.78 + 64, sy = (py - 64) / 0.78 + 65;
        const segmentY = Math.min(101, Math.max(64, sy));
        const doorway = Math.hypot(sx - 28, sy - segmentY) <= 6 ||
          Math.hypot(sx - 100, sy - segmentY) <= 6 ||
          (sy <= 64 && Math.abs(Math.hypot(sx - 64, sy - 64) - 36) <= 6) ||
          Math.hypot(sx - 64, sy - 70) <= 9;
        red += doorway ? 245 : 32; green += doorway ? 245 : 33; blue += doorway ? 245 : 36;
      }
      const offset = y * (size * 4 + 1) + 1 + x * 4;
      if (count) { pixels[offset] = Math.round(red / count); pixels[offset + 1] = Math.round(green / count); pixels[offset + 2] = Math.round(blue / count); pixels[offset + 3] = Math.round(count / (scale * scale) * 255); }
    }
  }
  const header = Buffer.alloc(13); header.writeUInt32BE(size); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', header), pngChunk('IDAT', deflateSync(pixels, { level: 9 })), pngChunk('IEND', Buffer.alloc(0))]);
}
async function walk(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(filename)); else if (entry.isFile()) files.push(filename);
  }
  return files.sort();
}
async function checkSource() {
  const manifest = JSON.parse(await readFile(path.join(frontend, 'manifest.json'), 'utf8'));
  if (manifest.manifest_version !== 3 || manifest.chrome_url_overrides?.newtab !== 'index.html' || manifest.options_page !== 'options.html' || manifest.background?.service_worker !== 'background.js' ||
      JSON.stringify(manifest.permissions) !== JSON.stringify(['storage', 'favicon']) || manifest.host_permissions?.length ||
      JSON.stringify(manifest.optional_host_permissions) !== JSON.stringify(['https://*/*', 'http://*/*']) ||
      manifest.content_security_policy?.extension_pages !== "script-src 'self'; object-src 'self'") throw new Error('MV3 manifest 校验失败');
  const scripts = (await walk(path.join(frontend, 'js'))).filter(filename => filename.endsWith('.js'));
  scripts.push(path.join(frontend, 'background.js'));
  if (await exists(path.join(frontend, 'examples'))) scripts.push(...(await walk(path.join(frontend, 'examples'))).filter(filename => filename.endsWith('.js')));
  for (const filename of scripts) {
    const checked = spawnSync(process.execPath, ['--check', filename], { encoding: 'utf8', windowsHide: true });
    if (checked.status !== 0) throw new Error(checked.stderr || checked.error?.message || filename + ' 语法检查失败');
    const source = await readFile(filename, 'utf8');
    if (/\beval\s*\(|\bnew\s+Function\s*\(|^\s*(?:import\s|export\s)/m.test(source)) throw new Error('经典脚本/CSP 检查失败：' + filename);
  }
  for (const name of ['index.html', 'options.html']) {
    const filename = path.join(frontend, name);
    if (!(await exists(filename))) { console.warn('暂缺 ' + name + '，本次跳过（需在加载扩展前补齐）。'); continue; }
    const html = await readFile(filename, 'utf8');
    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      const src = match[1].match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
      if (!src || /^(?:[a-z]+:|\/\/)/i.test(src) || match[2].trim()) throw new Error('HTML 包含不符合 MV3 CSP 的脚本：' + name);
      if (!(await exists(path.join(frontend, src)))) throw new Error(name + ' 引用缺失脚本：' + src);
    }
    if (/\son[a-z]+\s*=/i.test(html)) throw new Error('HTML 包含内联事件处理器：' + name);
  }
  console.log('源码检查通过：' + scripts.length + ' 个经典脚本，MV3 清单与 HTML CSP。');
}
async function reportSize() {
  let jsTotal = 0, cssTotal = 0;
  console.log('\n首屏资源 gzip 报告（每个文件独立压缩，level 9）：');
  for (const type of ['js', 'styles']) {
    for (const filename of await walk(path.join(frontend, type))) {
      if (!filename.endsWith(type === 'js' ? '.js' : '.css')) continue;
      const raw = await readFile(filename), gzipped = gzipSync(raw, { level: 9 }).length;
      if (type === 'js') jsTotal += gzipped; else cssTotal += gzipped;
      console.log('  ' + path.relative(frontend, filename).replaceAll('\\', '/') + ': ' + raw.length + ' B → ' + gzipped + ' B gzip');
    }
  }
  console.log('JS 合计：' + (jsTotal / 1024).toFixed(2) + ' KiB / 100 KiB；CSS 合计：' + (cssTotal / 1024).toFixed(2) + ' KiB。');
  if (jsTotal > 100 * 1024) throw new Error('首屏 JS gzip 超过 PRD 的 100 KiB 预算');
}
async function writeZip() {
  const local = [], central = []; let offset = 0, count = 0;
  for (const filename of await walk(extensionRoot)) {
    const name = Buffer.from(path.relative(extensionRoot, filename).replaceAll('\\', '/'));
    const data = await readFile(filename), compressed = deflateRawSync(data, { level: 9 }), checksum = crc32(data);
    /* 固定时间戳使相同源码的发布包可复现；UTF-8 文件名标志。 */
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x800, 6); header.writeUInt16LE(8, 8); header.writeUInt16LE(33, 12);
    header.writeUInt32LE(checksum, 14); header.writeUInt32LE(compressed.length, 18); header.writeUInt32LE(data.length, 22); header.writeUInt16LE(name.length, 26);
    local.push(header, name, compressed);
    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50); record.writeUInt16LE(20, 4); record.writeUInt16LE(20, 6); record.writeUInt16LE(0x800, 8); record.writeUInt16LE(8, 10); record.writeUInt16LE(33, 14);
    record.writeUInt32LE(checksum, 16); record.writeUInt32LE(compressed.length, 20); record.writeUInt32LE(data.length, 24); record.writeUInt16LE(name.length, 28); record.writeUInt32LE(offset, 42);
    central.push(record, name); offset += header.length + name.length + compressed.length; count++;
  }
  const centralBuffer = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(centralBuffer.length, 12); end.writeUInt32LE(offset, 16);
  const archive = path.join(distRoot, 'mytabs-mv3.zip');
  await writeFile(archive, Buffer.concat([...local, centralBuffer, end])); console.log('ZIP：' + archive + '（' + count + ' 个文件）');
}

await checkSource();
if (!flags.has('--check-only')) {
  await reportSize();
  if (!flags.has('--perf')) {
    for (const directory of [path.join(projectRoot, 'logo'), path.join(frontend, 'icons')]) {
      await mkdir(directory, { recursive: true });
      for (const size of [16, 32, 48, 128]) await writeFile(path.join(directory, 'icon-' + size + '.png'), renderIcon(size));
    }
    // 删除目标仅限脚本自建的 code/dist/extension，绝不接收外部路径。
    if (path.dirname(extensionRoot) !== distRoot || path.basename(extensionRoot) !== 'extension') throw new Error('构建输出路径无效');
    await rm(extensionRoot, { recursive: true, force: true }); await mkdir(extensionRoot, { recursive: true });
    for (const name of ['manifest.json', 'index.html', 'options.html', 'background.js', 'styles', 'js', 'icons']) {
      const source = path.join(frontend, name);
      if (await exists(source)) await cp(source, path.join(extensionRoot, name), { recursive: true, filter: filename => !filename.endsWith('README.md') });
    }
    console.log('\n解压扩展目录：' + extensionRoot);
    await writeZip();
  }
}
