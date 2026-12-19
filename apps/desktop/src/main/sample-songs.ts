import { createSong, type NewSongInput, type Song } from '@churchslide/core';

/** Public-domain hymns for trying the app in development. Never added in the packaged app. */
const SAMPLES: NewSongInput[] = [
  {
    title: 'Amazing Grace',
    authors: ['John Newton'],
    copyright: 'Public domain',
    sections: [
      {
        kind: 'verse',
        label: 'Verse 1',
        slides: [
          'Amazing grace, how sweet the sound\nThat saved a wretch like me',
          'I once was lost, but now am found\nWas blind, but now I see',
        ],
      },
      {
        kind: 'verse',
        label: 'Verse 2',
        slides: [
          "'Twas grace that taught my heart to fear\nAnd grace my fears relieved",
          'How precious did that grace appear\nThe hour I first believed',
        ],
      },
      {
        kind: 'verse',
        label: 'Verse 3',
        slides: [
          'Through many dangers, toils and snares\nI have already come',
          "'Tis grace has brought me safe thus far\nAnd grace will lead me home",
        ],
      },
    ],
  },
  {
    title: 'Blessed Assurance',
    authors: ['Fanny Crosby'],
    copyright: 'Public domain',
    sections: [
      {
        kind: 'verse',
        label: 'Verse 1',
        slides: [
          'Blessed assurance, Jesus is mine\nOh, what a foretaste of glory divine',
          'Heir of salvation, purchase of God\nBorn of His Spirit, washed in His blood',
        ],
      },
      {
        kind: 'chorus',
        label: 'Chorus',
        slides: [
          'This is my story, this is my song\nPraising my Savior all the day long',
          'This is my story, this is my song\nPraising my Savior all the day long',
        ],
      },
      {
        kind: 'verse',
        label: 'Verse 2',
        slides: [
          'Perfect submission, perfect delight\nVisions of rapture now burst on my sight',
          'Angels descending bring from above\nEchoes of mercy, whispers of love',
        ],
      },
    ],
  },
  {
    title: 'Holy, Holy, Holy',
    authors: ['Reginald Heber'],
    copyright: 'Public domain',
    sections: [
      {
        kind: 'verse',
        label: 'Verse 1',
        slides: [
          'Holy, holy, holy! Lord God Almighty!\nEarly in the morning our song shall rise to Thee',
          'Holy, holy, holy! Merciful and mighty!\nGod in three Persons, blessed Trinity!',
        ],
      },
      {
        kind: 'verse',
        label: 'Verse 2',
        slides: [
          'Holy, holy, holy! All the saints adore Thee\nCasting down their golden crowns around the glassy sea',
        ],
      },
    ],
  },
];

/** Sample songs whose titles are not in the library yet. */
export function sampleSongs(existingTitles: readonly string[], now: Date): Song[] {
  const taken = new Set(existingTitles.map((title) => title.toLowerCase()));
  return SAMPLES.filter((sample) => !taken.has(sample.title.toLowerCase())).map((sample) => {
    const song = createSong(sample, now);
    // Blessed Assurance: sing the chorus after every verse.
    if (sample.title === 'Blessed Assurance') {
      const [v1, chorus, v2] = song.sections.map((section) => section.id);
      if (v1 && chorus && v2) {
        song.arrangements = song.arrangements.map((a) => ({
          ...a,
          sequence: [v1, chorus, v2, chorus],
        }));
      }
    }
    return song;
  });
}
