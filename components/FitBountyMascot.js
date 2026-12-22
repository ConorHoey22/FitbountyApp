import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useIsFocused } from '@react-navigation/native';

const ART_W = 940;
const ART_H = 1010;

// The target logo on his shirt
const LOGO = 'M392.5 661.4C365.0 659.0 340.9 636.1 336.7 608.3C329.6 561.1 373.7 523.1 418.9 537.7C423.3 539.1 432.1 543.2 432.1 543.8C432.1 544.0 431.1 545.1 429.9 546.3C428.7 547.5 427.5 549.2 427.4 549.9L427.1 551.3L423.2 549.4C406.6 541.0 385.8 542.3 370.0 552.6C346.6 567.8 338.5 597.8 350.9 622.6C365.6 651.9 402.8 661.6 429.9 643.4C452.1 628.3 460.1 599.6 448.8 575.4L446.6 570.7L448.0 570.5C448.8 570.3 450.4 569.2 451.6 568.0C452.8 566.8 453.9 565.8 454.1 565.8C455.6 565.8 461.1 580.9 462.3 588.3C468.1 624.6 441.7 658.4 405.2 661.5C398.9 662.0 399.0 662.0 392.5 661.4ZM394.8 634.5C375.7 631.9 361.9 615.1 363.0 595.9C364.4 573.3 386.5 557.1 408.4 562.8C412.1 563.7 418.7 566.6 418.7 567.3C418.7 567.4 417.2 569.0 415.5 570.7L412.2 573.9L408.1 572.5C387.0 565.4 366.8 585.2 373.6 606.5C378.7 622.7 397.1 630.2 412.3 622.2C424.4 615.9 430.0 601.2 425.0 588.8L423.8 585.8L427.2 582.4C429.1 580.6 430.7 579.2 430.8 579.3C432.9 581.6 435.6 590.5 436.0 596.2C437.3 618.8 417.0 637.6 394.8 634.5ZM394.0 610.5C385.8 606.6 383.5 596.1 389.3 589.5C392.8 585.5 397.9 584.0 403.7 585.4L405.5 585.8L417.8 573.4L430.1 561.1L430.6 555.6L431.1 550.1L445.3 535.9C453.1 528.1 459.6 521.9 459.7 522.0C459.8 522.1 459.5 526.0 459.1 530.6C458.7 535.2 458.5 539.0 458.7 539.2C458.8 539.4 462.7 539.1 467.3 538.7C471.9 538.3 475.8 538.0 475.9 538.2C476.0 538.3 469.8 544.8 462.0 552.6L447.8 566.8L442.4 567.3L437.0 567.8L424.5 579.9C412.2 591.9 412.1 592.0 412.4 593.7C413.2 598.3 413.2 599.2 412.5 601.9C410.2 609.6 401.2 613.8 394.0 610.5Z';

// Colours
const SKIN = '#F3B488';
const SKIN_LIGHT = '#FBCBA3';
const SKIN_SHADE = '#DA8F63';
const SKIN_SOFT = '#E8A67A';
const SHIRT = '#42425C';
const SHIRT_DARK = '#2C2C40';
const LIME = '#C6F135';
const LIME_LIGHT = '#DDFB6E';
const LIME_DARK = '#9CC41C';
const HAIR = '#4A2A1E';
const HAIR_LIGHT = '#7A4B36';

// A drawing plus the box [x, y, width, height] it fills. Each piece is only rendered as big as its box.
const piece = (box, inner) => ({
  box,
  xml: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}">${inner}</svg>`,
});

// Gradient in drawing coordinates; stops are [offset, colour, opacity]
const linear = (id, [x1, y1, x2, y2], stops) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops
    .map(([at, colour, opacity = 1]) => `<stop offset="${at}" stop-color="${colour}" stop-opacity="${opacity}"/>`)
    .join('')}</linearGradient>`;
const radial = (id, [cx, cy, r], stops) =>
  `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}" fx="${cx}" fy="${cy}">${stops
    .map(([at, colour, opacity = 1]) => `<stop offset="${at}" stop-color="${colour}" stop-opacity="${opacity}"/>`)
    .join('')}</radialGradient>`;

// His two sides match, so only the screen-right half is drawn and this flips it (x = 400 is the middle)
const flip = (inner) => `<g transform="translate(800 0) scale(-1 1)">${inner}</g>`;
const bothSides = (inner) => inner + flip(inner);
const pair = ([x, y, w, h], defs, inner) => ({
  L: piece([x, y, w, h], `<defs>${defs}</defs>${inner}`),
  R: piece([800 - x - w, y, w, h], `<defs>${defs}</defs>${flip(inner)}`),
});

const LEG = `
<path d="M422 800L518 800C520 836 514 866 503 900L438 900C426 868 420 836 422 800Z" fill="url(#leg)"/>
<path d="M424 826L517 826L516 846C490 860 448 860 425 848Z" fill="${SKIN_SHADE}" opacity="0.75"/>
<path d="M436 884Q470 876 506 884L502 944L438 944Z" fill="#FFFFFF"/>
<path d="M435.5 893Q470 886 505.5 893L504.7 905Q470 898 436 905Z" fill="${LIME}"/>
<path d="M438 922Q470 930 503 922L502 934Q470 940 438 934Z" fill="#C9C9DA"/>
<path d="M432 928C452 938 486 938 505 926C514 944 558 946 562 984L426 984C422 962 425 944 432 928Z" fill="url(#shoe)"/>
<path d="M426 966C450 976 474 972 492 958C496 968 506 978 520 984L426 984C425 978 425 972 426 966Z" fill="${LIME}"/>
<path d="M532 951C548 957 560 968 562 984L530 984C526 972 526 961 532 951Z" fill="#D3D3E2"/>
<path d="M464 943L492 940M470 954L500 950" fill="none" stroke="${SHIRT}" stroke-width="5" stroke-linecap="round"/>
<path d="M430 979L556 979C565 979 569 984 569 990C569 997 564 1001 556 1001L430 1001C422 1001 418 997 418 990C418 984 422 979 430 979Z" fill="#F4F4FA"/>
<path d="M418 991L569 991C568 998 563 1001 556 1001L430 1001C423 1001 418 998 418 991Z" fill="${LIME_DARK}"/>`;

const FOREARM = pair([596, 380, 108, 190], linear('fore', [612, 0, 692, 0], [[0, SKIN_LIGHT], [0.45, SKIN], [1, SKIN_SOFT]]), `
<path d="M612 525C604 482 621 436 624 392L676 392C680 432 698 480 688 525A38 38 0 0 1 612 525Z" fill="url(#fore)"/>`);

const UPPER_ARM = pair([486, 458, 212, 124], linear('upper', [0, 468, 0, 574], [[0, SKIN], [0.55, SKIN], [1, SKIN_SOFT]]), `
<path d="M510 478C540 478 560 471 588 467C622 464 644 478 655 488A38 38 0 0 1 652 563C612 576 560 576 510 574Z" fill="url(#upper)"/>
<path d="M598 520C616 526 632 520 640 507" fill="none" stroke="${SKIN_SHADE}" stroke-width="5" stroke-linecap="round" opacity="0.8"/>`);

const SLEEVE = pair([452, 452, 158, 146], '', `
<path d="M510 471C540 469 566 464 592 457Q610 524 592 591C566 588 538 582 510 579A54 54 0 0 1 510 471Z" fill="${SHIRT}"/>
<path d="M526 580C550 584 572 588 592 591C597 573 600 556 601 540C578 556 552 566 526 580Z" fill="${SHIRT_DARK}" opacity="0.7"/>
<path d="M579 460.5L592 457Q610 524 592 591L579 589Q596 524 579 460.5Z" fill="${LIME}"/>`);

// Hand and wristband, drawn in front of the bar so he really grips it
const FIST = pair([596, 294, 108, 134], `
${linear('hand', [612, 304, 692, 392], [[0, SKIN_LIGHT], [0.5, SKIN], [1, SKIN_SHADE]])}
${linear('band', [612, 0, 690, 0], [[0, LIME_LIGHT], [0.4, LIME], [1, LIME_DARK]])}`, `
<path d="M607 336C605 312 620 303 650 303C680 303 695 312 693 336L691 362C689 384 674 394 650 394C626 394 611 384 609 362Z" fill="url(#hand)"/>
<path d="M629 312L629 346M650 309L650 348M671 312L671 346" fill="none" stroke="${SKIN_SHADE}" stroke-width="4.5" stroke-linecap="round"/>
<path d="M611 353C613 344 624 342 634 346L664 354C674 357 674 371 663 371L630 371C617 371 610 364 611 353Z" fill="${SKIN_LIGHT}"/>
<path d="M614 366C620 373 628 374 640 374L662 374C669 374 673 370 673 364" fill="none" stroke="${SKIN_SHADE}" stroke-width="4" stroke-linecap="round"/>
<path d="M622 384Q650 379 678 384C685 385 687 389 687 394L688 411C688 418 684 421 678 421Q650 425 622 421C616 421 612 418 612 411L613 394C613 389 615 385 622 384Z" fill="url(#band)"/>
<path d="M617 403Q650 407 683 403" fill="none" stroke="${LIME_DARK}" stroke-width="4" stroke-linecap="round"/>`);

const PLATES = `
<path d="M700 377L714 377C717 377 719 379 719 382L719 418C719 421 717 423 714 423L700 423C697 423 695 421 695 418L695 382C695 379 697 377 700 377Z" fill="url(#steel)"/>
<path d="M731 340L757 340C765 340 770 345 770 353L770 447C770 455 765 460 757 460L731 460C723 460 718 455 718 447L718 353C718 345 723 340 731 340Z" fill="url(#plate)"/>
<path d="M734 340L744 340L744 460L734 460Z" fill="${LIME}"/>
<path d="M724 356L724 444" fill="none" stroke="#7C7C9C" stroke-width="4" stroke-linecap="round"/>
<path d="M782 360L798 360C805 360 809 364 809 371L809 429C809 436 805 440 798 440L782 440C775 440 772 436 772 429L772 371C772 364 775 360 782 360Z" fill="url(#plate)"/>
<path d="M786 360L795 360L795 440L786 440Z" fill="${LIME_DARK}"/>`;

const EYE = `
<ellipse cx="458" cy="306" rx="34" ry="41" fill="#FFFFFF"/>
<path d="M424 300C426 278 440 263 458 263C476 263 490 278 492 300C485 283 473 273 458 273C443 273 431 283 424 300Z" fill="${HAIR}"/>
<ellipse cx="454" cy="310" rx="24" ry="30" fill="url(#iris)"/>
<ellipse cx="454" cy="309" rx="13" ry="18" fill="#160E14"/>`;

const LAYERS = {
  lower: piece([200, 684, 400, 336], `<defs>
${radial('ground', [400, 1002, 200], [[0, '#000000', 0.6], [0.65, '#000000', 0.4], [1, '#000000', 0]])}
${linear('leg', [422, 0, 520, 0], [[0, SKIN_SHADE], [0.35, SKIN], [0.75, SKIN_LIGHT], [1, SKIN]])}
${linear('shoe', [0, 930, 0, 984], [[0, '#FFFFFF'], [1, '#E6E6F0']])}
${linear('shorts', [0, 700, 0, 846], [[0, LIME], [0.55, LIME], [1, '#B0DB27']])}</defs>
<ellipse cx="400" cy="1002" rx="196" ry="15" fill="url(#ground)"/>
${bothSides(LEG)}
<path d="M286 688L514 688C526 740 532 790 537 834Q472 852 411 838L400 786L389 838Q328 852 263 834C268 790 274 740 286 688Z" fill="url(#shorts)"/>
<path d="M286 688L514 688L522 728Q400 750 278 728Z" fill="${LIME_DARK}"/>
<path d="M400 740L400 786" fill="none" stroke="${LIME_DARK}" stroke-width="5" stroke-linecap="round"/>
${bothSides(`
<path d="M506 700L516 698C527 744 533 790 537 834L517 838C517 790 514 744 506 700Z" fill="${SHIRT}"/>
<path d="M412 826Q470 840 517 828L517 838Q466 850 411 838Z" fill="${LIME_DARK}" opacity="0.8"/>
<path d="M416 776Q438 772 452 756M486 742Q492 768 490 790" fill="none" stroke="${LIME_DARK}" stroke-width="5" stroke-linecap="round" opacity="0.7"/>`)}`),

  forearm: FOREARM,
  upperArm: UPPER_ARM,
  sleeve: SLEEVE,
  fist: FIST,

  torso: piece([252, 404, 296, 326], `<defs>
${linear('shirt', [0, 470, 0, 722], [[0, SHIRT], [0.5, SHIRT], [1, SHIRT_DARK]])}
${linear('neck', [0, 430, 0, 500], [[0, '#B96E47'], [0.7, SKIN_SHADE], [1, SKIN]])}</defs>
<path d="M350 410L450 410L454 480Q400 520 346 480Z" fill="url(#neck)"/>
<path d="M338 462Q400 512 462 462L506 471C532 477 541 504 537 544C532 592 517 640 518 713Q400 734 282 713C283 640 268 592 263 544C259 504 268 477 294 471Z" fill="url(#shirt)"/>
${bothSides(`
<path d="M537 544C532 592 517 640 518 713Q505 716 490 718C486 650 512 600 537 544Z" fill="#1F1F30" opacity="0.25"/>
<path d="M530 560C520 572 508 580 494 584M512 672Q494 682 476 684" fill="none" stroke="#1F1F30" stroke-width="5" stroke-linecap="round" opacity="0.45"/>`)}
<path d="M338 462Q400 512 462 462L477 465Q400 533 323 465Z" fill="${LIME}"/>
<path d="M326 468Q400 533 474 468L477 465Q400 540 323 465Z" fill="${LIME_DARK}"/>
<path d="${LOGO}" fill="${LIME}" fill-rule="evenodd"/>`),

  // Face, hair, headband and mouth. The eyes are separate so they can blink
  head: piece([212, 30, 376, 428], `<defs>
${radial('face', [375, 270, 210], [[0, SKIN_LIGHT], [0.6, SKIN], [1, '#E6A074']])}
${radial('blush', [488, 362, 34], [[0, '#EE7359', 0.55], [1, '#EE7359', 0]])}
${linear('hair', [0, 40, 0, 220], [[0, '#633A29'], [0.6, HAIR], [1, '#371D14']])}
${linear('headband', [0, 180, 0, 262], [[0, LIME_LIGHT], [0.5, LIME], [1, LIME]])}</defs>
${bothSides(`
<ellipse cx="547" cy="320" rx="28" ry="37" fill="${SKIN}"/>
<path d="M546 299C562 298 567 312 563 325C560 336 554 342 547 341C553 331 551 324 545 318Z" fill="${SKIN_SHADE}"/>`)}
<path d="M400 160C502 160 550 225 550 306C550 372 520 416 474 438C450 449 426 453 400 453C374 453 350 449 326 438C280 416 250 372 250 306C250 225 298 160 400 160Z" fill="url(#face)"/>
<path d="M254 338C264 384 290 416 326 430C350 440 374 443 400 443C426 443 450 440 474 430C510 416 536 384 546 338C540 390 514 420 474 438C450 449 426 453 400 453C374 453 350 449 326 438C286 420 260 390 254 338Z" fill="${SKIN_SHADE}"/>
<path d="M254 250Q400 208 546 250L549 278Q400 230 251 278Z" fill="${SKIN_SHADE}" opacity="0.55"/>
${bothSides(`
<ellipse cx="488" cy="362" rx="34" ry="24" fill="url(#blush)"/>
<path d="M522 240L550 248C554 274 554 294 549 314C540 318 532 310 531 298C531 276 529 258 522 240Z" fill="${HAIR}"/>`)}
<path d="M266 216C236 184 238 138 270 118C280 104 306 96 334 104C356 62 440 34 514 64C500 72 494 80 495 90C534 82 568 102 578 132C562 128 552 138 550 152C554 178 546 200 534 216Q400 168 266 216Z" fill="url(#hair)"/>
<path d="M286 168C284 136 314 120 350 128C376 90 424 74 470 80C430 90 402 110 388 142C350 134 312 144 286 168Z" fill="${HAIR_LIGHT}"/>
<path d="M408 158C420 126 452 106 496 108C468 118 448 134 440 162Z" fill="${HAIR_LIGHT}" opacity="0.7"/>
<path d="M508 176C512 154 520 138 538 126" fill="none" stroke="${HAIR_LIGHT}" stroke-width="7" stroke-linecap="round" opacity="0.6"/>
<path d="M246 264C249 239 256 219 265 203Q400 155 535 203C544 219 551 239 554 264Q400 212 246 264Z" fill="url(#headband)"/>
<path d="M246 264L248 249Q400 197 552 249L554 264Q400 212 246 264Z" fill="${LIME_DARK}"/>
<path d="M290 213Q340 197 392 195" fill="none" stroke="#F3FFC0" stroke-width="7" stroke-linecap="round" opacity="0.8"/>
${bothSides(`<path d="M425 254C440 238 470 235 494 251C499 255 495 262 489 260C468 252 448 254 433 264C426 267 420 260 425 254Z" fill="${HAIR}"/>`)}
<path d="M383 342C384 330 416 330 417 342C419 356 409 362 400 362C391 362 381 356 383 342Z" fill="${SKIN_SHADE}"/>
<ellipse cx="396" cy="338" rx="8" ry="4.5" fill="${SKIN_LIGHT}"/>
<path d="M330 372Q400 390 470 372C474 414 444 438 400 438C356 438 326 414 330 372Z" fill="#5E1424"/>
<path d="M356 425Q400 396 444 425C432 434 416 438 400 438C384 438 368 434 356 425Z" fill="#F0697A"/>
<path d="M336 374Q400 390 464 374C465 382 463 388 460 393Q400 407 340 393C337 388 335 382 336 374Z" fill="#FFFFFF"/>
${bothSides(`<path d="M464 371Q473 370 478 363" fill="none" stroke="${SKIN_SHADE}" stroke-width="6" stroke-linecap="round"/>`)}`),

  eyes: piece([300, 260, 200, 92], `<defs>${linear('iris', [0, 282, 0, 340], [[0, '#3A1D12'], [0.55, '#6B3A22'], [1, '#B06A3A']])}</defs>
${bothSides(EYE)}
<ellipse cx="447" cy="297" rx="9" ry="10" fill="#FFFFFF"/><ellipse cx="463" cy="324" rx="4.5" ry="5" fill="#FFFFFF" opacity="0.85"/>
<ellipse cx="339" cy="297" rx="9" ry="10" fill="#FFFFFF"/><ellipse cx="355" cy="324" rx="4.5" ry="5" fill="#FFFFFF" opacity="0.85"/>`),

  // Closed eyes, shown for the moment he blinks
  lids: piece([300, 292, 200, 40], bothSides(
    `<path d="M428 306Q458 328 488 306" fill="none" stroke="${HAIR}" stroke-width="9" stroke-linecap="round"/>`)),

  barbell: piece([-44, 330, 888, 140], `<defs>
${linear('steel', [0, 378, 0, 422], [[0, '#F4F4FC'], [0.5, '#B4B4C8'], [1, '#74748C']])}
${linear('bar', [0, 391, 0, 409], [[0, '#F4F4FC'], [0.5, '#B4B4C8'], [1, '#74748C']])}
${linear('plate', [0, 340, 0, 460], [[0, '#5A5A78'], [0.5, '#34344A'], [1, '#20202F']])}</defs>
<path d="M-30 391L830 391C836 391 839 395 839 400C839 405 836 409 830 409L-30 409C-36 409 -39 405 -39 400C-39 395 -36 391 -30 391Z" fill="url(#bar)"/>
${bothSides(PLATES)}`),
};

// Converts a point on the drawing (the SVG's own coordinates) to the 940 x 1010 artboard
const art = (x, y) => [x + 70, y - 20];

// Joint positions on the 940 x 1010 artboard
const PIVOT = {
  shoulderL: [580, 505],
  shoulderR: [360, 505],
  elbowL: [720, 505],
  elbowR: [220, 505],
  bicepL: [670, 520],
  bicepR: [270, 520],
  neck: [470, 430],
  eyes: [470, 286],
  bar: art(400, 400),
};

// Standing pose: arms relaxed down by his sides (the drawing itself is mid-flex)
const STAND = { armL: 58, armR: -58, forearmL: 112, forearmR: -112 };

// Resting value of every animated channel (degrees, drawing units or plain factors)
const REST = {
  ...STAND,
  bicep: 1,
  bodyY: 0, // breathing: everything above the shorts
  shrug: 0, // lifts both arms (shoulders) up
  reach: 0, // stretches the upper arms, in drawing units
  foreLen: 1, // stretches the forearms
  headY: 0, headRot: 0, blink: 1,
  barY: 0, barS: 0, barO: 0, // barbell height, size and visibility
};

const times = (frames, k, base = 0) => frames.map(([t, v]) => [t, base + v * k]);

// The original idle / flex moves, written as channels. Keyframes: [time 0-1, value]
const fromOpen = (open, base = { armL: 0, armR: 0, forearmL: 0, forearmR: 0 }) => ({
  armL: times(open, 9, base.armL),
  armR: times(open, -9, base.armR),
  forearmL: times(open, 38, base.forearmL),
  forearmR: times(open, -38, base.forearmR),
});

const ANIMATIONS = {
  flex: {
    duration: 2200,
    channels: {
      ...fromOpen([[0, 0], [0.2, 1], [0.32, -0.12], [0.4, 0.05], [0.5, 0.4], [0.62, -0.12], [0.72, 0], [1, 0]]),
      bicep: [[0, 1], [0.2, 0.93], [0.32, 1.12], [0.4, 1.06], [0.5, 0.97], [0.62, 1.12], [0.72, 1.06], [0.9, 1], [1, 1]],
      headRot: [[0, 0], [0.2, -3], [0.32, 4], [0.62, 4], [0.9, 0], [1, 0]],
      headY: [[0, 0], [0.2, 5], [0.32, -5], [0.4, 0], [0.5, 4], [0.62, -5], [0.72, 0], [1, 0]],
      blink: [[0, 1], [0.14, 1], [0.18, 0.08], [0.22, 1], [1, 1]],
    },
  },
  idle: {
    duration: 3000,
    channels: {
      ...fromOpen([[0, 0], [0.5, 0.08], [1, 0]], STAND),
      bicep: [[0, 1], [0.5, 1.02], [1, 1]],
      headRot: [[0, 0], [0.5, 2], [1, 0]],
      headY: [[0, 0], [0.5, -3], [1, 0]],
      bodyY: [[0, 0], [0.5, -4], [1, 0]],
      blink: [[0, 1], [0.3, 1], [0.34, 0.08], [0.38, 1], [0.78, 1], [0.82, 0.08], [0.86, 1], [1, 1]],
    },
  },
};

// Turns timed steps [[ms, { channel: value }, linear?]] into a play-once config.
// Each channel moves smoothly between the steps that mention it, starting and ending at rest.
// A linear step is reached in a straight line (used for densely sampled moves).
const sequence = (steps) => {
  const sorted = [...steps].sort((a, b) => a[0] - b[0]);
  const duration = sorted[sorted.length - 1][0];
  const channels = {};
  sorted.forEach(([ms, values, linear]) => {
    Object.keys(values).forEach((key) => {
      const frames = channels[key] || (channels[key] = []);
      const t = ms / duration;
      if (frames.length && frames[frames.length - 1][0] >= t) return;
      frames.push(linear ? [t, values[key], true] : [t, values[key]]);
    });
  });
  Object.keys(channels).forEach((key) => {
    const frames = channels[key];
    if (frames[0][0] > 0) frames.unshift([0, REST[key]]);
    if (frames[frames.length - 1][0] < 1) frames.push([1, frames[frames.length - 1][1]]);
  });
  return { duration, channels };
};

const blinkAt = (ms) => [[ms, { blink: 1 }], [ms + 60, { blink: 0.08 }], [ms + 120, { blink: 1 }]];

// ── Barbell shoulder press ──
const DEG = Math.PI / 180;
const SHOULDER = [510, 525]; // drawing coordinates of the left (screen-right) shoulder, elbow and grip
const ELBOW = [650, 525];
const GRIP = [650, 345];
const BAR_Y = 400; // where the bar is drawn

const rotateBy = ([x, y], deg) => {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return [x * c - y * s, x * s + y * c];
};

// Where his grip is for a pose, so the bar can sit in his hands
const gripAt = ({ armL, forearmL, reach, foreLen, shrug }) => {
  const [fx, fy] = rotateBy([0, (GRIP[1] - ELBOW[1]) * foreLen], forearmL);
  const [x, y] = rotateBy([ELBOW[0] + reach + fx - SHOULDER[0], ELBOW[1] + fy - SHOULDER[1]], armL);
  return [SHOULDER[0] + x, SHOULDER[1] + shrug + y];
};

// The reverse: arm angles that put his grip at [x, y], elbow pointing out
const armTo = ([x, y], { reach, foreLen, shrug }) => {
  const upper = ELBOW[0] - SHOULDER[0] + reach;
  const fore = (ELBOW[1] - GRIP[1]) * foreLen;
  const dx = x - SHOULDER[0];
  const dy = y - SHOULDER[1] - shrug;
  const dist = Math.min(Math.hypot(dx, dy), upper + fore);
  const bend = Math.acos((upper * upper + dist * dist - fore * fore) / (2 * upper * dist));
  const angle = Math.atan2(dy, dx) + bend;
  const lean = Math.atan2(dx - upper * Math.cos(angle), upper * Math.sin(angle) - dy);
  return { armL: angle / DEG, forearmL: (lean - angle) / DEG };
};

// Mirrors the screen-right arm onto the screen-left one
const press = (pose) => ({
  ...pose,
  armR: -pose.armL,
  forearmR: -pose.forearmL,
  barY: gripAt(pose)[1] - BAR_Y,
});

const RACK = press({ armL: 45, forearmL: -45, reach: 0, foreLen: 1, shrug: 0 }); // bar at his chin
const LOCKOUT = press({ armL: -72, forearmL: 84, reach: 55, foreLen: 1.4, shrug: -45 }); // bar over his head
const STAND_ARMS = { ...STAND, reach: 0, foreLen: 1, shrug: 0 };

const PRESS_KEYS = ['reach', 'foreLen', 'shrug', 'bicep', 'headY'];
const RACK_POSE = { ...RACK, bicep: 1, headY: 0 };
const LOCKOUT_POSE = { ...LOCKOUT, bicep: 1.06, headY: -6 };

// One press up or down. The bar travels straight and the arms are worked out from it,
// sampled so it stays in his hands the whole way
const stroke = (from, to, start, ms, samples = 12) => {
  const a = gripAt(from);
  const b = gripAt(to);
  return Array.from({ length: samples }, (_, i) => {
    const p = (i + 1) / samples;
    const eased = p * p * (3 - 2 * p);
    const mix = (v0, v1) => v0 + (v1 - v0) * eased;
    const pose = {};
    PRESS_KEYS.forEach((key) => { pose[key] = mix(from[key], to[key]); });
    return [start + ms * p, press({ ...pose, ...armTo([mix(a[0], b[0]), mix(a[1], b[1])], pose) }), true];
  });
};

const buildPress = (reps) => {
  const steps = [
    [0, { ...STAND_ARMS, barO: 0, barS: 0.2, barY: RACK.barY, headY: 0 }],
    [420, { ...RACK_POSE, barO: 0, barS: 0.2 }],
    [560, { barO: 1, barS: 1.15 }],
    [700, { barS: 1 }],
    [900, RACK_POSE],
  ];
  let t = 900;
  for (let i = 0; i < reps; i++) {
    steps.push(
      ...stroke(RACK_POSE, LOCKOUT_POSE, t, 520),
      [t + 700, LOCKOUT_POSE],
      ...stroke(LOCKOUT_POSE, RACK_POSE, t + 700, 520),
      [t + 1300, RACK_POSE],
    );
    t += 1300;
  }
  steps.push(
    [t + 120, { ...RACK, barS: 1 }],
    [t + 260, { barS: 1.15, barO: 1 }],
    [t + 460, { ...RACK, barS: 0.2, barO: 0 }],
    [t + 860, { ...STAND_ARMS }],
    ...blinkAt(t + 1000),
    [t + 1300, { blink: 1 }],
  );
  return sequence(steps);
};

const buildIdle = (cycles) => ({
  duration: ANIMATIONS.idle.duration * cycles,
  channels: Object.fromEntries(
    Object.entries(ANIMATIONS.idle.channels).map(([key, frames]) => {
      const out = [];
      for (let c = 0; c < cycles; c++) {
        frames.forEach(([t, v], i) => {
          if (c > 0 && i === 0) return;
          out.push([(c + t) / cycles, v]);
        });
      }
      return [key, out];
    }),
  ),
});

// Picks his next move in 'random' mode: shoulder presses or standing, never presses twice in a row
const pickSegment = (prevType) => {
  if (prevType !== 'press' && Math.random() < 0.6) {
    return { type: 'press', config: buildPress(3 + Math.floor(Math.random() * 3)) };
  }
  return { type: 'idle', config: buildIdle(1 + Math.floor(Math.random() * 2)) };
};

const STEPS = 6;

// Expands keyframes into a smooth eased curve
const curve = (progress, frames, format = (v) => v) => {
  const inputRange = [frames[0][0]];
  const outputRange = [format(frames[0][1])];
  for (let i = 1; i < frames.length; i++) {
    const [t0, v0] = frames[i - 1];
    const [t1, v1, linear] = frames[i];
    if (linear) {
      inputRange.push(t1);
      outputRange.push(format(v1));
      continue;
    }
    for (let s = 1; s <= STEPS; s++) {
      const p = s / STEPS;
      const eased = p * p * (3 - 2 * p);
      inputRange.push(t0 + (t1 - t0) * p);
      outputRange.push(format(v0 + (v1 - v0) * eased));
    }
  }
  return progress.interpolate({ inputRange, outputRange });
};

const Layer = React.memo(({ art: { box, xml }, scale }) => {
  const [left, top] = art(box[0], box[1]);
  const width = box[2] * scale;
  const height = box[3] * scale;
  return (
    <View style={{ position: 'absolute', left: left * scale, top: top * scale, width, height }}>
      <SvgXml xml={xml} width={width} height={height} />
    </View>
  );
});

const FitBountyMascot = ({ size = 220, animation = 'idle', loop = true, onFinish, style }) => {
  const random = animation === 'random';
  const focused = useIsFocused(); // he rests while his screen is hidden
  const progress = useRef(new Animated.Value(0)).current;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const [segment, setSegment] = useState(null);

  const scale = size / ART_H;
  const width = ART_W * scale;
  const config = random
    ? (segment ? segment.config : ANIMATIONS.idle)
    : (ANIMATIONS[animation] || ANIMATIONS.idle);

  // Fixed moves: idle / flex
  useEffect(() => {
    if (random || !focused) return undefined;
    progress.setValue(0);
    const once = Animated.timing(progress, {
      toValue: 1,
      duration: config.duration,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    const run = loop ? Animated.loop(once) : once;
    run.start(({ finished }) => {
      if (finished && !loop && onFinishRef.current) onFinishRef.current();
    });
    return () => run.stop();
  }, [random, focused, config, loop, progress]);

  // Random mode: play one move, then pick the next
  useEffect(() => {
    if (!random || !focused) return undefined;
    if (!segment) {
      setSegment({ type: 'idle', config: buildIdle(1) });
      return undefined;
    }
    progress.setValue(0);
    const run = Animated.timing(progress, {
      toValue: 1,
      duration: segment.config.duration,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    run.start(({ finished }) => {
      if (finished) setSegment(pickSegment(segment.type));
    });
    return () => run.stop();
  }, [random, focused, segment, progress]);

  const pose = useMemo(() => {
    const around = ([x, y], transforms) => {
      const dx = (x - ART_W / 2) * scale;
      const dy = (y - ART_H / 2) * scale;
      return [
        { translateX: dx },
        { translateY: dy },
        ...transforms,
        { translateX: -dx },
        { translateY: -dy },
      ];
    };
    const px = (v) => v * scale;
    const deg = (v) => `${v.toFixed(3)}deg`;
    const ch = (name, format = (v) => v) => {
      const frames = config.channels[name];
      return frames ? curve(progress, frames, format) : format(REST[name]);
    };
    const shrug = ch('shrug', px);
    const bicep = ch('bicep');
    const foreLen = ch('foreLen');
    const armLen = ch('reach', (v) => 1 + v / (ELBOW[0] - SHOULDER[0]));
    const arm = (side, sign) => ({
      arm: { transform: around(PIVOT[`shoulder${side}`], [{ translateY: shrug }, { rotate: ch(`arm${side}`, deg) }]) },
      forearm: {
        transform: around(PIVOT[`elbow${side}`], [
          { translateX: ch('reach', (v) => sign * v * scale) },
          { rotate: ch(`forearm${side}`, deg) },
          { scaleY: foreLen },
        ]),
      },
      // Follows the forearm's stretch without being stretched itself
      hand: {
        transform: around(PIVOT[`elbow${side}`], [
          { translateX: ch('reach', (v) => sign * v * scale) },
          { rotate: ch(`forearm${side}`, deg) },
          { translateY: ch('foreLen', (v) => (GRIP[1] - ELBOW[1]) * (v - 1) * scale) },
        ]),
      },
      upperLength: { transform: around(PIVOT[`shoulder${side}`], [{ scaleX: armLen }]) },
      upperArm: { transform: around(PIVOT[`bicep${side}`], [{ scaleY: bicep }]) },
    });

    return {
      L: arm('L', 1),
      R: arm('R', -1),
      head: {
        transform: around(PIVOT.neck, [
          { translateY: ch('headY', px) },
          { rotate: ch('headRot', deg) },
        ]),
      },
      body: { transform: [{ translateY: ch('bodyY', px) }] },
      eyes: {
        opacity: ch('blink', (v) => (v < 0.35 ? 0 : 1)),
        transform: around(PIVOT.eyes, [{ scaleY: ch('blink') }]),
      },
      lids: { opacity: ch('blink', (v) => (v < 0.35 ? 1 : 0)) },
      bar: {
        opacity: ch('barO'),
        transform: around(PIVOT.bar, [{ translateY: ch('barY', px) }, { scale: ch('barS') }]),
      },
    };
  }, [config, progress, scale]);

  const fill = StyleSheet.absoluteFill;

  const layer = (piece) => <Layer art={piece} scale={scale} />;

  const renderArm = (side) => (
    <Animated.View style={[fill, pose[side].arm]}>
      <Animated.View style={[fill, pose[side].forearm]}>{layer(LAYERS.forearm[side])}</Animated.View>
      <Animated.View style={[fill, pose[side].upperLength]}>
        <Animated.View style={[fill, pose[side].upperArm]}>{layer(LAYERS.upperArm[side])}</Animated.View>
      </Animated.View>
      {layer(LAYERS.sleeve[side])}
    </Animated.View>
  );

  const renderHand = (side) => (
    <Animated.View style={[fill, pose[side].arm]}>
      <Animated.View style={[fill, pose[side].hand]}>{layer(LAYERS.fist[side])}</Animated.View>
    </Animated.View>
  );

  return (
    <View
      style={[{ width, height: size }, style]}
      pointerEvents="none"
      accessible
      accessibilityRole="image"
      accessibilityLabel="FitBounty mascot"
    >
      {layer(LAYERS.lower)}
      <Animated.View style={[fill, pose.body]}>
        {renderArm('R')}
        {renderArm('L')}
        {layer(LAYERS.torso)}
        <Animated.View style={[fill, pose.head]}>
          {layer(LAYERS.head)}
          <Animated.View style={[fill, pose.eyes]}>{layer(LAYERS.eyes)}</Animated.View>
          <Animated.View style={[fill, pose.lids]}>{layer(LAYERS.lids)}</Animated.View>
        </Animated.View>
        <Animated.View style={[fill, pose.bar]}>{layer(LAYERS.barbell)}</Animated.View>
        {renderHand('R')}
        {renderHand('L')}
      </Animated.View>
    </View>
  );
};

export default FitBountyMascot;
