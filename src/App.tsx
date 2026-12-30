import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CameraCanvas } from './components/CameraCanvas';
import { AudioEngine } from './audio/AudioEngine';
import { GestureEngine } from './gesture/GestureEngine';
import { canvasPoint, nearestSegmentDistance } from './instruments/geometry';
import {
  advanceInstrumentSelection,
  advanceOnboarding,
  academySteps,
  calibrationSteps,
  createInitialInstrumentSelectionProgress,
  createInitialOnboardingProgress,
  enterNextOnboardingStage,
  getNextOnboardingStage,
  type GestureInstruction,
  type InstrumentSelectionBounds
} from './onboarding';
import { INSTRUMENTS, instrumentById } from './instruments/instruments';
import type { AppStage, GestureFrame, InstrumentId, Language, Point3D } from './types';
import './styles.css';

const audio = new AudioEngine();
const gestures = new GestureEngine();
function App() {
  const [language, setLanguage] = useState<Language>('en');
  const [stage, setStage] = useState<AppStage>('entry');
  const [frame, setFrame] = useState<GestureFrame | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [initializing, setInitializing] = useState(false);
  const [calibrationStep, setCalibrationStep] = useState(0);
  const [academyStep, setAcademyStep] = useState(0);
  const [selected, setSelected] = useState<InstrumentId>('strings');
  const [hoveredInstrument, setHoveredInstrument] = useState(0);
  const [strings, setStrings] = useState<Array<{ a: Point3D; b: Point3D; createdAt: number }>>([]);
  const [diagnostic, setDiagnostic] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<GestureFrame | null>(null);
  const draftRef = useRef<{ a: Point3D; b: Point3D; startedAt: number } | null>(null);
  const lastTriggerRef = useRef(new Map<string, number>());
  const onboardingRef = useRef(createInitialOnboardingProgress());
  const selectionRef = useRef(createInitialInstrumentSelectionProgress());
  const selectorBoundsRef = useRef<InstrumentSelectionBounds | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const transitionScheduledRef = useRef(false);

  const t = (en: string, fa: string) => language === 'fa' ? fa : en;
  const currentInstrument = useMemo(() => instrumentById(selected), [selected]);
  const updateSelectorBounds = useCallback((bounds: InstrumentSelectionBounds | null) => {
    selectorBoundsRef.current = bounds;
  }, []);

  const skipAcademy = () => {
    if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = null;
    transitionScheduledRef.current = false;
    onboardingRef.current = { ...onboardingRef.current, stage: 'selector' };
    setStage('selector');
  };

  const attachVideo = useCallback((video: HTMLVideoElement) => {
    videoRef.current = video;
    if (streamRef.current && video.srcObject !== streamRef.current) {
      video.srcObject = streamRef.current;
      video.play().catch(() => undefined);
    }
    if (gestures.status.modelReady) gestures.start(video);
  }, []);

  const unlockExperience = async () => {
    setInitializing(true); setCameraError('');
    try {
      await audio.unlock();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: window.matchMedia('(max-width: 760px)').matches
         ? { facingMode: 'user', width: { ideal: 640, max: 640 }, height: { ideal: 480, max: 480 }, frameRate: { ideal: 30, max: 30 } }
         : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      try { await gestures.initialize(); } catch (error) {
        const detail = error instanceof Error ? error.message : 'Hand model initialization failed';
        setFrame({ hands: [], timestamp: performance.now(), fps: 0, inputLatencyMs: 0, modelReady: false, error: detail });
      }
      setStage('calibration');
    } catch (error) {
      const message = error instanceof DOMException && error.name === 'NotAllowedError' ? t('Camera permission is required to enter the instrument.', 'برای ورود به ساز، دسترسی دوربین لازم است.') : error instanceof Error ? error.message : t('Camera could not be started.', 'دوربین شروع نشد.');
      setCameraError(message);
    } finally { setInitializing(false); }
  };

  useEffect(() => {
    const off = gestures.onFrame(next => { frameRef.current = next; setFrame(next); });
    return () => {
      off();
      gestures.stop();
      streamRef.current?.getTracks().forEach(track => track.stop());
      if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
      audio.stopTheremin();
      audio.stopConductor();
    };
  }, []);

  const triggerOnce = (key: string, delay: number, action: () => void) => {
    const now = performance.now(); const previous = lastTriggerRef.current.get(key) ?? 0;
    if (now - previous > delay) { lastTriggerRef.current.set(key, now); action(); }
  };

  useEffect(() => {
    if (!frame || stage === 'entry') return;
    const hands = frame.hands;
    const left = hands.find(h => h.handedness === 'Left') ?? hands[0];
    const right = hands.find(h => h.handedness === 'Right') ?? hands[1] ?? hands[0];
    const both = hands.length >= 2;
    const screenPosition = (hand: GestureFrame['hands'][number]) => {
      const point = canvasPoint(hand.landmarks[8], window.innerWidth, window.innerHeight, true, frame.videoWidth, frame.videoHeight);
      return {
        x: Math.min(.999, Math.max(0, point.x / window.innerWidth)),
        y: Math.min(.999, Math.max(0, point.y / window.innerHeight))
      };
    }
    if (stage === 'calibration' || stage === 'academy') {
      const current = onboardingRef.current;
      if (current.stage !== stage) onboardingRef.current = { ...current, stage };
      const progress = advanceOnboarding(onboardingRef.current, frame);
      if (progress !== onboardingRef.current) {
        onboardingRef.current = progress;
        setCalibrationStep(progress.calibrationStep);
        setAcademyStep(progress.academyStep);

        const nextStage = getNextOnboardingStage(progress);
        if (nextStage && !transitionScheduledRef.current) {
          transitionScheduledRef.current = true;
          transitionTimerRef.current = window.setTimeout(() => {
            onboardingRef.current = enterNextOnboardingStage(onboardingRef.current);
            transitionScheduledRef.current = false;
            transitionTimerRef.current = null;
            setStage(nextStage);
          }, nextStage === 'academy' ? 650 : 700);
        }
      }
      return;
    }
    if (stage === 'selector') {
      const selection = advanceInstrumentSelection(selectionRef.current, frame, performance.now(), selectorBoundsRef.current);
      selectionRef.current = selection.progress;
      setHoveredInstrument(selection.progress.hoveredIndex);
      if (selection.selected) {
        setSelected(selection.selected);
        setStage('performance');
      }
      return;
    }
    if (stage === 'performance') {
      if (hands.some(h => h.openPalm && h.velocity.y < -.35)) { setStage('selector'); return; }
      if (!soundOn) return;
      if (selected === 'strings') {
        const firstHand = left ?? hands[0];
        const secondHand = right !== firstHand ? right : hands.find(hand => hand !== firstHand);
        const bothPinching = Boolean(both && firstHand && secondHand && firstHand !== secondHand && firstHand.pinch && secondHand.pinch);

        if (bothPinching && firstHand && secondHand && !draftRef.current) {
          draftRef.current = { a: firstHand.landmarks[8], b: secondHand.landmarks[8], startedAt: performance.now() };
        }
        if (draftRef.current && bothPinching && firstHand && secondHand) {
          draftRef.current = { ...draftRef.current, a: firstHand.landmarks[8], b: secondHand.landmarks[8] };
        }
        if (draftRef.current && !bothPinching) {
          const draft = draftRef.current;
          if (Math.hypot(draft.a.x-draft.b.x, draft.a.y-draft.b.y) > .08) {
            setStrings(value => [...value.slice(-11), { a: draft.a, b: draft.b, createdAt: performance.now() }]);
          }
          draftRef.current = null;
        }
        strings.forEach((line, index) => {
          if (hands.some(hand => hand.indexExtended && hand.swipe === true && nearestSegmentDistance(
            {x: hand.landmarks[8].x, y: hand.landmarks[8].y},
            {x:line.a.x,y:line.a.y},
            {x:line.b.x,y:line.b.y}
          ) < .055)) {
            triggerOnce(`string-${index}`, 180, () => audio.note(48 + Math.round((1 - Math.hypot(line.a.x-line.b.x, line.a.y-line.b.y)) * 30), .72, 'strings', .8));
          }
        });
      } else if (selected === 'piano') {
        hands.forEach((hand, index) => {
          if (hand.indexExtended && hand.airTap === true) {
            const { x } = screenPosition(hand);
            const key = Math.min(11, Math.max(0, Math.floor(x * 12)));
            triggerOnce(`piano-${index}-${key}`, 110, () => audio.note(60 + key, Math.min(1, .5 + Math.max(.25, hand.velocity.y) / 2), 'piano'));
          }
        });
      } else if (selected === 'drums') {
        hands.forEach((hand, index) => {
          if (hand.indexExtended && hand.airTap === true) {
            const { x, y } = screenPosition(hand);
            const kind = y > .64 ? 36 : x < .33 ? 42 : x > .66 ? 46 : 38;
            triggerOnce(`drum-${index}`, 100, () => audio.note(kind, Math.min(1, .45 + Math.max(.25, hand.velocity.y) / 2), 'drums'));
          }
        });
      } else if (selected === 'theremin') {
        const pitchHand = right ?? hands[0]; const volumeHand = left ?? hands[1];
        if (pitchHand && volumeHand) {
          const pitchPoint = screenPosition(pitchHand);
          const volumePoint = screenPosition(volumeHand);
          audio.updateTheremin(160 + pitchPoint.x * 780, Math.max(0, 1 - volumePoint.y), pitchHand.velocity.x);
        }
      } else if (selected === 'synth') {
        hands.forEach((hand, index) => { if (hand.pinch) { const { x } = screenPosition(hand); const scale = [0,2,4,7,9,12]; const note = 60 + scale[Math.min(scale.length-1, Math.floor(x * scale.length))]; triggerOnce(`synth-${index}`, 180, () => audio.note(note, .6 + hand.pinchStrength * .35, 'synth', .42)); } });
      } else if (selected === 'conductor') {
        const open = hands.filter(h => h.openPalm).length; const closed = hands.filter(h => h.fist).length;
        if (open && !closed) audio.startConductor(70 + Math.round(Math.abs((right?.velocity.x ?? 0)) * 35), Math.min(1, .45 + open * .2));
        if (closed || !hands.length) audio.stopConductor();
      }
    }
  }, [frame, stage, selected, strings, soundOn]);

  const drawLayer = useCallback((ctx: CanvasRenderingContext2D, width: number, height: number) => {
    if (stage !== 'performance') return;
    ctx.save();
    const p = (point: Point3D) => canvasPoint(point, width, height, true, frame?.videoWidth, frame?.videoHeight);
    if (selected === 'strings') {
      ctx.lineWidth = Math.max(2, width / 900); ctx.shadowBlur = 12; ctx.shadowColor = '#a8e8f1'; ctx.strokeStyle = 'rgba(190,245,255,.92)';
      strings.forEach(line => { const a=p(line.a), b=p(line.b); ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke(); ctx.shadowBlur=0; ctx.fillStyle='rgba(225,252,255,.95)'; ctx.beginPath(); ctx.arc(a.x,a.y,5,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(b.x,b.y,5,0,Math.PI*2); ctx.fill(); ctx.shadowBlur=12; });
      if (draftRef.current) { const a=p(draftRef.current.a), b=p(draftRef.current.b); ctx.setLineDash([6,8]); ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke(); ctx.setLineDash([]); }
    }
    if (selected === 'piano') drawKeyboard(ctx, width, height);
    if (selected === 'drums') drawDrums(ctx, width, height);
    if (selected === 'theremin') drawTheremin(ctx, width, height, frame);
    if (selected === 'synth') drawSynth(ctx, width, height);
    if (selected === 'conductor') drawConductor(ctx, width, height, frame);
    ctx.restore();
  }, [stage, selected, strings, frame]);

  return <div className={`aether-app ${language === 'fa' ? 'rtl' : ''}`}>
    <header className="topline"><div className="wordmark">AETHER<span> / 01</span></div><div className="top-actions"><button className="text-button" onClick={() => setLanguage(language === 'en' ? 'fa' : 'en')}>{language === 'en' ? 'فا' : 'EN'}</button>{stage !== 'entry' && <button className={`status-dot ${frame?.modelReady ? 'online' : ''}`} onClick={() => setDiagnostic(value => !value)} aria-label="Toggle diagnostics"><i />{t('SYSTEM', 'سیستم')}</button>}</div></header>
    {stage === 'entry' && <main className="entry-screen"><div className="entry-ghost">A</div><div className="entry-copy"><div className="eyebrow">CAMERA / GESTURE / SOUND</div><h1>AETHER</h1><p>{t('Music exists beyond matter.', 'موسیقی فراتر از ماده وجود دارد.')}</p><button className="primary-action" onClick={unlockExperience} disabled={initializing}>{initializing ? t('INITIALIZING', 'در حال آماده‌سازی') : t('ENTER EXPERIENCE', 'ورود به تجربه')}<span>↗</span></button>{cameraError && <p className="error-message">{cameraError}</p>}<div className="privacy-note">{t('Local processing · No footage leaves this device', 'پردازش محلی · هیچ تصویری از دستگاه خارج نمی‌شود')}</div></div></main>}
    {stage !== 'entry' && <main className="experience"><CameraCanvas frame={frame} drawLayer={drawLayer} showLandmarks={stage !== 'performance' || diagnostic} onVideo={attachVideo} /><div className="hud"><div className="hud-left"><span className="record-mark"><i />{t('LIVE SPACE', 'فضای زنده')}</span>{stage === 'performance' && <><span className="hud-separator" /><span className="instrument-tag">{currentInstrument.number} / {language === 'fa' ? currentInstrument.faName : currentInstrument.name}</span></>}</div><div className="hud-right"><span>{frame?.hands.length ?? 0} {t('HANDS', 'دست')}</span><span className="hud-separator" /><button className="text-button" onClick={() => { setSoundOn(value => !value); if (soundOn) audio.setOutput(0); else audio.setOutput(.62); }}>{soundOn ? 'AUDIO ON' : 'AUDIO OFF'}</button></div></div>{stage === 'calibration' && <Calibration step={calibrationStep} frame={frame} t={t} />}{stage === 'academy' && <Academy step={academyStep} frame={frame} t={t} onSkip={skipAcademy} />}{stage === 'selector' && <Selector hovered={hoveredInstrument} frame={frame} t={t} onBoundsChange={updateSelectorBounds} />}{stage === 'performance' && <PerformanceHint instrument={currentInstrument} t={t} />}{diagnostic && <Diagnostics frame={frame} t={t} />}</main>}
  </div>;
}

function StepProgress({ step, total, label }: { step: number; total: number; label: string }) {
  const completed = Math.min(step, total);
  return <>
    <div className="progress-meta"><span>{label}</span><span>{completed}/{total}</span></div>
    <div className="progress-line" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed}>
      <span style={{ width: String((completed / total) * 100) + '%' }} />
    </div>
  </>;
}

function GestureFeedback({ frame, instruction, complete, t }: {
  frame: GestureFrame | null;
  instruction?: GestureInstruction;
  complete: boolean;
  t: (en: string, fa: string) => string;
}) {
  const handCount = frame?.hands.length ?? 0;
  const detected = Boolean(frame && instruction?.matches(frame));
  const message = complete
    ? t('Gesture sequence complete · continuing…', 'مجموعه حرکت‌ها کامل شد · در حال ادامه…')
    : !frame
      ? t('Waiting for camera frames…', 'در انتظار دریافت تصویر دوربین…')
      : !frame.modelReady
        ? t('Hand tracking is not ready yet.', 'ردیابی دست هنوز آماده نیست.')
        : handCount === 0
          ? t('No hands detected · move into the camera view.', 'دستی شناسایی نشد · دست خود را در کادر دوربین قرار دهید.')
          : detected
            ? t('Gesture detected · advancing.', 'حرکت شناسایی شد · در حال رفتن به مرحله بعد.')
            : t(String(handCount) + (handCount === 1 ? ' hand detected · perform the highlighted gesture.' : ' hands detected · perform the highlighted gesture.'), String(handCount) + ' دست شناسایی شد · حرکت نمایش‌داده‌شده را انجام دهید.');

  return <div className={'gesture-feedback ' + (detected || complete ? 'detected' : '')} role="status" aria-live="polite">
    <i />
    <span>{message}</span>
  </div>;
}

function Calibration({ step, frame, t }: { step: number; frame: GestureFrame | null; t: (en:string,fa:string)=>string }) {
  const total = calibrationSteps.length;
  const item = calibrationSteps[Math.min(step, total - 1)];
  return <section className="onboarding-panel">
    <div className="panel-kicker">CALIBRATION / {String(Math.min(step + 1, total)).padStart(2,'0')}—{String(total).padStart(2,'0')}</div>
    <h2>{t('Let the space learn you.', 'اجازه دهید فضا شما را بشناسد.')}</h2>
    <p>{t(item.instruction, item.faInstruction)}</p>
    <StepProgress step={step} total={total} label={t('CALIBRATION PROGRESS', 'پیشرفت کالیبراسیون')} />
    <GestureFeedback frame={frame} instruction={step < total ? item : undefined} complete={step >= total} t={t} />
    <div className="model-state"><i className={frame?.modelReady ? 'ready' : ''} />{frame?.modelReady ? t('Hand tracking active', 'ردیابی دست فعال است') : frame?.error ? t('Hand model unavailable — add the self-hosted task file', 'مدل دست در دسترس نیست — فایل self-hosted را اضافه کنید') : t('Loading hand tracking…', 'در حال بارگذاری ردیابی دست…')}</div>
  </section>;
}

function Academy({ step, frame, t, onSkip }: { step:number; frame:GestureFrame|null; t:(en:string,fa:string)=>string; onSkip:()=>void }) {
  const total = academySteps.length;
  const item = academySteps[Math.min(step, total - 1)];
  return <section className="onboarding-panel academy-panel">
    <div className="panel-kicker">GESTURE ACADEMY / {String(Math.min(step + 1, total)).padStart(2,'0')}—{String(total).padStart(2,'0')}</div>
    <h2>{t(item.title, item.faTitle)}</h2>
    <p>{t(item.instruction, item.faInstruction)}</p>
    <StepProgress step={step} total={total} label={t('ACADEMY PROGRESS', 'پیشرفت آموزش حرکت‌ها')} />
    <GestureFeedback frame={frame} instruction={step < total ? item : undefined} complete={step >= total} t={t} />
    <div className="gesture-orbit"><span className="orbit-dot" /><span className="orbit-dot second" /></div>
    <button className="quiet-button" onClick={onSkip}>{t('Skip academy', 'عبور از آموزش')}</button>
  </section>;
}

function Selector({ hovered, frame, t, onBoundsChange }: {
  hovered:number;
  frame:GestureFrame|null;
  t:(en:string,fa:string)=>string;
  onBoundsChange:(bounds:InstrumentSelectionBounds|null)=>void;
}) {
  const gridRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const update = () => {
      const rect = grid.getBoundingClientRect();
      const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
      onBoundsChange({
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        columns,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight
      });
    };
    update();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(grid);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
      onBoundsChange(null);
    };
  }, [onBoundsChange]);

  const handCount = frame?.hands.length ?? 0;
  const pinching = Boolean(frame?.hands.some(hand => hand.pinch));
  const pointerReady = Boolean(frame?.hands.some(hand => hand.indexExtended || hand.pinch));
  const feedback = handCount === 0
    ? t('No hands detected · move into the camera view.', 'دستی شناسایی نشد · دست خود را در کادر دوربین قرار دهید.')
    : hovered < 0
      ? t('Point your index fingertip at an instrument card.', 'نوک انگشت اشاره را روی یکی از کارت‌های ساز قرار دهید.')
      : pinching
        ? t('Pinch detected · keep holding briefly to select.', 'نیشگون شناسایی شد · برای انتخاب کمی نگه دارید.')
        : pointerReady
          ? t('Card targeted · pinch and hold for selection.', 'کارت هدف‌گیری شد · برای انتخاب نیشگون را نگه دارید.')
          : t('Extend your index finger and point at a card.', 'انگشت اشاره را باز کنید و روی یک کارت بگیرید.');

  return <section className="selector-panel">
    <div className="panel-kicker">INSTRUMENT ARRAY / PINCH TO SELECT</div>
    <h2>{t('Choose what the air becomes.', 'انتخاب کنید هوا به چه چیزی تبدیل شود.')}</h2>
    <div className="instrument-grid" ref={gridRef}>{INSTRUMENTS.map((item,index)=><div className={'instrument-card ' + (hovered === index ? 'hovered' : '')} key={item.id} style={{'--accent':item.accent} as React.CSSProperties}><span>{item.number}</span><strong>{t(item.name,item.faName)}</strong><small>{t(item.description,item.description)}</small><em>{hovered === index ? t('PINCH TO ENTER', 'نیشگون برای ورود') : item.hint}</em></div>)}</div>
    <div className="gesture-feedback" role="status" aria-live="polite"><i /><span>{feedback}</span></div>
    <div className="selector-foot">{t('Point with your index fingertip · Hold pinch for 0.22 seconds', 'با نوک انگشت اشاره هدف بگیرید · نیشگون را ۰٫۲۲ ثانیه نگه دارید')}</div>
  </section>;
}

function PerformanceHint({ instrument, t }: { instrument: typeof INSTRUMENTS[number]; t:(en:string,fa:string)=>string }) {
  return <div className="performance-hint"><span className="hint-line" />{t(instrument.hint, instrument.hint)}<span className="hint-line" /><small>{t('Open palm + upward sweep to change instrument', 'کف دست باز + حرکت رو به بالا برای تغییر ساز')}</small></div>;
}

function Diagnostics({ frame, t }: { frame:GestureFrame|null; t:(en:string,fa:string)=>string }) {
  const hand = frame?.hands[0];
  return <aside className="diagnostics">
    <div className="panel-kicker">DIAGNOSTIC / LOCAL ONLY</div>
    <div><span>{t('Camera', 'دوربین')}</span><b className="ok">ACTIVE</b></div>
    <div><span>{t('Hand model', 'مدل دست')}</span><b className={frame?.modelReady ? 'ok' : 'warn'}>{frame?.modelReady ? 'READY' : 'ERROR'}</b></div>
    <div><span>{t('Detected hands', 'دست‌های شناسایی‌شده')}</span><b>{frame?.hands.length ?? 0} / 2</b></div>
    <div><span>{t('Pinch confidence', 'اطمینان نیشگون')}</span><b>{hand ? Math.round(hand.pinchStrength * 100) + '%' : '—'}</b></div>
    <div><span>{t('Pinch active', 'نیشگون فعال')}</span><b>{hand?.pinch ? 'YES' : 'NO'}</b></div>
    <div><span>{t('Index extended', 'اشاره باز')}</span><b>{hand?.indexExtended ? 'YES' : 'NO'}</b></div>
    <div><span>{t('Air tap event', 'ضربه هوایی')}</span><b>{hand?.airTap ? 'YES' : 'NO'}</b></div>
    <div><span>{t('Index down velocity', 'سرعت انگشت اشاره به پایین')}</span><b>{hand ? hand.indexVelocity.y.toFixed(2) : '—'}</b></div>
    <div><span>{t('Tracking FPS', 'فریم ردیابی')}</span><b>{Math.round(frame?.fps ?? 0)}</b></div>
    <div><span>{t('Input latency', 'تأخیر ورودی')}</span><b>{Math.round(frame?.inputLatencyMs ?? 0)} ms</b></div>
    {frame?.error && <p>{frame.error}</p>}
  </aside>;
}
function drawKeyboard(ctx:CanvasRenderingContext2D,w:number,h:number){const y=h*.78, keyW=w/12;ctx.save();ctx.globalAlpha=.78;for(let i=0;i<12;i++){ctx.fillStyle=i%12===1||i%12===3||i%12===6||i%12===8||i%12===10?'rgba(15,18,21,.8)':'rgba(220,233,238,.17)';ctx.strokeStyle='rgba(220,250,255,.75)';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(i*keyW+2,y,keyW-4,h-y-20,3);ctx.fill();ctx.stroke();}ctx.restore();}
function drawDrums(ctx:CanvasRenderingContext2D,w:number,h:number){const zones=[['KICK',.22,.72,50],['SNARE',.5,.65,36],['HAT',.78,.53,30],['CYMBAL',.78,.28,42],['TOM',.28,.38,40]];ctx.save();zones.forEach(([label,x,y,r])=>{const px=Number(x)*w,py=Number(y)*h,rad=Number(r)*Math.min(w,h)/700;ctx.strokeStyle='rgba(234,216,185,.82)';ctx.fillStyle='rgba(234,216,185,.06)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(px,py,rad,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='rgba(235,240,240,.72)';ctx.font=`${Math.max(10,w/110)}px monospace`;ctx.textAlign='center';ctx.fillText(String(label),px,py+rad+18);});ctx.restore();}
function drawTheremin(ctx:CanvasRenderingContext2D,w:number,h:number,frame:GestureFrame|null){ctx.save();ctx.strokeStyle='rgba(211,183,255,.68)';ctx.lineWidth=2;ctx.beginPath();for(let x=0;x<w;x+=5){const y=h*.5+Math.sin(x*.018+(frame?.timestamp??0)*.004)*h*.05;if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();ctx.fillStyle='rgba(220,204,255,.75)';ctx.font=`${Math.max(10,w/125)}px monospace`;ctx.fillText('PITCH',w*.08,h*.2);ctx.fillText('VOLUME',w*.8,h*.82);ctx.restore();}
function drawSynth(ctx:CanvasRenderingContext2D,w:number,h:number){ctx.save();ctx.strokeStyle='rgba(139,184,255,.5)';ctx.lineWidth=1;for(let i=1;i<8;i++){ctx.beginPath();ctx.moveTo(w*i/8,h*.16);ctx.lineTo(w*i/8,h*.82);ctx.stroke();}for(let i=1;i<5;i++){ctx.beginPath();ctx.moveTo(w*.08,h*i/6);ctx.lineTo(w*.92,h*i/6);ctx.stroke();}ctx.fillStyle='rgba(196,220,255,.8)';ctx.font=`${Math.max(10,w/130)}px monospace`;ctx.fillText('PITCH →',w*.1,h*.88);ctx.fillText('FILTER',w*.82,h*.2);ctx.restore();}
function drawConductor(ctx:CanvasRenderingContext2D,w:number,h:number,frame:GestureFrame|null){ctx.save();ctx.strokeStyle='rgba(164,230,179,.6)';ctx.lineWidth=2;ctx.beginPath();for(let x=0;x<w;x+=4){const y=h*.48+Math.sin(x*.012+(frame?.timestamp??0)*.002)*h*.12;if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();ctx.fillStyle='rgba(194,248,203,.8)';ctx.font=`${Math.max(10,w/125)}px monospace`;ctx.fillText('ARRANGEMENT / OPEN PALM',w*.08,h*.18);ctx.restore();}

export default App;
