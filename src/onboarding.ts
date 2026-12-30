import { canvasPoint, handDistance } from './instruments/geometry';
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
    matches: frame => frame.hands.some(hand => hand.swipe === true)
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
    matches: frame => frame.hands.some(hand => hand.airTap === true)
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

export interface InstrumentSelectionBounds {
  left: number;
  top: number;
  width: number;
  height: number;
  columns: number;
  viewportWidth: number;
  viewportHeight: number;
}

export interface InstrumentSelectionProgress {
  hoveredIndex: number;
  dwellStartedAt: number | null;
  lastSelectedAt: number;
}

export interface InstrumentSelectionUpdate {
  progress: InstrumentSelectionProgress;
  selected?: InstrumentId;
}

export function createInitialInstrumentSelectionProgress(): InstrumentSelectionProgress {
  return { hoveredIndex: -1, dwellStartedAt: null, lastSelectedAt: Number.NEGATIVE_INFINITY };
}

/**
 * Selects against the actual responsive card-grid rectangle. This keeps the
 * camera pointer aligned with CSS object-fit:cover and the 2-column mobile grid.
 */
export function advanceInstrumentSelection(
  progress: InstrumentSelectionProgress,
  frame: GestureFrame,
  now: number,
  bounds: InstrumentSelectionBounds | null
): InstrumentSelectionUpdate {
  const hands = frame.hands;
  const pointerHand = hands.find(hand => hand.pinch)
    ?? hands.find(hand => hand.handedness === 'Right' && hand.indexExtended)
    ?? hands.find(hand => hand.indexExtended)
    ?? hands.find(hand => hand.handedness === 'Right')
    ?? hands[0];
  const pointer = pointerHand?.landmarks[8];

  if (!pointerHand || !pointer || !bounds || bounds.width <= 0 || bounds.height <= 0) {
    return { progress: { ...progress, hoveredIndex: -1, dwellStartedAt: null } };
  }

  const screenPoint = canvasPoint(
    pointer,
    bounds.viewportWidth,
    bounds.viewportHeight,
    true,
    frame.videoWidth,
    frame.videoHeight
  );
  const localX = (screenPoint.x - bounds.left) / bounds.width;
  const localY = (screenPoint.y - bounds.top) / bounds.height;
  if (localX < 0 || localX > 1 || localY < 0 || localY > 1) {
    return { progress: { ...progress, hoveredIndex: -1, dwellStartedAt: null } };
  }

  const columns = Math.max(1, Math.min(INSTRUMENTS.length, Math.round(bounds.columns)));
  const rows = Math.ceil(INSTRUMENTS.length / columns);
  const column = Math.min(columns - 1, Math.floor(localX * columns));
  const row = Math.min(rows - 1, Math.floor(localY * rows));
  const index = Math.min(INSTRUMENTS.length - 1, row * columns + column);

  if (!pointerHand.pinch) {
    return { progress: { ...progress, hoveredIndex: index, dwellStartedAt: null } };
  }

  if (index !== progress.hoveredIndex) {
    return { progress: { ...progress, hoveredIndex: index, dwellStartedAt: now } };
  }

  const dwellStartedAt = progress.dwellStartedAt ?? now;
  if (now - dwellStartedAt >= 220 && now - progress.lastSelectedAt >= 800) {
    return {
      progress: { hoveredIndex: index, dwellStartedAt: null, lastSelectedAt: now },
      selected: INSTRUMENTS[index].id
    };
  }

  return { progress: { ...progress, hoveredIndex: index, dwellStartedAt } };
}
