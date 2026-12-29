import { useEffect, useRef } from 'react';
import type { GestureFrame } from '../types';
import { canvasPoint } from '../instruments/geometry';

interface Props {
  frame: GestureFrame | null;
  drawLayer?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  showLandmarks?: boolean;
  onVideo?: (video: HTMLVideoElement) => void;
}

export function CameraCanvas({ frame, drawLayer, showLandmarks = true, onVideo }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => { if (videoRef.current) onVideo?.(videoRef.current); }, [onVideo]);
  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const width = canvas.clientWidth * devicePixelRatio;
    const height = canvas.clientHeight * devicePixelRatio;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    if (showLandmarks && frame) {
      frame.hands.forEach(hand => {
        ctx.save();
        ctx.strokeStyle = hand.handedness === 'Left' ? 'rgba(177,239,255,.82)' : 'rgba(237,221,189,.78)';
        ctx.fillStyle = ctx.strokeStyle;
        ctx.lineWidth = Math.max(1, devicePixelRatio * 1.15);
        hand.landmarks.forEach((point, index) => {
          const p = canvasPoint(point, width, height, true);
          ctx.beginPath(); ctx.arc(p.x, p.y, index === 8 ? 4 * devicePixelRatio : 2 * devicePixelRatio, 0, Math.PI * 2); ctx.fill();
        });
        const links = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[0,9],[9,10],[10,11],[11,12],[0,13],[13,14],[14,15],[15,16],[0,17],[17,18],[18,19],[19,20],[5,9],[9,13],[13,17]];
        links.forEach(([a,b]) => { const p1=canvasPoint(hand.landmarks[a],width,height,true), p2=canvasPoint(hand.landmarks[b],width,height,true); ctx.beginPath(); ctx.moveTo(p1.x,p1.y); ctx.lineTo(p2.x,p2.y); ctx.stroke(); });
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
