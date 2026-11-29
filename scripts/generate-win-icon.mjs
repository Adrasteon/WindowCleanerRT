import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const buildDir = path.resolve(process.cwd(), "electron", "resources");
fs.mkdirSync(buildDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type 0
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function pointInShield(nx, ny) {
  // Normalized coordinates [-1, 1]
  const ax = Math.abs(nx);
  if (ny < -0.78 || ny > 0.84) return false;
  if (ny < -0.15) {
    // Upper shield body
    const maxW = 0.72;
    if (ny < -0.55) {
      const t = (-0.55 - ny) / 0.23;
      return ax <= maxW * (1 - 0.12 * t);
    }
    return ax <= maxW;
  }
  // Tapered bottom point
  const t = (ny + 0.15) / 0.99;
  const maxW = 0.72 * (1 - t * t * 0.95);
  return ax <= maxW;
}

function renderIconRgba(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const radius = size * 0.48;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = (x - cx) / radius;
      const ny = (y - cy) / radius;

      // Rounded square dark slate badge background
      const cornerR = 0.24;
      const bx = Math.max(Math.abs(nx) - (0.94 - cornerR), 0);
      const by = Math.max(Math.abs(ny) - (0.94 - cornerR), 0);
      const bgDist = Math.hypot(bx, by) - cornerR;

      if (bgDist > 0.04) {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
        continue;
      }

      const bgAlpha = bgDist <= 0 ? 255 : Math.max(0, Math.round(255 * (1 - bgDist / 0.04)));

      // Base slate background (#0B1120 -> #111827 subtle vertical gradient)
      const grad = Math.min(1, Math.max(0, (ny + 1) * 0.5));
      let r = Math.round(11 + grad * 9);
      let g = Math.round(17 + grad * 11);
      let b = Math.round(32 + grad * 14);

      // Subtle border ring
      if (bgDist > -0.05) {
        r = 56;
        g = 189;
        b = 248;
      }

      // Inner shield silhouette
      const inOuterShield = pointInShield(nx / 0.88, ny / 0.88);
      const inInnerShield = pointInShield(nx / 0.66, ny / 0.66);

      if (inOuterShield && !inInnerShield) {
        // Sky blue shield perimeter (#0284C7 -> #38BDF8)
        r = Math.round(14 + (1 - grad) * 42);
        g = Math.round(132 + (1 - grad) * 57);
        b = Math.round(212 + (1 - grad) * 36);
      } else if (inInnerShield) {
        // Inner core with pulse/check bar
        const inPulse =
          Math.abs(ny + 0.02) < 0.09 && Math.abs(nx) < 0.36;
        const inVertical =
          Math.abs(nx) < 0.09 && ny > -0.34 && ny < 0.30;
        if (inPulse || inVertical) {
          r = 56;
          g = 189;
          b = 248;
        } else {
          r = 15;
          g = 23;
          b = 42;
        }
      }

      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = bgAlpha;
    }
  }
  return buf;
}

function buildIco(pngBuffers, sizes) {
  const count = pngBuffers.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Icon type
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (let i = 0; i < count; i++) {
    const size = sizes[i];
    const png = pngBuffers[i];
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffers]);
}

const sizes = [16, 32, 48, 64, 256];
const pngs = sizes.map((size) => encodePng(size, size, renderIconRgba(size)));

fs.writeFileSync(path.join(buildDir, "icon.png"), pngs[pngs.length - 1]);
fs.writeFileSync(path.join(buildDir, "tray.png"), pngs[1]); // 32x32 tray PNG
fs.writeFileSync(path.join(buildDir, "icon.ico"), buildIco(pngs, sizes));

console.log(
  "Generated electron/resources/icon.png, tray.png, and icon.ico"
);
