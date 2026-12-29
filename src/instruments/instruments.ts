import type { InstrumentDefinition } from '../types';

export const INSTRUMENTS: InstrumentDefinition[] = [
  { id: 'strings', number: '01', name: 'AETHER Strings', faName: 'رشته‌های اتر', description: 'Stretch, release, and pluck strings suspended in your space.', hint: 'Pinch with both hands, pull apart, release, then cross the line.', accent: '#a8e8f1' },
  { id: 'piano', number: '02', name: 'Air Piano', faName: 'پیانوی هوا', description: 'Tap a spatial keyboard with deliberate fingertips.', hint: 'Extend your index finger and tap down on a key.', accent: '#d9dde1' },
  { id: 'drums', number: '03', name: 'Air Drums', faName: 'درامز هوا', description: 'Strike a percussion field with both hands.', hint: 'Drive your index finger downward through a drum zone.', accent: '#f0b37e' },
  { id: 'theremin', number: '04', name: 'Theremin', faName: 'ترمین', description: 'Shape continuous pitch and volume with both hands.', hint: 'Right hand sweeps pitch. Left hand raises volume.', accent: '#d3b7ff' },
  { id: 'synth', number: '05', name: 'Air Synth', faName: 'سینت هوایی', description: 'Pinch into a responsive field of pitch and filters.', hint: 'Pinch to sound. Height opens the filter.', accent: '#8bb8ff' },
  { id: 'conductor', number: '06', name: 'Air Conductor', faName: 'رهبر هوا', description: 'Conduct procedural layers through motion and openness.', hint: 'Open your palms to add layers. Close to release them.', accent: '#a4e6b3' }
];

export const instrumentById = (id: string) => INSTRUMENTS.find(i => i.id === id) ?? INSTRUMENTS[0];
