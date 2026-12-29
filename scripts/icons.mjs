// Gera os ícones e as telas de abertura a partir da marca AgroEquipe.
import sharp from 'sharp'
const mark = (s) => `<g transform="scale(${s / 512})" fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round" stroke-linejoin="round">
<path d="M256 390V232"/><path d="M256 262c0-72-48-120-128-120 0 80 48 120 128 120z" fill="#fff"/>
<path d="M256 232c0-72 48-120 128-120 0 80-48 120-128 120z" fill="#a7f3d0" stroke="#a7f3d0"/><path d="M148 390h216"/></g>`
const icon = (s, pad = 0) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}">
<rect width="${s}" height="${s}" fill="#047857"/><g transform="translate(${s * pad} ${s * pad})">${mark(s * (1 - 2 * pad))}</g></svg>`)
for (const [name, size, pad] of [['icon-192', 192, 0], ['icon-512', 512, 0], ['maskable-512', 512, 0.1], ['apple-touch-icon', 180, 0]])
  await sharp(icon(size, pad)).png().toFile(`public/icons/${name}.png`)

const sizes = [[750, 1334, 2], [828, 1792, 2], [1125, 2436, 3], [1170, 2532, 3], [1179, 2556, 3], [1206, 2622, 3], [1242, 2688, 3], [1284, 2778, 3], [1290, 2796, 3], [1320, 2868, 3]]
for (const [w, h, r] of sizes) {
  const s = Math.round(w * 0.32)
  const logo = await sharp(icon(s)).composite([{ input: Buffer.from(`<svg width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${s * 0.22}"/></svg>`), blend: 'dest-in' }]).png().toBuffer()
  await sharp({ create: { width: w, height: h, channels: 4, background: '#f3f4f6' } })
    .composite([{ input: logo, gravity: 'center' }]).png().toFile(`public/splash/${w}x${h}@${r}.png`)
}
console.log('ícones ok')
