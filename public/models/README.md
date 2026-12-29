# Hand Landmarker model

The production build downloads the official Google MediaPipe Hand Landmarker task model into `public/models/hand_landmarker.task` when it is missing. The build is pinned to the versioned URL below and verifies the SHA-256 before continuing.

- Source: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
- Artifact: MediaPipe Hand Landmarker float16 version 1
- SHA-256: `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`
- Size: 7,819,105 bytes

The model contains the official palm detector and 21-landmark hand model. AETHER never simulates landmarks when the asset is unavailable or invalid.
