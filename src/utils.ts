/**
 * Utility functions for Licel format parsing.
 */
import { readInt32LE, writeInt32LE } from './bytes';

/**
 * Convert a string to a boolean.
 * Accepts: "1", "0", "t", "f", "true", "false" (case-insensitive).
 */
export function str2Bool(str: string): boolean {
  const s = str.toLowerCase().trim();
  if (s === '1' || s === 't' || s === 'true') return true;
  if (s === '0' || s === 'f' || s === 'false') return false;
  throw new Error(`invalid boolean string: ${str}`);
}

/**
 * Convert a string to an integer.
 */
export function str2Int(str: string): number {
  const v = parseInt(str, 10);
  if (isNaN(v)) throw new Error(`invalid integer string: ${str}`);
  return v;
}

/**
 * Convert a string to a float.
 */
export function str2Float(str: string): number {
  const v = parseFloat(str);
  if (isNaN(v)) throw new Error(`invalid float string: ${str}`);
  return v;
}

/**
 * Parse a datetime string in format "DD/MM/YYYY HH:mm:ss".
 */
export function parseTime(s: string): Date {
  const parts = s.split(' ');
  if (parts.length !== 2) throw new Error(`invalid datetime format: ${s}`);

  const dateParts = parts[0].split('/');
  const timeParts = parts[1].split(':');

  if (dateParts.length !== 3 || timeParts.length !== 3) {
    throw new Error(`invalid datetime format: ${s}`);
  }

  const day = parseInt(dateParts[0], 10);
  const month = parseInt(dateParts[1], 10) - 1; // 0-based
  const year = parseInt(dateParts[2], 10);
  const hour = parseInt(timeParts[0], 10);
  const minute = parseInt(timeParts[1], 10);
  const second = parseInt(timeParts[2], 10);

  if (
    isNaN(day) || isNaN(month) || isNaN(year) ||
    isNaN(hour) || isNaN(minute) || isNaN(second)
  ) {
    throw new Error(`invalid datetime format: ${s}`);
  }

  return new Date(year, month, day, hour, minute, second);
}

/**
 * Convert a Uint8Array of little-endian int32 values to a Float64Array of float64 values.
 */
export function bytesToFloat64Array(b: Uint8Array): Float64Array {
  const n = b.length / 4;
  const arr = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    arr[i] = readInt32LE(b, i * 4);
  }
  return arr;
}

/**
 * Convert a Float64Array of float64 values to a Uint8Array of little-endian int32 values.
 */
export function float64ArrayToInt32Buffer(data: Float64Array): Uint8Array {
  const buf = new Uint8Array(data.length * 4);
  for (let i = 0; i < data.length; i++) {
    writeInt32LE(buf, i * 4, Math.round(data[i]));
  }
  return buf;
}

/**
 * Bool to int (1/0).
 */
export function btoi(b: boolean): number {
  return b ? 1 : 0;
}

/**
 * Format a number with leading zeros.
 */
export function padLeft(n: number, width: number): string {
  const s = String(n);
  return s.length >= width ? s : '0'.repeat(width - s.length) + s;
}

/**
 * Filename validation regex matching the Go implementation: ^[a-z].*\..+
 */
export function isValidFilename(filename: string): boolean {
  return /^[a-z].*\..+/.test(filename);
}

/**
 * Get the base file name (last path segment) cross-platform.
 * Works with both "/" and "\\" separators.
 */
export function baseName(p: string): string {
  const idx = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
  return idx >= 0 ? p.slice(idx + 1) : p;
}

