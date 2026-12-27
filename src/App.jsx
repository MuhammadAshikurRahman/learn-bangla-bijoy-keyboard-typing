import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { useAccount } from './account/useAccount.js'
import { DEFAULT_SAVE } from './account/progress.js'
import { HomePage, LoginPage, ProfilePage, TopNav } from './pages/Site.jsx'

// শুধু দেখানোর জন্য: য+় ড+় ঢ+় কে precomposed (য় ড় ঢ়) করা, যাতে নিচের ফোঁটা হারিয়ে না যায়
const disp = (str) => (str || '').replace(/\u09AF\u09BC/g, '\u09DF').replace(/\u09A1\u09BC/g, '\u09DC').replace(/\u09A2\u09BC/g, '\u09DD')

// Dotted circle (U+25CC) সম্পূর্ণ দূর করার জন্য হেলপার ফাংশন
const cleanBanglaChar = (str) => {
  if (!str) return '';
  // ডটেড সার্কেল মুছে ফেলা এবং কার/ফলার আগে Non-Breaking Space (\u00A0) বসিয়ে একা রেন্ডার করানো
  return disp(str.replace(/\u25CC/g, '').replace(/^([\u0981-\u0983\u09BC\u09BE-\u09CD\u09D7\u09E2\u09E3])/, '\u00A0$1'));
};

// tip/বাবল লেখা: ডটেড সার্কেল মুছে, একা ফলা-চিহ্নের আগে NBSP বসানো (যেমন "(্য)")
const tipText = (str) => disp((str || '').replace(/\u25CC/g, '')
  .replace(/(^|[^\u0985-\u09B9\u09BC\u09BE-\u09CC\u09CE\u09D7\u09DC-\u09DF\u09F0\u09F1])([\u09BC\u09BE-\u09CD\u09D7\u09E2\u09E3])/g, '$1\u00A0$2')
  // একা ঁ ং ঃ (বর্ণ বা কার-এর পরে না থাকলে) — এদের আগেও NBSP, নইলে dotted circle আসে
  .replace(/(^|[^\u0985-\u09B9\u09BC\u09BE-\u09CC\u09CE\u09D7\u09DC-\u09DF\u09F0\u09F1])([\u0981-\u0983])/g, '$1\u00A0$2'))

// বাবলে একা চিহ্ন (ঁ ং ঃ ্ কার ফলা)-কে আলাদা inline-block বাক্সে রাখা: পাশের ইংরেজি লেখা (Shift+7) থেকে আলাদা না হলে NBSP থাকলেও dotted circle আসে
const bubbleText = (str) => tipText(str).split(/(\u00A0(?:\u09CD[\u0995-\u09B9\u09DC-\u09DF]\u09BC?)*[\u0981-\u0983\u09BC\u09BE-\u09CD\u09D7\u09E2\u09E3]*)/)
  .map((part, i) => i % 2 ? <span key={i} style={{ display: 'inline-block' }}>{part}</span> : part)

// টার্গেট টেক্সটকে অক্ষরগুচ্ছে (ব্যঞ্জন+যুক্তাক্ষর/ফলা+কার) ভাগ করা — শেপিং ঠিক রাখতে
const BN_C = '[\\u0995-\\u09B9\\u09DC-\\u09DF\\u09F0\\u09F1]'
const BN_CLUSTER = new RegExp(
  '(?:[\\u0985-\\u09B9\\u09CE\\u09DC-\\u09DF\\u09F0\\u09F1]\\u09BC?(?:\\u09CD' + BN_C + '\\u09BC?)*\\u09CD?' +
  '|(?:\\u09CD' + BN_C + '\\u09BC?)+)' +
  '[\\u09BC\\u09BE-\\u09CC\\u09D7\\u09E2\\u09E3]*[\\u0981-\\u0983]?|[\\u0981-\\u0983\\u09BC\\u09BE-\\u09CC\\u09D7\\u09E2\\u09E3]|[\\s\\S]', 'g')
const splitClusters = (str) => {
  const out = []; let pos = 0
  for (const m of str.matchAll(BN_CLUSTER)) { out.push({ t: m[0], s: pos }); pos += m[0].length }
  return out
}

// ---- অক্ষরগুচ্ছের টাইপ হওয়া অংশ মাপার হেলপার (ফন্টের আসল গ্লিফ-চওড়া অনুযায়ী) ----
const _mctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null
const textWidth = (el, str) => {
  if (!_mctx || !el || !str) return 0
  const cs = getComputedStyle(el)
  _mctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  if ('letterSpacing' in _mctx) _mctx.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing
  return _mctx.measureText(disp(str)).width
}
const BN_PRE = /[\u09BF\u09C7\u09C8\u09CB\u09CC]/g          // বর্ণের আগে (বাঁ দিকে) আঁকা কার: ি ে ৈ এবং ো ৌ-এর বাঁ টুকরো
const BN_CONS = /[\u0995-\u09B9\u09DC-\u09DF\u09F0\u09F1]/
// ক্লাস্টারের বাঁ দিকের কার-অংশের (ি ে ৈ / ো ৌ-এর ে) চওড়া: কারসহ ও কার ছাড়া ক্লাস্টারের চওড়ার পার্থক্য
const leftKarW = (el, t) => Math.max(0, textWidth(el, t) - textWidth(el, t.replace(BN_PRE, '')))
// ---- ধাপে ধাপে রং (পু গু রু পৃ প্র ম্র ক্য ...) ----
// লেখাটা সবসময় ফন্টের স্বাভাবিক রূপেই থাকে; এখানে শুধু রঙের একটা ছবি বানানো হয়, যা অক্ষরের ভেতরে বসে।
// টাইপ হওয়া অংশ (যেমন প) পূর্ণ অক্ষরের (প্র) ভেতরে যেখানে সবচেয়ে ভালো মেলে, শুধু সেই জায়গাটুকু সবুজ হয়।
// Tiro Bangla-র যুক্ত গ্লিফে (ক্র, প্র ...) র-ফলার অংশটুকু, ফন্ট ইউনিটে (১০০০ = ১em, y ওপরের দিকে)
const PHALA_SHAPES = {
  'ক': 'M486 -4L477 4L459 14L415 24L352 24L226 16L185 18L137 32L103 50L82 68L38 111L26 129L10 168L4 200L4 242L8 262L22 308L38 339L70 370L79 370L102 356L132 325L118 292L112 260L112 221L120 195L128 178L153 168L180 162L351 164L372 160L425 144L458 124L486 99Z',
  'খ': 'M549 -10L540 -4L513 4L487 8L408 8L279 0L227 0L180 6L143 18L115 30L89 48L44 93L30 111L10 152L4 183L6 233L16 281L34 320L70 358L79 358L102 344L132 313L124 297L114 260L112 207L120 180L126 166L146 156L173 148L217 144L336 150L403 150L435 146L466 138L493 128L510 120L524 109L548 76L550 8Z',
  'গ': 'M560 14L547 28L532 38L515 44L495 48L472 50L393 50L255 40L208 44L163 54L115 74L87 96L42 140L26 163L10 198L4 232L6 284L16 329L32 365L64 396L73 396L96 382L126 351L116 324L112 304L112 255L118 227L128 209L146 198L165 192L199 186L225 186L331 190L393 190L427 186L469 178L508 160L529 146L556 122L562 17Z',
  'ঘ': 'M514 -10L505 -4L478 4L451 8L371 8L291 2L240 0L193 4L155 12L134 20L105 36L83 54L48 89L30 112L16 138L6 169L4 223L10 256L18 288L36 324L70 360L79 360L102 344L132 314L124 298L114 261L112 208L116 188L126 167L142 156L189 146L226 144L304 148L367 148L392 146L451 130L487 112L514 81Z',
  'ঙ': 'M458 -140L440 -134L407 -128L335 -128L246 -134L195 -134L150 -128L122 -118L102 -106L87 -96L38 -44L26 -23L16 12L14 58L16 72L28 111L42 139L76 172L85 172L107 158L138 128L132 119L126 104L122 78L122 46L130 22L139 18L151 14L191 10L335 12L391 2L417 -8L446 -26L474 -52Z',
  'চ': 'M442 -164L421 -144L397 -134L378 -130L364 -128L300 -128L214 -134L167 -134L135 -130L114 -124L85 -108L72 -98L38 -65L26 -48L14 -24L8 -3L4 14L6 68L18 107L32 135L66 168L75 168L97 154L128 124L122 115L116 100L112 74L112 42L120 17L140 12L172 10L243 14L288 14L316 10L353 0L372 -8L408 -30L408 18L438 48L444 -147Z',
  'ছ': 'M471 -112L428 -102L354 -102L238 -110L188 -110L143 -104L101 -88L75 -68L30 -22L14 8L10 20L4 48L6 91L14 126L30 157L66 196L75 196L97 182L128 151L122 142L116 127L112 101L112 69L120 46L131 40L144 36L185 32L294 38L352 38L404 28L427 20L451 10L478 -9Z',
  'জ': 'M257 -82L195 -76L156 -66L123 -52L98 -38L81 -24L36 21L24 40L10 73L6 95L6 137L10 161L20 194L32 216L63 248L72 248L95 232L126 202L120 189L114 167L112 125L118 102L124 88L139 78L176 66L224 62L278 64L406 72L479 72L510 68L546 58L584 40L602 26L599 -80L568 -70L542 -66L467 -66L335 -78Z',
  'ঝ': 'M511 -4L486 4L460 8L379 8L297 2L244 0L214 2L196 4L149 16L126 26L101 40L84 54L34 106L20 131L8 161L4 183L6 234L12 266L18 288L36 324L70 360L79 360L102 344L132 314L120 283L112 246L112 208L116 192L124 170L132 164L153 154L193 146L231 146L313 150L377 150L409 146L453 134L470 126L497 110L504 104L512 92Z',
  'ঞ': 'M742 -186L728 -176L717 -170L682 -162L600 -160L547 -164L511 -170L442 -174L416 -174L383 -168L353 -160L334 -150L316 -138L274 -96L266 -85L252 -56L248 -33L248 -3L256 34L270 66L283 80L332 84L362 54L354 27L352 -6L356 -20L369 -26L395 -32L431 -34L475 -32L549 -22L596 -22L639 -30L682 -44L722 -70L739 -84L742 -83Z',
  'ট': 'M439 -134L417 -114L393 -104L374 -100L360 -98L292 -98L213 -104L167 -104L135 -100L114 -94L85 -78L72 -68L38 -34L26 -17L14 7L8 28L4 45L6 99L18 138L32 166L66 200L75 200L97 186L128 155L122 146L116 131L112 105L112 73L120 48L140 42L172 40L284 44L312 40L349 30L368 22L404 0L404 48L434 78L440 -112Z',
  'ঠ': 'M423 -130L406 -124L373 -118L308 -118L217 -124L170 -124L138 -120L112 -112L93 -102L74 -88L26 -38L14 -14L8 8L4 24L6 78L18 117L32 145L66 178L75 178L97 164L128 134L122 125L116 110L112 84L112 52L116 36L120 28L134 22L167 18L250 22L297 22L325 18L374 4L410 -16L436 -39Z',
  'ড': 'M482 -110L467 -104L432 -98L356 -98L264 -104L210 -104L164 -98L120 -80L94 -62L48 -15L32 15L28 27L24 54L26 102L38 141L52 169L85 202L94 202L116 188L146 158L140 149L136 134L132 108L132 76L138 53L150 48L164 44L206 40L356 42L414 32L442 22L466 8L500 -19Z',
  'ঢ': 'M439 -134L417 -114L393 -104L374 -100L360 -98L292 -98L213 -104L167 -104L135 -100L114 -94L85 -78L72 -68L38 -34L26 -17L14 7L8 28L4 45L6 99L18 138L32 166L66 200L75 200L97 186L128 155L122 146L116 131L112 105L112 73L120 48L140 42L172 40L284 44L312 40L349 30L368 22L404 0L404 48L434 78L440 -112Z',
  'ণ': 'M529 8L509 28L496 36L473 44L446 50L365 50L279 44L225 44L196 46L161 54L136 64L101 84L84 98L34 149L20 174L8 204L4 226L6 277L16 325L36 367L70 402L79 402L102 388L132 357L120 326L112 288L112 250L116 235L124 213L132 206L153 198L193 190L359 192L392 188L436 176L479 154L499 138L526 112L532 13Z',
  'ত': 'M486 -4L477 4L459 14L415 24L352 24L226 16L185 18L137 32L103 50L82 68L38 111L26 129L10 168L4 200L4 242L8 262L22 308L38 339L70 370L79 370L102 356L132 325L118 292L112 260L112 221L120 195L128 178L153 168L180 162L351 164L372 160L425 144L458 124L486 99Z',
  'থ': 'M534 -28L528 -24L503 -16L477 -12L399 -12L247 -22L207 -18L189 -16L151 -6L101 18L89 28L30 88L18 109L8 136L4 158L6 208L16 256L34 295L70 334L79 334L102 318L132 288L124 272L114 235L112 183L116 166L124 148L138 140L174 128L218 124L328 130L392 130L417 126L457 118L481 110L507 96L534 77Z',
  'দ': 'M443 -8L414 2L396 4L336 4L210 -4L179 -2L152 2L128 8L101 20L84 30L30 84L14 111L6 141L4 184L10 222L24 263L36 284L70 320L79 320L102 304L132 274L122 254L112 206L112 173L114 163L118 155L128 148L151 144L180 142L276 146L331 144L396 128L431 108L446 95Z',
  'ধ': 'M467 -2L441 8L415 12L348 12L215 2L170 2L139 6L103 18L75 38L38 75L22 97L10 122L4 149L6 203L14 230L32 271L66 304L75 304L97 290L128 260L122 251L116 236L112 210L114 171L118 157L126 152L140 148L175 146L290 154L336 154L396 142L440 122L468 91Z',
  'ন': 'M534 -34L518 -24L500 -18L467 -12L384 -12L247 -20L189 -16L143 -2L101 20L89 28L30 89L18 110L8 137L4 159L6 209L16 257L34 296L70 334L79 334L102 320L132 289L124 273L114 236L112 184L116 167L124 149L138 140L164 132L195 126L233 126L317 130L382 130L415 126L458 114L479 106L504 92L532 71L536 -32Z',
  'প': 'M608 14L596 26L574 40L535 50L458 52L307 40L233 40L203 42L157 54L109 76L80 100L40 140L22 167L8 202L4 225L6 275L16 323L34 362L70 400L79 400L102 386L132 355L124 339L114 302L112 256L114 241L122 219L128 207L139 200L181 188L224 184L301 186L392 192L457 192L498 186L528 178L551 168L578 150L604 125L610 20Z',
  'ফ': 'M529 -10L520 -4L493 4L466 8L384 8L301 2L247 0L198 4L162 12L143 18L102 40L88 51L44 95L30 112L16 138L8 161L4 183L6 234L12 266L18 288L36 324L70 360L79 360L102 344L132 314L120 283L112 246L112 208L116 193L124 170L130 164L154 154L195 146L234 146L317 150L382 150L407 146L446 138L469 130L484 122L508 100L528 75Z',
  'ব': 'M524 -8L493 4L466 8L384 8L301 2L247 0L198 4L162 12L143 18L102 40L88 51L44 95L30 112L16 138L8 161L4 183L6 234L12 266L18 288L36 324L70 360L79 360L102 344L132 314L120 283L112 246L112 208L116 193L124 170L130 164L154 154L195 146L234 146L317 150L382 150L414 146L460 134L477 126L507 108L524 86Z',
  'ভ': 'M525 22L506 38L482 50L446 56L380 56L297 48L250 46L200 50L172 56L146 64L120 78L102 90L46 144L32 161L16 191L8 216L4 240L4 282L8 312L24 362L40 395L75 430L84 430L107 416L138 385L130 374L120 346L114 309L114 267L116 250L120 237L132 216L169 200L204 194L273 194L324 198L382 198L404 196L438 188L451 184L465 178L489 162L522 133L526 31Z',
  'ম': 'M459 50L448 56L415 62L355 62L273 56L219 54L176 56L150 62L127 70L95 86L48 132L24 162L16 179L6 209L4 226L6 271L20 327L34 354L65 386L74 386L97 372L128 341L116 304L112 281L114 234L122 214L126 210L173 200L206 198L340 202L371 198L409 188L432 176L457 160L478 142Z',
  'য': 'M523 -28L517 -24L492 -16L466 -12L389 -12L271 -20L221 -20L167 -12L135 -2L106 14L89 26L38 77L26 95L10 128L4 158L6 208L16 256L34 295L70 334L79 334L102 318L132 288L124 272L114 235L112 183L116 164L124 147L136 140L170 128L212 124L319 130L381 130L406 126L446 118L470 110L496 96L524 77Z',
  'ল': 'M595 14L580 26L566 32L531 40L452 42L252 28L206 32L182 36L139 48L114 60L86 80L34 133L26 144L10 179L4 211L6 268L20 319L32 341L68 380L77 380L100 364L130 334L122 318L114 287L112 234L118 212L126 194L151 182L174 176L222 172L284 174L390 180L457 180L510 172L554 154L592 123L596 21Z',
  'শ': 'M626 18L606 38L592 46L570 54L542 60L452 60L409 58L333 50L240 48L190 56L154 68L128 80L94 104L46 151L28 177L12 215L4 248L6 301L16 349L34 388L70 426L79 426L102 412L132 381L124 365L114 328L112 313L114 270L120 243L132 219L154 208L182 198L232 194L307 196L391 202L466 200L517 190L549 178L573 166L601 144L622 123L628 37Z',
  'ষ': 'M527 -28L521 -24L496 -16L470 -12L393 -12L271 -20L221 -20L167 -12L135 -2L106 14L89 26L38 77L26 95L10 128L4 158L6 208L16 256L34 295L70 334L79 334L102 318L132 288L124 272L114 235L112 183L116 164L124 147L136 140L170 128L212 124L322 130L385 130L410 126L450 118L474 110L500 96L528 77Z',
  'স': 'M515 60L494 66L467 70L390 70L227 60L193 62L138 74L108 86L81 104L32 153L12 188L4 218L4 251L14 293L26 327L60 362L69 362L92 346L122 316L116 300L112 275L112 246L116 231L122 220L135 214L165 206L197 204L327 210L390 210L452 200L473 194L493 184L512 170L532 151Z',
  'হ': 'M209 -100L143 -94L101 -76L75 -58L36 -19L24 -3L14 19L6 42L4 59L4 95L12 128L32 171L66 206L75 206L97 192L128 162L122 153L116 138L112 112L112 80L120 56L144 48L185 44L342 48L379 42L417 30L441 20L450 13L444 -98L418 -92L345 -92Z',
}

const _paintCache = new Map()
if (typeof document !== 'undefined' && document.fonts) document.fonts.addEventListener?.('loadingdone', () => _paintCache.clear())
const PAD = 4, PADY = 8   // PADY: ওপর-নিচের কার/চিহ্ন যেন রং থেকে বাদ না পড়ে
function paintTyped(el, full, prefix, karW, karDone) {
  if (!el) return null
  const cs = getComputedStyle(el)
  const fs = parseFloat(cs.fontSize)
  const lh = parseFloat(cs.lineHeight) || fs * 1.35
  const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  const ok = cs.getPropertyValue('--ok').trim() || '#16a34a'
  const sub = cs.getPropertyValue('--sub').trim() || '#6b7280'
  const key = [font, lh, ok, sub, full, prefix, karDone].join('|')
  if (_paintCache.has(key)) return _paintCache.get(key)
  const S = 2
  const W = textWidth(el, full)
  if (!(W > 0)) return null
  const cw = W + PAD * 2, ch = lh + PADY * 2
  const make = () => {
    const c = document.createElement('canvas')
    c.width = Math.ceil(cw * S); c.height = Math.ceil(ch * S)
    const g = c.getContext('2d', { willReadFrequently: true })
    g.scale(S, S)
    g.font = font
    if ('letterSpacing' in g) g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing
    return [c, g]
  }
  const [out, g] = make()
  const m = g.measureText(disp(full))
  const asc = m.fontBoundingBoxAscent, desc = m.fontBoundingBoxDescent
  const base = PADY + (lh - asc - desc) / 2 + asc
  g.globalAlpha = 0.55; g.fillStyle = sub; g.fillRect(0, 0, cw, ch); g.globalAlpha = 1
  g.fillStyle = ok; g.strokeStyle = ok
  // আগে-বসা কার (ি ে ৈ): পুরোটা সবুজ করে, বাকি অক্ষরের অংশ আবার ধূসর — ি-এর মাথার বাঁকটাও ঠিকমতো রং পায়
  if (karDone && karW > 0) {
    g.fillRect(0, 0, cw, ch)
    const rest = disp(full.replace(BN_PRE, ''))
    g.save()
    g.globalCompositeOperation = 'destination-out'
    g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineWidth = Math.max(1, fs * 0.06); g.lineJoin = 'round'
    g.fillRect(PAD + karW, 0, cw, ch)
    g.fillText(rest, PAD + karW, base); g.strokeText(rest, PAD + karW, base)
    g.globalCompositeOperation = 'destination-over'
    g.globalAlpha = 0.55; g.fillStyle = sub; g.fillRect(0, 0, cw, ch)
    g.restore()
  }
  // র-ফলা যুক্ত গুচ্ছ: ব্যঞ্জন সবুজ, তারপর ফলার অংশটা হুবহু তার আকৃতি ধরে ধূসর/সবুজ
  const ph = /^(.)\u09CD\u09B0/.exec(full)
  const shape = ph && PHALA_SHAPES[ph[1]]
  const bare = full.replace(/^\u09B0\u09CD/, '')                       // রেফ বাদ দিয়ে
  const conjunct = /\u09CD(?![\u09B0\u09AF])[\u0995-\u09B9\u09DC-\u09DF]/.test(bare)
  const consN = x => (x.match(/[\u0995-\u09B9\u09CE\u09DC-\u09DF\u09F0\u09F1]/g) || []).length
  if (conjunct && prefix) {
    const consW = textWidth(el, full.replace(BN_PRE, '').replace(/[\u09BE-\u09CC\u09D7\u0981-\u0983]/g, ''))
    // ক্রম: ব্যঞ্জন → হসন্ত → ব্যঞ্জন; প্রতিটি কী তার নিজের জায়গাটুকু রং করে (হসন্তের ভাগ একটু সরু)
    const units = x => consN(x) + 0.6 * (x.match(/\u09CD/g) || []).length
    g.fillRect(PAD + karW, 0, consW * Math.min(1, units(prefix.replace(/^\u09B0\u09CD/, '')) / units(bare)), ch)
  } else if (shape && prefix.replace(/\u09CD$/, '')) {
    prefix = prefix.replace(/\u09CD$/, '')
    const x0 = PAD + karW
    g.fillText(disp(prefix.length >= 3 ? full.slice(0, 3) : ph[1] + '\u09CD\u09B0'), x0, base)
    g.lineWidth = Math.max(1, fs * 0.05); g.lineJoin = 'round'
    g.strokeText(disp(ph[1] + '\u09CD\u09B0'), x0, base)
    if (prefix.length < 3) {
      const path = new Path2D(shape)
      g.save(); g.translate(x0, base); g.scale(fs / 1000, -fs / 1000)
      g.globalCompositeOperation = 'destination-out'; g.fill(path)
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.55; g.fillStyle = sub; g.fill(path)
      g.restore()
    }
  } else if (prefix) {
    // টাইপ হওয়া অংশের আকৃতি পূর্ণ অক্ষরের কোথায় বসে তা খুঁজে বের করা
    const ink = str => {
      const [c, x] = make()
      x.fillText(disp(str), PAD, base)
      const d = x.getImageData(0, 0, c.width, c.height).data
      const a = new Uint8Array(c.width * c.height)
      for (let k = 0; k < a.length; k++) a[k] = d[k * 4 + 3] > 100 ? 1 : 0
      return { a, w: c.width, h: c.height }
    }
    const F = ink(full), P = ink(prefix)
    const pts = []
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) if (P.a[y * P.w + x]) pts.push(x, y)
    const rx = Math.round(fs * 0.3 * S), ry = Math.round(fs * 0.2 * S), gx = Math.round(karW * S)
    let best = -1, bx = gx, by = 0
    for (let dy = -ry; dy <= ry; dy++) for (let dx = gx - rx; dx <= gx + rx; dx++) {
      let n = 0
      for (let k = 0; k < pts.length; k += 2) {
        const x = pts[k] + dx, y = pts[k + 1] + dy
        if (x >= 0 && y >= 0 && x < F.w && y < F.h) n += F.a[y * F.w + x]
      }
      n -= (Math.abs(dx - gx) + Math.abs(dy)) * 0.01
      if (n > best) { best = n; bx = dx; by = dy }
    }
    g.lineWidth = Math.max(1, fs * 0.05); g.lineJoin = 'round'
    g.fillText(disp(prefix), PAD + bx / S, base + by / S)
    g.strokeText(disp(prefix), PAD + bx / S, base + by / S)
  }
  const res = { url: out.toDataURL(), w: cw, h: ch }
  _paintCache.set(key, res)
  return res
}

// @@CORE_START
const KM = {
  Digit1: ['১', '!'], Digit2: ['২', '@'], Digit3: ['৩', '#'], Digit4: ['৪', '৳'], Digit5: ['৫', '%'],
  Digit6: ['৬', '^'], Digit7: ['৭', 'ঁ'], Digit8: ['৮', '*'], Digit9: ['৯', '('], Digit0: ['০', ')'],
  KeyQ: ['ঙ', 'ং'], KeyW: ['য', 'য়'], KeyE: ['ড', 'ঢ'], KeyR: ['প', 'ফ'], KeyT: ['ট', 'ঠ'],
  KeyY: ['চ', 'ছ'], KeyU: ['জ', 'ঝ'], KeyI: ['হ', 'ঞ'], KeyO: ['গ', 'ঘ'], KeyP: ['ড়', 'ঢ়'],
  KeyA: ['ৃ', 'র্'], KeyS: ['ু', 'ূ'], KeyD: ['ি', 'ী'], KeyF: ['া', 'অ'],
  KeyG: ['্', '।'], KeyH: ['ব', 'ভ'], KeyJ: ['ক', 'খ'], KeyK: ['ত', 'থ'], KeyL: ['দ', 'ধ'],
  KeyZ: ['্র', '্য'], KeyX: ['ও', 'ৗ'], KeyC: ['ে', 'ৈ'], KeyV: ['র', 'ল'],
  KeyB: ['ন', 'ণ'], KeyN: ['স', 'ষ'], KeyM: ['ম', 'শ'], Comma: [',', '<'], Period: ['.', '>'],
  Slash: ['ৎ', '?'], Backslash: ['ৎ', 'ঃ']
};

// পূর্ণরূপ স্বরবর্ণ: G (হসন্ত কী) চেপে ধরার পর যে বর্ণ তৈরি হয় (অ এবং ও ব্যতীত — এরা সরাসরি কী থেকেই আসে)
const FULLV = {
  'KeyF_0': 'আ', 'KeyD_0': 'ই', 'KeyD_1': 'ঈ',
  'KeyS_0': 'উ', 'KeyS_1': 'ঊ', 'KeyA_0': 'ঋ', 'KeyC_0': 'এ',
  'KeyC_1': 'ঐ', 'KeyX_1': 'ঔ'
};


function K(c, s) { return { c, s }; }

const RAW_LEVELS = [
  { t: "১. মধ্যম সারি", d: "প্রথমে অক্ষরগুলো কোথায় আছে দেখুন, তারপর শব্দ টাইপ করুন", introKeys: [K('KeyH', 0), K('KeyJ', 0), K('KeyK', 0), K('KeyL', 0), K('KeyN', 0), K('KeyF', 0), K('KeyS', 0), K('KeyD', 0), K('KeyA', 0), K('KeyG', 0)], items: [
    { text: "বাবা", keys: [K('KeyH', 0), K('KeyF', 0), K('KeyH', 0), K('KeyF', 0)] },
    { text: "কাকা", keys: [K('KeyJ', 0), K('KeyF', 0), K('KeyJ', 0), K('KeyF', 0)] },
    { text: "তারা", keys: [K('KeyK', 0), K('KeyF', 0), K('KeyV', 0), K('KeyF', 0)] },
    { text: "দাদা", keys: [K('KeyL', 0), K('KeyF', 0), K('KeyL', 0), K('KeyF', 0)] },
    { text: "সাদা", keys: [K('KeyN', 0), K('KeyF', 0), K('KeyL', 0), K('KeyF', 0)] },
    { text: "বাতাস", keys: [K('KeyH', 0), K('KeyF', 0), K('KeyK', 0), K('KeyF', 0), K('KeyN', 0)] },
    { text: "দাবি", keys: [K('KeyL', 0), K('KeyF', 0), K('KeyD', 0), K('KeyH', 0)] },
  ]},
  { t: "২. মধ্যম সারি (Shift)", d: "Shift চেপে ধরে একই কী-গুলো চাপুন — নতুন অক্ষর আসবে", introKeys: [K('KeyH', 1), K('KeyJ', 1), K('KeyK', 1), K('KeyL', 1), K('KeyM', 1), K('KeyF', 1), K('KeyS', 1), K('KeyD', 1), K('KeyA', 1), K('KeyG', 1)], items: [
    { text: "ভাত", keys: [K('KeyH', 1), K('KeyF', 0), K('KeyK', 0)] },
    { text: "খাদ", keys: [K('KeyJ', 1), K('KeyF', 0), K('KeyL', 0)] },
    { text: "ধান", keys: [K('KeyL', 1), K('KeyF', 0), K('KeyB', 0)] },
    { text: "শাখা", keys: [K('KeyM', 1), K('KeyF', 0), K('KeyJ', 1), K('KeyF', 0)] },
    { text: "থাবা", keys: [K('KeyK', 1), K('KeyF', 0), K('KeyH', 0), K('KeyF', 0)] },
    { text: "ঈদ", keys: [K('KeyG', 0), K('KeyD', 1), K('KeyL', 0)] },
    { text: "খাতা", keys: [K('KeyJ', 1), K('KeyF', 0), K('KeyK', 0), K('KeyF', 0)] },
  ]},
  { t: "৩. উপরের সারি", d: "প্রথমে অক্ষরগুলোর অবস্থান দেখুন", introKeys: [K('KeyQ', 0), K('KeyW', 0), K('KeyE', 0), K('KeyR', 0), K('KeyT', 0), K('KeyY', 0), K('KeyU', 0), K('KeyI', 0), K('KeyO', 0), K('KeyP', 0)], items: [
    { text: "টাকা", keys: [K('KeyT', 0), K('KeyF', 0), K('KeyJ', 0), K('KeyF', 0)] },
    { text: "গাড়ি", keys: [K('KeyO', 0), K('KeyF', 0), K('KeyD', 0), K('KeyP', 0)] },
    { text: "হাত", keys: [K('KeyI', 0), K('KeyF', 0), K('KeyK', 0)] },
    { text: "জাত", keys: [K('KeyU', 0), K('KeyF', 0), K('KeyK', 0)] },
    { text: "চাকা", keys: [K('KeyY', 0), K('KeyF', 0), K('KeyJ', 0), K('KeyF', 0)] },
    { text: "পাতা", keys: [K('KeyR', 0), K('KeyF', 0), K('KeyK', 0), K('KeyF', 0)] },
  ]},
  { t: "৪. উপরের সারি (Shift)", d: "একই কী-গুলো, এবার Shift চেপে", introKeys: [K('KeyQ', 1), K('KeyW', 1), K('KeyE', 1), K('KeyR', 1), K('KeyT', 1), K('KeyY', 1), K('KeyU', 1), K('KeyI', 1), K('KeyO', 1), K('KeyP', 1)], items: [
    { text: "ছাতা", keys: [K('KeyY', 1), K('KeyF', 0), K('KeyK', 0), K('KeyF', 0)] },
    { text: "ফাটা", keys: [K('KeyR', 1), K('KeyF', 0), K('KeyT', 0), K('KeyF', 0)] },
    { text: "ঢাকা", keys: [K('KeyE', 1), K('KeyF', 0), K('KeyJ', 0), K('KeyF', 0)] },
    { text: "ঘাট", keys: [K('KeyO', 1), K('KeyF', 0), K('KeyT', 0)] },
    { text: "বাঘ", keys: [K('KeyH', 0), K('KeyF', 0), K('KeyO', 1)] },
  ]},
  { t: "৫. নিচের সারি", d: "প্রথমে অক্ষরগুলোর অবস্থান দেখুন", introKeys: [K('KeyZ', 0), K('KeyX', 0), K('KeyC', 0), K('KeyV', 0), K('KeyB', 0), K('KeyN', 0), K('KeyM', 0), K('Comma', 0), K('Period', 0), K('Slash', 0)], items: [
    { text: "মন", keys: [K('KeyM', 0), K('KeyB', 0)] },
    { text: "রাত", keys: [K('KeyV', 0), K('KeyF', 0), K('KeyK', 0)] },
    { text: "মামা", keys: [K('KeyM', 0), K('KeyF', 0), K('KeyM', 0), K('KeyF', 0)] },
    { text: "নাম", keys: [K('KeyB', 0), K('KeyF', 0), K('KeyM', 0)] },
    { text: "কেমন", keys: [K('KeyC', 0), K('KeyJ', 0), K('KeyM', 0), K('KeyB', 0)] },
    { text: "মেয়ে", keys: [K('KeyC', 0), K('KeyM', 0), K('KeyC', 0), K('KeyW', 1)] },
  ]},
  { t: "৬. নিচের সারি (Shift)", d: "একই কী-গুলো, এবার Shift চেপে", introKeys: [K('KeyZ', 1), K('KeyX', 1), K('KeyC', 1), K('KeyV', 1), K('KeyB', 1), K('KeyN', 1), K('KeyM', 1), K('Comma', 1), K('Period', 1), K('Slash', 1)], items: [
    { text: "লাল", keys: [K('KeyV', 1), K('KeyF', 0), K('KeyV', 1)] },
    { text: "কলম", keys: [K('KeyJ', 0), K('KeyV', 1), K('KeyM', 0)] },
    { text: "বল", keys: [K('KeyH', 0), K('KeyV', 1)] },
    { text: "মাস", keys: [K('KeyM', 0), K('KeyF', 0), K('KeyN', 0)] },
    { text: "তালা", keys: [K('KeyK', 0), K('KeyF', 0), K('KeyV', 1), K('KeyF', 0)] },
    { text: "দল", keys: [K('KeyL', 0), K('KeyV', 1)] },
  ]},
]

// ---- বিজয় কীবোর্ডের নিয়ম: ি ে ৈ (এবং ো-এর ে) ব্যঞ্জনের আগে টাইপ করতে হয়, কিন্তু লেখায় ব্যঞ্জন/যুক্তাক্ষরের পরে বসে ----
// টাইপ করা কী-গুলো থেকে এখন পর্যন্ত যা লেখা হয়েছে সেটা বানায়। final=false হলে এখনো-অপূর্ণ অবস্থায় target-এর সাথে না মিললে কার লুকানো থাকে।
const preKarOf = k => (k.c === 'KeyD' && !k.s) ? 'ি' : (k.c === 'KeyC' ? (k.s ? 'ৈ' : 'ে') : null)
const keyLbl = (code, s) => cleanBanglaChar(KM[code][s])
const isConsCh = ch => /^[ক-হড়-য়ৎ]/.test(ch)
function composeKeysEx(keys, final, target) {
  let body = '', P = null, preAt = -1, hasantPending = false, base = -1   // base: বর্তমান ব্যঞ্জনগুচ্ছের প্রথম ব্যঞ্জনের অবস্থান (রেফ সেখানে বসে)
  const flush = () => { if (P != null && preAt >= 0) { body = body.slice(0, preAt) + P + body.slice(preAt); P = null; preAt = -1 } }
  const dangling = () => { if (P != null && preAt < 0) { body += P; P = null } }   // ব্যঞ্জন ছাড়া একা কার
  for (const k of keys) {
    if (k.c === 'Space') { if (hasantPending) { body += '্'; hasantPending = false } flush(); dangling(); base = -1; body += ' '; continue }
    if (k.c === 'KeyG' && !k.s) { hasantPending = true; continue }
    if (hasantPending) {
      hasantPending = false
      const fv = FULLV[k.c + '_' + k.s]
      if (fv) { flush(); dangling(); body += fv; continue }                  // G + কী = পূর্ণরূপ স্বরবর্ণ
      if (!KM[k.c]) continue
      const j = '্' + KM[k.c][k.s]                                            // হসন্ত + ব্যঞ্জন: যুক্তাক্ষর বাড়ছে
      if (P != null && preAt >= 0) { body += j; preAt = body.length } else { dangling(); body += j }
      continue
    }
    let out
    if (k.c === 'KeyG' && k.s) out = '।'
    else if (KM[k.c]) out = KM[k.c][k.s]
    else continue
    const pk = preKarOf(k)
    if (pk) { flush(); dangling(); P = pk; preAt = -1; continue }              // কার আগে এসেছে: ব্যঞ্জনের জন্য অপেক্ষা
    if (out.charAt(0) === '্') {                                                // র-ফলা / য-ফলা
      if (P != null && preAt >= 0) { body += out; preAt = body.length } else { dangling(); body += out }
    } else if (out === 'র্') {                                                  // রেফ (Shift+A): ব্যঞ্জনের পরে চাপা হয়, তাই আগের গুচ্ছের প্রথম ব্যঞ্জনের আগে বসে
      if (base >= 0 && base < body.length && (P == null || preAt >= 0)) {
        body = body.slice(0, base) + out + body.slice(base)
        if (preAt >= 0 && preAt > base) preAt += out.length
        base += out.length
      } else { dangling(); body += out }
    } else if (isConsCh(out)) {
      if (P != null && preAt < 0) { base = body.length; body += out; preAt = body.length }   // কারের ব্যঞ্জন এল
      else if (P != null && body.endsWith('্')) { body += out; preAt = body.length }        // রেফ/ফলার পরে যুক্তাক্ষর চলছে
      else { flush(); base = body.length; body += out }                                     // নতুন ব্যঞ্জনগুচ্ছ
    } else {                                                                    // া ী ু ূ ৃ ঁ ং ঃ ৌ, স্বরবর্ণ, চিহ্ন
      flush(); dangling(); body += out; base = -1
    }
  }
  if (hasantPending) body += '্'                                           // শেষে চাপা হসন্ত (G): লেখায় বসাও
  const N = x => x.normalize('NFD')
  // hidden: কার চাপা হয়েছে কিন্তু এখনো লেখায় বসেনি (রঙ দেওয়ার জন্য)
  if (P != null) {
    if (preAt >= 0) {
      const cand = N(body.slice(0, preAt) + P + body.slice(preAt))
      const ok = final || !target || N(target).startsWith(cand)
      return { text: ok ? cand : N(body), hidden: ok ? '' : P }
    }
    // একা কার (লক্ষ্যে ঠিক ওই কারটাই আসছে): সাথে সাথে লেখায় বসাও
    if (!final && target && N(target).startsWith(N(body) + P)) return { text: N(body) + P, hidden: '' }
    return { text: N(final ? body + P : body), hidden: final ? '' : P }
  }
  return { text: N(body), hidden: '' }
}
const composeKeys = (keys, final, target) => composeKeysEx(keys, final, target).text

// ---- টেক্সট → বিজয় কী-ক্রম (পাঠ্যক্রমের লেখা থেকে স্বয়ংক্রিয়ভাবে) ----
// নিয়ম: ি ে ৈ (এবং ো-এর ে) ব্যঞ্জনগুচ্ছের আগে চাপতে হয়; রেফ = Shift+A; র-ফলা = Z; য-ফলা = Shift+Z; অন্য যুক্তাক্ষর = G + ব্যঞ্জন
const INV = {}   // 'ক' → K(...), 'ড়' (ড + নুক্তা) → K(...)
Object.keys(KM).forEach(code => KM[code].forEach((v, s) => {
  if (/^[ক-হড়-য়ৎ]়?$/.test(v) && !(v in INV)) INV[v] = K(code, s)
}))
const INDEP = {
  'অ': [K('KeyF', 1)], 'আ': [K('KeyG', 0), K('KeyF', 0)], 'ই': [K('KeyG', 0), K('KeyD', 0)], 'ঈ': [K('KeyG', 0), K('KeyD', 1)],
  'উ': [K('KeyG', 0), K('KeyS', 0)], 'ঊ': [K('KeyG', 0), K('KeyS', 1)], 'ঋ': [K('KeyG', 0), K('KeyA', 0)],
  'এ': [K('KeyG', 0), K('KeyC', 0)], 'ঐ': [K('KeyG', 0), K('KeyC', 1)], 'ও': [K('KeyX', 0)], 'ঔ': [K('KeyG', 0), K('KeyX', 1)]
}
const SIGN_KEYS = {
  'া': [K('KeyF', 0)], 'ি': [K('KeyD', 0)], 'ী': [K('KeyD', 1)], 'ু': [K('KeyS', 0)], 'ূ': [K('KeyS', 1)], 'ৃ': [K('KeyA', 0)],
  'ে': [K('KeyC', 0)], 'ৈ': [K('KeyC', 1)], 'ো': [K('KeyC', 0), K('KeyF', 0)], 'ৌ': [K('KeyC', 0), K('KeyX', 1)],
  'ঁ': [K('Digit7', 1)], 'ং': [K('KeyQ', 1)], 'ঃ': [K('Backslash', 1)]
}
function textToKeys(raw) {
  const s = raw.normalize('NFC'), out = []
  const consAt = i => {
    const two = s.slice(i, i + 2)
    if (INV[two]) return [INV[two], 2]
    if (s[i] && INV[s[i]]) return [INV[s[i]], 1]
    return null
  }
  let i = 0
  while (i < s.length) {
    const ch = s[i]
    if (ch === ' ') { out.push(K('Space', 0)); i++; continue }
    if (INDEP[ch]) { out.push(...INDEP[ch]); i++; continue }
    if (ch === '।') { out.push(K('KeyG', 1)); i++; continue }                    // দাঁড়ি = Shift+G
    if (ch === ',') { out.push(K('Comma', 0)); i++; continue }
    if (ch === '\u09CD' && consAt(i + 1)) {                                       // একা ফলা-চিহ্ন (্য, ্র, ...): র = Z, য = Shift+Z, বাকি = G + ব্যঞ্জন
      const [kk, ll] = consAt(i + 1), cc = s.slice(i + 1, i + 1 + ll)
      if (cc === 'র') out.push(K('KeyZ', 0)); else if (cc === 'য') out.push(K('KeyZ', 1)); else out.push(K('KeyG', 0), kk)
      i += 1 + ll; continue
    }
    if (ch === '\u09CD') { out.push(K('KeyG', 0)); i++; continue }               // একা হসন্ত (পরে ব্যঞ্জন নেই) = G
    if (!consAt(i)) {
      if (SIGN_KEYS[ch]) { out.push(...SIGN_KEYS[ch]); i++; continue }       // একা কার-চিহ্ন
      throw new Error('অজানা অক্ষর "' + ch + '" (' + raw + ')')
    }
    const pre = [], body = [], post = []
    let reph = false
    let j = i
    if (s[j] === 'র' && s[j + 1] === '্' && consAt(j + 2)) { j += 2; reph = true }   // রেফ: ব্যঞ্জনের পরে চাপতে হয় (Shift+A)
    const c0 = consAt(j); body.push(c0[0]); j += c0[1]
    while (s[j] === '্' && consAt(j + 1)) {                                                       // যুক্তাক্ষর / ফলা
      const [k2, l2] = consAt(j + 1)
      const chn = s.slice(j + 1, j + 1 + l2)
      if (chn === 'র') body.push(K('KeyZ', 0))
      else if (chn === 'য') body.push(K('KeyZ', 1))
      else body.push(K('KeyG', 0), k2)
      j += 1 + l2
    }
    while (j < s.length && SIGN_KEYS[s[j]]) {                                                     // কার ও চিহ্ন
      const sg = s[j]
      if (sg === 'ি') pre.push(K('KeyD', 0))
      else if (sg === 'ে') pre.push(K('KeyC', 0))
      else if (sg === 'ৈ') pre.push(K('KeyC', 1))
      else if (sg === 'ো') { pre.push(K('KeyC', 0)); post.push(K('KeyF', 0)) }
      else if (sg === 'ৌ') { pre.push(K('KeyC', 0)); post.push(K('KeyX', 1)) }
      else post.push(...SIGN_KEYS[sg])
      j++
    }
    const base = out.length + pre.length   // যুক্তবর্ণের কীগুলো চিহ্নিত: একই যুক্তবর্ণের কীগুলোর আইডি এক, cstep = ক্রম
    const tagged = body.length > 1 ? body.map((k, n) => ({ ...k, cj: base, cstep: n })) : body
    if (reph) out.push(...pre, ...body, K('KeyA', 1), ...post)   // রেফ: কার → ব্যঞ্জন → রেফ (যেমন ঘূর্ণি: ঘ ূ ি ণ রেফ)
    else out.push(...pre, ...tagged, ...post)
    i = j
  }
  return out
}

// ================= পাঠ্যক্রম (Scientific Learning Sequence) =================
// Key → অক্ষর → কার → শব্দ → যুক্তবর্ণ → বাক্য → Speed
const toBn = n => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d])
const rep = (x, n) => Array(n).fill(x).join(' ')                       // "ক ক ক ক ..."
const alt = (a, b, n) => Array(n).fill(a + ' ' + b).join(' ')          // "ক খ ক খ ..."
const rot = s => { const t = s.split(' '); return t.map((_, i) => t.slice(i).concat(t.slice(0, i)).join(' ')) }   // ঘুরিয়ে মিশ্র
const LN = s => s.split('\n').map(x => x.trim().replace(/\s+/g, ' ')).filter(Boolean)      // প্রতি লাইন একটা আইটেম
const WD = s => s.trim().split(/\s+/)                                                         // প্রতি শব্দ একটা আইটেম
const chunk = (s, n) => { const t = s.trim().split(/\s+/), o = []; for (let i = 0; i < t.length; i += n) o.push(t.slice(i, i + n).join(' ')); return o }
const mk = (text, extra) => ({ text, keys: textToKeys(text), ...extra })
const R = (label, arr, extra) => ({ label, items: arr.map(t => mk(t, extra)) })
const ST = (title, emoji, tip, rounds, opts = {}) => ({ title, emoji, tip, rounds, ...opts })

// ---- ধাপ ০: আঙুল ও কীবোর্ড (সারি ধরে) — আগের ৬টি সারির লেভেল ----
const ROW_STAGES = RAW_LEVELS.slice(0, 6).map((l, i) => {
  const intro = (l.introKeys || []).map(k => {
    const hs = k.c === 'KeyG' && !k.s
    return { text: hs ? '্' : KM[k.c][k.s], keys: [k], virtual: hs }
  })
  const emojis = ['🏠', '⬆️', '🔝', '⏫', '⬇️', '🔽']
  return {
    title: l.t.replace(/^\S+\s/, ''), emoji: emojis[i], tip: l.d,
    rounds: [{ label: 'কী খুঁজে নিই', items: intro }, { label: 'শব্দ', items: l.items }]
  }
})

// ছোট কী-স্টেজ: ইংরেজি কী (F J / F D S A / J K L) ধরে, প্রতিটি কী-র আসল অক্ষর দিয়ে
const KEY_STAGE = (title, emoji, tip, codes) => {
  const chars = codes.map(c => KM[c][0])
  return ST(title, emoji, tip, [
    R('কী খুঁজে নিই', chars),
    R('বারবার', chars.map(x => rep(x, 8))),
    R('মিশ্র', rot(chars.join(' ')))
  ])
}

const CURRICULUM = [
  { id: 'a', title: 'আঙুল ও কীবোর্ড', emoji: '🖐️', color: '#0d9488',
    blurb: 'প্রথমে F, J আর স্পেস (একসাথে), তারপর বাম-ডান হাত, তারপর সারি ধরে আঙুলের জায়গা চিনে নিন।', stages: [
      ST('হোম সারি: F · J · স্পেস', '🏠', 'তর্জনী F আর J-এ। শব্দের ফাঁকে স্পেসবার — বুড়ো আঙুল দিয়ে চেপে আবার F/J-এ ফিরুন।', [
        R('কী খুঁজে নিই', [KM.KeyF[0], KM.KeyJ[0]]),
        R('অক্ষর', ['ক', 'কা', 'ক', 'কা']),
        R('স্পেস দিয়ে', ['ক কা', 'কা ক', 'কা কা', 'ক ক']),
        R('বারবার স্পেস', ['ক কা ক', 'কা ক কা', 'ক ক ক']),
        R('মিশ্র', ['কা ক কা ক', 'ক কা কা ক', 'কা কা ক কা']),
        R('পরীক্ষা (স্পেস সহ)', ['কা ক কা', 'ক কা ক কা', 'কা ক ক কা', 'ক কা কা ক কা'])
      ], { teachSpace: true, gate: 95 }),
      KEY_STAGE('বাম হাত: F D S A', '👈', 'বাম হাতের আঙুল: A (কনিষ্ঠা) S D F।', ['KeyF', 'KeyD', 'KeyS', 'KeyA']),
      KEY_STAGE('ডান হাত: J K L', '👉', 'ডান হাতের আঙুল: J (তর্জনী) K L।', ['KeyJ', 'KeyK', 'KeyL']),
      ...ROW_STAGES
    ] },

  { id: 'b', title: 'ধাপ ১ — স্বরবর্ণ', emoji: '🔤', color: '#ea580c',
    blurb: 'অ আ ই ঈ উ ঊ ঋ এ ঐ ও ঔ — একসাথে সবকিছু নয়, আগে শুধু স্বরবর্ণ।', stages: [
      ST('স্বরবর্ণ চিনি', '🅰️', 'অ = Shift+F, ও = X। বাকিগুলো G চেপে ছেড়ে তারপর কী।', [
        R('একটি করে', ['অ', 'আ', 'ই', 'ঈ', 'উ', 'ঊ', 'ঋ', 'এ', 'ঐ', 'ও', 'ঔ'].map(x => rep(x, 10)))
      ]),
      ST('জোড়া জোড়া', '👯', 'কাছাকাছি দুটো স্বরবর্ণ বারবার — আঙুল ঠিক কী-তে যাচ্ছে মিলিয়ে নিন।', [
        R('জোড়া', [alt('অ', 'আ', 4), alt('ই', 'ঈ', 6), alt('উ', 'ঊ', 6), alt('ঋ', 'এ', 6), alt('এ', 'ঐ', 6), alt('ও', 'ঔ', 6)]),
        R('উল্টো জোড়া', [alt('আ', 'অ', 5), alt('ঈ', 'ই', 7), alt('ঊ', 'উ', 7), alt('এ', 'ঋ', 7), alt('ঐ', 'এ', 7), alt('ঔ', 'ও', 7)])
      ]),
      ST('উলট-পালট', '🌀', 'কোনো প্যাটার্ন নেই — শুধু চোখ আর আঙুলের খেলা!', [
        R('এলোমেলো', [
          ...chunk('আ এ অ ঈ ঈ অ উ ঈ ই আ আ আ ই ই ঔ এ এ ই ঔ আ উ ও ও ও ঈ ঈ অ অ ই ঔ ঔ', 12),
          ...chunk('আ অ ই ঈ অ ঈ ই আ অ আ ই ঔ এ এ ই ঔ আ উ ও ও ও ঈ ই ঔ আ উ ও ও ও ঈ অ ই ঔ', 12),
          ...chunk('অ ই উ ঋ ও এ ও আ ঈ ঊ ঐ ঔ ঔ আ উ ও ও ও ঈ ঈ অ অ', 12)
        ])
      ])
    ] },

  { id: 'c', title: 'ধাপ ২ — ব্যঞ্জনবর্ণ', emoji: '🔡', color: '#7c3aed',
    blurb: 'সব ব্যঞ্জন মাত্র কয়েকটি দলে — প্রতিটি দলে একটি করে, মিশ্র, তারপর এলোমেলো।', stages: [
      ST('ক-বর্গ', '🅺', 'ক খ গ ঘ ঙ', [
        R('একটি করে', ['ক', 'খ', 'গ', 'ঘ', 'ঙ'].map(x => rep(x, 10))), R('মিশ্র', rot('ক খ গ ঘ ঙ')),
        R('এলোমেলো', ['ক গ খ ঙ ঘ', 'ঙ ঘ ক খ গ', 'খ ঙ গ ক ঘ', 'ঘ ক ঙ গ খ'])]),
      ST('চ-বর্গ', '🅲', 'চ ছ জ ঝ ঞ', [
        R('একটি করে', ['চ', 'ছ', 'জ', 'ঝ', 'ঞ'].map(x => rep(x, 10))), R('মিশ্র', rot('চ ছ জ ঝ ঞ')),
        R('এলোমেলো', ['জ চ ঞ ছ ঝ', 'ঝ ছ চ জ ঞ', 'ঞ জ ঝ চ ছ', 'ছ ঞ জ ঝ চ'])]),
      ST('ট-বর্গ', '🆃', 'ট ঠ ড ঢ ণ', [
        R('একটি করে', ['ট', 'ঠ', 'ড', 'ঢ', 'ণ'].map(x => rep(x, 10))), R('মিশ্র', rot('ট ঠ ড ঢ ণ')),
        R('এলোমেলো', ['ড ট ণ ঠ ঢ', 'ঢ ঠ ট ড ণ', 'ণ ড ঢ ট ঠ', 'ঠ ণ ড ঢ ট'])]),
      ST('ত-বর্গ', '🅳', 'ত থ দ ধ ন', [
        R('একটি করে', ['ত', 'থ', 'দ', 'ধ', 'ন'].map(x => rep(x, 10))), R('মিশ্র', rot('ত থ দ ধ ন')),
        R('এলোমেলো', ['দ ত ন ধ থ', 'ন থ ত দ ধ', 'ধ ন থ ত দ', 'থ ধ ন দ ত', 'ন দ ত ধ থ'])]),
      ST('প-বর্গ', '🅿️', 'প ফ ব ভ ম', [
        R('একটি করে', ['প', 'ফ', 'ব', 'ভ', 'ম'].map(x => rep(x, 10))), R('মিশ্র', rot('প ফ ব ভ ম')),
        R('এলোমেলো', ['ব প ম ফ ভ', 'ম ভ প ব ফ', 'ফ ম ব ভ প', 'ভ ফ প ম ব'])]),
      ST('য র ল', '🌈', 'য র ল', [
        R('একটি করে', ['য', 'র', 'ল'].map(x => rep(x, 10))), R('মিশ্র', rot('য র ল')),
        R('এলোমেলো', ['র য ল', 'ল র য', 'য ল র', 'র ল য'])]),
      ST('শ ষ স হ', '🐍', 'শ ষ স হ', [
        R('একটি করে', ['শ', 'ষ', 'স', 'হ'].map(x => rep(x, 10))), R('মিশ্র', rot('শ ষ স হ')),
        R('এলোমেলো', ['স শ হ ষ', 'হ ষ শ স', 'ষ হ স শ', 'শ স ষ হ'])]),
      ST('বিশেষ ব্যঞ্জন', '💎', 'ড় ঢ় য় ৎ — একটু আলাদা ধরনের।', [
        R('একটি করে', ['ড়', 'ঢ়', 'য়', 'ৎ'].map(x => rep(x, 10))), R('মিশ্র', rot('ড় ঢ় য় ৎ')),
        R('এলোমেলো', ['য় ড় ৎ ঢ়', 'ঢ় ৎ য় ড়', 'ড় য় ঢ় ৎ'])]),
      ST('সব ব্যঞ্জন একসাথে', '🧺', 'নতুন কোনো অক্ষর নেই — শেখা সবকিছু মিশে যাচ্ছে।', [
        R('দল ধরে', ['ক খ গ ঘ ঙ', 'চ ছ জ ঝ ঞ', 'ট ঠ ড ঢ ণ', 'ত থ দ ধ ন', 'প ফ ব ভ ম', 'য র ল', 'শ ষ স হ', 'ড় ঢ় য় ৎ']),
        R('সব মিলিয়ে', ['ক চ ট ত প য শ', 'খ ছ ঠ থ ফ র ষ', 'গ জ ড দ ব ল স', 'ঘ ঝ ঢ ধ ভ হ', 'ঙ ঞ ণ ন ম', 'ড় ঢ় য় ৎ'])]),
      ST('ফুল মিক্সড', '🎲', 'কোনো দল নেই — পুরোপুরি এলোমেলো!', [
        R('মিশ্র ১', ['ক ত ম জ র ফ', 'শ ব ঘ ন চ ড', 'ল প ষ দ খ হ', 'ভ ঙ স ট য থ', 'ঢ গ ছ র ম ণ', 'ন ঝ ক ফ ড ব']),
        R('মিশ্র ২', ['ধ চ প ল গ ষ', 'র ভ ট ন জ হ', 'ম খ স ড য ঙ', 'থ ব ণ শ ফ ঘ', 'দ ক ঢ ছ য় ঝ']),
        R('মিশ্র ৩', ['ব জ ধ ক র ণ', 'স প ঘ ল ট ফ', 'য ন ষ ম চ হ', 'ড ভ ঙ থ খ শ', 'ঢ গ ছ দ ৎ ঝ'])])
    ] },

  { id: 'd', title: 'ধাপ ৩ — কার ও ফলা চিহ্ন', emoji: '✨', color: '#db2777',
    blurb: 'আগে সব কার, তারপর ফলা — চিহ্ন, জোড়া, মিশ্র, ব্যঞ্জনের সাথে, শেষে কার ও ফলা মিলিয়ে।', stages: [
      ST('কার চিনি', '🔍', 'লক্ষ্য: কোন কার কোন কী-তে, সেটা আঙুলে বসানো।', [
        R('একটি করে', ['া', 'ি', 'ী', 'ু', 'ূ', 'ৃ', 'ে', 'ৈ', 'ো', 'ৌ'].map(x => rep(x, 10)))]),
      ST('কার জোড়া', '👯', 'কাছাকাছি কারগুলো জোড়ায় জোড়ায়।', [
        R('জোড়া', ['া ি া ি া ি া ি', 'ি ী ি ী ি ী ি ী', 'ু ূ ু ূ ু ূ ু ূ', 'ে ৈ ে ৈ ে ৈ ে ৈ', 'ো ৌ ো ৌ ো ৌ ো ৌ']),
        R('উল্টো', ['ি া ি া ি া ি া', 'ী ি ী ি ী ি ী ি', 'ূ ু ূ ু ূ ু ূ ু', 'ৈ ে ৈ ে ৈ ে ৈ ে', 'ৌ ো ৌ ো ৌ ো ৌ ো'])]),
      ST('কার মিশ্র', '🎡', 'এখন কোনো প্যাটার্ন নেই।', [
        R('মিশ্র', ['া ূ ি ৈ ো ৃ', 'ী ু ে ৌ া ূ', 'ৃ ো ৈ ি ু ে', 'ৌ ী া ৃ ূ ো', 'ে ি ৌ ু ৈ ী']),
        R('আরেক সেট', ['ূ ে া ৃ ী ো', 'ৈ ু ি ৌ া ে', 'ী ো ূ ি ৃ ৈ', 'ু া ে ী ৌ ূ'])]),
      ST('ক + কার', '🎯', 'আসল ট্রেনিং শুরু! ি ে ৈ ো — আগে কার, তারপর ক।', [
        R('সব কার', ['কা কি কী কু কূ কৃ কে কৈ কো কৌ']),
        R('একটি করে', ['কা', 'কি', 'কী', 'কু', 'কূ', 'কৃ', 'কে', 'কৈ', 'কো', 'কৌ'].map(x => rep(x, 5)))]),
      ST('ফলা চিনি', '🔀', 'শুধু ফলা-চিহ্ন: য ( ্য ), র ( ্র ), ল ( ্ল ), ব ( ্ব ), ম ( ্ম ), ন/ণ ( ্ন/্ণ )।', [
        R('ফলা চিনি', ['্য', '্র', '্ল', '্ব', '্ম', '্ন', '্ণ'].map(x => rep(x, 3))),
        R('বারবার', [rep('্য', 6), rep('্র', 6)])]),
      ST('ফলা জোড়া', '👯', 'কাছাকাছি ফলাগুলো জোড়ায় জোড়ায়।', [
        R('জোড়া', [alt('ক্য', 'ক্র', 4), alt('ক্ল', 'ক্ব', 4), alt('ক্ম', 'ক্ন', 4), alt('ত্য', 'ত্র', 4), alt('ম্য', 'ম্র', 4)]),
        R('উল্টো', [alt('ক্র', 'ক্য', 4), alt('ক্ব', 'ক্ল', 4), alt('ক্ন', 'ক্ম', 4), alt('ত্র', 'ত্য', 4), alt('ম্র', 'ম্য', 4)])]),
      ST('ফলা মিশ্র', '🎲', 'এখন সব ফলা এলোমেলো — আর কিছু শব্দও।', [
        R('ফলা মিশ্র', ['ক্য ক্র ক্ল ক্ব', 'ক্ম ক্ন ক্ণ ত্য', 'ত্র ত্ন ত্ম ত্ব', 'দ্ম প্ল ম্ন হ্ন']),
        R('ফলাযুক্ত শব্দ', WD('সহ্য সত্য গ্রহ প্রথম ক্লান্ত ম্লান বিশ্ব অশ্ব পদ্ম আত্মা রত্ন চিহ্ন'))]),
      ST('ব্যঞ্জন + ফলা', '🧬', 'প্রতিটি ব্যঞ্জনের সাথে ফলা — একটার পর একটা।', [
        R('য/র ফলা', ['ক্র খ্য গ্র ঘ্য', 'চ্র ছ্য জ্র ঝ্য', 'ট্র ঠ্য ড্র ঢ্য', 'ত্র থ্য দ্র ধ্য', 'প্র ফ্য ব্র ভ্য', 'ম্র ম্য শ্র ষ্য']),
        R('ল/ব/ম/ন ফলা', ['ক্ল গ্ল প্ল ফ্ল', 'ত্ব দ্ব শ্ব স্ব', 'ক্ম ত্ম দ্ম ষ্ম', 'ত্ন ন্ন হ্ন ষ্ন'])]),
      ST('কার + ফলা মিশ্র', '🌀', 'এবার কার আর ফলা একসাথে — ফলা আগে, কার পরে।', [
        R('র-ফলা + কার', ['ক্রা ক্রি ক্রী ক্রু ক্রে ক্রো ক্রৌ', 'গ্রা গ্রি গ্রু গ্রে গ্রো', 'প্রা প্রি প্রু প্রে প্রৈ']),
        R('য-ফলা + কার', ['ক্যা ক্যি ক্যু ক্যে ক্যো', 'ব্যা ব্যি ব্যু ব্যে ব্যো', 'ম্যা ম্যি ম্যু ম্যে ম্যো']),
        R('ল/ব/ম/ন-ফলা + কার', ['ক্লা ক্লি ক্লু ক্লে ক্লো', 'ত্বা ত্বি ত্বু ত্বে', 'ক্মা ক্মি ক্মু ক্মে', 'ত্না ত্নি ত্নে ত্নো']),
        R('মিশ্র', ['ক্রা ক্যি গ্রু ব্যে প্রো', 'ম্যা ক্রি প্রে ক্যো গ্রা', 'ব্রী ত্যু ক্রে ম্যো প্রা', 'ক্লো ত্বি ক্মা ত্নে'])
      ]),
      ST('চন্দ্রবিন্দু, অনুস্বর, বিসর্গ - চিনি', '⌨️', 'চন্দ্রবিন্দু (ঁ) = Shift+7, অনুস্বর (ং) = Shift+Q, বিসর্গ (ঃ) = Shift+\\ — এই তিনটি কী-ই আগে চিনে নিন।', [
        R('কী খুঁজে নিই', ['ঁ', 'ং', 'ঃ']),
        R('বারবার', [rep('ঁ', 6), rep('ং', 6), rep('ঃ', 6)]),
        R('মিশ্র', ['ঁ ং ঃ', 'ঃ ঁ ং', 'ং ঃ ঁ', 'ঁ ঃ ং'])]),
      ST('চন্দ্রবিন্দু, অনুস্বর, বিসর্গ - দিয়ে বর্ণ+শব্দ', '🔸', 'চন্দ্রবিন্দু (ঁ) = Shift+7, অনুস্বর (ং) = Shift+Q, বিসর্গ (ঃ) = Shift+\\। অক্ষরের পরে বসে।', [
        R('চিহ্ন চিনি', [rep('চাঁ', 3), rep('সং', 3), rep('দুঃ', 3)]),
        R('মিশ্র চিহ্ন', ['চাঁ সং দুঃ', 'দুঃ চাঁ সং', 'সং দুঃ চাঁ']),
        R('শব্দ', WD('চাঁদ বাংলা দুঃখ সংখ্যা ভাঁজ বাঁশি'))]),
      ST('রেফ, হসন্ত ও দাঁড়ি', '🔺', 'রেফ (র্ক) = Shift+A, হসন্ত (্) = G, দাঁড়ি (।) = Shift+G।', [
        R('কী খুঁজে নিই', ['র্ক', '্', '।']),
        R('রেফ', [rep('র্ক', 6)]),
        R('হসন্ত', [rep('্', 6)]),
        R('দাঁড়ি', [rep('।', 6)]),
        R('রেফ হসন্ত দাঁড়ি মিশ্র', ['র্ক ্ ।', 'র্ক ্ ।', '। ্ র্ব', 'র্ক ্ ।']),
        R('রেফ শব্দ', WD('বার্গার শব্দার্থ অর্জন বর্ণ')),
        R('হসন্ত শব্দ', WD('উদ্যাপন শিক্ষা বাক্পটু ওহ্')),
        R('দাঁড়ি শব্দ', WD('চলন্ত। শব্দার্থ। অর্জন। বর্ণ।'))]),
      ST('রেফ, হসন্ত, দাঁড়ি মিশ্রশব্দ', '🎯', 'রেফ, হসন্ত আর দাঁড়ি একসাথে — সব মিলিয়ে।', [
        R('মিশ্র', WD('বার্গার শব্দার্থ অর্জন বর্ণ উদ্যাপন শিক্ষা বাক্পটু ওহ্ চলন্ত। শব্দার্থ। অর্জন। বর্ণ।'))])
    ]},

  { id: 'e', title: 'ধাপ ৪ — স্বরবর্ণ, ব্যঞ্জন + কার, ফলাসহ অন্যান্য অনুশীলন', emoji: '🎵', color: '#2563eb',
    blurb: 'স্বরবর্ণ, ব্যঞ্জনবর্ণ, কার, ফলা, চন্দ্রবিন্দু — সব অক্ষর এক জায়গায়।', stages: [
      ST('দ্রুত রিভিশন', '⚡', 'ব্যঞ্জন + কার + ফলা, পুরোনো পাঠ ঝালিয়ে নিন।', [
        R('ব্যঞ্জন + কার', ['কা কি কী কু কূ কৃ কে কৈ কো কৌ', 'গা গি গী গু গূ গৃ গে গৈ গো গৌ', 'তা তি তী তু তূ তৃ তে তৈ তো তৌ', 'না নি নী নু নূ নৃ নে নৈ নো নৌ', 'পা পি পী পু পূ পৃ পে পৈ পো পৌ']),
        R('এলোমেলো', ['গী নু কৈ পা তৃ', 'মো কি ধু রে চৌ', 'বে কৃ শা যু নী']),
        R('ফলা + কার', ['প্রা প্রি প্রু প্রে প্রো', 'ত্রা ত্রি ত্রু ত্রে ত্রো', 'ক্যা ক্যি ক্যু ক্যে ক্যো', 'গ্রা গ্রি গ্রু গ্রে গ্রো']),
        R('ফলা + কার মিশ্র', ['ক্রা কি ক্যু গো প্রে', 'ত্রি মো ব্যা নী স্রু', 'শ্রে ধু ম্যো চা ক্রী'])]),
      ST('স্বরবর্ণ + ব্যঞ্জন', '🎼', 'স্বরবর্ণও এবার মিশছে — কার আর ফলাসহ।', [
        R('মিশ্র ১', ['অ কা ই গী উ তু এ নে ও পো', 'ঈ কি আ মা ঊ পু ঐ দৌ ঔ রে', 'এ কু ও বি ই ধী আ লা উ শু']),
        R('মিশ্র ২', ['ঋ কৃ আ গো ঐ নী ও চা', 'ঈ ফু এ দে ঔ মৈ উ ভা', 'অ রু ই বী এ খে ও হো']),
        R('ফলাসহ মিশ্র', ['অ ক্রা ই ত্যি উ প্রে', 'এ গ্রো ঈ ক্রু ও ত্রী', 'আ ম্যা ঊ ব্রে ঐ ক্যো'])]),
      ST('বাকি ব্যঞ্জন ও চিহ্ন', '🔤', 'ঘ ঙ ঢ ষ ৎ ড় ঢ় য় আর ঁ ং ঃ — এগুলোও এখন অনুশীলন।', [
        R('বাকি ব্যঞ্জন', ['ঘ ঙ ঢ ষ ৎ ড় ঢ় য়', 'ঘা ঙা ঢা ষা ৎা ড়া ঢ়া য়া', 'ঘি ঢি ষি ড়ি ঢ়ি', 'ঘু ঢু ষু ড়ু ঢ়ু']),
        R('চিহ্ন', ['চাঁ কং দুঃ', 'দুঃ সং চাঁ', 'সং চাঁ দুঃ']),
        R('শব্দ', ['ঘর ঢেউ ষোল জগৎ বাঙালি', 'বড় দড়ি গাঢ় জয় নয় দুঃখ চাঁদ', 'ঘরে ঢুকে ষষ্ঠ ঢেউ দেখি।', 'বাঙালি বাংলা ভাষায় কথা বলে।'])]),
      ST('ফলার বাকি অংশ', '🔗', 'ল, ম, ন ফলা — ক্ল, পদ্ম, রত্ন।', [
        R('একটি করে', ['ক্ল গ্ল প্ল', 'ক্ম দ্ম ষ্ম', 'ত্ন ন্ন ষ্ন']),
        R('ফলা + কার', ['ক্লা ক্লি ক্লু ক্লে', 'পদ্মা পদ্মি পদ্মে', 'রত্না রত্নি']),
        R('ফলাযুক্ত শব্দ', ['ক্লান্ত গ্লানি প্লাবন', 'পদ্মফুল রত্ন স্নান', 'ক্লাস প্লেট গ্লাস']),
        R('মিশ্র ফলা', ['ক্ল ক্ম ত্ন', 'প্ল দ্ম ষ্ম', 'গ্ল ত্ন ন্ন'])]),
      ST('রেফ, হসন্ত ও দাঁড়ি (সহজ)', '🔺', 'রেফ (র্ক) = Shift+A, তারপর ব্যঞ্জন। হসন্ত (্) = G (ব্যঞ্জনের পরে)। দাঁড়ি (।) = Shift+G (বাক্যের শেষে)।', [
        R('রেফ', ['র্ক', 'র্ম', 'র্ত', 'র্ব', 'র্ষ', 'র্ণ'].map(x => rep(x, 3))),
        R('হসন্ত', WD('ক্ ত্ ন্ ম্ প্ ল্ স্ ট্ ণ্ ষ্ দ্ ব্ ন্ ম্')),
        R('দাঁড়ি', ['খাই।', 'ঘরে।', 'বৃষ্টি।', 'ভাষা।']),
        R('মিশ্র', ['র্ক ত্ ।', 'ন্ র্ম ।', 'র্ত প্ ।', 'স্ র্ব ।'])]),
        ST('ফুল মিক্সড টেস্ট ⭐', '🏅', 'নির্ভুলতা ৯৫%+ হলে পরের ধাপ খুলবে — ধীরে, নির্ভুল!', [
        R('টেস্ট ১', ['অ কা ই গী উ তু এ নে', 'ও পা ঈ রু আ শী ঐ দো', 'ঊ মি ঋ কৃ ঔ ফে ই ভু']),
        R('টেস্ট ২', ['গো অ নী উ চা এ ধু', 'ঐ বী ই ঔ রে আ কু', 'পী ও ঋ শে ঈ দৌ উ']),
        R('টেস্ট ৩ (ফলাসহ)', ['অ প্রে ই ক্যো উ গ্রা', 'ত্রি ও ম্যু এ ক্রো ঈ', 'ব্রা আ ত্যে ঊ প্রি ঐ']),
        R('টেস্ট ৪ (সব অক্ষর)', ['ঘরে ঢুকে ষষ্ঠ ঢেউ দেখি। বাঙালি বাংলায় কথা বলে।', 'ক্লান্ত পদ্মফুল দেখে চাঁদের আলো দুঃখ ভুলে যায়।', 'জগৎ জুড়ে গাঢ় জয় ময়লা হয়, পদ্মা রত্ন অগ্নি।']),
        R('টেস্ট ৫ (চিহ্ন, রেফ, হসন্ত, দাঁড়ি ও বাকি অক্ষর)', ['ঝরনা ঋণ বাঞ্ছা', 'চাঁদ সংখ্যা দুঃখ বংশ', 'কর্ম ধর্ম শক্তি পদ্ম', 'বাংলা সংখ্যা দুঃখ চাঁদ।', 'কাজ শেষে শক্তি আসে।', 'ক্লান্ত পথিক ঘরে ফিরল।', 'ঝরনার জল ঠান্ডা। কৃষ্ণ নামে মন ভরে।'])], { gate: 95 })
    ] },

  { id: 'f', title: 'ধাপ ৫ — শব্দ', emoji: '📚', color: '#16a34a',
    blurb: 'হরেক রকমের শব্দ — স্বরবর্ণ, ব্যঞ্জন, কার, ফলা সব মিলিয়ে।', stages: [
      ST('২ অক্ষরের শব্দ', '🌱', 'ছোট ছোট শব্দ — এক নিঃশ্বাসে!', [
        R('শব্দ শিকার', WD('মা বাবা না তা সে কে যা দে নে')), R('মিশ্র', ['মা না তা সে কে', 'যা দে নে মা সে', 'কে তা না যা দে']),
        R('স্বরবর্ণ দিয়ে শুরু', WD('আম এক ইট উপর এখন অনেক ওজন')),
        R('ফলাযুক্ত', WD('প্রেম ক্রম শ্রম সত্য ভক্ত গ্রাম প্রাণ ব্যথা'))]),
      ST('৩ অক্ষরের শব্দ', '🌿', 'সাধারণ শব্দ, সাথে ফলা।', [
        R('শব্দ শিকার', WD('কলম কমল নদী পানি খেলা মানুষ সময় সকাল বিকাল')),
        R('মিশ্র', ['নদী খেলা কলম', 'সকাল মানুষ পানি', 'কমল সময় বিকাল']),
        R('ফলা ও কার', WD('প্রিয় ক্রমশ গ্রামে শ্রমিক প্রতিদিন'))]),
      ST('কারযুক্ত শব্দ', '🌳', 'কার, স্বরবর্ণ আর ফলা — সব কারই নিজে নিজে অভ্যাস হবে।', [
        R('শব্দ শিকার', WD('কাল কাজ দিন নীল ফুল দুধ দেশ মেলা বই নৌকা')),
        R('আরও শব্দ', WD('বাজার শিক্ষা বাংলা জীবন সমাজ পরিবার প্রয়োজন')),
        R('স্বরবর্ণ + কার', WD('আকাশ ইচ্ছা উৎসব ঐক্য এলাকা ওষুধ')),
        R('ফলা + কার শব্দ', WD('প্রেমিক ক্রোধ শ্রোতা চিত্র মিত্র প্রিয়'))]),
      ST('মিশ্র শব্দ', '🌈', 'স্বরবর্ণ, ব্যঞ্জন, কার, ফলা — সব একসাথে।', [
        R('মিশ্র ১', ['আমার বাবা প্রতিদিন কাজে যান', 'ঐক্য গ্রামে ইচ্ছা আকাশ', 'উৎসব ক্রমশ এলাকা প্রেম']),
        R('মিশ্র ২', ['অন্ন আনন্দ শ্রমিক ওষুধ', 'ব্যবহার ইচ্ছা এপ্রিল ক্রোধ']),
        R('চিহ্ন ও রেফ', WD('চাঁদ সংখ্যা কর্ম বর্ষা তর্ক দুঃখ'))]),
      ST('রেফ, হসন্ত ও দাঁড়ি শব্দ', '✏️', 'শব্দে রেফ, হসন্ত আর দাঁড়ি — তারপর বাক্যে।', [
        R('রেফ শব্দ', WD('কর্ম ধর্ম বর্ষা সর্প তর্ক শর্ত কার্য অর্জন নির্ভর সূর্য')),
        R('হসন্ত শব্দ', WD('উদ্যাপন শিক্ষা শক্তি সন্ধ্যা মন্দির কল্ কল্ সম্রাট')),
        R('দাঁড়ি দিয়ে বাক্য', ['কর্ম শেষ হলো।', 'ধর্মের কথা সবাই জানে।', 'শিক্ষা অর্জন করো।', 'বর্ণ শেখো, শব্দ গড়ো।'])]),
      ST('চন্দ্রবিন্দু, অনুস্বর, বিসর্গ', '🔤', 'চন্দ্রবিন্দু (ঁ) = Shift+7, অনুস্বর (ং) = Shift+Q, বিসর্গ (ঃ) = Shift+\\। তিনটি একসাথে।', [
        R('শব্দ', WD('চাঁদ সংখ্যা বংশ দুঃখ অতঃপর হাঁস')),
        R('বাক্য', ['চাঁদ উঠেছে আকাশে।', 'সংখ্যা গোনো, দুঃখ ভুলে যাও।', 'হাঁস পুকুরে সাঁতার কাটে।'])]),
      ST('চিহ্ন ও দাঁড়ির বাক্য', '🎯', 'চন্দ্রবিন্দু, অনুস্বর, বিসর্গ আর দাঁড়ি — বাক্যে একসাথে।', [
        R('বাক্য', ['চাঁদ উঠেছে আকাশে।', 'সংখ্যা গোনো, শঙ্খ বাজাও।', 'দুঃখ ভুলে যাও, আবার শুরু করো।', 'বাংলা গানে সংগীত আছে।']),
        R('বাক্য মিশ্র', ['হাঁস ও চাঁদ দেখি।', 'বংশ, দুঃখ আর পংক্তি।'])]),
      ST('স্মৃতি পরীক্ষা 🧠', '🧠', 'শব্দ একবার দেখুন, তারপর লুকিয়ে যাবে — না দেখে টাইপ করুন!', [
        R('দেখুন, মনে রাখুন, টাইপ করুন', WD('স্বাধীনতা পরিবার প্রয়োজন বিকাল মানুষ শিক্ষা ঐক্য প্রতিদিন আকাশ শ্রমিক'))], { gate: 95 })
    ] },
 
  { id: 'g', title: 'ধাপ ৬ — যুক্তবর্ণ', emoji: '🧩', color: '#e11d48',
    blurb: 'সহজ থেকে কঠিন — প্রতিটি ধাপে যুক্তবর্ণ, তারপর তার সাথে শব্দ।', stages: [
      ST('সাধারণ যুক্তবর্ণ', '🧱', 'যুক্তবর্ণ: ব্যঞ্জন, হসন্ত, ব্যঞ্জন। আগে একটা করে, তারপর শব্দে।', [
        R('একটি করে', WD('ক্ত ন্দ ন্ত ন্ধ ম্ব ম্প ঙ্গ চ্ছ জ্জ')),
        R('বারবার', ['ক্ত ক্ত ক্ত ক্ত', 'ন্দ ন্দ ন্দ ন্দ', 'ন্ত ন্ত ন্ত ন্ত', 'ন্ধ ন্ধ ন্ধ ন্ধ', 'ম্ব ম্ব ম্ব ম্ব', 'ম্প ম্প ম্প ম্প', 'ঙ্গ ঙ্গ ঙ্গ ঙ্গ', 'চ্ছ চ্ছ চ্ছ চ্ছ', 'জ্জ জ্জ জ্জ জ্জ']),
        R('শব্দে', WD('শক্ত সন্ধ্যা অন্ত আনন্দ উন্নতি আন্দোলন'))]),
      ST('আরও সাধারণ যুক্তবর্ণ', '🧱', 'স্ক স্ত স্থ ষ্ট ষ্ঠ প্ত গ্ন দ্ব ত্ব', [
        R('একটি করে', WD('স্ক স্ত স্থ ষ্ট ষ্ঠ প্ত গ্ন দ্ব ত্ব')),
        R('মিশ্র', ['ক্ত স্ক ন্দ স্থ', 'গ্ন ত্ব ম্প ষ্ঠ', 'দ্ব ন্ত স্ত প্ত']),
        R('শব্দে', WD('উত্তম এপ্রিল আস্থা ইষ্ট স্কুল স্থান'))]),
      ST('র-ফলা + য-ফলা', '🔗', 'র-ফলা: Z, য-ফলা: Shift+Z। দুটোই ব্যঞ্জনের সাথে।', [
        R('একটি করে', WD('ক্র গ্র প্র ব্র দ্র ত্র শ্র')),
        R('মিশ্র', ['ক্র গ্র প্র ব্র', 'দ্র ত্র শ্র ক্র', 'প্র দ্র গ্র ত্র']),
        R('শব্দে', WD('প্রবাস গ্রামে ক্রোধ শ্রেণি আগ্রহ ক্রিকেট')),
        
        R('একটি করে', WD('ক্য ব্য ম্য ন্য ত্য')),
        R('কার সহ', ['ব্যা ম্যি ন্যু ত্যে ক্যো', 'ক্যৌ ব্যী ম্যূ ন্যে ত্যা']),
        R('শব্দে', WD('ব্যবহার সত্যি ন্যায় অত্যন্ত ম্যাচ ব্যাপার')),]),
      ST('কঠিন যুক্তবর্ণ', '🏔️', 'এগুলো ধীরে ধীরে করবেন।', [
        R('একটি করে', WD('ক্ষ জ্ঞ শ্চ শ্ন ষ্ক স্ক্র ন্ত্র স্ত্র')), R('সবগুলো', ['ক্ষ জ্ঞ শ্চ শ্ন ষ্ক স্ক্র ন্ত্র স্ত্র']),
        R('শব্দে', WD('অক্ষর ক্ষমা উর্দু আক্ষরিক'))]),
      ST('যুক্তবর্ণ + কার', '🎀', 'ি ে ৈ ো আগে, তারপর পুরো যুক্তবর্ণ।', [
        R('কার সহ', WD('ক্তি ক্তু ক্তে ন্দি ন্তু ন্ধে ম্পা ঙ্গী স্তি স্থু')),
        R('ক্র + কার', WD('ক্রা ক্রি ক্রু ক্রে')), R('প্র + কার', WD('প্রা প্রি প্রু প্রে')), R('গ্র + কার', WD('গ্রা গ্রি গ্রু গ্রে')),
        R('শব্দে', WD('আসক্তি ইন্দু উর্দু শক্তি ভক্তি'))]),
      ST('ফুল কম্বিনেশন', '🎆', 'স্বরবর্ণ + ব্যঞ্জন + কার + যুক্তবর্ণ — সব একসাথে!', [
        R('কম্বো ১', ['অ ক্রা ই ন্দি উ প্রু', 'এ গ্রে ও স্তি আ ক্তে', 'ঈ ব্রা ঐ ম্পি ঔ ত্রু']),
        R('কম্বো ২', ['ক্ষ কৃ অ প্রে ই ন্ধু', 'জ্ঞ ও ক্রি এ স্ত্র আ', 'গ্রু ঊ ত্রি ঔ ব্রে ঈ'])]),
      ST('চন্দ্রবিন্দু, অনুস্বর, বিসর্গ ও যুক্তবর্ণ', '🎯', 'ঁ ং ঃ-এর সাথে যুক্তবর্ণ — শব্দ ও বাক্যে।', [
        R('শব্দ', WD('গুঁড়ো সংস্কৃত আঁকা দুঃসহ সংখ্যা')),
        R('বাক্য', ['আমরা বাংলা ভাষায় কথা বলি।', 'দুঃসহ সময়েও ছবি আঁকা চালিয়ে যাও।', 'শঙ্খ বাজছে, সংখ্যা বাড়ছে।রাখাল ছেলে বাঁশি বাজাচ্ছে।'])]),
      ST('চন্দ্রবিন্দু, অনুস্বর, বিসর্গ', '🔤', 'চন্দ্রবিন্দু (ঁ) = Shift+7, অনুস্বর (ং) = Shift+Q, বিসর্গ (ঃ) = Shift+\\ — যুক্তবর্ণের সাথে।', [
        R('শব্দ', WD('চাঁদ সংখ্যা দুঃখ অতঃপর বাংলা আঁখি')),
        R('বাক্য', ['অঙ্ক কষতে নিয়মিত অভ্যাস লাগে।', 'সংখ্যা বাড়ছে।', 'দুঃখ ভুলে যাও, অতঃপর শুরু করো।'])]),
      ST('হসন্ত, রেফ ও দাঁড়ি', '🏁', 'হসন্ত = G, রেফ = Shift+A, দাঁড়ি = Shift+G — একসাথে।', [
        R('শব্দ', WD('কর্ম ধর্ম কল্ কল্ শক্তি সন্ধ্যা বর্ষা সূর্য')),
        R('বাক্য', ['বেশ টক্। কাজ শেষে শক্তি আসে।', 'সূর্য উঠেছে। ধর্ম ও কর্মে দৃঢ় থাকো।', 'বর্ষা। শেষে। চাঁদ। উঠেছে। '])])
    ] },

  { id: 'h', title: 'বাক্য ও চূড়ান্ত পরীক্ষা', emoji: '🏆', color: '#ca8a04',
    blurb: 'পুরো বাক্য — সব ধরনের অক্ষর মিশিয়ে, তারপর কোনো ইঙ্গিত ছাড়া শেষ পরীক্ষা।', stages: [
      ST('বাক্য', '💬', 'শব্দের পরে ফাঁক নিজে থেকে বসবে, শেষে দাঁড়ি (।)।', [
        R('বাক্য', ['ঘূর্ণিঝড়ে ঊষা বক্ষে ঈগল অনুঃ ছায়া ঐ প্রৌঢ় ঋভু মঞ্চে উঠে ঔদার্য খোঁজে ওই। ডিঙা ঢং তফাৎ আশা এ ধারটা থেকে হাসা।,ঘূর্ণিঝড়ে ঊষা বক্ষে ঈগল অনুঃ ছায়া ঐ প্রৌঢ় ঋভু মঞ্চে উঠে ঔদার্য খোঁজে ওই। ডিঙা ঢং তফাৎ আশা এ ধারটা থেকে হাসা।ঘূর্ণিঝড়ে ঊষা বক্ষে ঈগল অনুঃ ছায়া ঐ প্রৌঢ় ঋভু মঞ্চে উঠে ঔদার্য খোঁজে ওই। ডিঙা ঢং তফাৎ আশা এ ধারটা থেকে হাসা।', 'এটা আমার বই।', 'আমার নাম রহিম।']),
        R('ফলাসহ বাক্য', ['প্রতিদিন সকালে শ্রমিকেরা কাজে যান।', 'আমার প্রিয় রং নীল।', 'ব্যাপক বৃষ্টির পর গ্রামে প্রবেশ করুন।']),
        R('সব মিলিয়ে', ['ঐক্যই আমাদের শক্তি।', 'আকাশে ক্রমশ মেঘ জমছে।', 'উৎসবের দিনে সবাই আনন্দে আছে।']),
        R('চিহ্ন ও রেফসহ', ['সংখ্যা বাড়ছে, তর্ক না করে কাজ করুন।', 'আজ চাঁদ উঠেছে।', 'ধর্ম ও কর্মে সবাই এক।'])], { mode: 'word' }),
      ST('চূড়ান্ত পরীক্ষা 🎯', '🏆', 'কোনো ইঙ্গিত নেই — শেখা সবকিছু কাজে লাগান!', [
        R('পরীক্ষা', ['বাবা বাজারে যান। এটা আমার বই। আমার নাম রহিম।', 'বর্ষামুখর দিন শেষে, ঊর্দ্ধপানে চেয়ে যখন আষাঢ়ে গল্প শোনাতে বসে ওসমান ভুঁইঞা, ঈষান কোণে তখন অন্ধকার মেঘের আড়ম্বর, সবুজে ঋদ্ধ বনভূমির নির্জনতা চিরে থেকে থেকে ঐরাবতের ডাক, মাটির উপর শুকনো পাতা ঝরে পড়ে ঔদাসীন্যে, এবং তারই ফাঁকে জমে থাকা ঢের পুরোনো গভীর দুঃখ হঠাৎ যেন বৃষ্টিতে ধুয়ে মুছে ধূসর জীবনে রঙধনু এনে দেয়।', 'ঐক্যই আমাদের শক্তি। আকাশে ক্রমশ মেঘ জমছে।'])], { noHint: true, mode: 'exam' })
    ] }
]

// আইডি, ক্রমিক নম্বর ও সমতল তালিকা
const STAGES = []
CURRICULUM.forEach((step, si) => {
  step.stages.forEach((st, i) => {
    st.id = step.id + (i + 1)
    st.stepId = step.id
    st.color = step.color
    st.code = si === 0 ? 'ক' + toBn(i + 1) : toBn(si) + '.' + toBn(i + 1)
    // বাক্য গঠন ও পরীক্ষার স্টেজে স্পেস নিজে চাপতে হবে (F-J-স্পেসের মতো)
    st.items = st.rounds.flatMap((r, ri) => r.items.map(it => ({ ...it, round: ri, roundLabel: r.label, reqSpace: !!(st.teachSpace || /বাক্য|পরীক্ষা|টেস্ট/.test(r.label + ' ' + st.title)) })))
    st.index = STAGES.length
    STAGES.push(st)
  })
})

// @@CORE_END


function engLabel(code) {
  if (code.startsWith('Key')) return code.slice(3)
  if (code.startsWith('Digit')) return code.slice(5)
  const map = { Semicolon: ';', Comma: ',', Period: '.', Slash: '/', Space: 'Space' }
  return map[code] || code
}

const FINGER = {
  Digit1: 'lp', KeyQ: 'lp', KeyA: 'lp', KeyZ: 'lp', Digit2: 'lr', KeyW: 'lr', KeyS: 'lr', KeyX: 'lr',
  Digit3: 'lm', KeyE: 'lm', KeyD: 'lm', KeyC: 'lm', Digit4: 'li', Digit5: 'li', KeyR: 'li', KeyT: 'li',
  KeyF: 'li', KeyG: 'li', KeyV: 'li', KeyB: 'li', Digit6: 'ri', Digit7: 'ri', KeyY: 'ri', KeyU: 'ri',
  KeyH: 'ri', KeyJ: 'ri', KeyN: 'ri', KeyM: 'ri', Digit8: 'rm', KeyI: 'rm', KeyK: 'rm', Comma: 'rm',
  Digit9: 'rr', KeyO: 'rr', KeyL: 'rr', Period: 'rr', Digit0: 'rp', Backslash: 'rp', KeyP: 'rp', Semicolon: 'rp', Slash: 'rp'
};

const HANDNAME = {
  lp: 'বাম কনিষ্ঠা', lr: 'বাম অনামিকা', lm: 'বাম মধ্যমা', li: 'বাম তর্জনী',
  ri: 'ডান তর্জনী', rm: 'ডান মধ্যমা', rr: 'ডান অনামিকা', rp: 'ডান কনিষ্ঠা'
};

const KBROWS = [
  ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'],
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP'],
  ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL'],
  ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash']
];


const EXTRA_ROWS = {
  number: [
    { code: 'Backquote', top: '~', main: '`' },
    { code: 'Minus', top: '_', main: '-' },
    { code: 'Equal', top: '+', main: '=' }
  ],
  upperRight: [
    { code: 'BracketLeft', top: '{', main: '[' },
    { code: 'BracketRight', top: '}', main: ']' },
    { code: 'Backslash', top: 'ঃ', main: 'ৎ' }
  ],
  homeRight: [
    { code: 'Semicolon', top: ':', main: ';' },
    { code: 'Quote', top: '"', main: "'" }
  ]
}

function SpecialKey({ code, label, wide = false, className = '', keyClass }) {
  return (
    <div id={'k_' + code} className={`k special-key ${wide ? 'wide' : ''} ${keyClass(code)} ${className}`}>
      <span className="special-label">{label}</span>
    </div>
  )
}

// ---- হাতের আঙুল ইন্ডিকেটর: বুড়ো দুই হাতে সমান ও বড়, তালু কীবোর্ডের নিচে ----
const HOME_KEYS = { lp: 'KeyA', lr: 'KeyS', lm: 'KeyD', li: 'KeyF', ri: 'KeyJ', rm: 'KeyK', rr: 'KeyL', rp: 'Semicolon' }
const KNUCKLE_DY = { lp: 1.42, lr: 1.30, lm: 1.22, li: 1.32, ri: 1.32, rm: 1.22, rr: 1.30, rp: 1.42 }

function HandsOverlay({ data, fg, sfg }) {
  if (!data || !data.keys.KeyF || !data.keys.KeyJ || !data.keys.Space) return null
  const { w, h, keys, tgt } = data
  const kw = keys.KeyF.w, kh = keys.KeyF.h
  const fw = kw * 0.48, tipDy = kh * 0.18
  const extraH = Math.max(28, kh * 0.95)
  const svgH = h + extraH
  const REST = 'rgba(226,232,240,0.30)', ACT = 'rgba(251,146,60,0.60)', SHIFT = 'rgba(96,165,250,0.60)'
  const trans = 'transform .16s ease-out, height .16s ease-out, fill .16s ease-out'

  const cap = (id, bx, by, tx, ty, width, fill) => {
    const dx = tx - bx, dy = ty - by
    const len = Math.max(2, Math.hypot(dx, dy))
    const phi = Math.atan2(dx, -dy)
    return <rect key={id} x={-width / 2} y={0} width={width} height={len} rx={width / 2} fill={fill}
      style={{ height: len, transform: `translate(${bx}px, ${by}px) rotate(${phi}rad) translate(0px, ${-len}px)`, transition: trans }} />
  }

  const tipOf = f => {
    if (f === fg && tgt) return [tgt.x, tgt.y - kh * 0.1]
    if (f === sfg) {
      const sk = (f[0] === 'r') ? keys.ShiftRight : keys.ShiftLeft
      if (sk) return [sk.x, sk.y + tipDy]
    }
    const hk = keys[HOME_KEYS[f]]
    return hk ? [hk.x, hk.y + tipDy] : null
  }

  const hand = side => {
    const fs = side === 'l' ? ['lp', 'lr', 'lm', 'li'] : ['ri', 'rm', 'rr', 'rp']
    const homes = fs.map(f => keys[HOME_KEYS[f]])
    if (homes.some(k => !k)) return []
    const pcx = homes.reduce((a, k) => a + k.x, 0) / homes.length
    // গাঁট: স্বাভাবিক জায়গায় থাকে, কিন্তু সক্রিয় আঙুল নিচের/পাশের সারিতে গেলে গাঁটও সেদিকে সরে যায়
    // যাতে আঙুল কখনো উল্টো বা চ্যাপ্টা না হয় (Z, X, M-এ আগে এমনটাই হতো)
    const knuckles = fs.map((f, i) => {
      let bx = homes[i].x + (pcx - homes[i].x) * 0.18
      let by = homes[i].y + kh * KNUCKLE_DY[f]
      const t = (f === fg || f === sfg) ? tipOf(f) : null
      if (t) {
        bx += (t[0] - homes[i].x) * 0.25
        by = Math.max(by, t[1] + kh * 0.7)
      }
      return [bx, by]
    })

    const sp = keys.Space
    const palmTop = Math.min(...knuckles.map(k => k[1])) + kh * 0.12
    const palmBot = h + extraH * 0.72
    const palmH = Math.max(kh * 1.35, palmBot - palmTop)
    const xs = knuckles.map(k => k[0])
    const x0 = Math.min(...xs) - fw * 0.28
    const x1 = Math.max(...xs) + fw * 0.28
    const palmW = x1 - x0
    const palmRx = fw * 0.95

    const out = []
    out.push(
      <rect key={side + 'bg'} x={x0 - 2} y={palmTop - 2}
        width={palmW + 4} height={palmH + 4}
        rx={palmRx + 1} fill="rgba(15, 23, 42, 0.14)" />
    )
    out.push(
      <rect key={side + 'palm'} x={x0} y={palmTop} width={palmW} height={palmH}
        rx={palmRx} fill={REST} />
    )

    fs.forEach((f, i) => {
      const t = tipOf(f)
      if (!t) return
      const fill = f === fg ? ACT : f === sfg ? SHIFT : REST
      out.push(cap(f, knuckles[i][0], knuckles[i][1], t[0], t[1], fw, fill))
    })

    // বুড়ো আঙুল: দুই হাতে exact mirror, তালু থেকে হালকা ফাঁকা, নিচের প্রান্ত আরেকটু নিচে ও দৈর্ঘ্য আরেকটু ছোট (রেফারেন্স স্কেচ অনুযায়ী)
    const dir = side === 'l' ? 1 : -1
    const palmEdgeX = side === 'l' ? x1 : x0
    const thumbW = fw * 1.08
    const thumbBaseX = palmEdgeX + dir * kw * 0.16
    const thumbBaseY = palmTop + kh * 1.38
    const thumbActive = fg === 'rt' && side === 'r'
    const thumbReachX = thumbActive ? kw * 0.70 : kw * 0.84
    const thumbTipX = palmEdgeX + dir * thumbReachX
    const thumbTipY = sp.y + (thumbActive ? kh * 0.02 : kh * 0.12)
    out.push(cap(
      side + 'thumb',
      thumbBaseX, thumbBaseY,
      thumbTipX, thumbTipY,
      thumbW,
      thumbActive ? ACT : REST
    ))

    return out
  }

  return (
    <svg width={w} height={svgH} viewBox={`0 0 ${w} ${svgH}`} aria-hidden="true"
      style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', zIndex: 150, overflow: 'visible' }}>
      {hand('l')}
      {hand('r')}
    </svg>
  )
}

// একই শব্দের সব অক্ষরকে এক বাক্সে রাখা (শব্দ ভেঙে পরের লাইনে যাবে না), আর এখনকার অক্ষরে data-cur চিহ্ন দেওয়া
function groupWords(typed, parts, render) {
  const out = []; let word = []
  const flush = () => { if (word.length) out.push(<span key={'w' + out.length} style={{ display: 'inline-block', whiteSpace: 'nowrap' }}>{word}</span>); word = [] }
  parts.forEach((c, i) => {
    let el = render(c, i)
    if (typed.length >= c.s && typed.length < c.s + c.t.length) el = React.cloneElement(el, { 'data-cur': true })
    if (/^[\s\u00A0]+$/.test(c.t)) { flush(); out.push(el) } else word.push(el)
  })
  flush()
  return out
}

// ---- টার্গেট বক্স: উচ্চতা স্থির; ১ লাইনে ধরলে বড় ফন্ট, না ধরলে ছোট ফন্টে ২ লাইন, তাতেও না ধরলে ১ লাইনে পাশে স্ক্রল ----
function TargetBox({ className, textKey, curPos, children }) {
  const ref = useRef(null), lastKey = useRef('')
  const [fit, setFit] = useState({ mode: 'one', size: '', n: 0 })

  const measure = () => {
    const box = ref.current, content = box && box.lastElementChild
    if (!content) return
    const set = (mode, size) => { box.dataset.fit = mode; box.style.fontSize = size }
    const room = () => { const cs = getComputedStyle(box); return [box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)] }
    let mode = 'one', size = ''
    set('long', '')                                   // এক লাইনে আসল চওড়া কত
    if (content.offsetWidth > room()[0] * 0.96) {
      set('two', '')
      const base = parseFloat(getComputedStyle(box).fontSize)
      mode = 'long'
      for (let px = Math.round(base * 0.9); px >= Math.max(16, Math.round(base * 0.66)); px--) {
        set('two', px + 'px')
        content.style.maxWidth = '94%'                  // টাইপ চলাকালে চওড়া সামান্য বদলালেও ৩য় লাইন হবে না
        const lines = Math.round(content.offsetHeight / parseFloat(getComputedStyle(content).lineHeight))
        const ok = lines <= 2 && content.scrollWidth <= content.clientWidth + 1 && content.offsetHeight <= room()[1] + 1
        content.style.maxWidth = '100%'
        if (ok) { mode = 'two'; size = px + 'px'; break }
      }
    }
    set(mode, size)
    setFit(f => ({ mode, size, n: f.n + 1 }))           // নতুন ফন্ট-সাইজে রং আবার আঁকা হবে
  }

  useLayoutEffect(measure, [textKey])
  useEffect(() => {
    const box = ref.current
    let width = box.clientWidth
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { if (box.clientWidth !== width) { width = box.clientWidth; measure() } }) : null
    if (ro) ro.observe(box)
    document.fonts?.addEventListener?.('loadingdone', measure)
    // লম্বা লেখায় মাউস-হুইল ঘোরালে পাশে স্ক্রল
    const onWheel = e => { if (box.scrollWidth > box.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { box.scrollLeft += e.deltaY; e.preventDefault() } }
    box.addEventListener('wheel', onWheel, { passive: false })
    return () => { if (ro) ro.disconnect(); document.fonts?.removeEventListener?.('loadingdone', measure); box.removeEventListener('wheel', onWheel) }
  }, [])

  // চলমান অক্ষর মাঝখানে রাখা (শুধু টাইপ করলে; ইউজার নিজে স্ক্রল করে দেখতে পারবেন)
  useLayoutEffect(() => {
    const box = ref.current, fresh = lastKey.current !== textKey
    lastKey.current = textKey
    if (fresh || fit.mode !== 'long') box.scrollLeft = 0
    const cur = fit.mode === 'long' && box.querySelector('[data-cur]')
    if (!cur) return
    const c = cur.getBoundingClientRect(), r = box.getBoundingClientRect()
    box.scrollBy({ left: (c.left + c.width / 2) - (r.left + r.width / 2), behavior: fresh ? 'auto' : 'smooth' })
  }, [textKey, curPos, fit.mode])

  return <div ref={ref} className={className} data-fit={fit.mode} style={{ fontSize: fit.size || undefined }}>{children()}</div>
}

function TargetText({ target, typed, pendPre, tgtRef, teachSpace }) {
  return (
    <div ref={tgtRef} style={{ whiteSpace: 'pre-wrap', textAlign: 'center', maxWidth: '100%' }}>
        {groupWords(typed, splitClusters(target).flatMap(c => {
          // অক্ষরের সাথে লেগে থাকা ফাঁক (স্পেস) আলাদা করা — যাতে অক্ষরের হাইলাইট/আন্ডারলাইন স্পেসে না যায়
          const m = c.t.match(/^(.*?)([\s\u00A0]+)$/)
          return (m && m[1]) ? [{ ...c, t: m[1] }, { t: m[2], s: c.s + m[1].length }] : [c]
        }), (c, i) => {
          const e = c.s + c.t.length
          const pl = typed.length - c.s
          const txt = (str) => (i === 0 ? cleanBanglaChar(str) : disp(str.replace(/\u25CC/g, '')))
          const box = { position: 'relative', display: 'inline-block' }
          // শব্দের ফাঁক (স্পেস): শুধু ফাঁক হিসেবে দেখাবে, কখনো হাইলাইট বা আন্ডারলাইন হবে না
          if (/^[\s\u00A0]+$/.test(c.t)) {
            // পরের অক্ষর স্পেস হলে সেখানে কমলা ইন্ডিকেটর দেখাবে (কিন্তু স্পেস কখনো আন্ডারলাইন/হাইলাইট হবে না)
            if (teachSpace && typed.length === c.s) return <span key={i} className="ch cur" style={{ whiteSpace: 'pre', display: 'inline-block' }}>{c.t}</span>
            return <span key={i} style={{ whiteSpace: 'pre-wrap' }}>{c.t}</span>
          }
          if (LONE_RE.test(c.t)) {
            // একা কার/চিহ্ন (ক্লাস্টার শুরু হয় চিহ্ন দিয়ে): পুরোটা টাইপ হলে সবুজ, আংশিক হলে সবুজ/লাল
            const got = typed.slice(c.s, e)
            const st = typed.length >= e ? (got === c.t ? 'correct' : 'wrong')
              : got.length === 0 ? 'cur' : (c.t.startsWith(got) ? 'correct' : 'wrong')
            return <span key={i} className={`ch ${st}`} style={box}>{'\u00A0' + disp(c.t.replace(/\u25CC/g, ''))}</span>
          }
          if (typed.length >= e) {
            return <span key={i} className={`ch ${typed.slice(c.s, e) === c.t ? 'correct' : 'wrong'}`} style={box}>{txt(c.t)}</span>
          }
          if (pl < 0) return <span key={i} className="ch" style={box}>{txt(c.t)}</span>
          // চলমান অক্ষরগুচ্ছ: ফন্টের স্বাভাবিক রূপেই থাকে (ভাঙা বা আলাদা বাক্স নয়), তাই কিছু নড়ে না বা ফাঁকা হয় না
          const el = tgtRef.current
          const karPending = !!pendPre && (c.t.includes(pendPre) || (pendPre === '\u09C7' && /[\u09CB\u09CC]/.test(c.t)))
          const karDone = karPending || /[\u09BF\u09C7\u09C8]/.test(c.t.slice(0, pl))
          // যুক্তবর্ণ: কিছু চাপার আগে কোনো রং বা হাইলাইট নয় (র-ফলা/য-ফলা গুচ্ছ বাদে)
          const phala = /\u09CD[\u09B0\u09AF]/.test(c.t) && !/\u09CD(?![\u09B0\u09AF])/.test(c.t)
          if (c.t.includes('\u09CD') && !phala && pl === 0 && !karPending) return <span key={i} style={{ ...box, color: 'var(--sub)', opacity: 0.6 }}>{txt(c.t)}</span>
          const proxy = c.t.replace(/[\u09CB\u09CC]/g, '\u09C7')          // ো/ৌ-এর বাঁ টুকরো = ে
          // যুক্তবর্ণ (G দিয়ে জোড়া): টাইপ চলাকালে খুলে দেখানো (ে ক ্ ষ), যাতে প্রতিটি কী নিজের অংশটুকু রং করে; শেষ হলে আবার জোড়া লাগে
          if (/\u09CD(?![\u09B0\u09AF])[\u0995-\u09B9\u09DC-\u09DF]/.test(c.t) && !c.t.startsWith('\u09B0\u09CD')) {
            const split = x => x.replace(/\u09CD(?![\u09B0\u09AF])/g, '\u09CD\u200C')
            const pre = c.t.match(/[\u09BF\u09C7\u09C8\u09CB\u09CC]/)?.[0]
            const left = pre === '\u09CB' || pre === '\u09CC' ? '\u09C7' : pre                        // বাঁ পাশের কার
            const right = pre === '\u09CB' ? '\u09BE' : pre === '\u09CC' ? '\u09D7' : ''               // ো/ৌ-এর ডান অংশ
            const typedPart = typed.slice(c.s).replace(BN_PRE, '')
            const green = { color: 'var(--ok)' }, grey = { color: 'var(--sub)', opacity: 0.55 }
            return (
              <span key={i} className="ch cur" style={{ ...box, borderBottom: 0, boxShadow: '0 3px 0 var(--accent2)', opacity: 1 }}>
                {/* একা কার আঁকতে যে অদৃশ্য ফাঁকা (NBSP) লাগে, তার জায়গাটুকু ঋণাত্মক মার্জিনে ফেরত — বাড়তি ফাঁক থাকে না */}
                {left && <span style={{ display: 'inline-block', whiteSpace: 'pre', marginRight: -textWidth(el, '\u00A0'), ...(karDone ? green : grey) }}>{'\u00A0' + left}</span>}
                <span style={{ position: 'relative', display: 'inline-block', whiteSpace: 'pre' }}>
                  <span style={grey}>{disp(split(c.t.replace(BN_PRE, '')) + right)}</span>
                  <span style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', whiteSpace: 'pre', ...green }}>{disp(split(typedPart))}</span>
                </span>
              </span>
            )
          }
          const done = typed.slice(c.s).replace(BN_PRE, '')   // শেষের হসন্তও থাকে: G চাপাও আলাদা ধাপ
          const paint = paintTyped(el, c.t, done, leftKarW(el, proxy), karDone)
          return (
            <span key={i} className="ch cur" style={{ ...box, zIndex: 0, background: 'transparent', borderBottom: 0, borderRadius: 0 }}>
              <span style={{ position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none', background: 'rgba(217,119,6,0.14)', borderBottom: '3px solid var(--accent2)', borderRadius: '4px 4px 0 0' }} />
              <span style={paint ? {
                display: 'inline-block', whiteSpace: 'pre', padding: `${PADY}px ${PAD}px`, margin: `-${PADY}px -${PAD}px`,
                backgroundImage: `url(${paint.url})`, backgroundSize: `${paint.w}px ${paint.h}px`, backgroundRepeat: 'no-repeat',
                WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', WebkitTextFillColor: 'transparent'
              } : { color: 'var(--sub)', opacity: 0.55, whiteSpace: 'pre' }}>{disp(c.t)}</span>
            </span>
          )
        })}
    </div>
  )
}


function KeyboardView({ keyClass, wrapRef, hands, showHands, fg, sfg }) {
  return (
    <div className="kbwrap" ref={wrapRef}>
      <div className="kb">
        {/* Number row */}
        <div className="krow r0">
          <SpecialKey code="Backquote" label="~ `" keyClass={keyClass} />
          {KBROWS[0].map(code => {
            const m = KM[code]; return <div key={code} className={`k ${keyClass(code)}`} id={'k_' + code}>
              <span className="en">{engLabel(code)}</span>
              <span className="sh">{cleanBanglaChar(m[1])}</span>
              <span className="nm">{cleanBanglaChar(m[0])}</span>
            </div>
          })}
          {EXTRA_ROWS.number.map(k => <SpecialKey key={k.code} code={k.code} label={`${k.top} ${k.main}`} keyClass={keyClass} />)}
          <SpecialKey code="Backspace" label="Backspace" wide keyClass={keyClass} />
        </div>

        {/* Q row */}
        <div className="krow r1">
          <SpecialKey code="Tab" label="Tab" wide keyClass={keyClass} />
          {KBROWS[1].map(code => {
            const m = KM[code]; return <div key={code} className={`k ${keyClass(code)}`} id={'k_' + code}>
              <span className="en">{engLabel(code)}</span>
              <span className="sh">{cleanBanglaChar(m[1])}</span>
              <span className="nm">{cleanBanglaChar(m[0])}</span>
            </div>
          })}
          {EXTRA_ROWS.upperRight.map(k => {
            const m = KM[k.code]
            return m ? <div key={k.code} className={`k ${keyClass(k.code)}`} id={'k_' + k.code}>
              <span className="en">{k.code === 'Backslash' ? '\\' : k.code}</span>
              <span className="sh">{cleanBanglaChar(m[1])}</span>
              <span className="nm">{cleanBanglaChar(m[0])}</span>
            </div> : <SpecialKey key={k.code} code={k.code} label={`${k.top} ${k.main}`} keyClass={keyClass} />
          })}
        </div>

        {/* Home row */}
        <div className="krow r2">
          <SpecialKey code="CapsLock" label="Caps Lock" wide keyClass={keyClass} />
          {KBROWS[2].map(code => {
            const m = KM[code]; return <div key={code} className={`k ${keyClass(code)}`} id={'k_' + code}>
              <span className="en">{engLabel(code)}</span>
              <span className="sh">{cleanBanglaChar(m[1])}</span>
              <span className="nm">{cleanBanglaChar(m[0])}</span>
            </div>
          })}
          {EXTRA_ROWS.homeRight.map(k => <SpecialKey key={k.code} code={k.code} label={`${k.top} ${k.main}`} keyClass={keyClass} />)}
          <SpecialKey code="Enter" label="Enter" wide keyClass={keyClass} />
        </div>

        {/* Bottom letter row */}
        <div className="krow r3">
          <SpecialKey code="ShiftLeft" label="Shift" wide keyClass={keyClass} />
          {KBROWS[3].map(code => {
            return <div key={code} className={`k ${keyClass(code)}`} id={'k_' + code}>
              <span className="en">{engLabel(code)}</span>
              <span className="sh">{keyLbl(code, 1)}</span>
              <span className="nm">{keyLbl(code, 0)}</span>
            </div>
          })}
          <SpecialKey code="ShiftRight" label="Shift" wide keyClass={keyClass} />
        </div>

        {/* Control / Space row */}
        <div className="krow bottom-row">
          <SpecialKey code="ControlLeft" label="Ctrl" keyClass={keyClass} />
          <SpecialKey code="MetaLeft" label="Win" keyClass={keyClass} />
          <SpecialKey code="AltLeft" label="Alt" keyClass={keyClass} />
          <SpecialKey code="Space" label="Space" className="space-key" keyClass={keyClass} />
          <SpecialKey code="AltRight" label="Alt" keyClass={keyClass} />
          <SpecialKey code="MetaRight" label="Win" keyClass={keyClass} />
          <SpecialKey code="ContextMenu" label="Menu" keyClass={keyClass} />
          <SpecialKey code="ControlRight" label="Ctrl" keyClass={keyClass} />
        </div>
      </div>
      {showHands && <HandsOverlay data={hands} fg={fg} sfg={sfg} />}
    </div>
  )
}


// ================= গেম UI =================
const LONE_RE = /^[ঁ-ঃ়া-্ৗৢৣ]/

const RANKS = [
  { xp: 0, e: '🐣', t: 'নতুন ছানা' }, { xp: 150, e: '🐥', t: 'শিক্ষানবিশ' }, { xp: 500, e: '🐦', t: 'উড়ন্ত পাখি' },
  { xp: 1200, e: '🦜', t: 'টাইপ-টিয়া' }, { xp: 2500, e: '🦚', t: 'ময়ূর-আঙুল' }, { xp: 4500, e: '🦅', t: 'ঈগল-গতি' },
  { xp: 7500, e: '🏆', t: 'টাইপিং মাস্টার' }
]
const rankInfo = xp => {
  let i = 0
  RANKS.forEach((r, k) => { if (xp >= r.xp) i = k })
  const cur = RANKS[i], nxt = RANKS[i + 1]
  return { cur, nxt, pct: nxt ? Math.min(100, Math.round((xp - cur.xp) * 100 / (nxt.xp - cur.xp))) : 100 }
}
const PRAISE = ['বাহ্! দারুণ! 🎉', 'চমৎকার! 👏', 'এভাবেই চলুক! 🚀', 'সাবাশ! ⭐', 'অসাধারণ! 💫', 'একদম ঠিক! ✅', 'পাকা টাইপিস্ট! 😎', 'দারুণ হচ্ছে! 🌟']
const OOPS = ['আরেকবার, পারবেন! 💪', 'ঠিক কী-টা খুঁজে নিন 🔍', 'সমস্যা নেই, ধীরে ধীরে! 🐢', 'আঙুলের জায়গা মিলিয়ে নিন 🖐️', 'একটু থেমে দেখুন 👀']
const pick = arr => arr[Math.floor(Math.random() * arr.length)]

function playSound(type) {
  try {
    if (window.__bijoySound === false) return
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    const ctx = window.__bijoyAudioCtx || (window.__bijoyAudioCtx = new AC())
    if (ctx.state === 'suspended') ctx.resume()
    const tone = (f0, f1, t0, d, wave = 'sine', v = 0.12) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.type = wave; o.connect(g); g.connect(ctx.destination)
      const t = ctx.currentTime + t0
      o.frequency.setValueAtTime(f0, t)
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + d)
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.01, t + d)
      o.start(t); o.stop(t + d)
    }
    if (type === 'correct') tone(587.33, 880, 0, 0.08)
    else if (type === 'wrong') tone(180, 100, 0, 0.12, 'sawtooth', 0.2)
    else if (type === 'item') { tone(784, 784, 0, 0.09); tone(1046, 1046, 0.09, 0.12) }
    else if (type === 'combo') { tone(660, 660, 0, 0.07); tone(880, 880, 0.07, 0.07); tone(1175, 1175, 0.14, 0.1) }
    else if (type === 'win') [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, i * 0.11, 0.2))
    else if (type === 'try') { tone(392, 330, 0, 0.18); tone(330, 262, 0.18, 0.25) }
  } catch { /* ignore */ }
}

function Confetti() {
  const pcs = useMemo(() => Array.from({ length: 70 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.7, dur: 2.4 + Math.random() * 1.8,
    color: ['#f97316', '#8b5cf6', '#ec4899', '#22c55e', '#3b82f6', '#eab308'][i % 6], w: 6 + Math.random() * 7
  })), [])
  return <div className="confetti" aria-hidden="true">
    {pcs.map((p, i) => <i key={i} style={{ left: p.left + '%', background: p.color, width: p.w, height: p.w * 1.6, animationDelay: p.delay + 's', animationDuration: p.dur + 's' }} />)}
  </div>
}

// স্মৃতি-পরীক্ষায় শব্দ লুকিয়ে গেলে: যা টাইপ হয়েছে সবুজে, বাকিটা বিন্দু
function RecallMask({ target, typed }) {
  const total = splitClusters(target).length
  const done = typed ? splitClusters(typed).length : 0
  return <div style={{ whiteSpace: 'pre-wrap', textAlign: 'center' }}>
    <span className="ch correct">{disp(typed)}</span>
    <span className="recall-dots">{' ' + '•'.repeat(Math.max(0, total - done))}</span>
  </div>
}

// ---------------- মানচিত্র ----------------
function MapView({ save, onPlay, onToggle, onReset, nav }) {
  const cleared = id => (save.stages[id]?.stars || 0) > 0
  const isOpen = st => save.unlockAll || st.index === 0 || cleared(STAGES[st.index - 1].id)
  const nextSt = STAGES.find(s => !cleared(s.id)) || null
  const stars = Object.values(save.stages).reduce((a, s) => a + (s.stars || 0), 0)
  const clearedN = STAGES.filter(s => cleared(s.id)).length
  const ri = rankInfo(save.xp)
  const [hint, setHint] = useState('')
  useEffect(() => { if (!hint) return; const t = setTimeout(() => setHint(''), 1800); return () => clearTimeout(t) }, [hint])

  return <div className="gm-root"><div className="gm-inner">
    {nav}
    <header className="gm-top">
      <div className="gm-bird">{ri.cur.e}</div>
      <div className="gm-who">
        <h1>বাংলা টাইপিং অভিযান</h1>
        <div className="gm-rank">{ri.cur.t} · ⭐ {toBn(stars)}/{toBn(STAGES.length * 3)} · ✅ {toBn(clearedN)}/{toBn(STAGES.length)} লেভেল</div>
        <div className="gm-xp"><i style={{ width: ri.pct + '%' }} /></div>
        <div className="gm-xpl">{toBn(save.xp)} XP{ri.nxt ? ` · পরের র‍্যাঙ্ক ${ri.nxt.e} ${ri.nxt.t} — ${toBn(ri.nxt.xp)} XP` : ' · সর্বোচ্চ র‍্যাঙ্ক! 🎉'}</div>
      </div>
      <button className="gm-ico" onClick={() => onToggle('sound')} title="শব্দ চালু/বন্ধ">{save.sound ? '🔊' : '🔇'}</button>
    </header>

    {nextSt
      ? <button className="gbtn gm-cta" style={{ '--c': nextSt.color }} onClick={() => onPlay(nextSt)}>
        ▶ {clearedN ? 'চালিয়ে যান' : 'শুরু করুন'} — {nextSt.emoji} {nextSt.title}
      </button>
      : <div className="gm-cta done-all">🎓 অভিনন্দন! সব লেভেল শেষ। যেকোনো লেভেলে ফিরে গিয়ে আরও ভালো স্কোর করুন।</div>}

    {CURRICULUM.map(step => {
      const sc = step.stages.filter(s => cleared(s.id)).length
      const ss = step.stages.reduce((a, s) => a + (save.stages[s.id]?.stars || 0), 0)
      return <section key={step.id} className="gm-step" style={{ '--c': step.color }}>
        <div className="gm-step-head">
          <span className="gm-step-emoji">{step.emoji}</span>
          <div className="gm-step-t"><b>{step.title}</b><small>{step.blurb}</small></div>
          <div className="gm-step-p">{toBn(sc)}/{toBn(step.stages.length)}<small>⭐ {toBn(ss)}</small></div>
        </div>
        <div className="gm-nodes">
          {step.stages.map(st => {
            const open = isOpen(st), rec = save.stages[st.id], done = (rec?.stars || 0) > 0, isNext = nextSt && nextSt.id === st.id
            return <button key={st.id} className={`gm-node ${open ? '' : 'locked'} ${done ? 'done' : ''} ${isNext ? 'next' : ''}`}
              onClick={() => open ? onPlay(st) : setHint('🔒 আগের লেভেলটি শেষ করলে এটি খুলবে')}>
              <span className="gm-bub">{open ? st.emoji : '🔒'}</span>
              <span className="gm-nl">{st.title}</span>
              <span className="gm-stars">{[1, 2, 3].map(n => <i key={n} className={n <= (rec?.stars || 0) ? 'on' : ''}>★</i>)}</span>
              <span className="gm-code">{st.code}</span>
            </button>
          })}
        </div>
      </section>
    })}

    <footer className="gm-foot">
      <label><input type="checkbox" checked={!!save.unlockAll} onChange={() => onToggle('unlockAll')} /> সব লেভেল খুলে রাখুন</label>
      <button className="gm-link" onClick={onReset}>↺ প্রগ্রেস মুছে নতুন করে শুরু</button>
    </footer>
    {hint && <div className="gm-toast">{hint}</div>}
  </div></div>
}

// ---------------- খেলার পর্দা ----------------
const ZERO = { correct: 0, wrong: 0, combo: 0, maxCombo: 0, xp: 0, done: 0, active: 0, last: 0, wtot: 0, startAt: 0 }
const REAL_KEY = /^(Key|Digit|Space$|Comma$|Period$|Slash$|Semicolon$|Quote$|Backslash$|Bracket|Minus$|Equal$|Backquote$)/
// স্টেজের ধরন: word (বাক্য) ও exam (চূড়ান্ত পরীক্ষা) স্টেজে স্পষ্ট mode দেওয়া; বাকি সব key
const stageMode = stage => stage.mode || 'key'

// শব্দ-ভিত্তিক WPM: শেষ হওয়া সর্বমোট পূর্ণ শব্দ ÷ পূর্ণ সময় (প্রথম কী-চাপ থেকে এখন পর্যন্ত)
const wordWpm = (s, now) => { const mins = s.startAt ? (now - s.startAt) / 60000 : 0; return mins > 0.001 ? Math.round(s.wtot / mins) : 0 }
const wcount = t => t.trim().split(/\s+/).filter(Boolean).length

function PlayView({ stage, save, nextStage, onExit, onFinish, onGo, onRetry, onToggle }) {
  const items = stage.items
  const [idx, setIdx] = useState(0)
  const [typed, setTyped] = useState(''), [keyPos, setKeyPos] = useState(0), [pressed, setPressed] = useState([]), [pendPre, setPendPre] = useState('')
  const [completed, setCompleted] = useState(false), [feedback, setFeedback] = useState(null)
  const [st, setSt] = useState(ZERO)
  const [msg, setMsg] = useState({ t: stage.tip, k: 'tip', n: 0 })
  const [result, setResult] = useState(null)
  const [recall, setRecall] = useState(items[0].recall ? 'show' : 'type'), [peek, setPeek] = useState(false)
  const [hands, setHands] = useState(null)
  const stRef = useRef({ ...ZERO, last: Date.now() }), resultRef = useRef(null), idxRef = useRef(0)
  const kbwrapRef = useRef(null), tgtRef = useRef(null), fbTimer = useRef(null), advTimer = useRef(null), peekTimer = useRef(null)
  idxRef.current = idx

  const item = items[idx]
  const target = item.text.normalize('NFD')
  const recallShow = !!item.recall && recall === 'show'
  const recallHide = !!item.recall && recall === 'type' && !peek
  const noHint = !!stage.noHint || recallShow || recallHide
  const showMs = 1800 + 450 * [...item.text].length

  const say = (t, k) => setMsg({ t, k, n: Math.random() })
  const setStats = s => { stRef.current = s; setSt(s) }

  const startItem = n => {
    clearTimeout(advTimer.current)
    setIdx(n); setTyped(''); setKeyPos(0); setPressed([]); setPendPre(''); setCompleted(false); setFeedback(null); setPeek(false)
    setRecall(items[n].recall ? 'show' : 'type')
    stRef.current = { ...stRef.current, last: Date.now() }
  }

  // স্মৃতি-পরীক্ষা: কিছুক্ষণ দেখিয়ে শব্দ লুকিয়ে ফেলা
  useEffect(() => {
    if (!item.recall) return
    const t = setTimeout(() => { setRecall('type'); stRef.current = { ...stRef.current, last: Date.now() } }, showMs)
    return () => clearTimeout(t)
  }, [idx])
  useEffect(() => () => { clearTimeout(advTimer.current); clearTimeout(peekTimer.current); clearTimeout(fbTimer.current) }, [])

  const acc = (st.correct + st.wrong) ? Math.round(st.correct * 100 / (st.correct + st.wrong)) : 100
  const mode = stageMode(stage)
  const liveWpm = mode === 'key'
    ? (st.active > 1500 ? Math.round(st.correct / 5 / (st.active / 60000)) : 0)
    : (st.wtot > 0 ? wordWpm(st, Date.now()) : 0)
  const ri = rankInfo(save.xp + st.xp)

  const highlight = useMemo(() => {
    const active = new Set()
    const none = (instruction) => ({ active, instruction, key: '', bn: '', hand: '', pointer: false })
    if (result) return none('🎉 লেভেল শেষ!')
    if (stage.noHint) return none('🎯 কোনো ইঙ্গিত নেই — যা শিখেছেন তা দিয়ে টাইপ করুন')
    if (recallShow) return none('👀 শব্দটি ভালো করে দেখে মনে রাখুন… এখনই লুকিয়ে যাবে!')
    if (recallHide) return none('🧠 এবার না দেখে টাইপ করুন! আটকে গেলে 💡 ইঙ্গিত চাপুন')
    if (completed || keyPos >= item.keys.length) return none('✅ ঠিক হয়েছে!')
    const nk = item.keys[keyPos]; active.add(nk.c)
    const fGroup = FINGER[nk.c] || (nk.c === 'Space' ? 'rt' : undefined), hand = fGroup ? (HANDNAME[fGroup] || 'ডান বুড়ো আঙুল') : ''
    const enLbl = engLabel(nk.c) === 'Space' ? 'স্পেসবার' : engLabel(nk.c)
    const bnOut = nk.c === 'KeyG' && !nk.s ? '(যুক্তাক্ষর/স্বরবর্ণ লিঙ্কার)' : (KM[nk.c] ? KM[nk.c][nk.s] : (nk.c === 'Space' ? '␣' : ''))
    if (nk.s) active.add((fGroup && fGroup[0] === 'l') ? 'ShiftRight' : 'ShiftLeft')
    const hasCons = /[\u0985-\u09B9\u09DC-\u09DF]/.test(item.text)
    const preNote = (preKarOf(nk) && item.keys.length > 1 && hasCons) ? ' — কার আগে, তারপর ব্যঞ্জন' : ''
    // একাধিক কী দিয়ে এক অক্ষর (আ = G+F, ই = G+D, ঈ = G+Shift+D, ো = C+F): ধাপগুলো আগে বলে দেওয়া
    const pairAt = kp => { const a = item.keys[kp], b = item.keys[kp + 1]; return !!(a && b && !a.cj && b.c !== 'Space' && ((a.c === 'KeyG' && !a.s) || (a.c === 'KeyC' && !a.s && ((b.c === 'KeyF' && !b.s) || (b.c === 'KeyX' && b.s))))) }
    const isFirst = pairAt(keyPos), isSecond = keyPos > 0 && pairAt(keyPos - 1)
    const pa = isFirst ? item.keys[keyPos] : isSecond ? item.keys[keyPos - 1] : null
    const pb = isFirst ? item.keys[keyPos + 1] : isSecond ? item.keys[keyPos] : null
    const seqLbl = k => k.s ? '(Shift+' + engLabel(k.c) + ')' : engLabel(k.c)
    const cjRun = (nk.cj !== undefined && nk.c !== 'KeyZ') ? item.keys.filter(k => k.cj === nk.cj) : null
    const cjSeq = cjRun ? cjRun.map(seqLbl).join(' + ') : ''
    const cjShift = nk.s ? `আগে <b>${HANDNAME[(fGroup && fGroup[0] === 'l') ? 'rp' : 'lp']}</b> দিয়ে <b>Shift</b> চেপে ধরুন, তারপর ` : ''
    const cjNote = cjRun ? `🔗 যুক্তবর্ণের ক্রম: <b>${cjSeq}</b>। 👋 ${nk.cstep === 0 ? 'প্রথমে' : 'এবার'} ${cjShift}<b>${hand}</b> দিয়ে <b>${enLbl}</b> চাপুন` : ''
    const groupNote = (isFirst || isSecond) ? `🔗 দুটি কী মিলে এক অক্ষর <b>(${seqLbl(pa)} + ${seqLbl(pb)})</b> — আগে <b>${seqLbl(pa)}</b>, তারপর <b>${seqLbl(pb)}</b>। ${isFirst ? 'এখন' : 'এবার'} ` : ''
    return {
      active, instruction: cjRun ? cjNote : groupNote + (nk.s ? `👋 আগে <b>${HANDNAME[(fGroup && fGroup[0] === 'l') ? 'rp' : 'lp']}</b> দিয়ে <b>Shift</b> চেপে ধরুন, তারপর <b>${hand}</b> দিয়ে <b>${enLbl}</b> চাপুন` : `👋 <b>${hand}</b> দিয়ে <b>${enLbl}</b> চাপুন${preNote}`),
      key: nk.s ? `Shift+${enLbl}` : enLbl, bn: bnOut, hand, pointer: true, code: nk.c, fg: fGroup, sfg: nk.s ? ((fGroup && fGroup[0] === 'l') ? 'rp' : 'lp') : null
    }
  }, [item, keyPos, completed, result, stage, recallShow, recallHide])

  useEffect(() => {
    const wrap = kbwrapRef.current
    if (!wrap) return
    const measure = () => {
      const wr = wrap.getBoundingClientRect()
      const rect = code => {
        const el = document.getElementById('k_' + code)
        if (!el) return null
        const r = el.getBoundingClientRect()
        return { x: r.left - wr.left + r.width / 2, y: r.top - wr.top + r.height / 2, w: r.width, h: r.height }
      }
      const keys = {}
      ;['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Space', 'ShiftLeft', 'ShiftRight'].forEach(c => { keys[c] = rect(c) })
      setHands({ w: wr.width, h: wr.height, keys, tgt: highlight.code ? rect(highlight.code) : null })
    }
    const frame = requestAnimationFrame(measure)
    window.addEventListener('resize', measure)
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (ro) ro.observe(wrap)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', measure); if (ro) ro.disconnect() }
  }, [highlight])

  const animateKey = (code, ok) => {
    setFeedback({ code, ok }); playSound(ok ? 'correct' : 'wrong')
    clearTimeout(fbTimer.current)
    fbTimer.current = setTimeout(() => setFeedback(null), 220)
  }

  const finishStage = () => {
    if (resultRef.current) return
    const s = stRef.current, total = s.correct + s.wrong
    const a = total ? Math.round(s.correct * 100 / total) : 100
    const gateFail = !!stage.gate && a < stage.gate
    const stars = gateFail ? 0 : a >= 95 ? 3 : a >= 85 ? 2 : 1
    const mins = s.active / 60000
    const keyWpm = mins > 0.001 ? Math.round(s.correct / 5 / mins) : 0
    const wpm = stageMode(stage) === 'key' ? keyWpm : wordWpm(s, Date.now())
    const prev = save.stages[stage.id] || {}
    const bonus = stars > 0 ? ((prev.stars || 0) === 0 ? 25 : 0) + 10 * Math.max(0, stars - (prev.stars || 0)) : 0
    const res = { acc: a, stars, wpm, gain: s.xp + bonus, bonus, maxCombo: s.maxCombo, gateFail, newBest: stars > (prev.stars || 0) }
    resultRef.current = res; setResult(res); onFinish(stage.id, res)
    playSound(stars > 0 ? 'win' : 'try')
  }
  const advance = () => {
    clearTimeout(advTimer.current)
    if (resultRef.current) return
    const n = idxRef.current + 1
    if (n < items.length) startItem(n); else finishStage()
  }
  const doPeek = () => {
    if (!item.recall || recall !== 'type' || completed || peek) return
    setPeek(true); setStats({ ...stRef.current, wrong: stRef.current.wrong + 2, combo: 0 })
    say('এবার মনে রাখুন! 🧠', 'bad')
    clearTimeout(peekTimer.current); peekTimer.current = setTimeout(() => setPeek(false), 1600)
  }

  useEffect(() => {
    const onKeyDown = e => {
      if (['ShiftLeft', 'ShiftRight', 'Tab', 'CapsLock', 'Meta', 'Control', 'Alt', 'AltGraph'].includes(e.code) || e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.code)) return
      e.preventDefault()
      if (resultRef.current) { if (e.code === 'Enter') { (resultRef.current.stars > 0 && nextStage) ? onGo(nextStage) : onRetry() } return }
      if (e.code === 'Enter') { if (completed) advance(); return }
      if (completed || recallShow) return
      if (!REAL_KEY.test(e.code)) return
      const exp = item.keys[keyPos]
      if (!exp) return
      const shift = e.shiftKey ? 1 : 0
      const ok = e.code === exp.c && (exp.c === 'Space' || shift === exp.s)
      animateKey(e.code, ok)
      if (!ok) { setStats({ ...stRef.current, wrong: stRef.current.wrong + 1, combo: 0 }); say(pick(OOPS), 'bad'); return }

      const np = [...pressed, { c: exp.c, s: exp.s }]
      let kp = keyPos + 1
      // শব্দ/অক্ষরের ফাঁক (Space) নিজে থেকে বসে যাবে — আলাদা করে চাপতে হবে না। লেখায় ফাঁক দেখা যাবে।
      // শুধু 'স্পেসবার' লেসনে (teachSpace) স্পেস নিজে চেপে শিখতে হবে।
      if (!(stage.teachSpace || item.reqSpace)) while (kp < item.keys.length && item.keys[kp].c === 'Space') { np.push({ c: 'Space', s: 0 }); kp++ }
      const last = kp >= item.keys.length
      const cr = composeKeysEx(np, last, target)
      // শুধু হসন্ত (G) চাপা হলে লেখায় যে ্ বসে, সেটা এখনো অক্ষর শেষ করে না — তাই হাইলাইট যেন পরের অক্ষরে না যায়
      const shown = (!last && cr.text.endsWith('\u09CD') && !target.startsWith(cr.text)) ? cr.text.slice(0, -1) : cr.text
      setPressed(np); setPendPre(cr.hidden); setTyped(shown); setKeyPos(kp)

      const now = Date.now(), s0 = stRef.current
      const gap = s0.last ? Math.min(now - s0.last, 2000) : 0
      const combo = s0.combo + 1
      let s1 = { ...s0, correct: s0.correct + 1, combo, maxCombo: Math.max(s0.maxCombo, combo), xp: s0.xp + 1, active: s0.active + gap, last: now, startAt: s0.startAt || now }
      const finished = item.virtual ? last : (last && cr.text === target)
      if (finished) s1 = { ...s1, done: s1.done + 1, xp: s1.xp + 3 }
      if (finished && !item.virtual) s1 = { ...s1, wtot: s1.wtot + wcount(target) }
      setStats(s1)
      const milestone = [10, 25, 50, 100, 200, 400].includes(combo)
      if (milestone) { say(`কম্বো ×${toBn(combo)}! 🔥 থামবেন না!`, 'combo'); playSound('combo') }
      if (finished) {
        setCompleted(true); playSound('item')
        if (!milestone) say(pick(PRAISE), 'ok')
        advTimer.current = setTimeout(advance, idxRef.current + 1 >= items.length ? 750 : 380)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [item, keyPos, pressed, completed, target, recallShow, nextStage, result, stage])

  const keyClass = code => {
    let c = ''
    if (code === 'KeyF' || code === 'KeyJ' || (code === 'Space' && stage.teachSpace)) c += ' home-guide'
    if (highlight.active.has(code)) c += ' active'
    if (feedback?.code === code) c += feedback.ok ? ' correct-press' : ' wrong-press'
    return c.trim()
  }

  const pct = Math.round((result ? items.length : idx + (completed ? 1 : 0)) * 100 / items.length)

  return <div className="wrap play" style={{ '--c': stage.color }}>
    <div className="hud">
      <button className="gbtn small" onClick={onExit}>🗺️ মানচিত্র</button>
      <div className="hud-title">
        <b>{stage.emoji} {stage.title}</b>
        <small>{stage.code} · রাউন্ড {toBn(item.round + 1)}/{toBn(stage.rounds.length)} — {item.roundLabel} · {toBn(idx + 1)}/{toBn(items.length)}</small>
      </div>
      <span className="pill" title="এই লেভেলের XP">⭐ {toBn(st.xp)}</span>
      <span className={`pill combo ${st.combo >= 10 ? 'hot' : ''} ${st.combo >= 3 ? 'on' : ''}`} title="পরপর ঠিক কী">🔥 {toBn(st.combo)}</span>
      <span className={`pill ${acc < 90 ? 'low' : ''}`} title="নির্ভুলতা">🎯 {toBn(acc)}%</span>
      <button className="gm-ico" onClick={() => onToggle('sound')} title="শব্দ">{save.sound ? '🔊' : '🔇'}</button>
    </div>
    <div className="prog"><i style={{ width: pct + '%' }} /></div>

    <div className="say">
      <span className="bird">{ri.cur.e}</span>
      <div className={`bub ${msg.k}`} key={msg.n}>{bubbleText(msg.t)}</div>
    </div>

    <div className="instrbar">
      <span dangerouslySetInnerHTML={{ __html: highlight.instruction }} />
      <span className="keybox" style={{ visibility: highlight.key ? 'visible' : 'hidden' }}>{highlight.key}</span>
      <span className="bnout">{cleanBanglaChar(highlight.bn)}</span>
      {item.recall && recallHide && !completed && <button className="ghost" onClick={doPeek}>💡 ইঙ্গিত</button>}
      <span style={{ marginLeft: 'auto' }}>WPM <b>{toBn(liveWpm)}</b></span>
      <button className="ghost" title="এই লাইনটি আবার শুরু" onClick={() => startItem(idx)}>↻</button>
    </div>

    <TargetBox className={`target ${feedback && !feedback.ok ? 'shake' : ''} ${completed ? 'good' : ''}`} textKey={`${idx}|${target}|${recallHide}`} curPos={typed.length}>
      {() => <>
        {recallShow && <div className="recall-bar" key={idx} style={{ '--ms': showMs + 'ms' }}><i /></div>}
        {recallHide
          ? <RecallMask target={target} typed={typed} />
          : <TargetText target={target} typed={recallShow ? '' : typed} pendPre={pendPre} tgtRef={tgtRef} teachSpace={!!(stage.teachSpace || item.reqSpace)} />}
      </>}
    </TargetBox>

    <KeyboardView keyClass={keyClass} wrapRef={kbwrapRef} hands={hands} showHands={!noHint && !result} fg={highlight.fg} sfg={highlight.sfg} />

    {result && <div className="res-back">
      {result.stars > 0 && <Confetti />}
      <div className="res-card">
        <div className="res-emoji">{result.stars === 3 ? '🏆' : result.stars > 0 ? '🎉' : '💪'}</div>
        <h2>{result.stars > 0 ? (result.stars === 3 ? 'দুর্দান্ত! নিখুঁত!' : 'লেভেল পার!') : 'আরেকবার চেষ্টা করি!'}</h2>
        <div className="res-stars">{[1, 2, 3].map(n => <span key={n} className={n <= result.stars ? 'on' : ''} style={{ animationDelay: (n * 0.28) + 's' }}>★</span>)}</div>
        <p className="res-msg">
          {result.gateFail
            ? `এই লেভেল পার হতে নির্ভুলতা ${toBn(stage.gate)}% লাগবে, আপনি পেয়েছেন ${toBn(result.acc)}%। ধীরে, নির্ভুলভাবে আবার চেষ্টা করুন!`
            : result.stars === 3 ? 'একটাও ভুল প্রায় হয়নি — অসাধারণ নির্ভুলতা!' : result.stars === 2 ? 'খুব ভালো! আরেকটু নির্ভুল হলে ৩ স্টার।' : 'পার হয়েছেন! নির্ভুলতা বাড়ালে আরও স্টার পাবেন।'}
        </p>
        <div className="res-stats">
          <div><b>{toBn(result.acc)}%</b><small>নির্ভুলতা</small></div>
          <div><b>{toBn(result.wpm)}</b><small>WPM</small></div>
          <div><b>🔥{toBn(result.maxCombo)}</b><small>সর্বোচ্চ কম্বো</small></div>
          <div><b>+{toBn(result.gain)}</b><small>XP{result.bonus ? ` (বোনাস ${toBn(result.bonus)})` : ''}</small></div>
        </div>
        <div className="res-btns">
          <button className="gbtn ghosty" onClick={onExit}>🗺️ মানচিত্র</button>
          <button className="gbtn ghosty" onClick={onRetry}>↻ আবার</button>
          {result.stars > 0 && nextStage && <button className="gbtn" onClick={() => onGo(nextStage)}>পরের লেভেল ▶</button>}
        </div>
        <small className="res-hint">Enter চাপলে {(result.stars > 0 && nextStage) ? 'পরের লেভেলে' : 'আবার শুরু'}</small>
      </div>
    </div>}
  </div>
}

// URL-হ্যাশ দিয়ে পেজ: '' = হোম, #map, #login, #profile, #stage-ID
const stageFromHash = h => STAGES.find(x => '#stage-' + x.id === h) || null
// লগইন ব্যর্থ হলে Supabase ঠিকানায় error_description পাঠায়
const readAuthError = () => new URLSearchParams(location.search).get('error_description') || new URLSearchParams(location.hash.slice(1)).get('error_description') || ''

function App() {
  const account = useAccount()
  const { save, setSave, user, ready, recovery } = account
  const [authError] = useState(readAuthError)
  const [hash, setHash] = useState(() => (authError ? '#login' : location.hash))
  const [runKey, setRunKey] = useState(0)
  const stage = stageFromHash(hash)
  useEffect(() => { window.__bijoySound = save.sound }, [save.sound])
  const toggle = k => setSave(s => ({ ...s, [k]: !s[k] }))
  const onFinish = (id, res) => setSave(s => {
    const prev = s.stages[id] || {}
    return { ...s, xp: s.xp + res.gain, stages: { ...s.stages, [id]: { stars: Math.max(prev.stars || 0, res.stars), best: Math.max(prev.best || 0, res.acc), plays: (prev.plays || 0) + 1 } } }
  })

  // ব্রাউজারের ব্যাক/ফরওয়ার্ড ও লিংক
  useEffect(() => {
    const onNav = () => { setHash(location.hash); setRunKey(k => k + 1) }
    window.addEventListener('popstate', onNav)
    window.addEventListener('hashchange', onNav)
    return () => { window.removeEventListener('popstate', onNav); window.removeEventListener('hashchange', onNav) }
  }, [])
  const replace = h => { history.replaceState(null, '', location.pathname + h); setHash(h) }

  // Google/ইমেইল লগইন থেকে ফিরে আগের ঠিকানায়; পাসওয়ার্ড-রিসেট লিংক থেকে প্রোফাইলে
  useEffect(() => {
    if (!user) return
    const next = sessionStorage.getItem('after_login')
    sessionStorage.removeItem('after_login')
    if (recovery) replace('#profile')
    else if (next) replace(next)
  }, [user?.id, recovery])

  // মানচিত্রের স্ক্রোল অবস্থান মনে রাখা — স্টেজ থেকে ফিরলে আগের জায়গায় যেন ফিরে আসে
  const mapScroll = useRef(0)
  useEffect(() => {
    if (hash !== '#map') return
    const t = setTimeout(() => { const el = document.querySelector('.gm-root'); if (el) el.scrollTop = mapScroll.current }, 0)
    return () => clearTimeout(t)
  }, [hash])
  const go = st => {
    const el = document.querySelector('.gm-root'); if (el) mapScroll.current = el.scrollTop
    const h = '#stage-' + st.id
    if (location.hash !== h) { if (location.hash.startsWith('#stage-')) history.replaceState(history.state, '', h); else history.pushState({ inApp: true }, '', h) }
    setHash(h); setRunKey(k => k + 1)
  }
  const exitStage = () => { if (history.state?.inApp) history.back(); else replace('#map') }
  const reset = () => { if (window.confirm('সব প্রগ্রেস মুছে নতুন করে শুরু করবেন?')) setSave(s => ({ ...DEFAULT_SAVE, sound: s.sound, resetAt: Date.now() })) }

  if (stage) return <PlayView key={runKey} stage={stage} save={save} nextStage={STAGES[stage.index + 1] || null}
    onExit={exitStage} onFinish={onFinish} onGo={go} onRetry={() => setRunKey(k => k + 1)} onToggle={toggle} />

  if (hash === '#map') return <MapView save={save} onPlay={go} onToggle={toggle} onReset={reset} nav={<TopNav current="#map" account={account} />} />
  if (hash === '#profile' || hash === '#login') {
    if (!ready) return <div className="pg-root"><div className="pg-inner narrow"><p>অপেক্ষা করুন…</p></div></div>
    if (!user) return <LoginPage account={account} authError={authError} />
    const recs = Object.values(save.stages)
    return <ProfilePage account={account} stats={{ rank: rankInfo(save.xp).cur, xp: toBn(save.xp), stars: toBn(recs.reduce((a, r) => a + (r.stars || 0), 0)), cleared: toBn(recs.filter(r => r.stars > 0).length) }} />
  }
  return <HomePage account={account} curriculum={CURRICULUM} stageCount={toBn(STAGES.length)} />
}

export default App
