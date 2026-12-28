/** The editorial choice of the front page. Only addresses: every word shown comes from the published text or the archive. */
export const homeSelection = {
  lead: { season: 1989, round: 2, section: 2 },
  rivals: [{ season: 1975, round: 8, section: 0, sentences: 2 }, { season: 1957, round: 6, section: 0, sentences: 3 }, { season: 1975, round: 13, section: 0, sentences: 1 }, { season: 1964, round: 2, section: 0, sentences: 1 }],
  drivers: ['juan-manuel-fangio', 'jim-clark', 'jackie-stewart', 'niki-lauda', 'ayrton-senna', 'lewis-hamilton'],
  constructors: ['ferrari', 'mclaren', 'williams', 'lotus', 'brabham', 'tyrrell'],
  examples: { drivers: 'ayrton-senna', constructors: 'ferrari', circuits: 'spa-francorchamps', season: 2012 },
  season: 1991,
} as const;
