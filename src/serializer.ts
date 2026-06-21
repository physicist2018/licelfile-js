import { LicelFile } from './types';
import { profileMetadata, profileRaw } from './profile';

/**
 * Format a number with a minimum width, left-padded with zeros.
 */
function pad(n: number, width: number): string {
  const s = String(n);
  return s.length >= width ? s : '0'.repeat(width - s.length) + s;
}

/**
 * Pad a float number with leading zeros and fixed decimal width.
 */
function padFixed(n: number, totalWidth: number, decimals: number): string {
  const s = n.toFixed(decimals);
  return s.length >= totalWidth ? s : '0'.repeat(totalWidth - s.length) + s;
}

/**
 * Format the first line of a Licel file.
 */
function formatFirstLine(fname: string): string {
  const s = ` ${fname}`;
  return (s + ' '.repeat(Math.max(0, 78 - s.length))).substring(0, 78) + '\r\n';
}

/**
 * Format the second line of a Licel file (measurement metadata).
 */
function formatSecondLine(lf: LicelFile): string {
  const siteTime = (d: Date) => {
    const day = pad(d.getDate(), 2);
    const month = pad(d.getMonth() + 1, 2);
    const year = d.getFullYear();
    const hour = pad(d.getHours(), 2);
    const min = pad(d.getMinutes(), 2);
    const sec = pad(d.getSeconds(), 2);
    return `${day}/${month}/${year} ${hour}:${min}:${sec}`;
  };

  const startStr = siteTime(lf.measurementStartTime);
  const stopStr = siteTime(lf.measurementStopTime);

  const s =
    ` ${lf.measurementSite} ${startStr} ${stopStr} ${pad(lf.altitudeAboveSeaLevel, 4)} ${padFixed(lf.longitude, 7, 1)} ${padFixed(lf.latitude, 6, 1)} ${pad(lf.zenith, 2)}`;

  return (s + ' '.repeat(Math.max(0, 78 - s.length))).substring(0, 78) + '\r\n';
}

/**
 * Format the third line of a Licel file (laser parameters).
 */
function formatThirdLine(lf: LicelFile): string {
  const s =
    ` ${pad(lf.laser1NShots, 7)} ${pad(lf.laser1Freq, 4)} ${pad(lf.laser2NShots, 7)} ${pad(lf.laser2Freq, 4)} ${pad(lf.nDatasets, 2)} ${pad(lf.laser3NShots, 7)} ${pad(lf.laser3Freq, 4)}`;

  return (s + ' '.repeat(Math.max(0, 78 - s.length))).substring(0, 78) + '\r\n';
}

/**
 * Serialize a LicelFile to a Buffer.
 *
 * @param lf - The file to serialize
 * @param fname - The filename to include in the first line
 * @returns A Buffer containing the complete Licel file
 */
export function writeLicelFileToBuffer(lf: LicelFile, fname: string): Buffer {
  const parts: Buffer[] = [];

  // Line 1
  parts.push(Buffer.from(formatFirstLine(fname), 'ascii'));

  // Line 2
  parts.push(Buffer.from(formatSecondLine(lf), 'ascii'));

  // Line 3
  parts.push(Buffer.from(formatThirdLine(lf), 'ascii'));

  // Profile headers
  for (const p of lf.profiles) {
    parts.push(Buffer.from(profileMetadata(p), 'ascii'));
  }

  // Header/body separator
  parts.push(Buffer.from('\r\n', 'ascii'));

  // Binary data for each profile
  for (const p of lf.profiles) {
    parts.push(profileRaw(p));
    parts.push(Buffer.from('\r\n', 'ascii'));
  }

  return Buffer.concat(parts);
}

/**
 * Save a LicelFile to disk.
 *
 * @param lf - The file to save
 * @param fname - Output file path
 */
export function saveLicelFile(lf: LicelFile, fname: string): void {
  const fs = require('fs');
  const buf = writeLicelFileToBuffer(lf, fname);
  fs.writeFileSync(fname, buf);
}
