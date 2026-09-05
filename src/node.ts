/**
 * Node.js convenience API.
 *
 * This module is NOT part of the browser-safe entry point (`src/index.ts`).
 * It wraps the platform-neutral core with filesystem access:
 * loading from / saving to disk paths, glob masks and zip files on disk.
 *
 * Import it as `licelfile-js/node` from CommonJS or ESM.
 */
import { readdirSync, readFileSync, writeFileSync } from "fs";
import { join, dirname, basename } from "path";
import { LicelFile, LicelPack } from "./types";
import { loadLicelFileFromBuffer } from "./parser";
import { writeLicelFileToBuffer } from "./serializer";
import {
  newLicelPackFromEntries,
  newLicelPackFromZipBuffer,
  savePackToZipBuffer,
} from "./pack";

/**
 * Load a LicelFile from a file path (Node.js).
 *
 * @param fname - Path to the Licel file
 * @returns A parsed LicelFile
 */
export function loadLicelFile(fname: string): LicelFile {
  const buf = readFileSync(fname);
  return loadLicelFileFromBuffer(buf);
}

/**
 * Save a LicelFile to disk (Node.js).
 *
 * @param lf - The file to save
 * @param fname - Output file path
 */
export function saveLicelFile(lf: LicelFile, fname: string): void {
  const buf = writeLicelFileToBuffer(lf, fname);
  writeFileSync(fname, buf);
}

/**
 * Alias of {@link saveLicelFile}.
 */
export function saveFile(lf: LicelFile, fname: string): void {
  saveLicelFile(lf, fname);
}

/**
 * Create a new LicelPack by loading files matching a glob mask (Node.js).
 *
 * @param mask - Glob pattern to match Licel files
 * @returns A new LicelPack
 */
export function newLicelPack(mask: string): LicelPack {
  const files = globSync(mask);
  const entries: Array<readonly [string, Uint8Array]> = [];

  for (const fname of files) {
    entries.push([fname, readFileSync(fname)]);
  }

  return newLicelPackFromEntries(entries);
}

/**
 * Create a new LicelPack by loading files from a zip archive on disk (Node.js).
 *
 * @param zipPath - Path to the zip archive
 * @returns A new LicelPack
 */
export function newLicelPackFromZip(zipPath: string): LicelPack {
  return newLicelPackFromZipBuffer(readFileSync(zipPath));
}

/**
 * Save all files in the pack to disk (Node.js).
 *
 * @param pack - The pack to save
 */
export function savePack(pack: LicelPack): void {
  for (const [fname, lf] of pack.data) {
    saveLicelFile(lf, fname);
  }
}

/**
 * Save all files in the pack to a zip archive on disk (Node.js).
 *
 * @param pack - The pack to save
 * @param zipPath - Output zip file path
 */
export function savePackToZip(pack: LicelPack, zipPath: string): void {
  const buf = savePackToZipBuffer(pack);
  writeFileSync(zipPath, buf);
}

// --- Internal helpers ---

/**
 * Simple glob sync implementation (matches Node.js glob patterns).
 * Supports: *, **, ? patterns.
 */
function globSync(pattern: string): string[] {
  const dir = dirname(pattern);
  const base = basename(pattern);

  let files: string[];
  try {
    files = readdirSync(dir);
  } catch {
    return [];
  }

  const regex = globToRegex(base);
  const result: string[] = [];

  for (const f of files) {
    if (regex.test(f)) {
      result.push(join(dir, f));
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
