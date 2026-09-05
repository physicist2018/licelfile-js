import { LicelProfile } from './types';
import { str2Bool, str2Int, str2Float, btoi, float64ArrayToInt32Buffer } from './utils';
import { DEVICE_ID_PHOTON, DEVICE_ID_ANALOG, DEVICE_ID_GLUED } from './constants';

/**
 * Create a new LicelProfile by parsing a header line from a Licel file.
 */
export function newLicelProfile(line: string): LicelProfile {
  const items = line.trim().split(/\s+/);
  if (items.length < 16) {
    throw new Error(`profile header: expected at least 16 fields, got ${items.length}`);
  }

  const wvlpol = items[7].split('.');
  if (wvlpol.length !== 2) {
    throw new Error(`profile header: invalid wavelength.polarization format "${items[7]}"`);
  }

  const wavelength = str2Float(wvlpol[0]);

  const reserved: [number, number, number] = [
    str2Int(items[4]),
    str2Int(items[8]),
    str2Int(items[9]),
  ];

  const deviceField = items[15];
  if (deviceField.length < 3) {
    throw new Error(`profile header: device field "${deviceField}" too short`);
  }

  const deviceID = deviceField.substring(0, 2);
  const nCrate = str2Int(deviceField.substring(2));

  return {
    active: str2Bool(items[0]),
    photon: str2Bool(items[1]),
    laserType: str2Int(items[2]),
    nDataPoints: str2Int(items[3]),
    reserved,
    highVoltage: str2Int(items[5]),
    binWidth: str2Float(items[6]),
    wavelength,
    polarization: wvlpol[1],
    binShift: str2Int(items[10]),
    decBinShift: str2Int(items[11]),
    adcBits: str2Int(items[12]),
    nShots: str2Int(items[13]),
    discrLevel: str2Float(items[14]),
    deviceID,
    nCrate,
    data: new Float64Array(0),
  };
}

/**
 * Compute the scale factor for profile data.
 *
 * For photon counting channels: 1.0 / (nShots * 0.05)
 * For analog channels: discrLevel * 1000.0 / (2^adcBits * nShots)
 */
export function scaleFactor(profile: LicelProfile): number {
  if (profile.photon) {
    return 1.0 / (profile.nShots * 0.05);
  }

  const adcScale = 1 << profile.adcBits;
  return (profile.discrLevel * 1000.0) / (adcScale * profile.nShots);
}

function pad(n: number, width: number): string {
  const s = String(n);
  return s.length >= width ? s : '0'.repeat(width - s.length) + s;
}

/**
 * Format the profile metadata line for writing to a Licel file.
 */
export function profileMetadata(profile: LicelProfile): string {
  const fmtLen = 78;
  let s: string;

  if (profile.photon) {
    s =
      ` ${btoi(profile.active)} ${btoi(profile.photon)} ${profile.laserType} ${pad(profile.nDataPoints, 5)} ${profile.reserved[0]} ${pad(profile.highVoltage, 4)} ${profile.binWidth.toFixed(2)} ${pad(Math.round(profile.wavelength), 5)}.${profile.polarization} ${profile.reserved[1]} ${profile.reserved[2]} ${pad(profile.binShift, 2)} ${pad(profile.decBinShift, 3)} ${pad(profile.adcBits, 2)} ${pad(profile.nShots, 6)} ${profile.discrLevel.toFixed(4)} ${profile.deviceID}${profile.nCrate}`;
  } else {
    s =
      ` ${btoi(profile.active)} ${btoi(profile.photon)} ${profile.laserType} ${pad(profile.nDataPoints, 5)} ${profile.reserved[0]} ${pad(profile.highVoltage, 4)} ${profile.binWidth.toFixed(2)} ${pad(Math.round(profile.wavelength), 5)}.${profile.polarization} ${profile.reserved[1]} ${profile.reserved[2]} ${pad(profile.binShift, 2)} ${pad(profile.decBinShift, 3)} ${pad(profile.adcBits, 2)} ${pad(profile.nShots, 6)} ${profile.discrLevel.toFixed(3)} ${profile.deviceID}${profile.nCrate}`;
  }

  // Pad to 78 chars and add \r\n
  const padded = s + ' '.repeat(Math.max(0, fmtLen - s.length + 1));
  return padded.substring(0, fmtLen) + '\r\n';
}

/**
 * Serialize profile data to raw (unscaled) int32 LE bytes.
 */
export function profileRaw(profile: LicelProfile): Uint8Array {
  const scale = scaleFactor(profile);
  const unscaled = new Float64Array(profile.data.length);
  for (let i = 0; i < profile.data.length; i++) {
    unscaled[i] = profile.data[i] / scale;
  }
  return float64ArrayToInt32Buffer(unscaled);
}

/**
 * Check if the profile is a photon counting channel.
 */
export function isPhoton(profile: LicelProfile): boolean {
  return profile.deviceID === DEVICE_ID_PHOTON;
}

/**
 * Check if the profile is an analog channel.
 */
export function isAnalog(profile: LicelProfile): boolean {
  return profile.deviceID === DEVICE_ID_ANALOG;
}

/**
 * Check if the profile is a glued channel.
 */
export function isGlued(profile: LicelProfile): boolean {
  return profile.deviceID === DEVICE_ID_GLUED;
}

/**
 * Trim profile data to a maximum range (meters).
 *
 * @param profile - The profile to trim (mutated in place)
 * @param alt - Maximum altitude in meters
 */
export function setMaxDistOnProfile(profile: LicelProfile, alt: number): void {
  if (profile.binWidth <= 0) {
    throw new Error(`SetMaxDist: bin width must be positive, got ${profile.binWidth}`);
  }

  const idx = Math.floor(alt / profile.binWidth);
  if (idx <= 0) {
    throw new Error(`SetMaxDist: alt ${alt} m → idx ${idx}, must be > 0`);
  }

  if (idx > profile.nDataPoints) {
    throw new Error(
      `SetMaxDist: alt ${alt} m → idx ${idx} exceeds NDataPoints ${profile.nDataPoints}`,
    );
  }

  profile.data = profile.data.slice(0, idx);
  profile.nDataPoints = profile.data.length;
}
