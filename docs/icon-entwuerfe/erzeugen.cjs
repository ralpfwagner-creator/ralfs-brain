// Zehn Entwürfe fürs Brain-Symbol – gleiche Familie wie Hörbuch-, Ebook-, Rezepte- und Whisky-App:
// dunkelblaues Quadrat mit runden Ecken, flaches Gelb, fettes dunkles R, weiße Akzente.
// Aufruf (im Projektordner):  node docs/icon-entwuerfe/erzeugen.cjs
// Ergebnis: entwurf-1.svg … entwurf-10.svg und vorschau.png (groß + 32 px wie im Infobereich)
const sharp = require('sharp')
const fs = require('node:fs')
const path = require('node:path')

const DIR = __dirname
const BG = '#0f1b33', GELB = '#f5b21a', DUNKEL = '#d8950c', WEISS = '#eef1f6', HELL = '#fbd36b'

const R = (x, y, size, fill = BG) =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-family="Arial, Helvetica, 'Liberation Sans', sans-serif" font-weight="700" font-size="${size}" fill="${fill}">R</text>`
const linie = (d, w = 20, farbe = WEISS) =>
  `<path d="${d}" fill="none" stroke="${farbe}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`

// Gehirn von vorn: zwei Hälften mit Windungen
const LINKS = 'M248 104 C212 82 164 92 150 128 C112 128 88 164 98 198 C70 214 64 256 86 282 C70 312 84 352 118 362 C124 398 166 420 200 404 C218 424 246 424 248 410 Z'
const RECHTS = 'M264 104 C300 82 348 92 362 128 C400 128 424 164 414 198 C442 214 448 256 426 282 C442 312 428 352 394 362 C388 398 346 420 312 404 C294 424 266 424 264 410 Z'
const WINDUNGEN = ['M150 128 C168 152 198 152 208 134', 'M98 198 C126 206 140 228 132 252', 'M86 282 C110 280 128 296 130 316',
  'M118 362 C130 340 158 334 174 346', 'M362 128 C344 152 314 152 304 134', 'M414 198 C386 206 372 228 380 252',
  'M426 282 C402 280 384 296 382 316', 'M394 362 C382 340 354 334 338 346']
const gehirn = (farbe = GELB, falten = DUNKEL, w = 10) =>
  `<path d="${LINKS}" fill="${farbe}"/><path d="${RECHTS}" fill="${farbe}"/>${WINDUNGEN.map(d => linie(d, w, falten)).join('')}`

const entwuerfe = [
  ['Gehirn mit R-Schild', `${gehirn()}
  <rect x="180" y="196" width="152" height="150" rx="22" fill="${WEISS}"/>${R(256, 320, 136)}`],

  ['Gehirn ganz in Gelb', `${gehirn(GELB, DUNKEL, 12)}<rect x="190" y="190" width="132" height="160" fill="${GELB}"/>${R(256, 330, 170)}`],

  ['Gehirn von der Seite', `
  <path d="M110 282 C96 186 176 104 280 106 C374 104 432 176 418 262 C440 300 414 352 368 348 C352 360 330 362 312 354 L312 420 Q312 432 300 432 L268 432 Q256 432 256 420 L256 360 C184 368 120 344 110 282Z" fill="${GELB}"/>
  ${linie('M176 150 C200 176 236 170 246 146', 11, DUNKEL)}${linie('M330 130 C318 160 340 186 372 180', 11, DUNKEL)}
  ${linie('M124 240 C150 236 170 252 170 276', 11, DUNKEL)}${linie('M388 286 C364 280 346 296 348 320', 11, DUNKEL)}
  ${R(270, 318, 150)}`],

  ['Glühbirne', `
  <path d="M256 70 C346 70 404 136 404 214 C404 268 376 300 350 330 C332 350 326 366 326 384 L186 384 C186 366 180 350 162 330 C136 300 108 268 108 214 C108 136 166 70 256 70Z" fill="${GELB}"/>
  ${linie('M154 210 C154 160 186 124 228 112', 14, HELL)}
  <rect x="186" y="396" width="140" height="22" rx="11" fill="${WEISS}"/>
  <rect x="196" y="426" width="120" height="22" rx="11" fill="${WEISS}"/>
  <path d="M226 456 L286 456 Q280 474 256 474 Q232 474 226 456Z" fill="${WEISS}"/>
  ${R(256, 300, 160)}`],

  ['Kopf mit Gehirn', `
  <path d="M176 456 L176 386 C134 352 98 306 98 236 C98 140 172 76 264 76 C356 76 420 140 414 226 L444 282 Q450 296 434 300 L414 304 L414 350 Q414 380 384 380 L344 380 L344 456Z" fill="${WEISS}"/>
  <path d="M150 212 C150 150 200 112 262 112 C326 112 372 156 368 214 C374 260 334 290 300 284 C282 300 236 302 216 286 C176 294 146 262 150 212Z" fill="${GELB}"/>
  ${linie('M208 140 C214 166 240 172 256 156', 10, DUNKEL)}${linie('M322 150 C304 168 312 194 336 198', 10, DUNKEL)}
  ${R(258, 268, 118)}`],

  ['Notizbuch', `
  <rect x="148" y="70" width="248" height="380" rx="24" fill="${GELB}"/>
  <rect x="148" y="70" width="56" height="380" rx="24" fill="${DUNKEL}"/>
  ${[118, 178, 238, 298, 358, 418].map(y => linie(`M120 ${y} L176 ${y}`, 16)).join('')}
  <rect x="232" y="182" width="136" height="150" rx="18" fill="${WEISS}"/>
  ${R(300, 308, 130)}`],

  ['Karteikasten', `
  <rect x="140" y="88" width="232" height="180" rx="18" fill="${WEISS}" transform="rotate(-8 256 178)"/>
  <rect x="152" y="120" width="232" height="180" rx="18" fill="${HELL}" transform="rotate(5 268 210)"/>
  <rect x="140" y="150" width="232" height="170" rx="18" fill="${WEISS}"/>
  ${linie('M176 200 L280 200', 14, '#c9cfdb')}${linie('M176 240 L250 240', 14, '#c9cfdb')}
  <path d="M96 270 L416 270 L396 446 Q394 460 380 460 L132 460 Q118 460 116 446Z" fill="${GELB}"/>
  <rect x="96" y="258" width="320" height="30" rx="10" fill="${DUNKEL}"/>
  ${R(256, 430, 140)}`],

  ['Lesezeichen', `
  <path d="M100 96 Q100 74 122 74 L262 74 L262 438 Q262 446 252 440 L100 360Z" fill="${WEISS}" transform="rotate(-6 180 256)"/>
  <path d="M176 60 L336 60 Q352 60 352 76 L352 452 L256 382 L160 452 L160 76 Q160 60 176 60Z" fill="${GELB}"/>
  ${R(256, 278, 168)}`],

  ['Gedankenblase', `
  <path d="M150 128 C170 82 230 70 264 96 C298 64 364 74 380 124 C432 128 456 186 430 226 C458 266 430 324 380 320 C366 360 310 374 278 348 C246 378 182 370 168 326 C118 330 86 280 110 240 C74 210 92 140 150 128Z" fill="${GELB}"/>
  <circle cx="148" cy="384" r="28" fill="${GELB}"/>
  <circle cx="104" cy="438" r="17" fill="${GELB}"/>
  ${R(272, 290, 160)}`],

  ['Gehirn mit Schaltkreis', `
  <path d="${LINKS}" fill="${GELB}"/>
  ${WINDUNGEN.slice(0, 4).map(d => linie(d, 10, DUNKEL)).join('')}
  ${linie('M264 140 L330 140 L360 170', 12)}${linie('M264 256 L410 256', 12)}${linie('M264 370 L330 370 L360 340', 12)}
  ${linie('M264 198 L376 198', 12)}${linie('M264 314 L376 314', 12)}
  ${[[360, 170], [410, 256], [360, 340], [376, 198], [376, 314]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="17" fill="${WEISS}"/>`).join('')}
  <rect x="124" y="196" width="112" height="128" rx="18" fill="${WEISS}"/>${R(180, 300, 112)}`],
]

const rahmen = inhalt => `<rect x="8" y="8" width="496" height="496" rx="88" fill="${BG}"/>${inhalt}`
const svg = inhalt => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\n  ${rahmen(inhalt)}\n</svg>\n`

entwuerfe.forEach(([, inhalt], i) => fs.writeFileSync(path.join(DIR, `entwurf-${i + 1}.svg`), svg(inhalt)))

// Übersicht: groß, darunter 32 px + Name
const B = 1500, H = 720, G = 232
const kacheln = entwuerfe.map(([name, inhalt], i) => {
  const x = 34 + (i % 5) * 300, y = 54 + Math.floor(i / 5) * 330
  return `<svg x="${x}" y="${y}" width="${G}" height="${G}" viewBox="0 0 512 512">${rahmen(inhalt)}</svg>
  <svg x="${x}" y="${y + G + 34}" width="32" height="32" viewBox="0 0 512 512">${rahmen(inhalt)}</svg>
  <text x="${x + 42}" y="${y + G + 56}" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="#e6e8eb">${i + 1}. ${name}</text>`
})
const blatt = `<svg xmlns="http://www.w3.org/2000/svg" width="${B}" height="${H}">
  <rect width="${B}" height="${H}" fill="#1f2326"/>
  <text x="30" y="34" font-family="Segoe UI, Arial, sans-serif" font-size="19" fill="#9aa0a6">Vorschläge Brain-Symbol · klein jeweils in Infobereich-Größe (32 px)</text>
  ${kacheln.join('\n')}
</svg>`
sharp(Buffer.from(blatt)).png().toFile(path.join(DIR, 'vorschau.png'))
  .then(() => console.log(`${entwuerfe.length} Entwürfe + vorschau.png in ${DIR}`))
