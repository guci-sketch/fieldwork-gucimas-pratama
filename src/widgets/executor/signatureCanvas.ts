// A fixed logical drawing surface survives viewport/DPR changes without clearing the
// signature. Map each pointer to that surface instead of treating CSS px as canvas px.
export interface SignatureGeometry { width: number; height: number }
export interface SignaturePoint { x: number; y: number }

export function signaturePointFromRect(
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  geometry: SignatureGeometry, clientX: number, clientY: number,
): SignaturePoint | null {
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY) || rect.width <= 0 || rect.height <= 0) return null;
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  return {
    x: clamp((clientX - rect.left) / rect.width) * geometry.width,
    y: clamp((clientY - rect.top) / rect.height) * geometry.height,
  };
}

export function initializeSignatureCanvas(canvas: HTMLCanvasElement, lineWidth: number): SignatureGeometry | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
  const width = rect.width, height = rect.height;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = lineWidth;
  ctx.strokeStyle = '#012d1d';
  return { width, height };
}
