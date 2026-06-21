import * as fs from "fs";
import * as path from "path";
import AdmZip from "adm-zip";
import { LicelFile, LicelPack, LicelProfile } from "./types";
import { isValidFilename } from "./utils";
import { loadLicelFileFromBuffer } from "./parser";
import { saveLicelFile } from "./serializer";
import { isGlued } from "./profile";
import {
  selectProfile,
  glue,
  setMaxDistOnFile,
  writeFileToBuffer,
} from "./file";

/**
 * Create a new LicelPack by loading files matching a glob mask.
 *
 * @param mask - Glob pattern to match Licel files
 * @returns A new LicelPack
 */
export function newLicelPack(mask: string): LicelPack {
  const data = new Map<string, LicelFile>();
  const files = globSync(mask);

  for (const fname of files) {
    const buf = fs.readFileSync(fname);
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
 * Create a new LicelPack by loading files from a zip archive.
 *
 * @param zipPath - Path to the zip archive
 * @returns A new LicelPack
 */
export function newLicelPackFromZip(zipPath: string): LicelPack {
  const data = new Map<string, LicelFile>();
  const zip = new AdmZip(zipPath);
  const entries = zip.getEntries();

  for (const entry of entries) {
    if (!isValidFilename(entry.entryName)) continue;
    if (entry.isDirectory) continue;

    const buf = entry.getData();
    const lf = loadLicelFileFromBuffer(buf);
    const fullPath = path.join("/", entry.entryName);
    data.set(fullPath, lf);
  }

  return computePackTimes({
    data,
    startTime: new Date(0),
    stopTime: new Date(0),
    zipCompressionLevel: 0,
  });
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

      // Replace existing glued profile for the same wavelength and polarization
      let replaced = false;
      for (let i = 0; i < lf.profiles.length; i++) {
        if (
          isGlued(lf.profiles[i]) &&
          lf.profiles[i].wavelength === wvl &&
          lf.profiles[i].polarization === polarization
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
 * Save all files in the pack to disk.
 *
 * @param pack - The pack to save
 */
export function savePack(pack: LicelPack): void {
  for (const [fname, lf] of pack.data) {
    saveLicelFile(lf, fname);
  }
}

/**
 * Save all files in the pack to a zip archive.
 *
 * @param pack - The pack to save
 * @param zipPath - Output zip file path
 */
export function savePackToZip(pack: LicelPack, zipPath: string): void {
  const zip = new AdmZip();

  for (const [fname, lf] of pack.data) {
    const entryName = path.basename(fname);
    const buf = writeFileToBuffer(lf, entryName);
    zip.addFile(entryName, buf);
  }

  zip.writeZip(zipPath);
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

/**
 * Simple glob sync implementation (matches Node.js glob patterns).
 * Supports: *, **, ? patterns.
 */
function globSync(pattern: string): string[] {
  const dir = path.dirname(pattern);
  const base = path.basename(pattern);

  let files: string[];
  try {
    files = fs.readdirSync(dir);
  } catch {
    return [];
  }

  const regex = globToRegex(base);
  const result: string[] = [];

  for (const f of files) {
    if (regex.test(f)) {
      result.push(path.join(dir, f));
    }
  }

  return result.sort();
}

/**
 * Convert a glob pattern to a regex pattern.
 */
function globToRegex(pattern: string): RegExp {
  let regexStr = "";

  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];

    if (c === "*") {
      regexStr += ".*";
    } else if (c === "?") {
      regexStr += ".";
    } else if (c === ".") {
      regexStr += "\\.";
    } else {
      regexStr += c;
    }
  }

  return new RegExp(`^${regexStr}$`);
}
