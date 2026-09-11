/**
 * licelfile-js — A JavaScript library for parsing and processing Licel format data files.
 *
 * This entry point is platform-neutral and runs in browsers and Node.js alike:
 * all binary I/O uses Uint8Array and no Node.js built-ins are imported.
 *
 * Node-only helpers that touch the filesystem (loadLicelFile, saveLicelFile,
 * newLicelPack, newLicelPackFromZip, savePack, savePackToZip, saveFile)
 * are available from the `licelfile-js/node` entry point.
 */

export { LicelFile, LicelProfile, LicelPack } from './types';

export {
  LICEL_MAX_HEADER_LEN,
  LICEL_MAX_RESERVED,
  DEVICE_ID_PHOTON,
  DEVICE_ID_ANALOG,
  DEVICE_ID_GLUED,
} from './constants';

export { loadLicelFileFromBuffer } from './parser';

export { writeLicelFileToBuffer } from './serializer';

export {
  newLicelProfile,
  scaleFactor,
  profileMetadata,
  profileRaw,
  isPhoton,
  isAnalog,
  isGlued,
  setMaxDistOnProfile,
} from './profile';

export {
  selectProfile,
  glue,
  glueToAnalog,
  glueToPhoton,
  setMaxDistOnFile,
  writeFileToBuffer,
} from './file';

export {
  newLicelPackFromEntries,
  newLicelPackFromZipBuffer,
  filterPack,
  filterProfilesInPack,
  packToProfilesList,
  filterProfilesList,
  selectProfiles,
  gluePack,
  gluePackToAnalog,
  gluePackToPhoton,
  setMaxDistOnPack,
  savePackToZipBuffer,
} from './pack';

export {
  str2Bool,
  str2Int,
  str2Float,
  parseTime,
  bytesToFloat64Array,
  float64ArrayToInt32Buffer,
  btoi,
  isValidFilename,
} from './utils';
