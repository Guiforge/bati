// The only file that touches pngjs and @jsquash/webp (SPEC.md, Scene to PNG). Run by engine png as a child process:
//   decode <outDir> <in.webp> <hash> ...   writes <outDir>/<hash>.rgba, 8 bytes (u32 BE w, h) then RGBA
//   webp <outDir> <in.rgba> ...             lossless WebP of each rgba (the decode header, then RGBA) to <outDir>/<in name>.webp
//   webp-lossy <quality> <outDir> <in.rgba> ...  the same, lossy at that quality (alpha kept lossless): the painted ground
//   encode <w> <h>                          raw RGBA on stdin, PNG on stdout
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

const [mode, ...args] = process.argv.slice(2);

if (mode === "decode") {
  const { default: decode, init } = await import("@jsquash/webp/decode.js");
  const wasm = fileURLToPath(import.meta.resolve("@jsquash/webp/codec/dec/webp_dec.wasm"));
  await init(await WebAssembly.compile(fs.readFileSync(wasm)));
  const [outDir, ...pairs] = args;
  for (let i = 0; i < pairs.length; i += 2) {
    const buf = fs.readFileSync(pairs[i]);
    const img = await decode(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
    const head = Buffer.alloc(8);
    head.writeUInt32BE(img.width, 0);
    head.writeUInt32BE(img.height, 4);
    const out = path.join(outDir, `${pairs[i + 1]}.rgba`);
    fs.writeFileSync(
      `${out}.tmp`,
      Buffer.concat([head, Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength)]),
    );
    fs.renameSync(`${out}.tmp`, out);
  }
} else if (mode === "webp" || mode === "webp-lossy") {
  // the plain (non-SIMD) encoder, so the bytes do not depend on the machine's wasm features
  const { default: factory } = await import("@jsquash/webp/codec/enc/webp_enc.js");
  const { defaultOptions } = await import("@jsquash/webp/meta.js");
  const wasm = fileURLToPath(import.meta.resolve("@jsquash/webp/codec/enc/webp_enc.wasm"));
  const enc = await factory({ wasmBinary: fs.readFileSync(wasm) });
  const lossy = mode === "webp-lossy";
  const [outDir, ...files] = lossy ? args.slice(1) : args;
  // lossy: the default method, one thread, no SIMD: the same pixels give the same bytes
  const options = lossy
    ? { ...defaultOptions, quality: Number(args[0]), method: 4, thread_level: 0 }
    : { ...defaultOptions, lossless: 1, exact: 1, quality: 100 };
  for (const file of files) {
    const buf = fs.readFileSync(file);
    const w = buf.readUInt32BE(0);
    const h = buf.readUInt32BE(4);
    const rgba = new Uint8ClampedArray(buf.subarray(8));
    const res = enc.encode(rgba, w, h, options);
    if (!res) throw new Error(`webp encode failed: ${file}`);
    const out = path.join(outDir, `${path.basename(file, ".rgba")}.webp`);
    fs.writeFileSync(`${out}.tmp`, res);
    fs.renameSync(`${out}.tmp`, out);
  }
} else {
  const png = new PNG({ width: Number(args[0]), height: Number(args[1]) });
  png.data = fs.readFileSync(0);
  // fixed options: the same pixels give the same bytes
  process.stdout.write(PNG.sync.write(png, { colorType: 6, deflateLevel: 6, filterType: 4 }));
}
