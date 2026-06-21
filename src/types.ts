/**
 * A single measurement profile (channel).
 *
 * Represents one channel of data in a Licel measurement:
 * either analog (`BT`), photon counting (`BC`), or glued (`BG`).
 */
export interface LicelProfile {
  /** Channel is active */
  active: boolean;
  /** Photon counting mode */
  photon: boolean;
  /** Laser type */
  laserType: number;
  /** Number of data points */
  nDataPoints: number;
  /** Reserved fields [0..2] */
  reserved: [number, number, number];
  /** High voltage */
  highVoltage: number;
  /** Bin width in meters */
  binWidth: number;
  /** Wavelength in nm */
  wavelength: number;
  /** Polarization string (e.g. "o", "p", "s") */
  polarization: string;
  /** Bin shift */
  binShift: number;
  /** Dec bin shift */
  decBinShift: number;
  /** ADC bits */
  adcBits: number;
  /** Number of shots */
  nShots: number;
  /** Discrimination level */
  discrLevel: number;
  /** Device ID: "BC" (photon), "BT" (analog), "BG" (glued) */
  deviceID: string;
  /** Crate number */
  nCrate: number;
  /** Scaled data values (float64) */
  data: Float64Array;
}

/**
 * A single Licel measurement file.
 *
 * Contains metadata about the measurement site, timing, lasers,
 * and a list of profiles (channels) with their data.
 */
export interface LicelFile {
  /** Measurement location */
  measurementSite: string;
  /** Measurement start time */
  measurementStartTime: Date;
  /** Measurement stop time */
  measurementStopTime: Date;
  /** Lidar altitude above sea level (meters) */
  altitudeAboveSeaLevel: number;
  /** Longitude (degrees) */
  longitude: number;
  /** Latitude (degrees) */
  latitude: number;
  /** Zenith angle (degrees) */
  zenith: number;
  /** Laser 1 shot count */
  laser1NShots: number;
  /** Laser 1 frequency (Hz) */
  laser1Freq: number;
  /** Laser 2 shot count */
  laser2NShots: number;
  /** Laser 2 frequency (Hz) */
  laser2Freq: number;
  /** Number of datasets (profiles) */
  nDatasets: number;
  /** Laser 3 shot count */
  laser3NShots: number;
  /** Laser 3 frequency (Hz) */
  laser3Freq: number;
  /** Whether the file was successfully loaded */
  fileLoaded: boolean;
  /** List of measurement profiles */
  profiles: LicelProfile[];
}

/**
 * A collection of Licel files (a measurement session).
 */
export interface LicelPack {
  /** Earliest measurement start time */
  startTime: Date;
  /** Latest measurement stop time */
  stopTime: Date;
  /** Files keyed by filename */
  data: Map<string, LicelFile>;
  /** Deflate level for zip (0 = default, 1-9) */
  zipCompressionLevel: number;
}
