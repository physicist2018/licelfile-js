import { LicelFile, LicelProfile } from './types';
import { isGlued, isPhoton, setMaxDistOnProfile } from './profile';
import { writeLicelFileToBuffer } from './serializer';
import { DEVICE_ID_ANALOG, DEVICE_ID_PHOTON } from './constants';

/**
 * Select a profile from a file matching the given criteria.
 *
 * @param lf - The file to search
 * @param isPhoton - Whether to match photon (true) or analog (false) profiles
 * @param wavelength - Wavelength in nm
 * @param polarization - Polarization string, or "" to match any
 * @returns The matching profile, or undefined if not found
 */
export function selectProfile(
  lf: LicelFile,
  isPhotonMode: boolean,
  wavelength: number,
  polarization: string,
): LicelProfile | undefined {
  for (const p of lf.profiles) {
    if (isGlued(p)) continue;

    if (isPhoton(p) === isPhotonMode && p.wavelength === wavelength) {
      if (polarization === '' || p.polarization === polarization) {
        return p;
      }
    }
  }

  return undefined;
}

/**
 * Glue analog and photon channels for a given wavelength.
 *
 * @param lf - The file containing the profiles
 * @param wvl - Wavelength in nm
 * @param h1 - Start of the glue range in meters
 * @param h2 - End of the glue range in meters
 * @param polarization - Polarization string, or "" to match any
 * @returns A new glued profile
 */
export function glue(
  lf: LicelFile,
  wvl: number,
  h1: number,
  h2: number,
  polarization: string,
): LicelProfile {
  const analog = selectProfile(lf, false, wvl, polarization);
  if (!analog) {
    throw new Error(`glue: analog channel not found for wavelength ${wvl}`);
  }

  const photon = selectProfile(lf, true, wvl, polarization);
  if (!photon) {
    throw new Error(`glue: photon channel not found for wavelength ${wvl}`);
  }

  if (analog.binWidth <= 0) {
    throw new Error(`glue: analog channel has invalid bin width ${analog.binWidth}`);
  }

  if (photon.binWidth <= 0) {
    throw new Error(`glue: photon channel has invalid bin width ${photon.binWidth}`);
  }

  if (h1 >= h2) {
    throw new Error(`glue: h1 (${h1}) must be less than h2 (${h2})`);
  }

  const idx1 = Math.floor(h1 / analog.binWidth);
  const idx2 = Math.floor(h2 / analog.binWidth);

  let dataLen = analog.data.length;
  if (photon.data.length < dataLen) {
    dataLen = photon.data.length;
  }

  if (idx1 < 0 || idx1 >= dataLen) {
    throw new Error(
      `glue: h1 (${h1} m) maps to index ${idx1}, out of range [0, ${dataLen})`,
    );
  }

  if (idx2 >= dataLen) {
    throw new Error(
      `glue: h2 (${h2} m) maps to index ${idx2}, exceeds data length ${dataLen}`,
    );
  }

  // Compute k as the mean ratio analog/photon in [idx1, idx2]
  let n = 0;
  let sumK = 0;

  for (let i = idx1; i <= idx2; i++) {
    if (photon.data[i] === 0) continue;
    sumK += analog.data[i] / photon.data[i];
    n++;
  }

  if (n === 0) {
    throw new Error(
      `glue: all photon data values are zero in range [${h1}, ${h2}], cannot compute coefficient`,
    );
  }

  const k = sumK / n;

  // Create the resulting glued profile
  const result: LicelProfile = {
    active: true,
    photon: false,
    laserType: analog.laserType,
    nDataPoints: dataLen,
    reserved: [...analog.reserved],
    highVoltage: analog.highVoltage,
    binWidth: analog.binWidth,
    wavelength: analog.wavelength,
    polarization: analog.polarization,
    binShift: analog.binShift,
    decBinShift: analog.decBinShift,
    adcBits: analog.adcBits,
    nShots: analog.nShots,
    discrLevel: analog.discrLevel,
    deviceID: 'BG',
    nCrate: analog.nCrate,
    data: new Float64Array(dataLen),
  };

  for (let i = 0; i < dataLen; i++) {
    if (i < idx1) {
      result.data[i] = analog.data[i];
    } else if (i <= idx2) {
      result.data[i] = 0.5 * (analog.data[i] + k * photon.data[i]);
    } else {
      result.data[i] = k * photon.data[i];
    }
  }

  return result;
}

type GlueTarget = 'analog' | 'photon';

/**
 * Shared glue implementation: combines analog and photon channels at the given
 * wavelength, scaling the result to the analog or photon level.
 */
function glueImpl(
  lf: LicelFile,
  wvl: number,
  h1: number,
  h2: number,
  polarization: string,
  target: GlueTarget,
): LicelProfile {
  const analog = selectProfile(lf, false, wvl, polarization);
  if (!analog) {
    throw new Error(
      `glue${target === 'photon' ? 'ToPhoton' : 'ToAnalog'}: analog channel not found for wavelength ${wvl}`,
    );
  }

  const photon = selectProfile(lf, true, wvl, polarization);
  if (!photon) {
    throw new Error(
      `glue${target === 'photon' ? 'ToPhoton' : 'ToAnalog'}: photon channel not found for wavelength ${wvl}`,
    );
  }

  if (analog.binWidth <= 0) {
    throw new Error(
      `glue${target === 'photon' ? 'ToPhoton' : 'ToAnalog'}: analog channel has invalid bin width ${analog.binWidth}`,
    );
  }

  if (photon.binWidth <= 0) {
    throw new Error(
      `glue${target === 'photon' ? 'ToPhoton' : 'ToAnalog'}: photon channel has invalid bin width ${photon.binWidth}`,
    );
  }

  if (h1 >= h2) {
    throw new Error(
      `glue${target === 'photon' ? 'ToPhoton' : 'ToAnalog'}: h1 (${h1}) must be less than h2 (${h2})`,
    );
  }

  const base = target === 'analog' ? analog : photon;
  const idx1 = Math.floor(h1 / base.binWidth);
  const idx2 = Math.floor(h2 / base.binWidth);

  let dataLen = analog.data.length;
  if (photon.data.length < dataLen) {
    dataLen = photon.data.length;
  }

  if (idx1 < 0 || idx1 >= dataLen) {
    throw new Error(
      `glue${target === 'photon' ? 'ToPhoton' : 'ToAnalog'}: h1 (${h1} m) maps to index ${idx1}, out of range [0, ${dataLen})`,
    );
  }

  if (idx2 >= dataLen) {
    throw new Error(
      `glue${target === 'photon' ? 'ToPhoton' : 'ToAnalog'}: h2 (${h2} m) maps to index ${idx2}, exceeds data length ${dataLen}`,
    );
  }

  // Compute k as the mean ratio analog/photon in [idx1, idx2]
  let n = 0;
  let sumK = 0;

  for (let i = idx1; i <= idx2; i++) {
    if (photon.data[i] === 0) continue;
    sumK += analog.data[i] / photon.data[i];
    n++;
  }

  if (n === 0) {
    throw new Error(
      `glue${target === 'photon' ? 'ToPhoton' : 'ToAnalog'}: all photon data values are zero in range [${h1}, ${h2}], cannot compute coefficient`,
    );
  }

  const k = sumK / n;

  if (target === 'photon' && (k <= 0 || !isFinite(k))) {
    throw new Error(
      `glueToPhoton: coefficient k=${k} is invalid (must be positive and finite)`,
    );
  }

  // Create the resulting profile
  const result: LicelProfile = {
    active: true,
    photon: target === 'photon',
    laserType: base.laserType,
    nDataPoints: dataLen,
    reserved: [...base.reserved],
    highVoltage: base.highVoltage,
    binWidth: base.binWidth,
    wavelength: base.wavelength,
    polarization: base.polarization,
    binShift: base.binShift,
    decBinShift: base.decBinShift,
    adcBits: base.adcBits,
    nShots: base.nShots,
    discrLevel: base.discrLevel,
    deviceID: target === 'analog' ? DEVICE_ID_ANALOG : DEVICE_ID_PHOTON,
    nCrate: base.nCrate,
    data: new Float64Array(dataLen),
  };

  for (let i = 0; i < dataLen; i++) {
    if (i < idx1) {
      result.data[i] =
        target === 'analog' ? analog.data[i] : analog.data[i] / k;
    } else if (i <= idx2) {
      const a =
        target === 'analog' ? analog.data[i] : analog.data[i] / k;
      const p =
        target === 'analog' ? k * photon.data[i] : photon.data[i];
      result.data[i] = 0.5 * (a + p);
    } else {
      result.data[i] =
        target === 'analog' ? k * photon.data[i] : photon.data[i];
    }
  }

  return result;
}

/**
 * Glue analog and photon channels for a given wavelength, returning a profile
 * whose data is on the **analog** scale (deviceID = "BT", photon = false).
 *
 * @param lf - The file containing the profiles
 * @param wvl - Wavelength in nm
 * @param h1 - Start of the glue range in meters
 * @param h2 - End of the glue range in meters
 * @param polarization - Polarization string, or "" to match any
 * @returns A new analog-level glued profile
 */
export function glueToAnalog(
  lf: LicelFile,
  wvl: number,
  h1: number,
  h2: number,
  polarization: string,
): LicelProfile {
  return glueImpl(lf, wvl, h1, h2, polarization, 'analog');
}

/**
 * Glue analog and photon channels for a given wavelength, returning a profile
 * whose data is on the **photon** scale (deviceID = "BC", photon = true).
 *
 * @param lf - The file containing the profiles
 * @param wvl - Wavelength in nm
 * @param h1 - Start of the glue range in meters
 * @param h2 - End of the glue range in meters
 * @param polarization - Polarization string, or "" to match any
 * @returns A new photon-level glued profile
 */
export function glueToPhoton(
  lf: LicelFile,
  wvl: number,
  h1: number,
  h2: number,
  polarization: string,
): LicelProfile {
  return glueImpl(lf, wvl, h1, h2, polarization, 'photon');
}

/**
 * Trim all profiles in a file to a maximum range (meters).
 *
 * @param lf - The file (mutated in place)
 * @param alt - Maximum altitude in meters
 */
export function setMaxDistOnFile(lf: LicelFile, alt: number): void {
  for (let i = 0; i < lf.profiles.length; i++) {
    setMaxDistOnProfile(lf.profiles[i], alt);
  }
}

/**
 * Write a LicelFile to raw bytes.
 *
 * @param lf - The file to serialize
 * @param fname - The filename to include in the first line
 * @returns A Uint8Array
 */
export function writeFileToBuffer(lf: LicelFile, fname: string): Uint8Array {
  return writeLicelFileToBuffer(lf, fname);
}
