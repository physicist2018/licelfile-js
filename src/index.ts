/**
 * licelfile-js — A JavaScript library for parsing and processing Licel format data files.
 *
 * Supports reading, extracting metadata, converting binary data,
 * and round-tripping files through save/load.
 */

export { LicelFile, LicelProfile, LicelPack } from './types';

export {
  LICEL_MAX_HEADER_LEN,
  LICEL_MAX_RESERVED,
  DEVICE_ID_PHOTON,
  DEVICE_ID_ANALOG,
  DEVICE_ID_GLUED,
} from './constants';

export { loadLicelFileFromBuffer, loadLicelFile } from './parser';

export { writeLicelFileToBuffer, saveLicelFile } from './serializer';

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
  setMaxDistOnFile,
  saveFile,
  writeFileToBuffer,
} from './file';

export {
  newLicelPack,
  newLicelPackFromZip,
  filterPack,
  filterProfilesInPack,
  packToProfilesList,
  filterProfilesList,
  selectProfiles,
  gluePack,
  setMaxDistOnPack,
  savePack,
  savePackToZip,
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
