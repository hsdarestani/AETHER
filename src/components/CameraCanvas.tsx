import { useEffect, useRef } from 'react';
import type { GestureFrame } from '../types';
import { canvasPoint } from '../instruments/geometry';

interface Props {
  frame: GestureFrame | null;
  drawLayer?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  showLandmarks?: boolean;
  onVideo?: (video: HTMLVideoElement) => void;
}

const FINGER_TIPS = new Set([4, 8, 12, 16, 20]);

export function CameraCanvas({ frame, drawLayer, showLandmarks = true, onVideo }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => { if (videoRef.current) onVideo?.(videoRef.current); }, [onVideo]);
  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2.5);
    const width = canvas.clientWidth * pixelRatio;
    const height = canvas.clientHeight * pixelRatio;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    if (showLandmarks && frame) {
      frame.hands.forEach(hand => {
        ctx.save();
        const color = hand.pinch
          ? 'rgba(255,218,165,.98)'
          : hand.openPalm
            ? 'rgba(169,245,248,.98)'
            : hand.fist
              ? 'rgba(207,190,255,.96)'
              : hand.handedness === 'Left'
                ? 'rgba(177,239,255,.92)'
                : 'rgba(237,221,189,.9)';
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = Math.max(2 * pixelRatio, width / 720);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowColor = color;
        ctx.shadowBlur = 5 * pixelRatio;

        const points = hand.landmarks.map(point => canvasPoint(point, width, height, true, video.videoWidth, video.videoHeight));
        const links = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[0,9],[9,10],[10,11],[11,12],[0,13],[13,14],[14,15],[15,16],[0,17],[17,18],[18,19],[19,20],[5,9],[9,13],[13,17]];
        links.forEach(([a,b]) => {
          const start = points[a];
          const end = points[b];
          ctx.beginPath();
          ctx.moveTo(start.x, start.y);
          ctx.lineTo(end.x, end.y);
          ctx.stroke();
        });

        points.forEach((point, index) => {
          const radius = index === 8 ? 6.5 * pixelRatio : FINGER_TIPS.has(index) ? 4.2 * pixelRatio : 2.5 * pixelRatio;
          ctx.beginPath();
          ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
          ctx.fill();
          if (index === 8) {
            ctx.shadowBlur = 0;
            ctx.strokeStyle = 'rgba(4,10,12,.92)';
            ctx.lineWidth = 1.5 * pixelRatio;
            ctx.stroke();
            ctx.strokeStyle = color;
            ctx.shadowBlur = 5 * pixelRatio;
          }
        });

        const pointer = points[8];
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = hand.airTap ? 'rgba(255,235,174,.98)' : 'rgba(235,252,255,.82)';
        ctx.lineWidth = Math.max(1.5 * pixelRatio, width / 1000);
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 13 * pixelRatio, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(pointer.x - 19 * pixelRatio, pointer.y);
        ctx.lineTo(pointer.x - 7 * pixelRatio, pointer.y);
        ctx.moveTo(pointer.x + 7 * pixelRatio, pointer.y);
        ctx.lineTo(pointer.x + 19 * pixelRatio, pointer.y);
        ctx.moveTo(pointer.x, pointer.y - 19 * pixelRatio);
        ctx.lineTo(pointer.x, pointer.y - 7 * pixelRatio);
        ctx.moveTo(pointer.x, pointer.y + 7 * pixelRatio);
        ctx.lineTo(pointer.x, pointer.y + 19 * pixelRatio);
        ctx.stroke();
        ctx.restore();

        const wrist = points[0];
        const gesture = hand.airTap ? 'AIR TAP' : hand.swipe ? 'SWIPE' : hand.pinch ? `PINCH ${Math.round(hand.pinchStrength * 100)}%` : hand.fist ? 'FIST' : hand.openPalm ? 'OPEN PALM' : hand.indexExtended ? 'INDEX' : 'TRACKING';
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(244,252,253,.94)';
        ctx.font = `${Math.max(10 * pixelRatio, width / 180)}px "DM Mono", monospace`;
        ctx.fillText(gesture, wrist.x + 12 * pixelRatio, Math.max(16 * pixelRatio, wrist.y - 12 * pixelRatio));
        ctx.restore();
      });
    }

    drawLayer?.(ctx, width, height);
  }, [frame, drawLayer, showLandmarks]);
  return <div className="camera-canvas">
    <video ref={videoRef} className="camera-video" autoPlay muted playsInline />
    <canvas ref={canvasRef} className="gesture-layer" aria-hidden="true" />
    <div className="camera-vignette" />
  </div>;
}
