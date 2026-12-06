// Zweite Runde: zehn Entwürfe nach Ralfs Vorlage „Gehirn halb Windungen, halb Schaltkreis“,
// im Stil der App-Familie: dunkelblaues Quadrat mit runden Ecken, flaches Gelb, fettes dunkles R, weiße Akzente.
// Aufruf (im Projektordner):  node docs/icon-entwuerfe-2/erzeugen.cjs
// Ergebnis: entwurf-1.svg … entwurf-10.svg und vorschau.png (groß + 32 px wie im Infobereich)
const sharp = require('sharp')
const fs = require('node:fs')
const path = require('node:path')

const DIR = __dirname
const BG = '#0f1b33', GELB = '#f5b21a', DUNKEL = '#d8950c', WEISS = '#eef1f6', TUERKIS = '#7ff0e6'

const R = (x, y, size, fill = BG) =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-family="Arial, Helvetica, 'Liberation Sans', sans-serif" font-weight="700" font-size="${size}" fill="${fill}">R</text>`
const linie = (d, w = 14, farbe = WEISS) =>
  `<path d="${d}" fill="none" stroke="${farbe}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
const punkt = (x, y, r = 18, rand = WEISS, innen = GELB, w = 10) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${innen}" stroke="${rand}" stroke-width="${w}"/>`

// Linke Hirnhälfte mit Hubbeln (wie die Vorlage), rechte = gespiegelt
const LINKS = 'M248 98 C232 68 182 66 166 100 C130 92 100 120 106 156 C72 168 60 208 80 234 C56 258 60 302 90 318 C78 352 100 386 134 390 C142 420 178 436 204 422 C220 442 246 438 248 418 Z'
const spiegel = inhalt => `<g transform="translate(512 0) scale(-1 1)">${inhalt}</g>`
const haelfte = (fill, stroke = 'none', w = 0) => `<path d="${LINKS}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round"/>`
// Windungen der linken Hälfte
const FALTEN = ['M166 100 C168 128 190 140 212 132', 'M106 156 C130 160 146 176 144 200', 'M200 176 C176 196 186 226 214 226',
  'M80 234 C108 236 124 254 122 278', 'M150 266 C170 286 204 280 214 262', 'M90 318 C116 312 138 324 142 348',
  'M178 318 C190 344 220 350 236 336', 'M134 390 C146 370 172 366 186 378']
const falten = (farbe = DUNKEL, w = 12) => FALTEN.map(d => linie(d, w, farbe)).join('')
// Schaltkreis der rechten Hälfte (Leitungen ab der Mitte, Knoten am Ende)
const LEITUNGEN = [
  ['M268 132 L304 132', [326, 132]],
  ['M268 196 L300 196 L300 172 L326 172', [348, 172]],
  ['M268 250 L370 250', [392, 250]],
  ['M268 300 L320 300 L320 326', [320, 348]],
  ['M268 372 L300 372 L300 392', [300, 412]],
]
const schaltkreis = ({ farbe = WEISS, w = 14, r = 17, innen = GELB, rand = WEISS } = {}) =>
  LEITUNGEN.map(([d, [x, y]]) => linie(d, w, farbe) + punkt(x, y, r, rand, innen, 9)).join('')
const mittellinie = (farbe = BG, w = 12) => linie('M256 92 L256 430', w, farbe)

const entwuerfe = [
  ['Halb Windung, halb Schaltkreis', `
  ${haelfte(GELB)}${spiegel(haelfte(GELB))}${falten()}${schaltkreis({ farbe: BG, w: 13, innen: WEISS, rand: BG })}${mittellinie()}
  <rect x="150" y="200" width="104" height="112" rx="16" fill="${WEISS}"/>${R(202, 292, 100)}`],

  ['Mit weißer Kontur (wie Vorlage)', `
  ${haelfte(GELB, WEISS, 16)}${spiegel(haelfte(GELB, WEISS, 16))}${falten(WEISS, 12)}
  ${schaltkreis({ farbe: WEISS, w: 12, innen: TUERKIS, rand: WEISS })}
  ${R(176, 300, 110)}`],

  ['Türkise Knoten', `
  ${haelfte(GELB)}${spiegel(haelfte(GELB))}${falten()}${mittellinie()}
  ${schaltkreis({ farbe: BG, w: 13, innen: TUERKIS, rand: BG })}
  ${R(180, 296, 112)}`],

  ['Rechts weiß, links gelb', `
  ${haelfte(GELB)}${spiegel(haelfte(WEISS))}${falten()}
  ${schaltkreis({ farbe: BG, w: 13, innen: GELB, rand: BG })}
  ${R(180, 296, 112)}`],

  ['Nur Kontur', `
  ${haelfte('none', WEISS, 16)}${spiegel(haelfte('none', WEISS, 16))}${falten(WEISS, 12)}
  ${schaltkreis({ farbe: GELB, w: 13, innen: BG, rand: GELB })}
  <rect x="140" y="214" width="96" height="100" rx="16" fill="${GELB}"/>${R(188, 297, 92)}`],

  ['R als Knotenpunkt', `
  ${haelfte(GELB)}${spiegel(haelfte(GELB))}${falten()}${mittellinie()}
  ${linie('M268 132 L304 132', 13, BG)}${punkt(326, 132, 17, BG, WEISS, 9)}
  ${linie('M268 196 L300 196 L300 172 L326 172', 13, BG)}${punkt(348, 172, 17, BG, WEISS, 9)}
  ${linie('M268 372 L300 372 L300 392', 13, BG)}${punkt(300, 412, 17, BG, WEISS, 9)}
  ${linie('M268 282 L300 282', 13, BG)}
  <circle cx="352" cy="282" r="62" fill="${WEISS}" stroke="${BG}" stroke-width="12"/>${R(352, 320, 104)}`],

  ['Schaltkreis wächst heraus', `
  ${haelfte(GELB)}${spiegel(haelfte(GELB))}${falten()}${mittellinie()}
  ${linie('M268 160 L330 160 L360 130 L448 130', 13, BG)}${linie('M380 130 L448 130', 13, WEISS)}${punkt(458, 130, 15, WEISS, GELB, 8)}
  ${linie('M268 256 L330 256', 13, BG)}${linie('M418 256 L456 256', 13, WEISS)}${punkt(466, 256, 15, WEISS, GELB, 8)}
  ${linie('M268 352 L330 352 L360 382 L448 382', 13, BG)}${linie('M392 382 L448 382', 13, WEISS)}${punkt(458, 382, 15, WEISS, GELB, 8)}
  <rect x="150" y="200" width="104" height="112" rx="16" fill="${WEISS}"/>${R(202, 292, 100)}`],

  ['R in der Mitte', `
  ${haelfte(GELB)}${spiegel(haelfte(GELB))}${falten()}${schaltkreis({ farbe: BG, w: 13, innen: WEISS, rand: BG })}
  <rect x="186" y="186" width="140" height="146" rx="22" fill="${BG}"/>${R(256, 310, 140, GELB)}`],

  ['Ganzes Gehirn als Schaltkreis', `
  ${haelfte(GELB)}${spiegel(haelfte(GELB))}${mittellinie()}
  ${spiegel(schaltkreis({ farbe: BG, w: 13, innen: WEISS, rand: BG }))}${schaltkreis({ farbe: BG, w: 13, innen: WEISS, rand: BG })}
  <rect x="200" y="200" width="112" height="116" rx="18" fill="${WEISS}"/>${R(256, 298, 104)}`],

  ['Schlicht mit großem R', `
  ${haelfte(GELB)}${spiegel(haelfte(DUNKEL))}${falten(DUNKEL, 12)}
  ${LEITUNGEN.map(([, [x, y]]) => `<circle cx="${x}" cy="${y}" r="11" fill="${WEISS}"/>`).join('')}
  ${R(256, 330, 180)}`],
]

const rahmen = inhalt => `<rect x="8" y="8" width="496" height="496" rx="88" fill="${BG}"/>${inhalt}`
const svg = inhalt => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\n  ${rahmen(inhalt)}\n</svg>\n`

entwuerfe.forEach(([, inhalt], i) => fs.writeFileSync(path.join(DIR, `entwurf-${i + 1}.svg`), svg(inhalt)))

const B = 1500, H = 720, G = 232
const kacheln = entwuerfe.map(([name, inhalt], i) => {
  const x = 34 + (i % 5) * 300, y = 54 + Math.floor(i / 5) * 330
  return `<svg x="${x}" y="${y}" width="${G}" height="${G}" viewBox="0 0 512 512">${rahmen(inhalt)}</svg>
  <svg x="${x}" y="${y + G + 34}" width="32" height="32" viewBox="0 0 512 512">${rahmen(inhalt)}</svg>
  <text x="${x + 42}" y="${y + G + 56}" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="#e6e8eb">${i + 1}. ${name}</text>`
})
const blatt = `<svg xmlns="http://www.w3.org/2000/svg" width="${B}" height="${H}">
  <rect width="${B}" height="${H}" fill="#1f2326"/>
  <text x="30" y="34" font-family="Segoe UI, Arial, sans-serif" font-size="19" fill="#9aa0a6">Vorschläge Brain-Symbol, Runde 2 (Gehirn mit Schaltkreis) · klein jeweils in 32 px</text>
  ${kacheln.join('\n')}
</svg>`
sharp(Buffer.from(blatt)).png().toFile(path.join(DIR, 'vorschau.png'))
  .then(() => console.log(`${entwuerfe.length} Entwürfe + vorschau.png in ${DIR}`))
