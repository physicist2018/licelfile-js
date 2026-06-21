import { LicelFile } from './types';
import { bytesToFloat64Array } from './utils';
import { newLicelProfile, scaleFactor } from './profile';

/**
 * Read a line from a buffer with offset tracking.
 * Returns the line (without \r\n) and advances the offset past the line.
 */
function readLine(buf: Buffer, offset: number): { line: string; newOffset: number } {
  let end = offset;

  while (end < buf.length && buf[end] !== 0x0a) {
    // '\n'
    end++;
  }

  if (end >= buf.length) {
    throw new Error('unexpected end of file');
  }

  // Read from offset to end (may include \r before \n)
  let lineEnd = end;
  if (lineEnd > offset && buf[lineEnd - 1] === 0x0d) {
    lineEnd--; // strip \r
  }

  const line = buf.toString('ascii', offset, lineEnd);
  const newOffset = end + 1; // skip \n

  return { line: line.replace(/\t+$/, '').replace(/ +$/, ''), newOffset };
}

/**
 * Skip exactly 2 bytes (\r\n separator) and return the new offset.
 */
function skipCRLF(buf: Buffer, offset: number): number {
  if (offset + 2 > buf.length) {
    throw new Error('unexpected end of file while skipping CRLF');
  }

  return offset + 2;
}

/**
 * Parse a time field from two strings: date and time.
 * Date format: DD/MM/YYYY
 * Time format: HH:mm:ss
 */
function parseTimeField(dateStr: string, timeStr: string): Date {
  const dateParts = dateStr.split('/');
  const timeParts = timeStr.split(':');

  if (dateParts.length !== 3 || timeParts.length !== 3) {
    throw new Error(`invalid datetime: ${dateStr} ${timeStr}`);
  }

  const day = parseInt(dateParts[0], 10);
  const month = parseInt(dateParts[1], 10) - 1;
  const year = parseInt(dateParts[2], 10);
  const hour = parseInt(timeParts[0], 10);
  const minute = parseInt(timeParts[1], 10);
  const second = parseInt(timeParts[2], 10);

  return new Date(year, month, day, hour, minute, second);
}

/**
 * Load a LicelFile from a Buffer.
 *
 * @param buf - The complete file contents as a Buffer
 * @returns A parsed LicelFile
 */
export function loadLicelFileFromBuffer(buf: Buffer): LicelFile {
  let offset = 0;

  // Line 1: usually empty or filename
  const { line: _line1, newOffset: off1 } = readLine(buf, offset);
  offset = off1;

  // Line 2: basic info
  const { line: header2, newOffset: off2 } = readLine(buf, offset);
  offset = off2;

  const tmp2 = header2.trim().split(/\s+/);
  if (tmp2.length < 9) {
    throw new Error(`line 2: expected at least 9 fields, got ${tmp2.length}`);
  }

  const measurementSite = tmp2[0];
  const measurementStartTime = parseTimeField(tmp2[1], tmp2[2]);
  const measurementStopTime = parseTimeField(tmp2[3], tmp2[4]);
  const altitudeAboveSeaLevel = parseFloat(tmp2[5]);
  const longitude = parseFloat(tmp2[6]);
  const latitude = parseFloat(tmp2[7]);
  const zenith = parseFloat(tmp2[8]);

  // Line 3: laser parameters
  const { line: header3, newOffset: off3 } = readLine(buf, offset);
  offset = off3;

  const tmp3 = header3.trim().split(/\s+/);
  if (tmp3.length < 7) {
    throw new Error(`line 3: expected at least 7 fields, got ${tmp3.length}`);
  }

  const laser1NShots = parseInt(tmp3[0], 10);
  const laser1Freq = parseInt(tmp3[1], 10);
  const laser2NShots = parseInt(tmp3[2], 10);
  const laser2Freq = parseInt(tmp3[3], 10);
  const nDatasets = parseInt(tmp3[4], 10);
  const laser3NShots = parseInt(tmp3[5], 10);
  const laser3Freq = parseInt(tmp3[6], 10);

  // Profile headers
  const profiles = [];
  for (let i = 0; i < nDatasets; i++) {
    const { line: profileLine, newOffset: poff } = readLine(buf, offset);
    offset = poff;
    const profile = newLicelProfile(profileLine);
    profiles.push(profile);
  }

  // Skip \r\n separator between header and binary body
  offset = skipCRLF(buf, offset);

  // Binary data for each profile
  for (let i = 0; i < nDatasets; i++) {
    const nBytes = profiles[i].nDataPoints * 4;
    if (offset + nBytes > buf.length) {
      throw new Error(`reading binary data for profile ${i}: unexpected end of file`);
    }

    const rawData = buf.subarray(offset, offset + nBytes);
    offset += nBytes;

    profiles[i].data = bytesToFloat64Array(rawData);

    // Apply scaling
    const scale = scaleFactor(profiles[i]);
    for (let j = 0; j < profiles[i].data.length; j++) {
      profiles[i].data[j] *= scale;
    }

    // Skip \r\n after each profile's binary data
    offset = skipCRLF(buf, offset);
  }

  return {
    measurementSite,
    measurementStartTime,
    measurementStopTime,
    altitudeAboveSeaLevel,
    longitude,
    latitude,
    zenith,
    laser1NShots,
    laser1Freq,
    laser2NShots,
    laser2Freq,
    nDatasets,
    laser3NShots,
    laser3Freq,
    fileLoaded: true,
    profiles,
  };
}

/**
 * Load a LicelFile from a file path (Node.js).
 *
 * @param fname - Path to the Licel file
 * @returns A parsed LicelFile
 */
export function loadLicelFile(fname: string): LicelFile {
  const fs = require('fs');
  const buf = fs.readFileSync(fname);
  return loadLicelFileFromBuffer(buf);
}
