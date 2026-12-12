import { execFileSync } from 'node:child_process';

const targets = [
  ['pwa-192', 192, 184],
  ['pwa-512', 512, 488],
  ['pwa-maskable-512', 512, 340],
  ['apple-touch-icon', 180, 144],
] as const;

for (const [name, size, width] of targets) {
  const scale = `scale=${width}:${width}:flags=lanczos`;
  const filter =
    name.startsWith('pwa-maskable') || name.startsWith('apple')
      ? `color=c=0xedf6ff:s=${size}x${size}[bg];[0:v]${scale}[whale];[bg][whale]overlay=(W-w)/2:(H-h)/2:format=rgb`
      : `${scale},pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=white@0`;
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-i',
    'scripts/assets/whale.png',
    '-filter_complex',
    filter,
    '-frames:v',
    '1',
    `public/app/icons/${name}.png`,
  ]);
}
