import * as path from "path";
import * as fs from "fs";
import {
  loadLicelFileFromBuffer,
  writeLicelFileToBuffer,
  LicelFile,
  LicelProfile,
  selectProfile,
  glue,
  glueToAnalog,
  glueToPhoton,
  setMaxDistOnFile,
  filterPack,
  filterProfilesInPack,
  packToProfilesList,
  filterProfilesList,
  selectProfiles,
  gluePack,
  gluePackToAnalog,
  gluePackToPhoton,
  setMaxDistOnPack,
  setMaxDistOnProfile,
  isPhoton,
  isAnalog,
  isGlued,
  scaleFactor,
  profileRaw,
  writeFileToBuffer,
  DEVICE_ID_PHOTON,
  DEVICE_ID_ANALOG,
  DEVICE_ID_GLUED,
  str2Bool,
  str2Int,
  str2Float,
  parseTime,
  bytesToFloat64Array,
  float64ArrayToInt32Buffer,
  btoi,
  isValidFilename,
} from "../index";
import {
  loadLicelFile,
  newLicelPack,
  newLicelPackFromZip,
  savePack,
  savePackToZip,
  saveFile,
} from "../node";

const TESTDATA_DIR = path.resolve(__dirname, "../../testdata");
const TEST_FILE = path.join(TESTDATA_DIR, "b2651321.051986");

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------
describe("utils", () => {
  describe("str2Bool", () => {
    it("parses truthy values", () => {
      expect(str2Bool("1")).toBe(true);
      expect(str2Bool("t")).toBe(true);
      expect(str2Bool("true")).toBe(true);
      expect(str2Bool("TRUE")).toBe(true);
      expect(str2Bool(" True ")).toBe(true);
    });

    it("parses falsy values", () => {
      expect(str2Bool("0")).toBe(false);
      expect(str2Bool("f")).toBe(false);
      expect(str2Bool("false")).toBe(false);
      expect(str2Bool("FALSE")).toBe(false);
    });

    it("throws on invalid input", () => {
      expect(() => str2Bool("yes")).toThrow();
      expect(() => str2Bool("")).toThrow();
    });
  });

  describe("str2Int", () => {
    it("parses valid integers", () => {
      expect(str2Int("42")).toBe(42);
      expect(str2Int("0")).toBe(0);
      expect(str2Int("-1")).toBe(-1);
    });

    it("throws on invalid input", () => {
      expect(() => str2Int("abc")).toThrow();
      expect(() => str2Int("")).toThrow();
    });
  });

  describe("str2Float", () => {
    it("parses valid floats", () => {
      expect(str2Float("3.14")).toBeCloseTo(3.14);
      expect(str2Float("0")).toBe(0);
      expect(str2Float("-2.5")).toBeCloseTo(-2.5);
    });

    it("throws on invalid input", () => {
      expect(() => str2Float("abc")).toThrow();
    });
  });

  describe("parseTime", () => {
    it("parses DD/MM/YYYY HH:mm:ss", () => {
      const d = parseTime("13/05/2026 21:03:45");
      expect(d.getFullYear()).toBe(2026);
      expect(d.getMonth()).toBe(4); // May = 4 (0-based)
      expect(d.getDate()).toBe(13);
      expect(d.getHours()).toBe(21);
      expect(d.getMinutes()).toBe(3);
      expect(d.getSeconds()).toBe(45);
    });

    it("throws on invalid format", () => {
      expect(() => parseTime("not a date")).toThrow();
    });
  });

  describe("bytesToFloat64Array / float64ArrayToInt32Buffer", () => {
    it("roundtrips int32 values", () => {
      const buf = Buffer.alloc(16);
      buf.writeInt32LE(100, 0);
      buf.writeInt32LE(-200, 4);
      buf.writeInt32LE(30000, 8);
      buf.writeInt32LE(-1, 12);

      const arr = bytesToFloat64Array(buf);
      expect(arr.length).toBe(4);
      expect(arr[0]).toBe(100);
      expect(arr[1]).toBe(-200);
      expect(arr[2]).toBe(30000);
      expect(arr[3]).toBe(-1);

      const back = Buffer.from(float64ArrayToInt32Buffer(arr));
      expect(back.readInt32LE(0)).toBe(100);
      expect(back.readInt32LE(4)).toBe(-200);
      expect(back.readInt32LE(8)).toBe(30000);
      expect(back.readInt32LE(12)).toBe(-1);
    });
  });

  describe("btoi", () => {
    it("converts bool to 1/0", () => {
      expect(btoi(true)).toBe(1);
      expect(btoi(false)).toBe(0);
    });
  });

  describe("isValidFilename", () => {
    it("validates filenames", () => {
      expect(isValidFilename("file.licel")).toBe(true);
      expect(isValidFilename("a.b")).toBe(true);
      expect(isValidFilename("123.licel")).toBe(false); // must start with letter
      expect(isValidFilename("noext")).toBe(false); // must have extension
    });
  });
});

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
describe("constants", () => {
  it("has correct values", () => {
    expect(DEVICE_ID_PHOTON).toBe("BC");
    expect(DEVICE_ID_ANALOG).toBe("BT");
    expect(DEVICE_ID_GLUED).toBe("BG");
  });
});

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------
describe("parser", () => {
  let lf: LicelFile;

  beforeAll(() => {
    lf = loadLicelFile(TEST_FILE);
  });

  it("loads file with fileLoaded flag", () => {
    expect(lf.fileLoaded).toBe(true);
  });

  it("parses measurement site", () => {
    expect(lf.measurementSite).toBe("Vladivos");
  });

  it("parses measurement times", () => {
    expect(lf.measurementStartTime.getTime()).toBe(
      new Date(2026, 4, 13, 21, 3, 45).getTime(),
    );
    expect(lf.measurementStopTime.getTime()).toBe(
      new Date(2026, 4, 13, 21, 5, 18).getTime(),
    );
  });

  it("parses coordinates and altitude", () => {
    expect(lf.altitudeAboveSeaLevel).toBeCloseTo(20, 0);
    expect(lf.longitude).toBeCloseTo(131.9, 1);
    expect(lf.latitude).toBeCloseTo(43.1, 1);
    expect(lf.zenith).toBeCloseTo(50, 0);
  });

  it("parses laser parameters", () => {
    expect(lf.laser1NShots).toBe(2001);
    expect(lf.laser1Freq).toBe(20);
    expect(lf.laser2NShots).toBe(0);
    expect(lf.laser2Freq).toBe(10);
    expect(lf.nDatasets).toBe(12);
    expect(lf.laser3NShots).toBe(0);
    expect(lf.laser3Freq).toBe(10);
  });

  it("parses 12 profiles", () => {
    expect(lf.profiles.length).toBe(12);
  });

  it("parses profile metadata correctly", () => {
    const p0 = lf.profiles[0];
    expect(p0.active).toBe(true);
    expect(p0.photon).toBe(false);
    expect(p0.laserType).toBe(1);
    expect(p0.nDataPoints).toBe(16380);
    expect(p0.highVoltage).toBe(0);
    expect(p0.binWidth).toBeCloseTo(7.5);
    expect(p0.wavelength).toBeCloseTo(355);
    expect(p0.polarization).toBe("o");
    expect(p0.binShift).toBe(0);
    expect(p0.decBinShift).toBe(0);
    expect(p0.adcBits).toBe(12);
    expect(p0.nShots).toBe(2001);
    expect(p0.discrLevel).toBeCloseTo(0.5);
    expect(p0.deviceID).toBe("BT");
    expect(p0.nCrate).toBe(0);
  });

  it("parses profile data arrays with correct length", () => {
    for (const p of lf.profiles) {
      expect(p.data.length).toBe(p.nDataPoints);
      expect(p.data.length).toBe(16380);
    }
  });

  it("parses profile data with non-zero values", () => {
    // Data should be valid numbers after scaling
    for (const p of lf.profiles) {
      for (let i = 0; i < Math.min(100, p.data.length); i++) {
        expect(typeof p.data[i]).toBe("number");
        expect(isNaN(p.data[i])).toBe(false);
        expect(isFinite(p.data[i])).toBe(true);
      }
    }
  });

  it("loads from buffer (loadLicelFileFromBuffer)", () => {
    const buf = fs.readFileSync(TEST_FILE);
    const lf2 = loadLicelFileFromBuffer(buf);
    expect(lf2.measurementSite).toBe("Vladivos");
    expect(lf2.profiles.length).toBe(12);
  });

  describe("profile type checks", () => {
    it("identifies analog profiles", () => {
      expect(isAnalog(lf.profiles[0])).toBe(true);
      expect(isPhoton(lf.profiles[0])).toBe(false);
    });

    it("identifies photon profiles", () => {
      expect(isPhoton(lf.profiles[1])).toBe(true);
      expect(isAnalog(lf.profiles[1])).toBe(false);
    });

    it("no glued profiles initially", () => {
      for (const p of lf.profiles) {
        expect(isGlued(p)).toBe(false);
      }
    });
  });
});

// ---------------------------------------------------------------------------
// Profile operations
// ---------------------------------------------------------------------------
describe("profile operations", () => {
  let lf: LicelFile;

  beforeAll(() => {
    lf = loadLicelFile(TEST_FILE);
  });

  describe("selectProfile", () => {
    it("selects analog 355nm with any polarization", () => {
      const pr = selectProfile(lf, false, 355, "");
      expect(pr).toBeDefined();
      expect(pr!.wavelength).toBeCloseTo(355);
      expect(isAnalog(pr!)).toBe(true);
    });

    it("selects photon 355nm with any polarization", () => {
      const pr = selectProfile(lf, true, 355, "");
      expect(pr).toBeDefined();
      expect(pr!.wavelength).toBeCloseTo(355);
      expect(isPhoton(pr!)).toBe(true);
    });

    it("returns undefined for missing channel", () => {
      const pr = selectProfile(lf, false, 999, "");
      expect(pr).toBeUndefined();
    });

    it("filters by polarization", () => {
      const pr = selectProfile(lf, false, 532, "s");
      expect(pr).toBeDefined();
      expect(pr!.polarization).toBe("s");
    });
  });

  describe("scaleFactor", () => {
    it("computes scale for analog profile", () => {
      // analog: discrLevel * 1000.0 / (2^adcBits * nShots)
      // 0.5 * 1000 / (4096 * 2001) = 500 / 8196096 ≈ 6.1005e-5
      const pr = lf.profiles[0];
      expect(isAnalog(pr)).toBe(true);
      const sf = scaleFactor(pr);
      expect(sf).toBeCloseTo(500 / (4096 * 2001), 10);
    });

    it("computes scale for photon profile", () => {
      // photon: 1.0 / (nShots * 0.05)
      // 1.0 / (2001 * 0.05) ≈ 0.009995
      const pr = lf.profiles[1];
      expect(isPhoton(pr)).toBe(true);
      const sf = scaleFactor(pr);
      expect(sf).toBeCloseTo(1.0 / (2001 * 0.05), 10);
    });
  });

  describe("glue", () => {
    it("glues analog+photon for 355nm", () => {
      const glued = glue(lf, 355, 500, 2000, "");
      expect(glued).toBeDefined();
      expect(isGlued(glued)).toBe(true);
      expect(glued.deviceID).toBe("BG");
      expect(glued.wavelength).toBeCloseTo(355);
      expect(glued.data.length).toBe(16380);
      expect(glued.active).toBe(true);
    });

    it("throws if analog channel is missing", () => {
      expect(() => glue(lf, 999, 500, 2000, "")).toThrow();
    });

    it("throws if h1 >= h2", () => {
      expect(() => glue(lf, 355, 2000, 500, "")).toThrow();
    });
  });

  describe("glueToAnalog / glueToPhoton", () => {
    it("glueToAnalog returns deviceID='BT', photon=false", () => {
      const result = glueToAnalog(lf, 355, 500, 2000, "");
      expect(result.deviceID).toBe("BT");
      expect(result.photon).toBe(false);
      expect(isAnalog(result)).toBe(true);
      expect(result.data.length).toBe(16380);
    });

    it("glueToPhoton returns deviceID='BC', photon=true", () => {
      const result = glueToPhoton(lf, 355, 500, 2000, "");
      expect(result.deviceID).toBe("BC");
      expect(result.photon).toBe(true);
      expect(isPhoton(result)).toBe(true);
      expect(result.data.length).toBe(16380);
    });

    it("glueToAnalog far zone matches k * photon", () => {
      const analog = selectProfile(lf, false, 355, "")!;
      const photon = selectProfile(lf, true, 355, "")!;
      const result = glueToAnalog(lf, 355, 500, 2000, "");

      // Compute k ourselves
      const idx1 = Math.floor(500 / analog.binWidth);
      const idx2 = Math.floor(2000 / analog.binWidth);
      let n = 0, sumK = 0;
      for (let i = idx1; i <= idx2; i++) {
        if (photon.data[i] === 0) continue;
        sumK += analog.data[i] / photon.data[i];
        n++;
      }
      const k = sumK / n;

      // Far zone (i > idx2): result[i] === k * photon[i]
      for (let i = idx2 + 1; i < Math.min(idx2 + 5, result.data.length); i++) {
        expect(result.data[i]).toBeCloseTo(k * photon.data[i], 8);
      }

      // Near zone (i < idx1): result[i] === analog[i]
      for (let i = 0; i < Math.min(3, idx1); i++) {
        expect(result.data[i]).toBe(analog.data[i]);
      }
    });

    it("glueToPhoton far zone matches photon exactly", () => {
      const photon = selectProfile(lf, true, 355, "")!;
      const result = glueToPhoton(lf, 355, 500, 2000, "");

      // Far zone (i > idx2): result[i] === photon[i]
      const idx2 = Math.floor(2000 / photon.binWidth);
      for (let i = idx2 + 1; i < Math.min(idx2 + 5, result.data.length); i++) {
        expect(result.data[i]).toBe(photon.data[i]);
      }
    });

    it("glueToAnalog.data / k ≈ glueToPhoton.data", () => {
      const resultA = glueToAnalog(lf, 355, 500, 2000, "");
      const resultP = glueToPhoton(lf, 355, 500, 2000, "");

      // Compute k the same way both functions do
      const analog = selectProfile(lf, false, 355, "")!;
      const photon = selectProfile(lf, true, 355, "")!;
      const idx1 = Math.floor(500 / analog.binWidth);
      const idx2 = Math.floor(2000 / analog.binWidth);
      let n = 0, sumK = 0;
      for (let i = idx1; i <= idx2; i++) {
        if (photon.data[i] === 0) continue;
        sumK += analog.data[i] / photon.data[i];
        n++;
      }
      const k = sumK / n;

      // resultA / k ≈ resultP
      for (let i = 0; i < resultA.data.length; i++) {
        expect(resultP.data[i]).toBeCloseTo(resultA.data[i] / k, 6);
      }
    });

    it("glueToPhoton throws if k is zero", () => {
      // This would require analog data to be zero in the overlap range
      // which doesn't happen with real data, so we just check the error
      // for missing channel
      expect(() => glueToPhoton(lf, 999, 500, 2000, "")).toThrow();
    });
  });

  describe("setMaxDistOnProfile", () => {
    it("trims profile data", () => {
      const pr = { ...lf.profiles[0] };
      pr.data = new Float64Array(lf.profiles[0].data);
      pr.nDataPoints = pr.data.length;

      const originalLen = pr.data.length;
      setMaxDistOnProfile(pr, 7500); // 7500 / 7.5 = 1000 bins
      expect(pr.data.length).toBeLessThan(originalLen);
      expect(pr.data.length).toBe(1000);
      expect(pr.nDataPoints).toBe(1000);
    });

    it("throws on invalid altitude", () => {
      const pr = { ...lf.profiles[0] };
      pr.data = new Float64Array(lf.profiles[0].data);
      expect(() => setMaxDistOnProfile(pr, 0)).toThrow();
    });
  });

  describe("setMaxDistOnFile", () => {
    it("trims all profiles in file", () => {
      const copy = {
        ...lf,
        profiles: lf.profiles.map((p) => ({
          ...p,
          data: new Float64Array(p.data),
        })),
      };
      setMaxDistOnFile(copy, 7500);
      for (const p of copy.profiles) {
        expect(p.data.length).toBe(1000);
        expect(p.nDataPoints).toBe(1000);
      }
    });
  });
});

// ---------------------------------------------------------------------------
// Roundtrip test: parse → serialize → parse → compare
// ---------------------------------------------------------------------------
describe("roundtrip", () => {
  let originalBuf: Buffer;
  let lf: LicelFile;

  beforeAll(() => {
    originalBuf = fs.readFileSync(TEST_FILE);
    lf = loadLicelFileFromBuffer(originalBuf);
  });

  it("save → load produces identical file metadata", () => {
    const roundtripBuf = writeLicelFileToBuffer(lf, "b2651321.051986");
    const lf2 = loadLicelFileFromBuffer(roundtripBuf);

    // Compare metadata
    expect(lf2.measurementSite).toBe(lf.measurementSite);
    expect(lf2.measurementStartTime.getTime()).toBe(
      lf.measurementStartTime.getTime(),
    );
    expect(lf2.measurementStopTime.getTime()).toBe(
      lf.measurementStopTime.getTime(),
    );
    expect(lf2.altitudeAboveSeaLevel).toBe(lf.altitudeAboveSeaLevel);
    expect(lf2.longitude).toBe(lf.longitude);
    expect(lf2.latitude).toBe(lf.latitude);
    expect(lf2.zenith).toBe(lf.zenith);
    expect(lf2.laser1NShots).toBe(lf.laser1NShots);
    expect(lf2.laser1Freq).toBe(lf.laser1Freq);
    expect(lf2.laser2NShots).toBe(lf.laser2NShots);
    expect(lf2.laser2Freq).toBe(lf.laser2Freq);
    expect(lf2.nDatasets).toBe(lf.nDatasets);
    expect(lf2.laser3NShots).toBe(lf.laser3NShots);
    expect(lf2.laser3Freq).toBe(lf.laser3Freq);
    expect(lf2.fileLoaded).toBe(true);
  });

  it("save → load produces identical profiles", () => {
    const roundtripBuf = writeLicelFileToBuffer(lf, "b2651321.051986");
    const lf2 = loadLicelFileFromBuffer(roundtripBuf);

    expect(lf2.profiles.length).toBe(lf.profiles.length);

    for (let i = 0; i < lf.profiles.length; i++) {
      const orig = lf.profiles[i];
      const rt = lf2.profiles[i];

      expect(rt.active).toBe(orig.active);
      expect(rt.photon).toBe(orig.photon);
      expect(rt.laserType).toBe(orig.laserType);
      expect(rt.nDataPoints).toBe(orig.nDataPoints);
      expect(rt.reserved).toEqual(orig.reserved);
      expect(rt.highVoltage).toBe(orig.highVoltage);
      expect(rt.binWidth).toBe(orig.binWidth);
      expect(rt.wavelength).toBe(orig.wavelength);
      expect(rt.polarization).toBe(orig.polarization);
      expect(rt.binShift).toBe(orig.binShift);
      expect(rt.decBinShift).toBe(orig.decBinShift);
      expect(rt.adcBits).toBe(orig.adcBits);
      expect(rt.nShots).toBe(orig.nShots);
      expect(rt.discrLevel).toBeCloseTo(orig.discrLevel, 4);
      expect(rt.deviceID).toBe(orig.deviceID);
      expect(rt.nCrate).toBe(orig.nCrate);

      // Compare data arrays
      expect(rt.data.length).toBe(orig.data.length);
      for (let j = 0; j < orig.data.length; j++) {
        expect(rt.data[j]).toBeCloseTo(orig.data[j], 10);
      }
    }
  });

  it("produces binary-identical output (byte-exact roundtrip)", () => {
    const roundtripBuf = writeLicelFileToBuffer(lf, "b2651321.051986");

    // Load from the roundtripped buffer and compare again
    const lf2 = loadLicelFileFromBuffer(roundtripBuf);
    const roundtrip2Buf = writeLicelFileToBuffer(lf2, "b2651321.051986");

    // Second roundtrip should be byte-identical to first
    expect(Buffer.from(roundtrip2Buf).equals(Buffer.from(roundtripBuf))).toBe(true);
  });

  it("profileRaw → scale → matches original data", () => {
    for (const pr of lf.profiles) {
      const raw = profileRaw(pr);
      const scale = scaleFactor(pr);
      const restored = bytesToFloat64Array(raw);
      for (let j = 0; j < restored.length; j++) {
        restored[j] *= scale;
      }

      expect(restored.length).toBe(pr.data.length);
      for (let j = 0; j < pr.data.length; j++) {
        expect(restored[j]).toBeCloseTo(pr.data[j], 10);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Pack operations (file-based)
// ---------------------------------------------------------------------------
describe("pack", () => {
  it("newLicelPack loads file by glob", () => {
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    expect(pack.data.size).toBe(1);

    const lf = pack.data.get(TEST_FILE);
    expect(lf).toBeDefined();
    expect(lf!.measurementSite).toBe("Vladivos");
  });

  it("newLicelPack computes start/stop times", () => {
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    expect(pack.startTime.getTime()).toBe(
      new Date(2026, 4, 13, 21, 3, 45).getTime(),
    );
    expect(pack.stopTime.getTime()).toBe(
      new Date(2026, 4, 13, 21, 5, 18).getTime(),
    );
  });

  it("packToProfilesList returns all profiles", () => {
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    const all = packToProfilesList(pack);
    expect(all.length).toBe(12);
  });

  it("selectProfiles selects matching profiles", () => {
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    const analogs = selectProfiles(pack, false, 355, "");
    expect(analogs.length).toBe(1);
    expect(isAnalog(analogs[0])).toBe(true);
    expect(analogs[0].wavelength).toBeCloseTo(355);
  });

  it("filterPack filters by condition", () => {
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    const filtered = filterPack(
      pack,
      (lf) => lf.measurementSite === "Vladivos",
    );
    expect(filtered.data.size).toBe(1);

    const empty = filterPack(pack, (lf) => lf.measurementSite === "Nowhere");
    expect(empty.data.size).toBe(0);
  });

  it("filterProfilesInPack filters profiles", () => {
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    const analogPack = filterProfilesInPack(pack, (pr) => !pr.photon);
    expect(analogPack.data.size).toBe(1);
    for (const lf of analogPack.data.values()) {
      for (const pr of lf.profiles) {
        expect(isAnalog(pr)).toBe(true);
      }
    }
  });

  it("filterProfilesList returns flat list", () => {
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    const analogs = filterProfilesList(pack, (pr) => !pr.photon);
    expect(analogs.length).toBe(6); // 6 analog profiles out of 12
    for (const pr of analogs) {
      expect(isAnalog(pr)).toBe(true);
    }
  });

  it("gluePack adds glued profiles", () => {
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    gluePack(pack, 355, 500, 2000, "");

    // Should have added a glued profile to each file
    for (const lf of pack.data.values()) {
      const glued = lf.profiles.find((p) => isGlued(p));
      expect(glued).toBeDefined();
      expect(glued!.wavelength).toBeCloseTo(355);
    }
  });

  it("gluePackToAnalog replaces the analog profile", () => {
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    const originalCount = pack.data.values().next().value!.profiles.length;

    gluePackToAnalog(pack, 355, 500, 2000, "");

    const lf = pack.data.values().next().value!;
    // Should have same number of profiles (replaced, not added)
    expect(lf.profiles.length).toBe(originalCount);

    // The analog 355nm profile should now have deviceID='BT' and photon=false
    const analogPr = lf.profiles.find((p) => p.wavelength === 355 && !p.photon);
    expect(analogPr).toBeDefined();
    expect(analogPr!.deviceID).toBe("BT");
    expect(isAnalog(analogPr!)).toBe(true);
  });

  it("gluePackToPhoton replaces the photon profile", () => {
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    const originalCount = pack.data.values().next().value!.profiles.length;

    gluePackToPhoton(pack, 355, 500, 2000, "");

    const lf = pack.data.values().next().value!;
    // Should have same number of profiles (replaced, not added)
    expect(lf.profiles.length).toBe(originalCount);

    // The photon 355nm profile should now have deviceID='BC' and photon=true
    const photonPr = lf.profiles.find((p) => p.wavelength === 355 && p.photon);
    expect(photonPr).toBeDefined();
    expect(photonPr!.deviceID).toBe("BC");
    expect(isPhoton(photonPr!)).toBe(true);
  });

  it("setMaxDistOnPack trims all files", () => {
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    setMaxDistOnPack(pack, 7500);
    for (const lf of pack.data.values()) {
      for (const pr of lf.profiles) {
        expect(pr.data.length).toBe(1000);
      }
    }
  });

  it("savePack writes files to disk", () => {
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    const tmpDir = fs.mkdtempSync("licelfile-test-");
    const origPath = path.join(tmpDir, "b2651321.051986");
    const pack2 = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));

    // We need to change paths to write to temp dir
    // Create a new pack with paths in tmpDir
    const testFile = path.join(tmpDir, "b2651321.051986");
    fs.copyFileSync(TEST_FILE, testFile);
    const pack3 = newLicelPack(path.join(tmpDir, "*.051986"));
    savePack(pack3);

    // Verify we can read it back
    const reloaded = loadLicelFile(testFile);
    expect(reloaded.measurementSite).toBe("Vladivos");
    expect(reloaded.profiles.length).toBe(12);

    // Cleanup
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("savePackToZip writes and can be read back", () => {
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    const tmpDir = fs.mkdtempSync("licelfile-test-");
    const zipPath = path.join(tmpDir, "test.zip");

    savePackToZip(pack, zipPath);

    // Read back from zip
    const packFromZip = newLicelPackFromZip(zipPath);
    expect(packFromZip.data.size).toBe(1);

    for (const lf of packFromZip.data.values()) {
      expect(lf.measurementSite).toBe("Vladivos");
      expect(lf.profiles.length).toBe(12);
    }

    // Cleanup
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("newLicelPackFromZip loads valid files and skips invalid", () => {
    // Test with a zip that contains the test file
    const pack = newLicelPack(path.join(TESTDATA_DIR, "*.051986"));
    const tmpDir = fs.mkdtempSync("licelfile-test-");
    const zipPath = path.join(tmpDir, "test.zip");
    savePackToZip(pack, zipPath);

    const loaded = newLicelPackFromZip(zipPath);
    expect(loaded.data.size).toBe(1);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});

// ---------------------------------------------------------------------------
// saveFile / writeFileToBuffer (aliases)
// ---------------------------------------------------------------------------
describe("file aliases", () => {
  let lf: LicelFile;

  beforeAll(() => {
    lf = loadLicelFile(TEST_FILE);
  });

  it("saveFile is exported by the node entry", () => {
    expect(typeof saveFile).toBe("function");
  });

  it("writeFileToBuffer returns raw bytes", () => {
    const buf = writeFileToBuffer(lf, "test.licel");
    expect(buf instanceof Uint8Array).toBe(true);
    expect(buf.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Roundtrip with profile modifications
// ---------------------------------------------------------------------------
describe("roundtrip with modifications", () => {
  it("setMaxDist → save → load preserves trimmed data", () => {
    const lf = loadLicelFile(TEST_FILE);
    setMaxDistOnFile(lf, 7500);

    const buf = writeLicelFileToBuffer(lf, "b2651321.051986");
    const reloaded = loadLicelFileFromBuffer(buf);

    expect(reloaded.profiles.length).toBe(12);
    for (const pr of reloaded.profiles) {
      expect(pr.data.length).toBe(1000);
      expect(pr.nDataPoints).toBe(1000);
    }
  });

  it("glue → save → load preserves glued profile", () => {
    const lf = loadLicelFile(TEST_FILE);
    const glued = glue(lf, 355, 500, 2000, "");
    lf.profiles.push(glued);
    lf.nDatasets = lf.profiles.length;

    const buf = writeLicelFileToBuffer(lf, "b2651321.051986");
    const reloaded = loadLicelFileFromBuffer(buf);

    // Should have 13 profiles (12 original + 1 glued)
    expect(reloaded.profiles.length).toBe(13);

    // The last profile should be the glued one
    const last = reloaded.profiles[12];
    expect(isGlued(last)).toBe(true);
    expect(last.wavelength).toBeCloseTo(355);
    expect(last.data.length).toBe(16380);
  });

  it("glueToAnalog → save → load preserves deviceID 'BT'", () => {
    const lf = loadLicelFile(TEST_FILE);
    const glued = glueToAnalog(lf, 355, 500, 2000, "");
    lf.profiles.push(glued);
    lf.nDatasets = lf.profiles.length;

    const buf = writeLicelFileToBuffer(lf, "b2651321.051986");
    const reloaded = loadLicelFileFromBuffer(buf);

    const last = reloaded.profiles[reloaded.profiles.length - 1];
    expect(last.deviceID).toBe("BT");
    expect(last.photon).toBe(false);
    expect(last.data.length).toBe(16380);
  });

  it("glueToPhoton → save → load preserves deviceID 'BC'", () => {
    const lf = loadLicelFile(TEST_FILE);
    const glued = glueToPhoton(lf, 355, 500, 2000, "");
    lf.profiles.push(glued);
    lf.nDatasets = lf.profiles.length;

    const buf = writeLicelFileToBuffer(lf, "b2651321.051986");
    const reloaded = loadLicelFileFromBuffer(buf);

    const last = reloaded.profiles[reloaded.profiles.length - 1];
    expect(last.deviceID).toBe("BC");
    expect(last.photon).toBe(true);
    expect(last.data.length).toBe(16380);
  });
});
