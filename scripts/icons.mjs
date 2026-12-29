// Gera os ícones e as telas de abertura a partir da logo AgroEquipe (brand/ e public/brand/).
import sharp from 'sharp'
const BG = '#fef8f1' // fundo da logo
const centered = async (file, w, h, part) => {
  const logo = await sharp(file).resize({ width: Math.round(w * part) }).png().toBuffer()
  return sharp({ create: { width: w, height: h, channels: 3, background: BG } }).composite([{ input: logo, gravity: 'center' }]).png()
}
for (const [name, size, part] of [['icon-192', 192, 0.86], ['icon-512', 512, 0.86], ['maskable-512', 512, 0.68], ['apple-touch-icon', 180, 0.84]])
  await (await centered('brand/mark.png', size, size, part)).toFile(`public/icons/${name}.png`)
await sharp('brand/mark.png').resize({ width: 200 }).png().toFile('public/brand/mark.png')

const sizes = [[750, 1334, 2], [828, 1792, 2], [1125, 2436, 3], [1170, 2532, 3], [1179, 2556, 3], [1206, 2622, 3], [1242, 2688, 3], [1284, 2778, 3], [1290, 2796, 3], [1320, 2868, 3]]
for (const [w, h, r] of sizes) await (await centered('public/brand/logo.png', w, h, 0.66)).toFile(`public/splash/${w}x${h}@${r}.png`)
console.log('ícones ok')
