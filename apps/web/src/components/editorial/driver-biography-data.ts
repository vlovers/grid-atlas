import { cache } from 'react';
import { readBiography, type BiographyFile } from './driver-biography-bundle';

/** One file a driver; the folder holds approved biographies only, and a private preview is a separate copy of the site. */
export const driverBiography = cache(async (driver: string) => {
  if (!/^[a-z0-9-]+$/.test(driver)) return null;
  try { return readBiography((await import(`./driver-biographies/${driver}.json`)).default as BiographyFile, driver, process.env.GRID_ATLAS_BIOGRAPHY_PREVIEW === 'true'); } catch { return null; }
});
