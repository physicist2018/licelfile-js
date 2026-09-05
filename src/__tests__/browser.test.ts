import * as path from "path";
import * as fs from "fs";
import * as vm from "vm";
import { build } from "esbuild";

const TESTDATA_DIR = path.resolve(__dirname, "../../testdata");
const TEST_FILE = path.join(TESTDATA_DIR, "b2651321.051986");

/**
 * Bundles the browser-safe entry point for the browser platform and executes
 * it inside a VM context that has NO Node.js globals (no Buffer, process,
 * require). This proves the core library can run in a browser.
 */
describe("browser compatibility", () => {
  let Lice: any;

  beforeAll(async () => {
    const result = await build({
      entryPoints: [path.resolve(__dirname, "../index.ts")],
      bundle: true,
      platform: "browser",
      format: "iife",
      globalName: "Lice",
      write: false,
    });

    const code = result.outputFiles[0].text;

    const sandbox: Record<string, any> = {
      TextEncoder,
      TextDecoder,
    };
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);

    // Sanity check: this is a non-Node environment.
    expect((sandbox as any).Buffer).toBeUndefined();
    expect((sandbox as any).process).toBeUndefined();
    expect((sandbox as any).require).toBeUndefined();

    Lice = sandbox.Lice;
    expect(Lice).toBeDefined();
  });

  it("parses and round-trips a file without Node globals", () => {
    const data = new Uint8Array(fs.readFileSync(TEST_FILE));

    const lf = Lice.loadLicelFileFromBuffer(data);
    expect(lf.measurementSite).toBe("Vladivos");
    expect(lf.nDatasets).toBe(12);
    expect(lf.profiles.length).toBe(12);
    expect(lf.profiles[0].data.length).toBe(16380);

    const out = Lice.writeLicelFileToBuffer(lf, "b2651321.051986");
    expect(ArrayBuffer.isView(out)).toBe(true);
    expect(out.length).toBeGreaterThan(0);

    const reloaded = Lice.loadLicelFileFromBuffer(out);
    expect(reloaded.measurementSite).toBe(lf.measurementSite);
    expect(reloaded.profiles.length).toBe(lf.profiles.length);
    expect(reloaded.profiles[0].data[0]).toBeCloseTo(lf.profiles[0].data[0], 10);
  });

  it("builds and reads packs from in-memory zip archives", () => {
    const data = new Uint8Array(fs.readFileSync(TEST_FILE));

    const pack = Lice.newLicelPackFromEntries([["b2651321.051986", data]]);
    expect(pack.data.size).toBe(1);

    const zip = Lice.savePackToZipBuffer(pack);
    expect(ArrayBuffer.isView(zip)).toBe(true);
    expect(zip.length).toBeGreaterThan(0);

    const restored = Lice.newLicelPackFromZipBuffer(zip);
    expect(restored.data.size).toBe(1);
    for (const lf of restored.data.values()) {
      expect(lf.measurementSite).toBe("Vladivos");
      expect(lf.profiles.length).toBe(12);
    }
  });
});
