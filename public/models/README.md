# Hand Landmarker model

The production build expects `public/models/hand_landmarker.task`.
Download the official MediaPipe Hand Landmarker task model from Google and place it here before deployment. The binary is intentionally not committed to keep the repository lightweight. AETHER never simulates landmarks when the model is missing. Set `VITE_HAND_MODEL_URL` at build time if a different self-hosted path is used.
