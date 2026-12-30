import { handDistance } from './instruments/geometry';
import { INSTRUMENTS } from './instruments/instruments';
import type { GestureFrame, InstrumentId } from './types';

export interface GestureInstruction {
  readonly id: string;
  readonly title: string;
  readonly faTitle: string;
  readonly instruction: string;
  readonly faInstruction: string;
  readonly matches: (frame: GestureFrame) => boolean;
}

export const calibrationSteps: readonly GestureInstruction[] = [
  {
    id: 'one-hand',
    title: 'One hand',
    faTitle: 'یک دست',
    instruction: 'Bring one hand into the camera frame.',
    faInstruction: 'یک دست را وارد کادر دوربین کنید.',
    matches: frame => frame.hands.length >= 1
  },
  {
    id: 'both-hands',
    title: 'Both hands',
    faTitle: 'هر دو دست',
    instruction: 'Bring both hands into the camera frame.',
    faInstruction: 'هر دو دست را وارد کادر دوربین کنید.',
    matches: frame => frame.hands.length >= 2
  },
  {
    id: 'open-palm',
    title: 'Open palm',
    faTitle: 'کف دست باز',
    instruction: 'Extend all four fingers into an open palm.',
    faInstruction: 'هر چهار انگشت را باز کنید و کف دست را نشان دهید.',
    matches: frame => frame.hands.some(hand => hand.openPalm)
  },
  {
    id: 'fist',
    title: 'Make a fist',
    faTitle: 'مشت کردن',
    instruction: 'Close one hand into a deliberate fist.',
    faInstruction: 'یکی از دست‌ها را به شکل مشت ببندید.',
    matches: frame => frame.hands.some(hand => hand.fist)
  },
  {
    id: 'pinch',
    title: 'Pinch',
    faTitle: 'نیشگون',
    instruction: 'Bring your thumb and index finger together.',
    faInstruction: 'انگشت شست و اشاره را به هم نزدیک کنید.',
    matches: frame => frame.hands.some(hand => hand.pinch)
  },
  {
    id: 'hands-apart',
    title: 'Hands apart',
    faTitle: 'فاصله دو دست',
    instruction: 'Move both hands apart until they are clearly separated.',
    faInstruction: 'هر دو دست را از هم دور کنید تا فاصله مشخصی ایجاد شود.',
    matches: frame => frame.hands.length >= 2 && handDistance(frame.hands[0], frame.hands[1]) > 0.22
  }
];

export const academySteps: readonly GestureInstruction[] = [
  {
    id: 'pinch',
    title: 'Pinch',
    faTitle: 'نیشگون',
    instruction: 'Bring your thumb and index finger together.',
    faInstruction: 'انگشت شست و اشاره را به هم نزدیک کنید.',
    matches: frame => frame.hands.some(hand => hand.pinch)
  },
  {
    id: 'release',
    title: 'Release',
    faTitle: 'رها کردن',
    instruction: 'Open the pinch while keeping at least one hand in view.',
    faInstruction: 'نیشگون را باز کنید و دست را در کادر نگه دارید.',
    matches: frame => frame.hands.length > 0 && frame.hands.every(hand => !hand.pinch)
  },
  {
    id: 'swipe',
    title: 'Swipe',
    faTitle: 'حرکت سریع',
    instruction: 'Move one hand quickly in any direction.',
    faInstruction: 'یکی از دست‌ها را در هر جهتی سریع حرکت دهید.',
    matches: frame => frame.hands.some(hand => Math.abs(hand.velocity.x) > 0.45 || Math.abs(hand.velocity.y) > 0.45)
  },
  {
    id: 'grab',
    title: 'Grab',
    faTitle: 'گرفتن',
    instruction: 'Close one hand into a deliberate fist.',
    faInstruction: 'یکی از دست‌ها را به شکل مشت ببندید.',
    matches: frame => frame.hands.some(hand => hand.fist)
  },
  {
    id: 'open-palm',
    title: 'Open palm',
    faTitle: 'کف دست باز',
    instruction: 'Extend all four fingers on one hand.',
    faInstruction: 'هر چهار انگشت یک دست را باز کنید.',
    matches: frame => frame.hands.some(hand => hand.openPalm)
  },
  {
    id: 'hand-distance',
    title: 'Hand distance',
    faTitle: 'فاصله دست‌ها',
    instruction: 'Move both hands apart.',
    faInstruction: 'هر دو دست را از هم دور کنید.',
    matches: frame => frame.hands.length >= 2 && handDistance(frame.hands[0], frame.hands[1]) > 0.2
  },
  {
    id: 'wrist-angle',
    title: 'Wrist angle',
    faTitle: 'زاویه مچ',
    instruction: 'Tilt your hand sideways until its wrist angle changes clearly.',
    faInstruction: 'دست را به پهلو بچرخانید تا زاویه مچ به‌وضوح تغییر کند.',
    matches: frame => frame.hands.some(hand => Math.abs(hand.wristRotation) > 0.35)
  },
  {
    id: 'air-tap',
    title: 'Air tap',
    faTitle: 'ضربه در هوا',
    instruction: 'Move your hand downward while keeping your index finger extended.',
    faInstruction: 'در حالی که انگشت اشاره باز است، دست را به سمت پایین حرکت دهید.',
    matches: frame => frame.hands.some(hand => hand.velocity.y > 0.55 && hand.indexExtended)
  }
];

export type OnboardingStage = 'calibration' | 'academy' | 'selector';

export interface OnboardingProgress {
  stage: OnboardingStage;
  calibrationStep: number;
  academyStep: number;
}

export function createInitialOnboardingProgress(): OnboardingProgress {
  return { stage: 'calibration', calibrationStep: 0, academyStep: 0 };
}

/**
 * Advances only the currently active instruction. Completion is represented by
 * a step index equal to the instruction count; the caller owns the short visual
 * completion pause before entering the next stage.
 */
export function advanceOnboarding(progress: OnboardingProgress, frame: GestureFrame): OnboardingProgress {
  if (progress.stage === 'calibration') {
    const activeStep = calibrationSteps[progress.calibrationStep];
    if (!activeStep || !activeStep.matches(frame)) return progress;
    return { ...progress, calibrationStep: progress.calibrationStep + 1 };
  }

  if (progress.stage === 'academy') {
    const activeStep = academySteps[progress.academyStep];
    if (!activeStep || !activeStep.matches(frame)) return progress;
    return { ...progress, academyStep: progress.academyStep + 1 };
  }

  return progress;
}

export function getNextOnboardingStage(progress: OnboardingProgress): OnboardingStage | null {
  if (progress.stage === 'calibration' && progress.calibrationStep >= calibrationSteps.length) return 'academy';
  if (progress.stage === 'academy' && progress.academyStep >= academySteps.length) return 'selector';
  return null;
}

export function enterNextOnboardingStage(progress: OnboardingProgress): OnboardingProgress {
  const nextStage = getNextOnboardingStage(progress);
  return nextStage ? { ...progress, stage: nextStage } : progress;
}

export interface InstrumentSelectionProgress {
  hoveredIndex: number;
  dwellFrames: number;
  lastSelectedAt: number;
}

export interface InstrumentSelectionUpdate {
  progress: InstrumentSelectionProgress;
  selected?: InstrumentId;
}

export function createInitialInstrumentSelectionProgress(): InstrumentSelectionProgress {
  return { hoveredIndex: 0, dwellFrames: 0, lastSelectedAt: 0 };
}

/** Mirrors the existing index-point + pinch-and-hold instrument selector. */
export function advanceInstrumentSelection(
  progress: InstrumentSelectionProgress,
  frame: GestureFrame,
  now: number
): InstrumentSelectionUpdate {
  const hands = frame.hands;
  const pointerHand = hands.find(hand => hand.handedness === 'Right') ?? hands[1] ?? hands[0];
  const pointer = pointerHand?.landmarks[8];

  if (!pointerHand || !pointer) {
    return { progress: { ...progress, dwellFrames: 0 } };
  }

  const x = 1 - pointer.x;
  const y = pointer.y;
  const column = Math.min(2, Math.max(0, Math.floor(x * 3)));
  const row = y > 0.48 ? 1 : 0;
  const index = Math.min(INSTRUMENTS.length - 1, row * 3 + column);

  if (!pointerHand.pinch) {
    return { progress: { ...progress, hoveredIndex: index, dwellFrames: 0 } };
  }

  const dwellFrames = index === progress.hoveredIndex ? progress.dwellFrames + 1 : 0;
  if (dwellFrames > 8 && now - progress.lastSelectedAt > 900) {
    return {
      progress: { hoveredIndex: index, dwellFrames: 0, lastSelectedAt: now },
      selected: INSTRUMENTS[index].id
    };
  }

  return { progress: { ...progress, hoveredIndex: index, dwellFrames } };
}
