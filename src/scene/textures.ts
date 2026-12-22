import * as THREE from 'three';

function applyAnisotropy<T extends THREE.Texture>(texture: T, maxAnisotropy = 4): T {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createWoodSignTexture(
  lines: string[],
  options?: {
    width?: number;
    height?: number;
    bgTop?: string;
    bgBottom?: string;
    textColor?: string;
    borderColor?: string;
    fontSize?: number;
    lineHeight?: number;
  },
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const width = options?.width ?? 512;
  const height = options?.height ?? 320;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Wood plank base gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, options?.bgTop ?? '#C47A3C');
  grad.addColorStop(0.5, options?.bgBottom ?? '#A35C28');
  grad.addColorStop(1, '#8D4B1D');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle horizontal plank dividers & grain
  const plankCount = 4;
  for (let i = 0; i < plankCount; i++) {
    const py = (height / plankCount) * i;
    if (i > 0) {
      ctx.fillStyle = 'rgba(60, 28, 8, 0.25)';
      ctx.fillRect(0, py - 2, width, 4);
      ctx.fillStyle = 'rgba(255, 220, 175, 0.14)';
      ctx.fillRect(0, py + 2, width, 2);
    }
    ctx.strokeStyle = 'rgba(72, 34, 12, 0.12)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 4; g++) {
      ctx.beginPath();
      const gy = py + 14 + g * ((height / plankCount - 20) / 4);
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(
        width * 0.3,
        gy + (g % 2 === 0 ? 5 : -4),
        width * 0.7,
        gy + (g % 2 === 0 ? -5 : 4),
        width,
        gy,
      );
      ctx.stroke();
    }
  }

  // Carved inner border
  ctx.strokeStyle = options?.borderColor ?? '#5E2D0F';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, width - 28, height - 28);
  ctx.strokeStyle = 'rgba(255, 232, 195, 0.32)';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, width - 44, height - 44);

  // Painted Thai text with soft drop shadow for legibility
  const fontSize = options?.fontSize ?? Math.floor(height / (lines.length + 1.1));
  const lineHeight = options?.lineHeight ?? fontSize * 1.24;
  ctx.font = `700 ${fontSize}px "Prompt", "Sarabun", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const startY = height / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, i) => {
    const y = startY + i * lineHeight;
    ctx.fillStyle = 'rgba(42, 18, 4, 0.55)';
    ctx.fillText(line, width / 2 + 2, y + 3);
    ctx.fillStyle = options?.textColor ?? '#FFF8E7';
    ctx.fillText(line, width / 2, y);
  });

  const tex = new THREE.CanvasTexture(canvas);
  return applyAnisotropy(tex, maxAnisotropy);
}

export function createGrassTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#8AD162';
  ctx.fillRect(0, 0, size, size);

  // Soft stylized painted lawn patches
  const colors = ['#7BC653', '#96DA6E', '#81CE5B', '#A0DF78'];
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.globalAlpha = 0.35;
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 10 + Math.random() * 28;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Tiny cheerful grass tuft strokes
  ctx.strokeStyle = '#68B041';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 48; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y - 7);
    ctx.moveTo(x, y);
    ctx.lineTo(x + 3, y - 6);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 7);
  return applyAnisotropy(tex, maxAnisotropy);
}

export function createWaterTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(0, 0, size, size);

  // Gentle stylized low-poly wave ribbons
  ctx.strokeStyle = 'rgba(224, 247, 255, 0.55)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let y = 18; y < size; y += 34) {
    ctx.beginPath();
    for (let x = 0; x <= size; x += 32) {
      const wave = Math.sin((x / size) * Math.PI * 2 + y * 0.1) * 5;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  // Sparkling aqua patches
  ctx.fillStyle = 'rgba(125, 211, 252, 0.35)';
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    ctx.ellipse(
      Math.random() * size,
      Math.random() * size,
      14 + Math.random() * 16,
      5 + Math.random() * 5,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return applyAnisotropy(tex, maxAnisotropy);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    4,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(30, 52, 20, 0.34)');
  grad.addColorStop(0.55, 'rgba(30, 52, 20, 0.14)');
  grad.addColorStop(1, 'rgba(30, 52, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyGradientTexture(
  topHex: string,
  midHex: string,
  bottomHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.52, midHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
