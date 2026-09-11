import { unzipSync, zipSync, ZipOptions } from "fflate";
import { LicelFile, LicelPack, LicelProfile } from "./types";
import { baseName, isValidFilename } from "./utils";
import { loadLicelFileFromBuffer } from "./parser";
import { isGlued, isAnalog, isPhoton } from "./profile";
import { selectProfile, glue, glueToAnalog, glueToPhoton, setMaxDistOnFile, writeFileToBuffer } from "./file";

/**
 * Create a new LicelPack by parsing raw file contents.
 *
 * This is the platform-neutral pack constructor: pass pairs of
 * `[name, bytes]`, e.g. obtained from fetch() in the browser or from
 * fs.readFileSync() in Node.
 *
 * @param entries - Pairs of file name and raw file bytes
 * @returns A new LicelPack
 */
export function newLicelPackFromEntries(
  entries: Iterable<readonly [string, Uint8Array]>,
): LicelPack {
  const data = new Map<string, LicelFile>();

  for (const [fname, buf] of entries) {
    const lf = loadLicelFileFromBuffer(buf);
    data.set(fname, lf);
  }

  return computePackTimes({
    data,
    startTime: new Date(0),
    stopTime: new Date(0),
    zipCompressionLevel: 0,
  });
}

/**
 * Create a new LicelPack by loading files from a zip archive held in memory.
 *
 * @param zipBytes - The complete zip archive contents
 * @returns A new LicelPack
 */
export function newLicelPackFromZipBuffer(zipBytes: Uint8Array): LicelPack {
  const unzipped = unzipSync(zipBytes);
  const entries: Array<readonly [string, Uint8Array]> = [];

  for (const name of Object.keys(unzipped)) {
    const normalized = name.replace(/\\/g, "/");
    if (normalized.endsWith("/")) continue; // directory entry
    if (!isValidFilename(normalized)) continue;

    const fullPath = `/${normalized}`;
    entries.push([fullPath, unzipped[name]]);
  }

  return newLicelPackFromEntries(entries);
}

/**
 * Filter files in the pack based on a condition.
 * Returns a new LicelPack; the original is not modified.
 *
 * @param pack - The source pack
 * @param cond - Filter function
 * @returns A new filtered LicelPack
 */
export function filterPack(
  pack: LicelPack,
  cond: (lf: LicelFile) => boolean,
): LicelPack {
  const result = new Map<string, LicelFile>();

  for (const [fname, lf] of pack.data) {
    if (cond(lf)) {
      result.set(fname, { ...lf });
    }
  }

  return computePackTimes({
    data: result,
    startTime: new Date(0),
    stopTime: new Date(0),
    zipCompressionLevel: pack.zipCompressionLevel,
  });
}

/**
 * Filter profiles within the pack. Files with no matching profiles are excluded.
 * Returns a new LicelPack; the original is not modified.
 *
 * @param pack - The source pack
 * @param cond - Filter function for profiles
 * @returns A new filtered LicelPack
 */
export function filterProfilesInPack(
  pack: LicelPack,
  cond: (pr: LicelProfile) => boolean,
): LicelPack {
  const result = new Map<string, LicelFile>();

  for (const [fname, lf] of pack.data) {
    const filtered = lf.profiles.filter(cond);
    if (filtered.length === 0) continue;

    result.set(fname, {
      ...lf,
      profiles: filtered,
      nDatasets: filtered.length,
    });
  }

  return computePackTimes({
    data: result,
    startTime: new Date(0),
    stopTime: new Date(0),
    zipCompressionLevel: pack.zipCompressionLevel,
  });
}

/**
 * Get all profiles from all files in the pack as a flat list.
 * The original pack is not modified.
 *
 * @param pack - The source pack
 * @returns A flat list of profiles
 */
export function packToProfilesList(pack: LicelPack): LicelProfile[] {
  const result: LicelProfile[] = [];

  for (const lf of pack.data.values()) {
    result.push(...lf.profiles);
  }

  return result;
}

/**
 * Filter profiles across all files and return a flat list.
 * The original pack is not modified.
 *
 * @param pack - The source pack
 * @param cond - Filter function
 * @returns A flat list of matching profiles
 */
export function filterProfilesList(
  pack: LicelPack,
  cond: (pr: LicelProfile) => boolean,
): LicelProfile[] {
  const result: LicelProfile[] = [];

  for (const lf of pack.data.values()) {
    for (const pr of lf.profiles) {
      if (cond(pr)) {
        result.push(pr);
      }
    }
  }

  return result;
}

/**
 * Select profiles matching the given type, wavelength, and polarization across all files.
 *
 * @param pack - The source pack
 * @param isPhotonMode - Whether to match photon (true) or analog (false) profiles
 * @param wavelength - Wavelength in nm
 * @param polarization - Polarization string, or "" to match any
 * @returns A flat list of matching profiles
 */
export function selectProfiles(
  pack: LicelPack,
  isPhotonMode: boolean,
  wavelength: number,
  polarization: string,
): LicelProfile[] {
  const result: LicelProfile[] = [];

  for (const lf of pack.data.values()) {
    const pr = selectProfile(lf, isPhotonMode, wavelength, polarization);
    if (pr) {
      result.push(pr);
    }
  }

  return result;
}

/**
 * Glue analog and photon channels for each file in the pack.
 *
 * @param pack - The pack (mutated in place)
 * @param wvl - Wavelength in nm
 * @param h1 - Start of glue range in meters
 * @param h2 - End of glue range in meters
 * @param polarization - Polarization string, or "" to match any
 */
export function gluePack(
  pack: LicelPack,
  wvl: number,
  h1: number,
  h2: number,
  polarization: string,
): void {
  for (const [fname, lf] of pack.data) {
    try {
      const glued = glueFromFile(lf, wvl, h1, h2, polarization);

      // Use the actual polarization from the result (handles '' wildcard)
      const actualPola = glued.polarization;
      let replaced = false;
      for (let i = 0; i < lf.profiles.length; i++) {
        if (
          isGlued(lf.profiles[i]) &&
          lf.profiles[i].wavelength === wvl &&
          lf.profiles[i].polarization === actualPola
        ) {
          lf.profiles[i] = glued;
          replaced = true;
          break;
        }
      }

      if (!replaced) {
        lf.profiles.push(glued);
      }

      lf.nDatasets = lf.profiles.length;
    } catch (err: any) {
      throw new Error(`${fname}: ${err.message}`);
    }
  }
}

/** Local reference to avoid circular dependency issue in gluePack */
function glueFromFile(
  lf: LicelFile,
  wvl: number,
  h1: number,
  h2: number,
  polarization: string,
): LicelProfile {
  return glue(lf, wvl, h1, h2, polarization);
}

/**
 * Shared pack-level glue implementation.
 */
type PackGlueTarget = 'analog' | 'photon';

function gluePackImpl(
  pack: LicelPack,
  wvl: number,
  h1: number,
  h2: number,
  polarization: string,
  target: PackGlueTarget,
): void {
  const glueFn = target === 'analog' ? glueToAnalog : glueToPhoton;
  const isTypeCheck = target === 'analog' ? isAnalog : isPhoton;

  for (const [fname, lf] of pack.data) {
    try {
      const glued = glueFn(lf, wvl, h1, h2, polarization);

      // Replace the original analog / photon profile.
      // Use the actual polarization from the glued result (handles the ''
      // wildcard: selectProfile picks the first match, and we match that).
      const actualPola = glued.polarization;
      let replaced = false;
      for (let i = 0; i < lf.profiles.length; i++) {
        if (
          isTypeCheck(lf.profiles[i]) &&
          lf.profiles[i].wavelength === wvl &&
          lf.profiles[i].polarization === actualPola
        ) {
          lf.profiles[i] = glued;
          replaced = true;
          break;
        }
      }

      if (!replaced) {
        lf.profiles.push(glued);
      }

      lf.nDatasets = lf.profiles.length;
    } catch (err: any) {
      throw new Error(`${fname}: ${err.message}`);
    }
  }
}

/**
 * Glue analog and photon channels **to the analog level** for each file in the pack.
 * Replaces the original analog profile for the same wavelength/polarization.
 *
 * @param pack - The pack (mutated in place)
 * @param wvl - Wavelength in nm
 * @param h1 - Start of glue range in meters
 * @param h2 - End of glue range in meters
 * @param polarization - Polarization string, or "" to match any
 */
export function gluePackToAnalog(
  pack: LicelPack,
  wvl: number,
  h1: number,
  h2: number,
  polarization: string,
): void {
  gluePackImpl(pack, wvl, h1, h2, polarization, 'analog');
}

/**
 * Glue analog and photon channels **to the photon level** for each file in the pack.
 * Replaces the original photon profile for the same wavelength/polarization.
 *
 * @param pack - The pack (mutated in place)
 * @param wvl - Wavelength in nm
 * @param h1 - Start of glue range in meters
 * @param h2 - End of glue range in meters
 * @param polarization - Polarization string, or "" to match any
 */
export function gluePackToPhoton(
  pack: LicelPack,
  wvl: number,
  h1: number,
  h2: number,
  polarization: string,
): void {
  gluePackImpl(pack, wvl, h1, h2, polarization, 'photon');
}

/**
 * Trim all profiles in all files to a maximum range (meters).
 *
 * @param pack - The pack (mutated in place)
 * @param alt - Maximum altitude in meters
 */
export function setMaxDistOnPack(pack: LicelPack, alt: number): void {
  for (const lf of pack.data.values()) {
    setMaxDistOnFile(lf, alt);
  }
}

/**
 * Serialize all files in the pack into a single zip archive held in memory.
 *
 * @param pack - The pack to save
 * @returns A Uint8Array containing the zip archive
 */
export function savePackToZipBuffer(pack: LicelPack): Uint8Array {
  const files: Record<string, Uint8Array> = {};

  for (const [fname, lf] of pack.data) {
    const entryName = baseName(fname);
    files[entryName] = writeFileToBuffer(lf, entryName);
  }

  const opts: ZipOptions =
    pack.zipCompressionLevel === 0
      ? {}
      : { level: pack.zipCompressionLevel as ZipOptions["level"] };
  return zipSync(files, opts);
}

// --- Internal helpers ---

function computePackTimes(pack: LicelPack): LicelPack {
  let minStart: Date | null = null;
  let maxStop: Date | null = null;

  for (const lf of pack.data.values()) {
    if (minStart === null || lf.measurementStartTime < minStart) {
      minStart = lf.measurementStartTime;
    }

    if (maxStop === null || lf.measurementStopTime > maxStop) {
      maxStop = lf.measurementStopTime;
    }
  }

  pack.startTime = minStart || new Date(0);
  pack.stopTime = maxStop || new Date(0);

  return pack;
}
