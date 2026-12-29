# AETHER architecture

## Runtime boundaries

- `GestureEngine` owns MediaPipe Hand Landmarker lifecycle and emits only real detection frames. It has no fallback landmark generator.
- `AudioEngine` owns the browser `AudioContext`, master compressor and instrument-specific synthesis paths.
- `App` owns onboarding, gesture-driven selection and instrument intent routing. Each instrument has a distinct interaction branch.
- `CameraCanvas` owns the full-screen video layer, landmark visualization and visual instrument overlay.

## Coordinate contract

MediaPipe landmarks are normalized to the source video. The front camera is mirrored at render time. `canvasPoint` applies the mirror transform once for visual and interaction coordinates. Gesture logic remains in camera coordinates so it stays independent from screen orientation.

## Tracking states

`modelReady` and camera activity are separate. A running camera with a missing task file is shown as a camera-active, tracking-error state. This is intentional and prevents a fake playable demo.

## Audio contract

The entry action calls `AudioEngine.unlock()` to satisfy browser autoplay rules. The engine uses an interactive-latency `AudioContext`, gain envelopes, filters and a compressor. Theremin is continuous. Conductor is a procedural timer that schedules original notes. No recordings or copyrighted musical material are bundled.

## Extending an instrument

Add a branch in the performance router, keep its trigger debounce key local to the instrument, then add a visual layer in `drawLayer`. Do not add mouse or touch triggers to the performance router.
