'use strict';

// Canvas "high" is a hint. Use a separable Lanczos-3 filter for predictable
// downsampling, widening the kernel to cover each destination pixel.
function weights(length, start, span, count) {
  const step = span / count;
  const scale = Math.max(1, step);
  return Array.from({ length: count }, (_, i) => {
    const center = start + (i + 0.5) * step - 0.5;
    const first = Math.max(0, Math.ceil(center - 3 * scale));
    const last = Math.min(length - 1, Math.floor(center + 3 * scale));
    const taps = new Float32Array(last - first + 1);
    let sum = 0;
    for (let j = first; j <= last; j++) {
      const x = Math.PI * (j - center) / scale;
      const weight = x === 0 ? 1 : 3 * Math.sin(x) * Math.sin(x / 3) / (x * x);
      taps[j - first] = weight;
      sum += weight;
    }
    for (let j = 0; j < taps.length; j++) taps[j] /= sum;
    return { first, taps };
  });
}

// Store the horizontal pass transposed so both passes read contiguous pixels.
// All three native screenshots are opaque.
function filterRows(source, stride, rows, kernels, target) {
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < kernels.length; x++) {
      const { first, taps } = kernels[x];
      let src = (y * stride + first) * 4;
      let r = 0, g = 0, b = 0;
      for (let k = 0; k < taps.length; k++, src += 4) {
        r += source[src] * taps[k];
        g += source[src + 1] * taps[k];
        b += source[src + 2] * taps[k];
      }
      const dst = (x * rows + y) * 4;
      target[dst] = r;
      target[dst + 1] = g;
      target[dst + 2] = b;
      target[dst + 3] = 255;
    }
  }
}

self.onmessage = ({ data: { index, bitmap, width, height, crop } }) => {
  const { width: w, height: h } = bitmap;
  const context = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const input = context.getImageData(0, 0, w, h);
  const intermediate = new Float32Array(width * h * 4);
  const pixels = new ImageData(width, height);
  filterRows(input.data, w, h, weights(w, crop.sx, crop.sw, width), intermediate);
  filterRows(intermediate, h, width, weights(h, crop.sy, crop.sh, height), pixels.data);
  self.postMessage({ index, pixels }, [pixels.data.buffer]);
};
