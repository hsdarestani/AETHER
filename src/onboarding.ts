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
  readonly stableMs?: number;
  readonly pulse?: boolean;
}

export const calibrationSteps: readonly GestureInstruction[] = [
  {
    id: 'one-hand',
    title: 'One hand',
    faTitle: 'یک دست',
    instruction: 'Bring one hand into the camera frame.',
    faInstruction: 'یک دست را وارد کادر دوربین کنید.',
    matches: frame => frame.hands.length >= 1,
    stableMs: 180
  },
  {
    id: 'open-palm',
    title: 'Open palm',
    faTitle: 'کف دست باز',
    instruction: 'Show an open palm and hold it comfortably in the highlighted area.',
    faInstruction: 'کف دست را باز کنید و در محدوده مشخص‌شده راحت نگه دارید.',
    matches: frame => frame.hands.some(hand => hand.openPalm),
    stableMs: 240
  },
  {
    id: 'pinch',
    title: 'Pinch sensitivity',
    faTitle: 'حساسیت نیشگون',
    instruction: 'Touch your thumb and index finger together once.',
    faInstruction: 'انگشت شست و اشاره را یک‌بار به هم برسانید.',
    matches: frame => frame.hands.some(hand => hand.pinch),
    stableMs: 80
  },
  {
    id: 'air-tap',
    title: 'Air tap',
    faTitle: 'ضربه در هوا',
    instruction: 'Tap downward once with your extended index finger.',
    faInstruction: 'با انگشت اشاره باز، یک‌بار به سمت پایین ضربه بزنید.',
    matches: frame => frame.hands.some(hand => hand.airTap === true),
    pulse: true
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
    matches: frame => frame.hands.some(hand => hand.swipe === true),
    pulse: true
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
    matches: frame => frame.hands.some(hand => hand.airTap === true),
    pulse: true
  }
];

export type OnboardingStage = 'calibration' | 'academy' | 'selector';

export interface OnboardingProgress {
  stage: OnboardingStage;
  calibrationStep: number;
  academyStep: number;
  candidateSince: number | null;
}

export function createInitialOnboardingProgress(): OnboardingProgress {
  return { stage: 'calibration', calibrationStep: 0, academyStep: 0, candidateSince: null };
}

/**
 * Advances only the currently active instruction. Completion is represented by
 * a step index equal to the instruction count; the caller owns the short visual
 * completion pause before entering the next stage.
 */
export function advanceOnboarding(progress: OnboardingProgress, frame: GestureFrame, now = frame.timestamp || 0): OnboardingProgress {
  if (progress.stage === 'calibration') {
    const activeStep = calibrationSteps[progress.calibrationStep];
    if (!activeStep || !activeStep.matches(frame)) return progress.candidateSince === null ? progress : { ...progress, candidateSince: null };
    if (activeStep.pulse) return { ...progress, calibrationStep: progress.calibrationStep + 1, candidateSince: null };
    const candidateSince = progress.candidateSince ?? now;
    if (now - candidateSince < (activeStep.stableMs ?? 120)) return { ...progress, candidateSince };
    return { ...progress, calibrationStep: progress.calibrationStep + 1, candidateSince: null };
  }

  if (progress.stage === 'academy') {
    const activeStep = academySteps[progress.academyStep];
    if (!activeStep || !activeStep.matches(frame)) return progress.candidateSince === null ? progress : { ...progress, candidateSince: null };
    if (activeStep.pulse) return { ...progress, academyStep: progress.academyStep + 1, candidateSince: null };
    const candidateSince = progress.candidateSince ?? now;
    if (now - candidateSince < (activeStep.stableMs ?? 100)) return { ...progress, candidateSince };
    return { ...progress, academyStep: progress.academyStep + 1, candidateSince: null };
  }

  return progress;
}

export function getNextOnboardingStage(progress: OnboardingProgress): OnboardingStage | null {
  if (progress.stage === 'calibration' && progress.calibrationStep >= calibrationSteps.length) return 'selector';
  if (progress.stage === 'academy' && progress.academyStep >= academySteps.length) return 'selector';
  return null;
}

export function enterNextOnboardingStage(progress: OnboardingProgress): OnboardingProgress {
  const nextStage = getNextOnboardingStage(progress);
  return nextStage ? { ...progress, stage: nextStage, candidateSince: null } : progress;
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
