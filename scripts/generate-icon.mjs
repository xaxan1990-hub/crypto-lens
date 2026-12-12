import { promises as fs } from 'node:fs'
import sharp from 'sharp'
import pngToIco from 'png-to-ico'

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="40" y1="20" x2="470" y2="500" gradientUnits="userSpaceOnUse">
      <stop stop-color="#161d29"/>
      <stop offset="1" stop-color="#080b10"/>
    </linearGradient>
    <linearGradient id="gold" x1="100" y1="90" x2="420" y2="430" gradientUnits="userSpaceOnUse">
      <stop stop-color="#ffe08a"/>
      <stop offset="0.55" stop-color="#f5b83d"/>
      <stop offset="1" stop-color="#c18410"/>
    </linearGradient>
    <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="8" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#bg)"/>
  <rect x="14" y="14" width="484" height="484" rx="104" fill="none" stroke="url(#gold)" stroke-opacity="0.32" stroke-width="6"/>
  <g filter="url(#glow)">
    <path d="M138 344V196" stroke="url(#gold)" stroke-width="30" stroke-linecap="round"/>
    <path d="M138 268H206V344" stroke="url(#gold)" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="326" cy="242" r="82" fill="none" stroke="url(#gold)" stroke-width="30"/>
    <path d="M386 302L438 354" stroke="url(#gold)" stroke-width="30" stroke-linecap="round"/>
    <circle cx="326" cy="242" r="26" fill="url(#gold)"/>
  </g>
</svg>`

await fs.mkdir('build', { recursive: true })
const png = await sharp(Buffer.from(svg)).resize(512, 512).png().toBuffer()
await fs.writeFile('build/icon.png', png)
const ico = await pngToIco('build/icon.png')
await fs.writeFile('build/icon.ico', ico)
console.log('Иконки созданы: build/icon.png, build/icon.ico')
