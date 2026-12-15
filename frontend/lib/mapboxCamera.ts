/** Camera latitude that puts a map point at a signed screen Y offset from center. */
export function mapboxCenterLatitude(pointLatitude: number, offsetY: number, zoom: number): number {
  const sin = Math.sin((pointLatitude * Math.PI) / 180);
  const mercatorY = 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
  const centerY = mercatorY - offsetY / (512 * Math.pow(2, zoom));
  return (180 / Math.PI) * Math.atan(Math.sinh(Math.PI - 2 * Math.PI * centerY));
}
