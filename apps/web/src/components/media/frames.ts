/** The frames of the site: width / height, or null where the whole photograph is shown. The acceptance page of the media library reads the same numbers. */
export const FRAMES = {
  'driver-cover': null, 'team-cover': null, 'race-cover': null, 'season-cover': null, 'story-cover': null, text: null, viewer: null,
  'circuit-cover': 2.4, gallery: 4 / 3, archive: 4 / 3,
  'home-lead': 770 / 414, 'home-big': 1.6, 'home-rest': 4 / 3, 'home-face': 3 / 4, 'home-season': 16 / 9,
  'catalogue-driver': 4 / 5, 'catalogue-team': 4 / 3,
} as const;
