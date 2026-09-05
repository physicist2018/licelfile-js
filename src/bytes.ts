/**
 * Platform-neutral byte helpers.
 *
 * The Licel format only uses ASCII text and little-endian int32 binary data.
 * These helpers intentionally avoid the Node.js `Buffer` API so the library
 * can run in browsers and other non-Node environments on plain `Uint8Array`.
 */

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/**
 * Decode a byte range as ASCII (matches Node's `Buffer.toString('ascii')`:
 * every byte is masked with 0x7f).
 */
export function asciiSlice(bytes: Uint8Array, start: number, end: number): string {
  let out = "";
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(bytes[i] & 0x7f);
  }
  return out;
}

/**
 * Encode a string to ASCII bytes (matches Node's `Buffer.from(s, 'ascii')`).
 */
export function asciiToBytes(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    out[i] = s.charCodeAt(i) & 0x7f;
  }
  return out;
}

/**
 * Read a signed little-endian int32 at the given byte offset.
 */
export function readInt32LE(bytes: Uint8Array, offset: number): number {
  return viewOf(bytes).getInt32(offset, true);
}

/**
 * Write a signed little-endian int32 at the given byte offset.
 */
export function writeInt32LE(bytes: Uint8Array, offset: number, value: number): void {
  viewOf(bytes).setInt32(offset, value, true);
}

/**
 * Concatenate byte chunks into a single Uint8Array.
 */
export function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;

  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}
