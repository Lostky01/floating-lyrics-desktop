(() => {
  const chrome = window.fl?.chrome;   // bridge from preload.js (does not rely on window.chrome being free)
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    :host { all: initial; }
    .stage { position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; overflow: hidden; opacity: 0; transition: opacity .8s; }
    .cover { position: absolute; width: var(--cs); height: var(--cs); opacity: var(--co); z-index: 1; transform: translate3d(var(--cover-x, 0px), var(--cover-y, 0px), 0) scale(var(--cover-scale, 1)); transform-origin: center center; }
    .cover.fl-occluded, .line.fl-occluded, .visualizer.fl-occluded { visibility: hidden !important; }
    .cover[hidden] { display: none; }
    .spin { width: 100%; height: 100%; }
    .art { width: 100%; height: 100%; object-fit: cover; }
    .tl { top: 3vmin; left: 3vmin; } .tr { top: 3vmin; right: 3vmin; } .bl { bottom: 3vmin; left: 3vmin; }
    .br { bottom: 3vmin; right: 3vmin; } .mid { top: calc(50% - var(--cs) / 2); left: calc(50% - var(--cs) / 2); }
    .fade .art { mask-image: radial-gradient(closest-side, #000 40%, transparent); }
    .vinyl .spin { border-radius: 50%; padding: 17%; box-sizing: border-box; box-shadow: 0 8px 30px #000a;
      background: repeating-radial-gradient(#111 0 2px, #262626 3px 4px); animation: spin var(--speed) linear infinite; position: relative; }
    .vinyl .art { border-radius: 50%; }
    .poster .art { border: 10px solid #f5ead4; box-shadow: 0 12px 34px #000b; filter: contrast(1.12) saturate(.82); }
    .mirror .spin { -webkit-box-reflect: below 8px linear-gradient(transparent 55%, #fff4); }
    .halo .spin { filter: drop-shadow(0 0 18px var(--c)) drop-shadow(0 0 42px var(--c2, var(--c))); }
    .gloss .art { border-radius: 12%; box-shadow: 0 14px 36px #000a, inset 0 0 0 2px #fff8; }
    .softblur .art { filter: blur(1px) saturate(1.2); mask-image: radial-gradient(closest-side, #000 45%, transparent); }
    .vinyl .spin::after { content: ''; position: absolute; inset: 47%; border-radius: 50%; background: var(--c); }
    .bob .art, .pulse .art { border-radius: 8%; box-shadow: 0 10px 40px var(--c); }
    .bob .spin { animation: bob var(--speed) ease-in-out infinite alternate; }
    .pulse .spin { animation: pulse calc(var(--speed) / 4) ease-in-out infinite alternate; }
    .polaroid { height: auto; } .polaroid .spin { background: #f7f5ef; padding: 6% 6% 2%; box-sizing: border-box; height: auto; rotate: -4deg; box-shadow: 0 8px 28px #0009; }
    .polaroid .art { height: auto; aspect-ratio: 1; display: block; }
    .caption { display: none; font: calc(var(--cs) / 13)/2 var(--font), cursive; color: #222; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .polaroid .caption { display: block; }
    .bounce { inset: auto; left: 0; top: 0; animation: bx calc(var(--speed) * 1.7) linear infinite alternate, by calc(var(--speed) * 1.1) linear infinite alternate; }
    .bounce .art { border-radius: 14%; }
    .ambient, .aura { inset: 0; width: 100%; height: 100%; }
    .ambient .art { filter: blur(60px) saturate(1.8); opacity: .6; animation: pulse var(--speed) ease-in-out infinite alternate; }
    .aura .art { display: none; }
    .aura .spin { box-shadow: inset 0 0 var(--cs) var(--c); animation: glow calc(var(--speed) / 3) ease-in-out infinite alternate; }
    @keyframes spin { to { transform: rotate(1turn); } }
    @keyframes bob { from { transform: translateY(-8%) rotate(-5deg); } to { transform: translateY(8%) rotate(5deg); } }
    @keyframes pulse { to { transform: scale(1.1); } }
    @keyframes glow { from { opacity: .35; } }
    @keyframes bx { to { left: calc(100% - var(--cs)); } }
    @keyframes by { to { top: calc(100% - var(--cs)); } }
    @media (prefers-reduced-motion: reduce) { .cover, .cover * { animation: none !important; } }
    .visualizer { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; pointer-events: none; opacity: .82; transform: translate3d(var(--viz-x, 0px), var(--viz-y, 0px), 0) rotate(var(--viz-rotation, 0deg)) scale(var(--viz-scale, .45)); transform-origin: center center; }
    .line { position: absolute; z-index: 2; max-width: min(65vw, calc(100vw - 32px)); font-family: var(--font), sans-serif; font-style: var(--fs, normal); font-weight: 700; line-height: 1.35; padding: .15em .35em; overflow-wrap: break-word;
      font-size: calc(clamp(16px, min(2.8vw, 4.8vmin), 96px) * var(--size));
      color: var(--text, var(--c, #ffffff));
      text-shadow: 0 1px 3px #000, 0 0 8px #000, 0 0 16px var(--c), 0 0 30px var(--c2, var(--c)), 0 0 44px var(--c3, var(--c)); animation: float 6s ease-out forwards; }
    :is(.subtitle, .box, .karaoke, .glass, .pop, .typewriter, .marker, .cinema, .burst, .assemble, .crawl) .line { width: fit-content; max-width: 80vw; }
    .box .line { background: rgb(0 0 0 / var(--bg, .7)); padding: 8px 18px; border-radius: 10px; text-shadow: none; }
    .glass .line { background: color-mix(in srgb, color-mix(in srgb, var(--c) 30%, #000) calc(var(--bg, .6) * 100%), transparent); backdrop-filter: blur(14px); padding: 12px 26px; border-radius: 99px; }
    .karaoke .line { color: transparent; background: transparent !important; background-image: none !important; box-shadow: none !important; text-shadow: none !important; filter: none; }
    .karaoke .kw { display: inline-block; color: transparent; background: linear-gradient(90deg, var(--text, var(--c)) var(--p, 0%), var(--unsung, #fff) var(--p, 0%)); -webkit-background-clip: text; background-clip: text; filter: drop-shadow(0 2px 3px #000); }
    .neon .line { color: #fff; text-shadow: 0 0 4px #fff, 0 0 calc(12px * var(--glow, 1)) var(--text, var(--c)), 0 0 calc(30px * var(--glow, 1)) var(--text, var(--c2, var(--c))), 0 0 calc(60px * var(--glow, 1)) var(--text, var(--c3, var(--c))); }
    .outline .line { -webkit-text-stroke: var(--stroke, 6px) #000; paint-order: stroke fill; text-shadow: 2px 2px 0 var(--text, var(--c)), 4px 4px 0 var(--text, var(--c2, var(--c))), 6px 6px 0 var(--text, var(--c3, var(--c))), 9px 9px 0 #000; }
    .pop .line { font-size: calc(clamp(24px, min(5vw, 8.5vmin), 170px) * var(--size)); animation: pop .35s var(--ease, cubic-bezier(.2, 1.8, .4, 1)) both; }
    .gradient .line { color: transparent; text-shadow: none; filter: drop-shadow(0 2px 4px #000) drop-shadow(0 0 12px var(--c2, var(--c)));
      background: linear-gradient(100deg, #fff, var(--c), var(--c2, var(--c)), var(--c3, var(--c)), #fff) 0 / 300%; background-clip: text;
      animation: float 6s ease-out forwards, shine 4s linear infinite; }
    .ch { display: inline-block; }
    .wave .ch { animation: wave 1.2s ease-in-out var(--d) infinite; }
    .typewriter .ch:not(.sung) { opacity: 0; }
    .glitch .line { color: #fff; animation: float 6s forwards, glitch .9s steps(2) infinite; }
    .retro .line { color: var(--text, #ffe66d); text-shadow: 2px 2px 0 var(--c), 4px 4px 0 var(--c), 6px 6px 0 var(--c), 9px 9px 0 #000; }
    .marker .line { background: var(--c); color: var(--text, #fff); text-shadow: 0 1px 4px #000; rotate: -1.5deg; }
    .cinema .line { font-weight: 400; letter-spacing: .12em; animation: cine 1.2s both; }
    @keyframes shine { to { background-position: 300%; } }
    @keyframes wave { 50% { translate: 0 -.22em; } }
    @keyframes type { from { opacity: 0; } }
    @keyframes glitch { 0%, 70% { text-shadow: 0 2px 6px #000; } 80% { text-shadow: -4px 0 #f0f, 4px 0 #0ff; } 90% { text-shadow: 4px 0 #f0f, -4px 0 #0ff; } }
    @keyframes cine { from { opacity: 0; filter: blur(14px); letter-spacing: .4em; } }
    .behind { opacity: var(--co); transition: left .5s, top .5s, width .5s; }
    .behind .art, .shaped .art { mask: var(--mask) center / 100% 100% no-repeat; }
    .cd .spin { border-radius: 50%; overflow: hidden; position: relative; animation: spin var(--speed) linear infinite;
      mask: radial-gradient(closest-side, transparent 14%, #000 15%); }
    .cd .spin::after { content: ''; position: absolute; inset: 0; background: conic-gradient(#0000, #fff6, #0000 25%, #0000 50%, #8ff6, #0000 75%); }
    .swing .spin { animation: swing var(--speed) ease-in-out infinite alternate; }
    .frame .art { box-sizing: border-box; border: 4px solid #fff; box-shadow: 0 0 20px var(--c), 0 0 60px var(--c); }
    .jitter .art { animation: jitter 1.4s steps(1) infinite; }
    @keyframes swing { from { transform: perspective(700px) rotateY(-35deg); } to { transform: perspective(700px) rotateY(35deg); } }
    @keyframes jitter { 80% { translate: -6px 0; filter: hue-rotate(90deg); } 90% { translate: 6px 0; filter: hue-rotate(-90deg); } }
    .karaoke .line.letters { background: none; color: var(--unsung, #fff); filter: drop-shadow(0 3px 3px #000a); }
    .letters { letter-spacing: var(--tracking, .06em); }
    .letters .ch { position: relative; paint-order: stroke fill; -webkit-text-stroke: var(--stroke, 6px) #14122b; transition: color .12s, text-shadow .12s; }
    .anime .ch.sung { color: var(--text, var(--c)); -webkit-text-stroke-color: #fff; text-shadow: 0 0 2px var(--rim, transparent), 0 0 3px var(--rim, transparent), 0 0 4px var(--rim, transparent), var(--fx, 0 0 12px var(--text, var(--c))); }
    .glow .ch { -webkit-text-stroke-width: 0; }
    .glow .ch.sung { color: #fff; text-shadow: 0 0 6px #fff, var(--fx, 0 0 16px var(--text, var(--c)), 0 0 36px var(--text, var(--c))); }
    .rainbow .ch.sung { color: hsl(var(--h) 95% 62%); -webkit-text-stroke-color: #fff; }
    .fire .ch.sung { color: #ffe27a; -webkit-text-stroke-color: #7a1500; text-shadow: 0 -3px 6px #ff9d00, 0 -9px 18px #ff3d00; }
    .fx-pop.fx-jump .ch.sung { animation: letterpop .3s ease-out, letterjump .4s ease-out; }
    .fx-pop:not(.fx-jump) .ch.sung { animation: letterpop .3s ease-out; }
    .fx-jump:not(.fx-pop) .ch.sung { animation: letterjump .4s ease-out; }
    .fx-sparkle .ch.sung::after { content: '✦'; position: absolute; left: 25%; top: -.35em; font-size: .6em; color: #fff;
      -webkit-text-stroke: 0; text-shadow: 0 0 8px var(--c); animation: spark .7s ease-out both; pointer-events: none; }
    @keyframes letterpop { 50% { scale: 1.35; } }
    @keyframes letterjump { 50% { translate: 0 -.3em; } }
    @keyframes spark { from { opacity: 1; scale: .3; } to { opacity: 0; scale: 1.4; translate: 0 -.4em; rotate: 90deg; } }
    .burst .line { text-align: center; }
    .burst .w { display: inline-block; margin: 0 .2em; rotate: var(--r); font-size: var(--f); }
    .burst .line.compact { display: flex; flex-wrap: wrap; justify-content: center; align-items: baseline; gap: .02em .12em; line-height: .95; font-weight: 900; max-width: min(72vw, 1200px);
      font-size: calc(clamp(22px, min(4.2vw, 7.5vmin), 140px) * var(--size)); }
    .burst .line.compact .w { margin: 0; }
    .burst .line.scatter { font-weight: 900; line-height: 1; font-size: calc(clamp(22px, min(5vw, 9vmin), 160px) * var(--size) * var(--sc, 1)); }
    .burst .line.scatter .w { position: absolute; margin: 0; white-space: nowrap; }
    :is(.kinetic, .solo, .mask, .drop, .blurin, .flip, .split, .shout, .hollow) .line { width: fit-content; max-width: 80vw; animation: none; text-align: center; }
    :is(.kinetic, .solo, .mask, .drop, .blurin, .flip, .split, .shout) .w { display: inline-block; font-size: var(--f, 1em); }
    :is(.mask, .kinetic) .m { display: inline-block; overflow: hidden; vertical-align: bottom; padding: .12em .25em; margin: -.12em -.25em; }
    .kinetic .line { display: flex; flex-direction: column; align-items: center; line-height: .95; font-weight: 900; font-size: calc(clamp(22px, min(4.2vw, 7.5vmin), 140px) * var(--size)); background: transparent !important; background-image: none !important; box-shadow: none !important; text-shadow: none !important; filter: none; }
    /* The moving word is clipped by .m. Put its glow on the clipped wrapper's rendered alpha,
       not on inherited text-shadow: inherited shadows are clipped to the wrapper rectangle. */
    .kinetic .m { background: transparent !important; box-shadow: none !important; text-shadow: none !important; filter: drop-shadow(0 2px 3px #000b) drop-shadow(0 0 9px var(--c)); }
    .kinetic .w { text-shadow: none !important; filter: none; }
    .stage.kinetic .line, .stage.karaoke .line { background-color: transparent !important; background-image: none !important; box-shadow: none !important; }
    .stage.kinetic .line { color: var(--text, var(--c, #fff)); }

    .solo .line { display: grid; place-items: center; font-weight: 900; line-height: 1; font-size: calc(clamp(36px, min(9vw, 16vmin), 300px) * var(--size)); }
    .solo .w { grid-area: 1 / 1; opacity: 0; }
    .solo .w.live { opacity: 1; animation: soloin .28s cubic-bezier(.2, 1.8, .4, 1); }
    .flip .w { transform-origin: 50% 100%; }
    .hollow .line { text-shadow: none; filter: drop-shadow(0 2px 3px #000a); }
    .hollow .ch { color: transparent; -webkit-text-stroke: max(1.5px, .035em) var(--text, var(--c)); transition: color .18s, text-shadow .18s; }
    .hollow .ch.sung { color: var(--text, var(--c)); text-shadow: 0 0 12px var(--text, var(--c)); }
    @keyframes soloin { from { scale: .4; } }
    :is(.stamp, .slot, .decode, .rubber, .slice, .flicker, .longshadow, .tracking, .redact, .swing, .echo, .underline, .focus, .hop) .line { width: fit-content; max-width: 80vw; animation: none; text-align: center; }
    :is(.stamp, .rubber, .flicker, .slice, .longshadow, .tracking, .redact, .swing, .echo, .underline, .focus) .w { display: inline-block; }
    .stamp .line { font-weight: 900; text-shadow: none; filter: drop-shadow(0 2px 3px #000b); }
    .stamp .w { padding: .02em .22em; margin: .1em .1em; rotate: var(--r); border: .07em solid currentColor; border-radius: .12em; background: color-mix(in srgb, currentColor 9%, transparent); }
    .stamp .line.fd .w { outline: .035em solid currentColor; outline-offset: .07em; }
    .stamp .line.fn .w { border-color: transparent; background: none; }
    .rubber .w { transform-origin: 50% 100%; }
    .longshadow .line { color: var(--text, #fff); text-shadow: none; }
    .sl { position: relative; }
    .sl b { display: block; font-weight: inherit; clip-path: inset(-1em -1em 50% -1em); }
    .sl b.lo { position: absolute; inset: 0; clip-path: inset(50% -1em -1em -1em); }
    .slot .line, .decode .line { text-shadow: none; filter: drop-shadow(0 2px 3px #000b) drop-shadow(0 0 10px var(--c)); }
    .slot .ch { position: relative; overflow: hidden; line-height: 1.15; vertical-align: bottom; }
    .slot .sz { display: block; visibility: hidden; }
    .slot .reel2 { position: absolute; left: 0; right: 0; top: 0; }
    .slot .reel2 > span { display: block; height: 1.15em; line-height: 1.15; text-align: center; }
    .decode .ch { opacity: 0; text-align: center; }
    .decode .ch.scr { opacity: .85; color: var(--c2, var(--c)); }
    .decode .ch.lock { opacity: 1; animation: lockflash .4s ease-out; }
    @property --p { syntax: '<number>'; inherits: false; initial-value: 0; }
    .swing .w { transform-origin: 50% 0; margin: 0 .05em; }
    .redact .w { position: relative; margin: 0 .12em; }
    .redact .bar { position: absolute; inset: .1em -.08em; background: #0b0b0f; border-radius: .08em; box-shadow: 0 0 0 1px #fff3; transform-origin: 100% 50%; }
    .underline .w { position: relative; margin: 0 .08em; }
    .underline .w::after { content: ''; position: absolute; left: 0; right: 0; bottom: -.06em; height: var(--ul, .1em); border-radius: 99px; background: var(--c); box-shadow: 0 0 10px var(--c); transform: scaleX(var(--p, 0)); transform-origin: 0 50%; }
    .focus .w { position: relative; padding: 0 .2em; opacity: .5; transition: opacity .15s, scale .15s; }
    .focus .w.live { opacity: 1; scale: 1.08; }
    .focus .w::before, .focus .w::after { content: ''; position: absolute; width: .3em; height: .3em; border: .06em solid var(--c); opacity: 0; transition: opacity .12s; }
    .focus .w::before { left: 0; top: .02em; border-right: 0; border-bottom: 0; }
    .focus .w::after { right: 0; bottom: .02em; border-left: 0; border-top: 0; }
    .focus .w.live::before, .focus .w.live::after { opacity: 1; }
    .hop .ch { display: inline-block; }
    @keyframes lockflash { 0% { filter: brightness(3); scale: 1.25; } 100% { filter: none; scale: 1; } }
    .ring .line { left: 50%; top: 50%; width: 0; height: 0; padding: 0; animation: spin 24s linear infinite; }
    .ring .ch { position: absolute; transform: translate(-50%, -50%) rotate(var(--a)) translateY(calc(var(--rad) * -1)); }
    .ticker .line { white-space: nowrap; max-width: none; left: 100%; background: #000c; border-block: 3px solid var(--c); animation: ticker var(--len) linear forwards; }
    .cursor .line { max-width: 320px; width: max-content; font-size: calc(22px * var(--size)); animation: none; transition: left .15s, top .15s; }
    .ransom .ch { position: relative; background: var(--paper); color: var(--ink, #111); text-shadow: none; padding: 0 .12em; margin: 0 .03em; rotate: var(--r);
      font-family: var(--rf, var(--font), sans-serif); font-weight: var(--rw, 700); font-size: var(--rz, 1em); border-radius: var(--rr, 0); clip-path: var(--clip, none); }
    .ransom .wd { display: inline-block; filter: var(--rsf, drop-shadow(2px 3px 3px #0009)); }
    .ransom .ch.shuffle { animation: rshuffle var(--jt, .6s) steps(1) var(--jd, 0s) infinite; }
    .ransom .ch.wobble { animation: rwobble var(--jt, 1.7s) ease-in-out var(--jd, 0s) infinite; }
    .ransom .ch.flutter { animation: rflutter var(--jt, 1.25s) ease-in-out var(--jd, 0s) infinite; }
    @keyframes rshuffle { 0% { rotate: var(--r); left: 0; top: 0; } 33% { rotate: var(--r2); left: var(--x2); top: var(--y2); } 66% { rotate: var(--r3); left: var(--x3); top: var(--y3); } }
    @keyframes rwobble { 0%, 100% { rotate: calc(var(--r) - 5deg); } 50% { rotate: calc(var(--r) + 5deg); } }
    @keyframes rflutter { 0%, 100% { top: 0; rotate: var(--r); } 50% { top: -.14em; rotate: calc(var(--r) + 5deg); } }
    .assemble .line { text-align: center; animation: none; }
    .crawl .line { text-align: center; animation: crawl var(--len) linear forwards; }
    @keyframes burst { from { opacity: 0; scale: 3; } }
    @keyframes ticker { to { left: 0; translate: -100% 0; } }
    @keyframes gather { from { opacity: 0; translate: var(--x) var(--y); rotate: 1turn; } }
    @keyframes crawl { from { transform: perspective(300px) rotateX(35deg) translateY(1em); } to { transform: perspective(300px) rotateX(35deg) translateY(-4em); opacity: .2; } }
    .extra { position: absolute; inset: 0; }
    .hud { position: absolute; left: 8px; top: 8px; font: 12px/1.4 monospace; color: #7dff7d; background: #000b; padding: 4px 8px; border-radius: 6px; white-space: pre; }
    :is(.cassette, .puzzle, .cube, .stack, .kaleido) .art { visibility: hidden; }
    .turntable .spin { border-radius: 50%; padding: 17%; box-sizing: border-box; background: repeating-radial-gradient(#111 0 2px, #2a2a2a 3px 4px); animation: spin 3s linear infinite; }
    .turntable .art, .pet .art { border-radius: 50%; }
    .arm { position: absolute; right: 2%; top: 0; width: 4%; height: 62%; background: #ddd; border-radius: 9px; transform-origin: top; rotate: calc(12deg + var(--prog, 0) * 28deg); box-shadow: 0 0 8px #000; }
    .tape { position: absolute; inset: 18% 0; background: #222; border: 3px solid var(--c); border-radius: 8%; }
    .label { position: absolute; inset: 8% 7% 24%; background-size: cover; background-position: center; border-radius: 6%; }
    .reel { position: absolute; top: 28%; width: 22%; aspect-ratio: 1; border-radius: 50%; border: 5px dashed #fff; background: #111; box-sizing: border-box; animation: spin 2.5s linear infinite; }
    .piece { position: absolute; width: 25%; height: 25%; background-size: 400% 400%; transition: translate 1s, rotate 1s, opacity 1s; }
    .piece:not(.set) { translate: var(--x) var(--y); rotate: var(--r); opacity: .25; }
    .reveal .art { filter: grayscale(1) brightness(.6); }
    .fill { position: absolute; inset: 0; background-size: cover; clip-path: inset(calc(100% - var(--prog, 0) * 100%) 0 0); }
    .cube .spin { transform-style: preserve-3d; position: relative; animation: cube var(--speed) linear infinite; }
    .face { position: absolute; inset: 0; background-size: cover; transform: rotateY(var(--a)) translateZ(calc(var(--cs) / 2)); }
    .peek { animation: peek var(--speed) ease-in-out infinite; right: 0; }
    .pet { width: 70px; height: 70px; bottom: auto; right: auto; transition: left .6s, top .6s; }
    .pet .spin { animation: spin 4s linear infinite; }
    @keyframes cube { from { transform: rotateX(-18deg) rotateY(0); } to { transform: rotateX(-18deg) rotateY(1turn); } }
    @keyframes peek { 0%, 15%, 100% { translate: 105% 0; } 30%, 80% { translate: 25% 0; rotate: -18deg; } }
    .orbit { inset: auto; left: 0; top: 0; animation: bx var(--speed) ease-in-out infinite alternate, by var(--speed) ease-in-out calc(var(--speed) / -2) infinite alternate; }
    .orbit .art { border-radius: 50%; box-shadow: 0 0 30px var(--c); }
    .tilt .art { border-radius: 8%; box-shadow: 0 12px 40px var(--c); }
    .tilt .spin { transition: transform .12s linear; }
    .halftone .art { border-radius: 10%; mask: radial-gradient(circle, #000 0 42%, transparent 46%) 0 0 / 9px 9px; animation: dots calc(var(--speed) / 3) ease-in-out infinite alternate; }
    .scan .spin, .ripple .spin { position: relative; }
    .scan .art { filter: saturate(1.4) contrast(1.1); animation: flicker 2.4s steps(1) infinite; }
    .scan .spin::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(#0000 0 2px, #0007 3px 4px); animation: scanmove .6s linear infinite; pointer-events: none; }
    .ripple .art { border-radius: 12%; }
    .ripple .spin::before, .ripple .spin::after { content: ''; position: absolute; inset: 0; border: 3px solid var(--c); border-radius: 12%; animation: ring calc(var(--speed) / 3) ease-out infinite; pointer-events: none; }
    .ripple .spin::after { animation-delay: calc(var(--speed) / -6); }
    .stackcard { position: absolute; inset: 0; background-size: cover; border-radius: 6%; border: 3px solid #fff; box-sizing: border-box; box-shadow: 0 8px 24px #0009; rotate: var(--r);
      animation: shuffle calc(var(--speed) / 3) ease-in-out infinite alternate; animation-delay: calc(var(--n) * -1.1s); }
    .kaleido .spin { border-radius: 50%; overflow: hidden; position: relative; animation: spin calc(var(--speed) * 2) linear infinite; }
    .quad { position: absolute; width: 50%; height: 50%; background-size: 200% 200%; background-position: 0 0; scale: var(--sx) var(--sy); }
    .heartbeat .art { border-radius: 10%; box-shadow: 0 0 30px var(--c); }
    .heartbeat .spin { animation: beat calc(var(--speed) / 8) ease-in-out infinite; }
    .sticker .art { box-sizing: border-box; border: .9vmin solid #fff; border-radius: 12%; filter: drop-shadow(0 6px 10px #000a); }
    .sticker .spin { animation: wob calc(var(--speed) / 3) ease-in-out infinite alternate; }
    .shine .spin { position: relative; overflow: hidden; border-radius: 10%; box-shadow: 0 10px 36px var(--c); }
    .shine .spin::after { content: ''; position: absolute; inset: -50%; background: linear-gradient(105deg, #0000 40%, #fff9 50%, #0000 60%); animation: sweep calc(var(--speed) / 3) ease-in-out infinite; pointer-events: none; }
    .ken .spin { overflow: hidden; border-radius: 6%; box-shadow: 0 10px 36px var(--c); }
    .ken .art { animation: kenb calc(var(--speed) * 1.5) ease-in-out infinite alternate; }
    .film .spin { position: relative; border-radius: 3%; overflow: hidden; box-shadow: 0 8px 26px #000a; }
    .film .spin::before, .film .spin::after { content: ''; position: absolute; top: 0; bottom: 0; width: 11%; z-index: 2; pointer-events: none; background-color: #101010;
      background-image: repeating-linear-gradient(180deg, #e6e6e6 0 9px, transparent 9px 20px); background-size: 45% 100%; background-position: 50% 0; background-repeat: no-repeat;
      animation: filmroll calc(var(--speed) / 6) linear infinite; }
    .film .spin::before { left: 0; } .film .spin::after { right: 0; }
    .coin .art { border-radius: 50%; box-shadow: 0 0 0 .5vmin #f6d365, 0 10px 30px #000a; }
    .coin .spin { animation: coinspin calc(var(--speed) / 2.5) linear infinite; }
    .hover .art { border-radius: 8%; box-shadow: 0 18px 30px #0009; }
    .hover .spin { animation: hoverfloat calc(var(--speed) / 2) ease-in-out infinite alternate; }
    .spot .art { border-radius: 8%; mask: radial-gradient(circle at center, #000 28%, #0004 62%) 0 50% / 220% 220% no-repeat; animation: spotmove calc(var(--speed) / 2) ease-in-out infinite alternate; }
    .tape .spin { position: relative; }
    .tape .art { border: 1.2vmin solid #fff; border-bottom-width: 3.4vmin; box-sizing: border-box; box-shadow: 0 8px 18px #0008; rotate: -3deg; }
    .tape .spin::before, .tape .spin::after { content: ''; position: absolute; width: 34%; height: 14%; background: #f3e6b3cc; box-shadow: 0 1px 3px #0005; z-index: 2; rotate: -38deg; }
    .tape .spin::before { left: -8%; top: -4%; } .tape .spin::after { right: -8%; bottom: 8%; }
    .blob .art { border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%; box-shadow: 0 0 30px var(--c); animation: blobmorph calc(var(--speed) * 1.2) ease-in-out infinite; }
    @keyframes filmroll { to { background-position: 50% 20px; } }
    @keyframes coinspin { from { transform: perspective(700px) rotateY(0deg); } to { transform: perspective(700px) rotateY(360deg); } }
    @keyframes hoverfloat { from { transform: perspective(800px) rotateX(8deg) rotateY(-12deg) translateY(2%); } to { transform: perspective(800px) rotateX(-6deg) rotateY(12deg) translateY(-3%); } }
    @keyframes spotmove { to { mask-position: 100% 50%; } }
    @keyframes blobmorph { 0%, 100% { border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%; } 50% { border-radius: 30% 60% 70% 40% / 50% 60% 30% 60%; } }
    @keyframes dots { from { mask-size: 5px 5px; } to { mask-size: 14px 14px; } }
    @keyframes scanmove { to { background-position: 0 8px; } }
    @keyframes flicker { 0%, 92%, 100% { opacity: 1; } 94% { opacity: .7; } 96% { opacity: .9; } }
    @keyframes ring { from { scale: 1; opacity: .9; } to { scale: 1.9; opacity: 0; } }
    @keyframes shuffle { to { rotate: calc(var(--r) * -.6); } }
    @keyframes beat { 0%, 100% { scale: 1; } 14% { scale: 1.12; } 28% { scale: 1; } 42% { scale: 1.07; } 70% { scale: 1; } }
    @keyframes wob { from { transform: rotate(-4deg) translateY(-1.5%); } to { transform: rotate(4deg) translateY(1.5%); } }
    @keyframes sweep { from { translate: -60% 0; } to { translate: 60% 0; } }
    @keyframes kenb { from { scale: 1.02; translate: 0 0; } to { scale: 1.35; translate: -6% -5%; } }
    .line.out { animation: leave .5s forwards; }
    @keyframes float { from { opacity: 0; transform: translateY(24px); } 8% { opacity: 1; } to { transform: translate(var(--dx), var(--dy)); } }
    @keyframes pop { from { opacity: 0; transform: scale(.5); } }
    @keyframes leave { from { transform: var(--from); } to { opacity: 0; transform: var(--from); } }
    @media (prefers-reduced-motion: reduce) { .line, .line.out { animation-duration: .01s; } }
    .line.fl-layout-hidden { visibility: hidden !important; }
    .protected-editor { position: fixed; inset: 0; z-index: 2147483647; display: none; pointer-events: none; background: transparent; user-select: none; -webkit-user-select: none; }
    .protected-editor.active { display: block; pointer-events: auto; cursor: crosshair; touch-action: none; }
    .protected-editor .zone { position: absolute; border: 2px dashed #69e4d1; background: #27bca52b; box-shadow: 0 0 0 1px #001a; pointer-events: none; }
    .protected-editor .zone span { position: absolute; left: 0; top: -22px; color: #fff; background: #123d3bee; padding: 3px 7px; border-radius: 4px; font: 12px Segoe UI; white-space: nowrap; }
    .protected-editor .draft { position: absolute; border: 2px solid #ffd479; background: #ffd47930; pointer-events: none; }
    .protected-editor .toolbar { position: absolute; top: 18px; left: 50%; transform: translateX(-50%); background: #171727ee; color: #fff; border-radius: 9px; padding: 9px 12px; font: 13px Segoe UI; box-shadow: 0 3px 18px #0008; white-space: nowrap; }
    .protected-editor button { margin-left: 8px; color: #fff; background: #414d99; border: 0; border-radius: 5px; padding: 5px 9px; }
  </style><div class="stage"><canvas class="visualizer" aria-hidden="true"></canvas><div class="cover"><div class="spin"><img class="art" alt=""><div class="caption"></div><div class="extra"></div></div></div></div>`;
  const stage = root.querySelector('.stage'), art = root.querySelector('.art'), vizCanvas = root.querySelector('.visualizer'),

    cover = root.querySelector('.cover'), caption = root.querySelector('.caption'), extra = root.querySelector('.extra');
  const protectedEditor = document.createElement('div'); protectedEditor.className = 'protected-editor';
  protectedEditor.innerHTML = '<div class="toolbar">Draw rectangles over wallpaper areas lyrics should avoid <button data-act="undo">Undo</button><button data-act="clear">Clear</button><button data-act="done">Done</button></div>';
  root.append(protectedEditor);
  let protectedDraft = null, protectedAreas = [];
  const renderProtectedAreas = () => {
    protectedEditor.querySelectorAll('.zone').forEach(el => el.remove());
    protectedAreas.forEach((a, i) => {
      const el = document.createElement('div'); el.className = 'zone';
      Object.assign(el.style, { left: `${a.x * innerWidth}px`, top: `${a.y * innerHeight}px`, width: `${a.width * innerWidth}px`, height: `${a.height * innerHeight}px` });
      const label = document.createElement('span'); label.textContent = `Protected area ${i + 1}`; el.append(label); protectedEditor.append(el);
    });
  };
  const saveProtectedAreas = () => { window.fl?.desktop?.action('saveProtectedAreas', protectedAreas); };
  const finishProtectedDraw = () => {
    if (!protectedDraft) return;
    const a = protectedDraft; protectedDraft = null; a.el?.remove();
    if (a.width > .008 && a.height > .008) {
      protectedAreas.push({ x: a.left, y: a.top, width: a.width, height: a.height });
      saveProtectedAreas(); renderProtectedAreas();
    }
  };
  protectedEditor.addEventListener('pointerdown', e => {
    if (!protectedEditor.classList.contains('active') || e.button !== 0 || e.target.closest('.toolbar')) return;
    e.preventDefault();
    const x = Math.max(0, Math.min(1, e.clientX / innerWidth));
    const y = Math.max(0, Math.min(1, e.clientY / innerHeight));
    protectedDraft = { x, y, left: x, top: y, width: 0, height: 0, pointerId: e.pointerId };
    const el = document.createElement('div'); el.className = 'draft'; protectedEditor.append(el); protectedDraft.el = el;
    try { protectedEditor.setPointerCapture(e.pointerId); } catch {}
  });
  protectedEditor.addEventListener('pointermove', e => {
    if (!protectedDraft || (protectedDraft.pointerId !== undefined && e.pointerId !== protectedDraft.pointerId)) return;
    e.preventDefault();
    const x = Math.max(0, Math.min(1, e.clientX / innerWidth)), y = Math.max(0, Math.min(1, e.clientY / innerHeight));
    const a = protectedDraft; a.width = Math.abs(x - a.x); a.height = Math.abs(y - a.y);
    a.left = Math.min(x, a.x); a.top = Math.min(y, a.y);
    Object.assign(a.el.style, { left: `${a.left * innerWidth}px`, top: `${a.top * innerHeight}px`, width: `${a.width * innerWidth}px`, height: `${a.height * innerHeight}px` });
  });
  protectedEditor.addEventListener('pointerup', e => {
    if (!protectedDraft || (protectedDraft.pointerId !== undefined && e.pointerId !== protectedDraft.pointerId)) return;
    e.preventDefault(); finishProtectedDraw();
  });
  protectedEditor.addEventListener('pointercancel', finishProtectedDraw);
  protectedEditor.addEventListener('click', e => {
    const act = e.target?.dataset?.act;
    if (act === 'undo') { protectedAreas.pop(); saveProtectedAreas(); renderProtectedAreas(); }
    if (act === 'clear') { protectedAreas = []; saveProtectedAreas(); renderProtectedAreas(); }
    if (act === 'done') window.fl?.desktop?.action('setProtectedEdit', false);
  });
  window.addEventListener('fl-protected-edit', e => {
    const active = !!e.detail;
    protectedEditor.classList.toggle('active', active);
    if (active) renderProtectedAreas();
    else { if (protectedDraft) { protectedDraft.el?.remove(); protectedDraft = null; } }
  });
  window.addEventListener('resize', renderProtectedAreas);

  // Desktop-only edit mode: drag the lyric canvas without stealing input during normal playback.
  const editBar = document.createElement('div');
  editBar.textContent = '↕ Drag lyrics · click Done when finished';
  Object.assign(editBar.style, { position: 'fixed', top: '18px', left: '50%', transform: 'translateX(-50%)', zIndex: '2147483647', display: 'none', padding: '9px 14px', borderRadius: '9px', background: '#171727ee', color: '#fff', font: '600 13px Segoe UI', cursor: 'move', pointerEvents: 'auto', boxShadow: '0 3px 18px #0008' });
  const done = document.createElement('button'); done.textContent = 'Done'; Object.assign(done.style, { marginLeft: '12px', cursor: 'pointer' }); editBar.append(done); root.append(editBar);
  let dragging = false, dragX = 0, dragY = 0, offsetX = 0, offsetY = 0;
  editBar.addEventListener('pointerdown', e => { if (e.target === done) return; dragging = true; dragX = e.clientX - offsetX; dragY = e.clientY - offsetY; editBar.setPointerCapture(e.pointerId); });
  editBar.addEventListener('pointermove', e => { if (!dragging) return; offsetX = e.clientX - dragX; offsetY = e.clientY - dragY; stage.style.transform = `translate(${offsetX}px, ${offsetY}px)`; });
  editBar.addEventListener('pointerup', () => dragging = false);
  done.addEventListener('click', () => window.fl?.desktop?.action('setEditMode', false));
  window.addEventListener('fl-edit-mode', e => { editBar.style.display = e.detail ? 'block' : 'none'; });
  document.documentElement.append(host);

  let s = {}, shown = '', spot = 0, current = null, last = 0, loadedFont = '', shownIdx = -2, shownAt = 0, progAt = 0, viewNow = 0, hudAt = 0, model = { for: null, rate: 3 }, stats = { builds: 0, jumps: 0, backs: 0 },
    plan = { words: [], letters: [], fx: [], spans: [], scr: [] };
  let visualizerFrameData = { frequency: [], waveform: [] }, visualizerDirty = false, visualizerCleared = true, visualizerLastDraw = 0, visualizerCtx = null;
  let occlusion = { cover: false, lyrics: false, visualizer: false };
  window.addEventListener('fl-visualizer-frame', e => { const d = e.detail; visualizerFrameData = Array.isArray(d) ? { frequency: d.slice(0, 48), waveform: [] } : { frequency: Array.isArray(d?.frequency) ? d.frequency.slice(0, 48) : [], waveform: Array.isArray(d?.waveform) ? d.waveform.slice(0, 512) : [] }; visualizerDirty = true; });
  window.addEventListener('fl-overlay-occlusion', e => { occlusion = { ...occlusion, ...(e.detail || {}) }; applyOcclusion(); });
  function applyOcclusion() { cover.classList.toggle('fl-occluded', !!occlusion.cover); vizCanvas.classList.toggle('fl-occluded', !!occlusion.visualizer); current?.classList.toggle('fl-occluded', !!occlusion.lyrics); }
  function syncVisualizer() {
    const enabled = !!s.visualizer; vizCanvas.style.display = enabled ? 'block' : 'none';
    if (!enabled) { visualizerFrameData = { frequency: [], waveform: [] }; visualizerDirty = true; }
  }
  function drawVisualizer(ts) {
    if (!vizCanvas.isConnected || !s.visualizer) {
      if (!visualizerCleared && vizCanvas.isConnected) { const c = vizCanvas.getContext('2d'); if (c) c.clearRect(0, 0, vizCanvas.width, vizCanvas.height); visualizerCleared = true; }
      return;
    }
    // The lyric animation can run at 40/60 fps; spectrum rendering is intentionally capped at 20 fps.
    if (!visualizerDirty || ts - visualizerLastDraw < 50) return;
    visualizerDirty = false; visualizerLastDraw = ts; visualizerCleared = false;
    const frequency = visualizerFrameData.frequency || [], waveform = visualizerFrameData.waveform || [];
    if (!frequency.length && !waveform.length) return;
    const dpr = Math.min(devicePixelRatio || 1, 1), w = Math.max(1, Math.floor(innerWidth * dpr)), h = Math.max(1, Math.floor(innerHeight * dpr));
    if (vizCanvas.width !== w || vizCanvas.height !== h) { vizCanvas.width = w; vizCanvas.height = h; }
    const ctx = visualizerCtx || (visualizerCtx = vizCanvas.getContext('2d', { alpha: true, desynchronized: true }));
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    const palette = s.track?.palette?.length ? s.track.palette : [s.track?.color || '#ffffff'];
    const colorMode = s.visualizerColorMode || 'cover';
    const color = colorMode === 'solid' ? (s.visualizerColor || '#ffffff') : palette[0];
    const color2 = colorMode === 'gradient' ? (s.visualizerGradientEnd || '#6b70ff') : (palette[1] || color);
    const gradientStart = colorMode === 'gradient' ? (s.visualizerGradientStart || '#ffffff') : color;
    const color3 = palette[2] || color2;
    const grad = ctx.createLinearGradient(0, h, w, 0);
    grad.addColorStop(0, gradientStart);
    grad.addColorStop(.5, colorMode === 'gradient' ? color2 : (colorMode === 'solid' ? color : color2));
    grad.addColorStop(1, colorMode === 'gradient' ? color2 : (colorMode === 'solid' ? color : color3));
    ctx.fillStyle = grad; ctx.strokeStyle = grad; ctx.shadowColor = color2; ctx.shadowBlur = 3;
    const mode = s.visualizerStyle || 'bars', count = Math.min(48, frequency.length);
    ctx.globalCompositeOperation = 'source-over';
    if (mode === 'waveform') {
      // True PCM waveform from AnalyserNode.getByteTimeDomainData(), not FFT magnitudes.
      const samples = waveform.length ? waveform : [128, 128];
      const scale = Math.max(0.1, Number(s.visualizerScale) || 0.45);
      const boldness = Math.max(1, Math.min(12, Number(s.visualizerBoldness) || 4));
      const waveHeight = Math.max(0.5, Math.min(4, Number(s.visualizerWaveHeight) || 1.5));
      ctx.beginPath();
      for (let i = 0; i < samples.length; i++) {
        const x = i / Math.max(1, samples.length - 1) * w;
        const centered = (samples[i] - 128) / 128;
        const y = Math.max(2, Math.min(h - 2, h * 0.5 - centered * h * 0.22 * waveHeight));
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      // Compensate for the canvas CSS scale so the user's boldness setting remains useful at small scales.
      ctx.lineWidth = Math.max(1, boldness / scale); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.shadowBlur = Math.max(2, boldness * 1.4 / scale); ctx.stroke(); return;
    }
    if (mode === 'wave') {
      // FFT spectrum contour: its own boldness control, independent of the live PCM waveform.
      const scale = Math.max(0.1, Number(s.visualizerScale) || 0.45);
      const contourBoldness = Math.max(1, Math.min(12, Number(s.visualizerContourBoldness) || 4));
      ctx.beginPath();
      for (let i = 0; i < count; i++) { const x = i / Math.max(1, count - 1) * w, v = frequency[Math.floor(i / count * frequency.length)] / 255, y = h * .72 - v * h * .58; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.lineWidth = Math.max(1, contourBoldness / scale); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.shadowBlur = Math.max(2, contourBoldness * 1.25 / scale); ctx.stroke(); return;
    }
    for (let i = 0; i < count; i++) {
      const v = frequency[Math.floor(i / count * frequency.length)] / 255;
      if (mode === 'radial') {
        const a = i / count * Math.PI * 2, r1 = Math.min(w, h) * .18, r2 = r1 + v * Math.min(w, h) * .16;
        ctx.beginPath(); ctx.moveTo(w / 2 + Math.cos(a) * r1, h / 2 + Math.sin(a) * r1); ctx.lineTo(w / 2 + Math.cos(a) * r2, h / 2 + Math.sin(a) * r2); ctx.lineWidth = Math.max(2, 3 * dpr); ctx.stroke();
      } else {
        const barW = w / count * .62, x = i * w / count, bh = Math.max(2 * dpr, v * h * .38), y = mode === 'mirror' ? h / 2 - bh : h - bh;
        ctx.fillRect(x, y, barW, mode === 'mirror' ? bh * 2 : bh);
      }
    }
  }

  // '#rrggbb' or 'rgb(r,g,b)' -> [r, g, b].
  function rgbOf(c) {
    const hex = /^#([0-9a-f]{6})$/i.exec(c || '');
    if (hex) return [0, 2, 4].map(i => parseInt(hex[1].slice(i, i + 2), 16));
    const n = (c || '').match(/\d+/g);
    return n && n.length >= 3 ? n.slice(0, 3).map(Number) : [102, 204, 255];
  }
  const lum = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

  // Deep shade of a bright colour (same hue, dark) for a tight rim around the letters; null if not bright.
  function rim(c) {
    const rgb = rgbOf(c);
    if (lum(rgb) <= 0.45) return null;
    const [r, g, b] = rgb;
    return `rgb(${Math.round(r * 0.28)} ${Math.round(g * 0.24)} ${Math.round(b * 0.2)})`;
  }

  // Automatic glow: a stack of soft shadows in the letter colour. A dark colour barely shows as a glow,
  // so it gets more layers, wider and denser, and the glow colour is lightened toward white to be seen.
  function glowFx(c, amt = 1) {
    const rgb = rgbOf(c), l = lum(rgb), dark = l < 0.35;
    const k = dark ? Math.min(0.7, (0.35 - l) * 2.2 + 0.25) : 0;      // 0..0.7 lightening
    const col = `rgb(${rgb.map(v => Math.round(v + (255 - v) * k)).join(' ')})`;
    const radii = dark ? [3, 7, 13, 22, 34, 50] : [6, 14, 26];
    return radii.map(r => `0 0 ${(r * amt).toFixed(1)}px ${col}`).join(', ');
  }

  function paint() {
    stage.className = `stage ${s.style || 'float'}`;
    stage.style.setProperty('--size', s.size || 1);
    stage.style.setProperty('--font', `"${s.font || 'Poppins'}"`);
    stage.style.setProperty('--fs', s.italic ? 'italic' : 'normal');
    if (s.customColor) stage.style.setProperty('--text', s.color || '#ffffff');
    else stage.style.removeProperty('--text');
    const palette = s.track?.palette?.length ? s.track.palette : [s.track?.color || '#ffffff'];
    // Match the browser extension: the dominant colour extracted from the current artwork
    // is the lyric colour. Companion palette colours drive gradients/glow; the separate
    // cover accent override must not silently replace the lyric colour.
    const lyricAccent = palette[0] || s.track?.color || '#66ccff';
    const coverAccent = s.customCoverColor ? (s.coverColor || '#ffffff') : lyricAccent;
    stage.style.setProperty('--c', lyricAccent);
    stage.style.setProperty('--c2', s.customCoverColor ? coverAccent : (palette[1] || lyricAccent));
    stage.style.setProperty('--c3', s.customCoverColor ? coverAccent : (palette[2] || palette[1] || lyricAccent));
    // On bright cover colours, add a tight same-hue dark rim so the lyric remains readable.
    const edge = s.customColor ? rim(s.color || '#ffffff') : rim(lyricAccent);
    edge ? stage.style.setProperty('--rim', edge) : stage.style.removeProperty('--rim');
    {
      const ko = s.styleOpts?.karaoke || {}, fill = s.customColor ? s.color || '#ffffff' : lyricAccent;
      if (ko.autoGlow === 'off') stage.style.removeProperty('--fx');
      else stage.style.setProperty('--fx', glowFx(fill, ko.glowAmount ?? 1));
    }
    const o = s.styleOpts?.[s.style || 'float'] || {};
    const vars = { '--bg': o.opacity, '--glow': o.glow, '--stroke': o.stroke && `${o.stroke}px`, '--unsung': o.unsung,
      '--ease': o.bounce === 'gentle' ? 'ease-out' : null };
    for (const [name, value] of Object.entries(vars)) value ? stage.style.setProperty(name, value) : stage.style.removeProperty(name);
    const kind = s.coverStyle || 'fade';
    const shape = s.coverShape || 'soft';
    cover.removeAttribute('style');
    cover.className = `cover ${kind} ${s.coverPos || 'br'}${kind === 'fade' && shape !== 'circle' ? ' shaped' : ''}`;
    const paths = { soft: '<rect x="10" y="10" width="80" height="80" rx="14"/>', wide: '<rect x="6" y="24" width="88" height="52" rx="8"/>',
      circle: '<circle cx="50" cy="50" r="40"/>', diamond: '<path d="M50 4L96 50L50 96L4 50z"/>',
      hexagon: '<path d="M27 8H73L96 50L73 92H27L4 50z"/>', slash: '<path d="M28 10H94L72 90H6z"/>',
      heart: '<path d="M50 90C-20 45 15-8 50 25C85-8 120 45 50 90z"/>',
      star: '<path d="M50 3L63 35L97 37L71 60L80 94L50 75L20 94L29 60L3 37L37 35z"/>' };
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><filter id="b"><feGaussianBlur stdDeviation="5"/></filter><g filter="url(#b)">${paths[shape]}</g></svg>`;
    stage.style.setProperty('--mask', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
    cover.hidden = kind === 'none' || !s.track?.image;
    cover.style.setProperty('--cover-accent', coverAccent);
    stage.style.setProperty('--cs', `${s.coverSize || 32}vmin`);
    stage.style.setProperty('--co', s.coverOpacity || 0.6);
    stage.style.setProperty('--speed', `${12 / (s.coverSpeed || 1)}s`);
    // Cover and visualizer transforms are independent. Lyrics sizing/alignment logic is untouched.
    stage.style.setProperty('--cover-scale', String(Number.isFinite(Number(s.coverScale)) ? Number(s.coverScale) : 1));
    stage.style.setProperty('--cover-x', `${Number(s.coverX) || 0}px`); stage.style.setProperty('--cover-y', `${Number(s.coverY) || 0}px`);
    stage.style.setProperty('--viz-scale', String(Number.isFinite(Number(s.visualizerScale)) ? Number(s.visualizerScale) : 0.45));
    stage.style.setProperty('--viz-x', `${Number(s.visualizerX) || 0}px`); stage.style.setProperty('--viz-y', `${Number(s.visualizerY) || 0}px`); stage.style.setProperty('--viz-rotation', `${Number(s.visualizerRotation) || 0}deg`);
    buildCover(kind, s.track?.image);
    caption.textContent = s.track?.key.split('|')[0] || '';
    if (s.track?.image && art.src !== s.track.image) {
      art.src = s.track.image;
      art.animate([{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }], 700);
    }
    // Fonts arrive as bytes, so a site's security rules can't block them.
    const f = s.fontData;
    if (f && f.family !== loadedFont) {
      const family = f.family;
      Promise.all((f.faces || []).map(async face => {
        const bytes = Uint8Array.from(atob(face.data), ch => ch.charCodeAt(0));
        const font = new FontFace(family, bytes, { weight: face.weight || '400', style: face.style || 'normal', unicodeRange: face.range || 'U+0-10FFFF' });
        const ready = await font.load(); document.fonts.add(ready); return ready;
      })).then(() => { loadedFont = family; document.fonts.load(`700 24px "${family}"`); })
        .catch(e => { console.warn(`font: ${family} failed to load`, e); loadedFont = ''; });
    }
  }

  // "Behind lyrics": centre the cover on the current line.
  function follow() {
    if (s.coverStyle !== 'behind' || !current) return;
    const h = Math.min(innerWidth, innerHeight) * (s.coverSize || 32) / 100;
    const w = Math.max(h, current.offsetWidth * 1.15);
    Object.assign(cover.style, { width: `${w}px`, height: `${h}px`,
      left: `${current.offsetLeft + current.offsetWidth / 2 - w / 2}px`,
      top: `${current.offsetTop + current.offsetHeight / 2 - h / 2}px` });
  }

  function buildCover(kind, image) {
    const make = (cls, bg, vars = {}) => {
      const el = document.createElement('div');
      el.className = cls;
      if (bg) el.style.backgroundImage = `url("${image}")`;
      for (const k in vars) el.style.setProperty(k, vars[k]);
      return el;
    };
    let parts = [];
    if (kind === 'turntable') parts = [make('arm')];
    if (kind === 'cassette') {
      const tape = make('tape');
      tape.append(make('label', true), make('reel', false, { left: '18%' }), make('reel', false, { right: '18%' }));
      parts = [tape];
    }
    if (kind === 'puzzle') parts = Array.from({ length: 16 }, (_, n) => {
      const el = make('piece', true, { left: `${(n % 4) * 25}%`, top: `${Math.floor(n / 4) * 25}%`,
        '--x': `${pick(-90, 90)}%`, '--y': `${pick(-90, 90)}%`, '--r': `${pick(-60, 60)}deg` });
      el.style.backgroundPosition = `${(n % 4) * 100 / 3}% ${Math.floor(n / 4) * 100 / 3}%`;
      el.dataset.order = (n * 7) % 16;
      return el;
    });
    if (kind === 'stack') parts = [-9, 6, -2].map((r, n) => make('stackcard', true, { '--r': `${r}deg`, '--n': n }));
    if (kind === 'kaleido') parts = [0, 1, 2, 3].map(i => make('quad', true, { left: i % 2 ? '50%' : '0', top: i > 1 ? '50%' : '0', '--sx': i % 2 ? -1 : 1, '--sy': i > 1 ? -1 : 1 }));
    if (kind === 'reveal') parts = [make('fill', true)];
    if (kind === 'cube') parts = [0, 90, 180, 270].map(a => make('face', true, { '--a': `${a}deg` }));
    extra.replaceChildren(...(image ? parts : []));
  }

  // ───────────────────────── Timing engine ─────────────────────────
  // Everything on screen is a pure function of one number: the song position `now`.
  // Nothing is started with a CSS delay from "whenever the element was created",
  // so a late frame, a seek or a skipped tick can never knock an effect out of sync.
  const LEAD = 0.04;                      // s: render/compositor latency, so pixels land with the sound
  const MIN_HOLD = 0.3;                   // s: a line is guaranteed at least this long on screen
  const MAX_LATE = 1.2;                   // s: further behind than this, skip ahead instead of replaying
  const BURST_DUR = 0.3, BURST_PRE = 0.12; // word slams in so its *impact* lands on the word start
  const GATHER_MIN = 0.3, GATHER_MAX = 0.5; // letter flight time (s) for "assemble"

  // Song-position clock: a small phase-locked estimator fed by timestamped samples from the player.
  //   position(T) = c + rate * (T - REF)
  // Each sample gives one estimate of c. A trimmed mean over the last few seconds removes the
  // jitter from currentTime's stepping; a 2-stage gate tells seeks (reset at once) from small
  // corrections (accepted only when 3 samples agree, then slewed in). Output never runs backwards.
  const clock = (() => {
    const WIN = 12, SEEK = 1.0, STEP = 0.08;
    let reseeds = 0, lastErr = 0, key = '', epoch = 0, seenEpoch = -1, samples = [], pending = [], c = 0, rate = 0, REF = 0, valid = false, lastAt = 0, out = 0, outT = 0;
    const trimmed = a => {
      const b = [...a].sort((x, y) => x - y), k = Math.floor(b.length / 4), m = b.slice(k, b.length - k);
      return m.reduce((p, q) => p + q, 0) / m.length;
    };
    function reseed(m, r) { key = m.key; REF = m.at; rate = r; c = m.pos; samples = [m.pos]; pending = []; valid = true; epoch++; reseeds++; }
    function ingest(m) {
      if (!m || m.at <= lastAt && m.key === key) return;
      lastAt = m.at;
      const r = m.playing ? (m.rate || 1) : 0;
      if (!valid || m.key !== key || r !== rate) return reseed(m, r);
      const ci = m.pos - rate * (m.at - REF) / 1000, dev = ci - c;
      if (Math.abs(dev) > SEEK) return reseed(m, r);
      if (Math.abs(dev) > STEP) {
        pending.push(ci); if (pending.length > 6) pending.shift();
        const p = pending.slice(-3);
        if (p.length === 3 && Math.max(...p) - Math.min(...p) < 0.04) { samples = p; pending = []; c = trimmed(samples); }
        return;
      }
      pending = []; samples.push(ci); if (samples.length > WIN) samples.shift();
      c = trimmed(samples);
    }
    function read(T) {
      if (!valid) return { pos: 0, jumped: false };
      const target = c + rate * (T - REF) / 1000;
      let jumped = false;
      if (seenEpoch !== epoch) { seenEpoch = epoch; out = target; jumped = true; }
      else {
        const dt = Math.max(0, (T - outT) / 1000), base = out + rate * dt, lim = 0.4 * dt; // slew: at most 40% speed change
        lastErr = target - base;
        out = base + Math.max(-lim, Math.min(lim, lastErr));
      }
      outT = T;
      return { pos: out, jumped };
    }
    return { ingest, read, stats: () => ({ reseeds, err: lastErr, pending: pending.length }) };
  })();

  // Index of the last line that has started (binary search), -1 before the first line.
  function cursor(lines, now) {
    let lo = 0, hi = lines.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (lines[mid].t <= now) lo = mid + 1; else hi = mid; }
    return lo - 1;
  }

  // Which line is on screen. Never skips: if several lines became due at once (fast song, a stalled
  // frame) they are shown one after another, each held briefly, and the backlog is paid off as soon
  // as a longer line gives room. Seeks and very late backlogs jump straight to the right line.
  function gate(lines, target, now, T, jumped) {
    if (jumped || shownIdx === -2 || shownIdx >= lines.length) { shownAt = T; return shownIdx = target; }
    if (target === shownIdx) return shownIdx;
    if (target < shownIdx) { // only rewind when clearly before the shown line (no flicker from tiny corrections)
      if (now < (lines[shownIdx]?.t ?? 0) - 0.6) { shownAt = T; shownIdx = target; }
      return shownIdx;
    }
    const next = shownIdx + 1, backlog = target - shownIdx;
    if (now - lines[next].t > MAX_LATE) { shownAt = T; return shownIdx = target; }
    const lit = shownIdx >= 0 && /[\p{L}\p{N}]/u.test(lines[shownIdx].text || '');
    const need = !lit ? 0 : backlog > 1 ? Math.max(0.1, MIN_HOLD / backlog) : MIN_HOLD;
    if ((T - shownAt) / 1000 >= need) { shownAt = T; shownIdx = next; }
    return shownIdx;
  }

  const CJK = '\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af';
  const TOKEN = new RegExp(`([${CJK}]|[^\\s${CJK}]+)(\\s*)`, 'g');
  const SYLLABLE = new RegExp(`[${CJK}]|[aeiouy]+`, 'gi');

  const syl = text => [...text.matchAll(TOKEN)].reduce((n, m) => n + Math.max(1, (m[1].match(SYLLABLE) || [1]).length), 0);

  // Learns how fast THIS song is sung (syllables per second) from the lyrics themselves: lines that
  // are followed straight away by the next one are sung nearly start-to-finish, so the dense end of
  // syllables/gap is the vocal speed. A rap and a ballad end up with very different rates.
  function buildModel(lines) {
    const dens = [];
    for (let i = 0; i < lines.length - 1; i++) {
      const gap = lines[i + 1].t - lines[i].t, n = syl(lines[i].text || '');
      if (n >= 3 && gap > 0.3 && gap < 8) dens.push(n / gap);
    }
    dens.sort((a, b) => a - b);
    const rate = dens.length >= 4 ? dens[Math.floor(dens.length * 0.5)] : 3; // median: the 75th percentile made sweeps finish too early
    return { for: lines, rate: clamp(rate, 1.5, 12) };
  }

  // Word timing for lines that only have a line timestamp: syllable-weighted, at this song's vocal
  // speed (not a fixed one), with short silences after commas and longer ones after sentence ends.
  function estimate(text, start, end, rate = 3) {
    const parts = [...text.matchAll(TOKEN)].map(m => ({ text: m[1], sp: !!m[2] }));
    if (!parts.length) return [];
    // Weight = syllables, with a letter-count tie-break so long words take longer than short ones,
    // and the last word of a line is held (singers stretch the final note).
    const weight = parts.map((p, n) => {
      const sy = Math.max(1, (p.text.match(SYLLABLE) || [1]).length);
      return sy + Math.min(p.text.length, 10) * 0.08 + (n === parts.length - 1 ? 0.6 : 0);
    });
    const pause = parts.map((p, n) => n === parts.length - 1 ? 0 : /[.!?…。！？]$/.test(p.text) ? 0.5 : /[,;:，；：、–—]$/.test(p.text) ? 0.25 : 0);
    const sum = weight.reduce((a, b) => a + b, 0), total = sum + pause.reduce((a, b) => a + b, 0);
    // Lines are normally sung until close to the next one, so fill the line's own window instead
    // of finishing early at an average speed. Only a long gap (instrumental break) is capped.
    const gap = Math.max(0.3, end - start), natural = sum / rate;
    const stretch = clamp(s.wordStretch ?? 1, 0.5, 1.5);
    const sung = clamp(Math.min(gap * 0.94, natural * 1.5) * stretch, 0.3, gap * 0.98);
    const unit = sung / total;
    let t = start;
    return parts.map((p, n) => { const d = unit * weight[n], w = { ...p, t, d }; t += d + unit * pause[n]; return w; });
  }

  // Real word timing → clean words: trimmed text, "followed by a space" flag, never zero length.
  function normWords(words, lineStart = -Infinity, nextLineStart = Infinity) {
    const out = [];
    const safeEnd = Number.isFinite(nextLineStart) ? Math.max(lineStart, nextLineStart - 0.025) : nextLineStart;
    for (const w of words) {
      const raw = w.text || '', body = raw.trim();
      if (!body) { if (out.length) out.at(-1).sp = true; continue; }
      if (/^\s/.test(raw) && out.length) out.at(-1).sp = true;
      const rawStart = Number.isFinite(Number(w.t)) ? Number(w.t) : lineStart;
      const t = Number.isFinite(safeEnd) ? Math.min(safeEnd, Math.max(lineStart, rawStart)) : Math.max(lineStart, rawStart);
      const rawDuration = Number(w.d) > 0 ? Number(w.d) : 0.12;
      const d = Number.isFinite(safeEnd) ? Math.max(0.035, Math.min(rawDuration, safeEnd - t)) : rawDuration;
      out.push({ text: body, sp: /\s$/.test(raw), t, d });
    }
    return out;
  }

  // Time at which each (non-space) letter is sung: spread evenly over its word.
  function letterTimes(words) {
    const out = [];
    for (const w of words) {
      const chars = [...w.text.replace(/\s/g, '')];
      chars.forEach((_, k) => out.push(w.t + k / chars.length * w.d));
    }
    return out;
  }

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // Per-frame: put every timed thing on the line into the state `now` calls for.
  function drive(now) {
    for (const w of plan.words) {
      const pct = Math.round(clamp((now - w.t) / w.d, 0, 1) * 1000) / 10;
      if (pct !== w.p) { w.p = pct; w.el.style.setProperty('--p', `${pct}%`); }
    }
    for (const l of plan.letters) {
      const on = now >= l.t;
      if (on !== l.on) { l.on = on; l.el.classList.toggle('sung', on); }
    }
    for (const c of plan.scr) {
      const phase = now >= c.t ? 2 : now >= c.t - c.lead ? 1 : 0;
      const q = phase === 1 ? Math.floor(now * 16) : -1;
      if (phase === c.phase && q === c.q) continue;
      c.phase = phase; c.q = q;
      c.el.textContent = phase === 1 ? c.chars[Math.floor(((Math.sin(q * 12.9898 + c.i * 78.233) * 43758.5453) % 1 + 1) % 1 * c.chars.length)] : c.ch;
      c.el.classList.toggle('scr', phase === 1);
      c.el.classList.toggle('lock', phase === 2);
    }
    for (const g of plan.spans) {
      const on = now >= g.t0 && now < g.t1;
      if (on !== g.on) { g.on = on; g.el.classList.toggle('live', on); }
    }
    for (const f of plan.fx) {
      const ms = clamp((now - f.t0) * 1000, 0, f.dur);
      if (ms !== f.ms) { f.ms = ms; f.anim.currentTime = ms; }
    }
  }

  function frame(ts) {
    if (!chrome.runtime?.id) return host.remove();
    if (ts - last >= (s.fps60 ? 0 : 25)) { last = ts; tick(); }
    drawVisualizer(ts);
    requestAnimationFrame(frame);
  }

  const pick = (a, b) => a + Math.random() * (b - a);
  let mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  addEventListener('mousemove', e => { mouse = { x: e.clientX, y: e.clientY }; }, { passive: true });

  function decorate(style, start, end) {
    current.style.setProperty('--len', `${Math.max(2, Math.min(end - start, 9))}s`);
    const letters = current.querySelectorAll('.ch');
    letters.forEach((el, n) => {
      el.style.setProperty('--r', `${pick(-9, 9)}deg`);
      el.style.setProperty('--paper', ['#fff', '#ffe45c', '#ff9db0', '#a8e6ff'][n % 4]);
      el.style.setProperty('--a', `${n * 360 / (letters.length + 3)}deg`);
    });
    current.style.setProperty('--rad', `${Math.min(innerWidth, innerHeight) * 0.34}px`);
    if (style === 'ring') Object.assign(current.style, { left: '50%', top: '50%', right: 'auto', bottom: 'auto', margin: '0' });
    if (style === 'ticker') Object.assign(current.style, { left: '100%', right: 'auto', margin: '0' });
  }

  function companions() {
    const x = Math.min(mouse.x + 24, innerWidth - 340), y = Math.min(mouse.y + 24, innerHeight - 120);
    if (s.style === 'cursor' && current) Object.assign(current.style, { left: `${x}px`, top: `${y}px`, right: 'auto', bottom: 'auto', margin: '0' });
    const spinEl = cover.firstElementChild;
    if (s.coverStyle === 'tilt') {
      const r = cover.getBoundingClientRect();
      const dx = clamp((mouse.x - r.left - r.width / 2) / (innerWidth / 2), -1, 1), dy = clamp((mouse.y - r.top - r.height / 2) / (innerHeight / 2), -1, 1);
      spinEl.style.transform = `perspective(700px) rotateY(${(dx * 28).toFixed(1)}deg) rotateX(${(-dy * 28).toFixed(1)}deg)`;
    } else if (spinEl.style.transform) spinEl.style.transform = '';
    if (s.coverStyle === 'pet') Object.assign(cover.style, { left: `${Math.max(0, mouse.x - 90)}px`, top: `${Math.max(0, mouse.y - 90)}px` });
  }

  // Entrance for each word of "Word burst". f: keyframes, e: easing, d: seconds, pre: how long before the
  // word is sung the motion starts, so the moment of impact (not the start) lands on the word.
  const ENTER = {
    slam:  () => ({ f: [{ opacity: 0, scale: 3 }, { opacity: 1, scale: 1 }], e: 'cubic-bezier(.2, 2, .4, 1)', d: BURST_DUR, pre: BURST_PRE }),
    drop:  () => ({ f: [{ opacity: 0, translate: '0 -45vh' }, { opacity: 1, translate: '0 0' }], e: 'cubic-bezier(.3, 1.7, .5, 1)', d: .45, pre: .28 }),
    spin:  r => ({ f: [{ opacity: 0, rotate: `${r - 360}deg`, scale: .2 }, { opacity: 1, rotate: `${r}deg`, scale: 1 }], e: 'cubic-bezier(.2, 1.4, .4, 1)', d: .5, pre: .35 }),
    rise:  () => ({ f: [{ opacity: 0, translate: '0 1.1em', filter: 'blur(8px)' }, { opacity: 1, translate: '0 0', filter: 'blur(0px)' }], e: 'cubic-bezier(.2, .9, .3, 1)', d: .4, pre: .15 }),
    pop:   () => ({ f: [{ opacity: 0, scale: 0 }, { opacity: 1, scale: 1 }], e: 'cubic-bezier(.3, 2.2, .5, 1)', d: .4, pre: .15 }),
    slide: (r, n) => ({ f: [{ opacity: 0, translate: `${n % 2 ? 70 : -70}vw 0` }, { opacity: 1, translate: '0 0' }], e: 'cubic-bezier(.1, .9, .2, 1)', d: .45, pre: .2 })
  };

  // Typographic styles that animate one word at a time (wrap: the word rises out of a clipping mask).
  const SLIDE_UP = () => [{ translate: '0 115%' }, { translate: '0 0' }];
  const WORDFX = {
    mask:    { wrap: 1, d: .45, pre: .12, e: 'cubic-bezier(.2, .9, .2, 1)', f: SLIDE_UP },
    kinetic: { wrap: 1, d: .45, pre: .12, e: 'cubic-bezier(.2, .9, .2, 1)', f: SLIDE_UP },
    drop:    { d: .75, pre: .38, e: 'linear', f: () => [
      { translate: '0 -60vh', opacity: 0, easing: 'cubic-bezier(.55, 0, .9, .55)' },
      { translate: '0 0', opacity: 1, offset: .5, easing: 'cubic-bezier(.1, .5, .4, 1)' },
      { translate: '0 -.35em', offset: .75, easing: 'cubic-bezier(.55, 0, .9, .55)' },
      { translate: '0 0' }] },
    blurin:  { d: .55, pre: .2, e: 'ease-out', f: () => [{ opacity: 0, filter: 'blur(16px)', scale: 1.4 }, { opacity: 1, filter: 'blur(0px)', scale: 1 }] },
    flip:    { d: .5, pre: .15, e: 'cubic-bezier(.2, 1.2, .4, 1)', f: () => [{ opacity: 0, transform: 'perspective(500px) rotateX(-100deg)' }, { opacity: 1, transform: 'perspective(500px) rotateX(0deg)' }] },
    split:   { d: .5, pre: .25, e: 'cubic-bezier(.1, .9, .2, 1)', f: n => [{ opacity: 0, translate: `${n % 2 ? 60 : -60}vw 0`, filter: 'blur(10px)' }, { opacity: 1, translate: '0 0', filter: 'blur(0px)' }] },
    shout:   { d: .45, pre: .1, e: 'ease-out', f: () => [{ opacity: 0, scale: .2 }, { opacity: 1, scale: 1.55, offset: .55 }, { scale: 1 }] }
  };
  const stageAccent = () => getComputedStyle(stage).getPropertyValue('--c').trim() || '#888888';
  Object.assign(WORDFX, {
    stamp:   { d: .35, pre: .15, e: 'cubic-bezier(.2, 1.4, .4, 1)', f: () => [{ opacity: 0, scale: 2.6 }, { opacity: 1, scale: .94, offset: .55 }, { opacity: 1, scale: 1 }] },
    rubber:  { d: .7, pre: .18, e: 'ease-out', f: () => [{ opacity: 0, scale: '.5 .1' }, { opacity: 1, scale: '.85 1.35', offset: .35 }, { scale: '1.1 .85', offset: .6 }, { scale: '.97 1.05', offset: .8 }, { scale: '1 1' }] },
    flicker: { d: .6, pre: .15, e: 'linear', f: () => [{ opacity: 0, filter: 'brightness(1)', offset: 0 }, { opacity: 1, filter: 'brightness(2.2)', offset: .1 }, { opacity: 0, filter: 'brightness(1)', offset: .2 },
      { opacity: 1, filter: 'brightness(2)', offset: .32 }, { opacity: .15, offset: .45 }, { opacity: 1, filter: 'brightness(1.6)', offset: .58 }, { opacity: .5, offset: .7 }, { opacity: 1, filter: 'brightness(1)', offset: 1 }] },
    tracking: { d: .7, pre: .3, e: 'cubic-bezier(.2, .8, .2, 1)', f: (n, o) => [{ opacity: 0, letterSpacing: `${clamp(Number(o.spread ?? 0.5), 0.1, 1) * 1.2}em`, filter: 'blur(6px)' }, { opacity: 1, letterSpacing: '0em', filter: 'blur(0px)' }] },
    longshadow: { d: .5, pre: .2, e: 'cubic-bezier(.2, .9, .3, 1)', f: (n, o) => {
      const len = clamp(Math.round(Number(o.shadowLen ?? 30)), 10, 60), [dx, dy] = { 'down-right': [1, 1], 'down-left': [-1, 1], 'up-right': [1, -1], 'up-left': [-1, -1] }[o.dir || 'down-right'];
      const col = `color-mix(in srgb, ${stageAccent()} 60%, #000)`;
      const flat = Array.from({ length: len }, () => `0px 0px 0 ${col}`).join(', ');
      const full = Array.from({ length: len }, (_, i) => `${dx * (i + 1)}px ${dy * (i + 1)}px 0 ${col}`).join(', ');
      return [{ opacity: 0, translate: '0 .3em', textShadow: flat }, { opacity: 1, translate: '0 0', textShadow: full }];
    } }
  });
  Object.assign(WORDFX, {
    swing: { d: .85, pre: .25, e: 'ease-in-out', f: () => [{ opacity: 0, transform: 'rotate(-85deg)' }, { opacity: 1, transform: 'rotate(14deg)', offset: .35 }, { transform: 'rotate(-7deg)', offset: .6 }, { transform: 'rotate(3deg)', offset: .8 }, { transform: 'rotate(0deg)' }] },
    echo: { d: .55, pre: .18, e: 'cubic-bezier(.2, .9, .3, 1)', f: () => {
      const c = stageAccent(), mix = p => `color-mix(in srgb, ${c} ${p}%, transparent)`;
      return [{ opacity: 0, textShadow: `-1.1em 0 0 ${mix(30)}, -.75em 0 0 ${mix(50)}, -.4em 0 0 ${mix(70)}` }, { opacity: 1, textShadow: `0em 0 0 ${mix(30)}, 0em 0 0 ${mix(50)}, 0em 0 0 ${mix(70)}` }];
    } }
  });
  const CASE_DEFAULT = { kinetic: 'UPPER', solo: 'UPPER', stamp: 'UPPER', slot: 'UPPER', decode: 'UPPER' };
  const SCRAMBLE = { letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', binary: '01', symbols: '#$%&*+=?@<>/|~^', katakana: 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン' };

  // Ransom note: palette, fonts, cut shape, shadow and motion are all per-letter and per-line settings.
  const RANSOM_PAPER = {
    classic:   { p: ['#ffffff', '#ffe45c', '#ff9db0', '#a8e6ff'], ink: '#111' },
    pastel:    { p: ['#ffd6e0', '#d6f5e3', '#d6e4ff', '#fff3c4', '#e8d6ff'], ink: '#2b2b3a' },
    newsprint: { p: ['#f1ead8', '#e4dcc6', '#d8d0b8', '#f7f3e8'], ink: '#222' },
    neon:      { p: ['#ff2bd6', '#2bf0ff', '#c6ff2b', '#ffb62b'], ink: '#111' },
    cover:     { p: ['color-mix(in srgb, var(--c) 55%, #fff)', 'color-mix(in srgb, var(--c2, var(--c)) 55%, #fff)', 'color-mix(in srgb, var(--c3, var(--c)) 55%, #fff)', '#ffffff'], ink: '#111' },
    mono:      { p: ['#ffffff'], ink: '#111' },
    noir:      { p: ['#101010', '#1c1c1c', '#2a2a2a'], ink: '#f4f4f4' }
  };
  const RANSOM_FONTS = {
    'mixed serif': [['Georgia', 700], ['Times New Roman', 700], ['Palatino Linotype', 700], ['Garamond', 700], ['Book Antiqua', 700]],
    'mixed wild': [['Impact', 400], ['Georgia', 700], ['Courier New', 700], ['Arial Black', 400], ['Comic Sans MS', 700], ['Trebuchet MS', 700], ['Times New Roman', 700], ['Consolas', 700], ['Brush Script MT', 400], ['Verdana', 700]]
  };
  const RANSOM_SHADOW = { soft: 'drop-shadow(2px 3px 3px #0009)', hard: 'drop-shadow(3px 3px 0 #000)', none: 'none' };
  // Enter animations avoid the `rotate`, `top` and `left` properties: the idle motion owns those.
  const RANSOM_ENTER = {
    stamp: () => ({ f: [{ opacity: 0, scale: 2.6, transform: 'rotate(25deg)' }, { opacity: 1, scale: 1, transform: 'rotate(0deg)' }], e: 'cubic-bezier(.2, 1.9, .4, 1)', d: .24, pre: .12 }),
    pop:   () => ({ f: [{ opacity: 0, scale: 0 }, { opacity: 1, scale: 1 }], e: 'cubic-bezier(.3, 2.2, .5, 1)', d: .35, pre: .1 }),
    drop:  () => ({ f: [{ opacity: 0, translate: '0 -3.5em', transform: 'rotate(-40deg)' }, { opacity: 1, translate: '0 0', transform: 'rotate(0deg)' }], e: 'cubic-bezier(.3, 1.6, .5, 1)', d: .45, pre: .3 }),
    spin:  () => ({ f: [{ opacity: 0, scale: .1, transform: 'rotate(-360deg)' }, { opacity: 1, scale: 1, transform: 'rotate(0deg)' }], e: 'cubic-bezier(.2, 1.3, .4, 1)', d: .5, pre: .3 }),
    slide: n => ({ f: [{ opacity: 0, translate: `${n % 2 ? 3 : -3}em 0`, filter: 'blur(4px)' }, { opacity: 1, translate: '0 0', filter: 'blur(0px)' }], e: 'cubic-bezier(.1, .9, .2, 1)', d: .35, pre: .2 }),
    snap:  () => ({ f: [{ opacity: 0, transform: 'rotate(22deg)' }, { opacity: 1, transform: 'rotate(0deg)' }], e: 'steps(2, end)', d: .18, pre: .06 })
  };
  const tornClip = () => {
    const a = () => pick(0, 9), p = v => `${v.toFixed(1)}%`;
    return `polygon(${p(a())} ${p(a())}, ${p(pick(30, 48))} ${p(a() / 2)}, ${p(pick(55, 75))} ${p(a())}, ${p(100 - a())} ${p(a())}, ${p(100 - a() / 2)} ${p(pick(40, 60))}, ${p(100 - a())} ${p(100 - a())}, ${p(pick(52, 70))} ${p(100 - a() / 2)}, ${p(pick(25, 45))} ${p(100 - a())}, ${p(a())} ${p(100 - a())}, ${p(a() / 2)} ${p(pick(40, 60))})`;
  };
  function dressRansom(o, times, anchor) {
    const palette = RANSOM_PAPER[o.paper] || RANSOM_PAPER.classic, fonts = RANSOM_FONTS[o.fonts];
    const tilt = clamp(Number(o.tilt ?? 9), 0, 25), variety = clamp(Number(o.variety ?? 0.25), 0, 1), speed = clamp(Number(o.speed) || 1, 0.3, 2);
    const cut = o.cut || 'square', enterFx = RANSOM_ENTER[o.enter], timing = o.timing || 'with singing';
    const alive = ['shuffle', 'wobble', 'flutter'].includes(o.alive) ? o.alive : '';
    current.style.setProperty('--ink', palette.ink);
    current.style.setProperty('--rsf', RANSOM_SHADOW[o.shadow] || RANSOM_SHADOW.soft);
    let last = -1;
    current.querySelectorAll('.ch').forEach((el, n) => {
      let k = Math.floor(Math.random() * palette.p.length);
      if (palette.p.length > 1 && k === last) k = (k + 1) % palette.p.length;   // never two identical neighbours
      last = k;
      const e = el.style, r = pick(-tilt, tilt);
      e.setProperty('--paper', palette.p[k]);
      e.setProperty('--r', `${r.toFixed(1)}deg`);
      e.setProperty('--rz', `${pick(1 - variety * 0.3, 1 + variety * 0.35).toFixed(2)}em`);
      if (fonts) { const [fam, wt] = fonts[Math.floor(Math.random() * fonts.length)]; e.setProperty('--rf', `"${fam}", serif`); e.setProperty('--rw', wt); }
      const shape = cut === 'mixed' ? ['square', 'torn', 'rounded'][Math.floor(Math.random() * 3)] : cut;
      if (shape === 'torn') e.setProperty('--clip', tornClip());
      if (shape === 'rounded') e.setProperty('--rr', `${pick(0.12, 0.4).toFixed(2)}em`);
      if (alive) {
        const base = { shuffle: 0.55, wobble: 1.7, flutter: 1.25 }[alive] / speed;
        el.classList.add(alive);
        e.setProperty('--jt', `${base.toFixed(2)}s`); e.setProperty('--jd', `${(-Math.random() * base).toFixed(2)}s`);
        if (alive === 'shuffle') {
          const jr = () => `${(r + pick(-5, 5)).toFixed(1)}deg`, jx = () => `${pick(-0.05, 0.05).toFixed(3)}em`;
          e.setProperty('--r2', jr()); e.setProperty('--r3', jr());
          e.setProperty('--x2', jx()); e.setProperty('--y2', jx()); e.setProperty('--x3', jx()); e.setProperty('--y3', jx());
        }
      }
      if (enterFx) {
        const x = enterFx(n), d = x.d / speed, pre = x.pre / speed;
        const anim = el.animate(x.f, { duration: d * 1000, easing: x.e, fill: 'both' });
        anim.pause();
        const when = timing === 'cascade' ? anchor + 0.04 + n * 0.035 : timing === 'at once' ? anchor : (times[Math.min(n, times.length - 1)] ?? anchor);
        plan.fx.push({ anim, t0: timing === 'with singing' ? when - pre : when, dur: d * 1000, ms: -1 });
      }
    });
  }

  // Scatter words over the whole screen without overlapping (best of 60 random spots per word).
  function scatterWords(box) {
    const W = box.clientWidth, H = box.clientHeight, pad = Math.max(16, W * 0.03), placed = [];
    const hit = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    for (const el of box.querySelectorAll('.w')) {
      const w = el.offsetWidth, h = el.offsetHeight * 0.85;
      let best = null, bestHit = Infinity;
      for (let k = 0; k < 60 && bestHit > 0; k++) {
        const r = { x: pad + Math.random() * Math.max(0, W - w - pad * 2), y: pad + Math.random() * Math.max(0, H - h - pad * 2), w, h };
        const o = placed.reduce((a, p) => a + hit(r, p), 0);
        if (o < bestHit) { bestHit = o; best = r; }
      }
      el.style.left = `${best.x}px`; el.style.top = `${best.y}px`;
      placed.push(best);
    }
  }

  // Height limit: a long lyric must never run past the bottom (or top) of the screen. Instead of cutting text, this
  // line's text size is reduced just enough to fit. Every style's font-size multiplies var(--size), so overriding it on
  // this one element shrinks only this line; timing, animations and the global Size setting are untouched.
  // `edges`: also require the block to sit fully on screen at its current position (otherwise the caller places it).
  function fitLyricHeight(el, edges, pad = 18) {
    const F = window.FLLyricFit;
    if (!F || !el || !el.isConnected) return 1;
    const H = innerHeight, base = Number(s.size) || 1;
    const maxH = F.heightBudget({ viewportHeight: H, percent: s.lyricMaxHeight, padding: pad });
    el.style.maxHeight = ''; el.style.overflow = '';
    const apply = k => el.style.setProperty('--size', String(base * k));
    // offset* is layout geometry, so running animation transforms (float/crawl) cannot fool the measurement.
    const fits = k => { apply(k); return F.fitsOnScreen({ top: el.offsetTop, height: el.offsetHeight, viewportHeight: H, maxHeight: maxH, padding: pad, checkEdges: edges }); };
    const r = F.findFitScale(fits);
    apply(r.scale);
    if (!r.fitted) { el.style.maxHeight = `${maxH}px`; el.style.overflow = 'hidden'; }   // last resort at minimum size: clip, never overflow
    return r.scale;
  }

  // Layout-only pass: lyric timing, word animation and font-size calculations remain untouched.
  // Protected zones are normalized to the overlay viewport so they survive monitor resolution changes.
  function applySmartLyricLayout() {
    if (!current || !current.isConnected) return;
    if (current.classList.contains('scatter')) return;
    if (!s.lyricSmartLayout) { fitLyricHeight(current, true); return; }   // no repositioning, but still keep it on screen
    const maxPct = clamp(Number(s.lyricMaxWidth) || 65, 25, 100);
    const W = innerWidth, H = innerHeight;
    const obstacles = (Array.isArray(s.protectedAreas) ? s.protectedAreas : []).map(a => ({ x: a.x * W, y: a.y * H, width: a.width * W, height: a.height * H }));
    if (!cover.hidden && getComputedStyle(cover).display !== 'none') {
      const cr = cover.getBoundingClientRect();
      if (cr.width > 2 && cr.height > 2) obstacles.push({ x: cr.x, y: cr.y, width: cr.width, height: cr.height });
    }

    // First preserve the style's natural dimensions and preferred position. Only
    // constrain width when a long line cannot fit around protected regions.
    const original = {
      width: current.style.width, maxWidth: current.style.maxWidth,
      left: current.style.left, right: current.style.right,
      top: current.style.top, bottom: current.style.bottom,
      margin: current.style.margin
    };
    current.style.maxWidth = `min(${maxPct}vw, calc(100vw - 32px))`;
    current.style.whiteSpace = s.lyricWrap === false ? 'nowrap' : 'normal';

    // Preserve the selected Position + Align anchor while measuring. Forcing
    // left:0/right:auto/margin:0 here made centered lyrics behave as left-aligned.
    const preferredRect = current.getBoundingClientRect();
    const preferred = { x: preferredRect.left, y: preferredRect.top };
    const widths = [preferredRect.width];
    if (s.lyricWrap !== false) {
      // Long lines get progressively narrower, reflowing and remeasuring each
      // time. This prevents a wide lyric from being marked blocked merely
      // because its first-line width cannot fit beside a protected region.
      for (const pct of [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.32, 0.25]) {
        const candidate = Math.max(180, Math.min(preferredRect.width * pct, W * maxPct / 100));
        if (candidate < widths[widths.length - 1] - 8) widths.push(candidate);
      }
    }

    let chosen = null, chosenWidth = null;
    for (const width of widths) {
      if (width < preferredRect.width - 1) {
        current.style.width = `${width}px`;
        current.style.maxWidth = `${width}px`;
        // Keep the user's original anchor/margins while testing narrower wraps.
      }
      fitLyricHeight(current, false);                // narrower means taller: keep every candidate within the height budget
      const measured = current.getBoundingClientRect();
      const result = window.FLLyricLayout?.chooseLyricsRect({
        viewport: { width: W, height: H },
        size: { width: measured.width, height: measured.height },
        preferred, obstacles, padding: 18, gap: 16
      });
      if (result && !result.blocked) { chosen = result; chosenWidth = width; break; }
    }

    if (chosen) {
      current.classList.remove('fl-layout-hidden');
      if (chosenWidth !== null && chosenWidth < preferredRect.width - 1) {
        current.style.width = `${chosenWidth}px`;
        current.style.maxWidth = `${chosenWidth}px`;
      } else {
        current.style.width = original.width;
        current.style.maxWidth = `min(${maxPct}vw, calc(100vw - 32px))`;
      }
      current.style.left = `${chosen.rect.x}px`; current.style.top = `${chosen.rect.y}px`;
      current.style.right = 'auto'; current.style.bottom = 'auto'; current.style.margin = '0';
    } else {
      // Keep the least-overlapping placement visible as a last resort rather
      // than silently dropping long lyrics. Protected regions remain avoided
      // whenever any fully clear placement exists.
      const measured = current.getBoundingClientRect();
      const fallback = window.FLLyricLayout?.chooseLyricsRect({ viewport: { width: W, height: H }, size: { width: measured.width, height: measured.height }, preferred, obstacles, padding: 18, gap: 16 });
      if (fallback?.rect) {
        current.classList.remove('fl-layout-hidden');
        current.style.left = `${fallback.rect.x}px`; current.style.top = `${fallback.rect.y}px`;
        current.style.right = 'auto'; current.style.bottom = 'auto'; current.style.margin = '0';
      } else {
        current.classList.remove('fl-layout-hidden');
        current.style.width = original.width; current.style.maxWidth = original.maxWidth;
        current.style.left = original.left; current.style.right = original.right;
        current.style.top = original.top; current.style.bottom = original.bottom; current.style.margin = original.margin;
      }
    }
  }

  // Builds the DOM for one line and the plan of what to drive on it each frame.
  function build(style, text, start, end, now, real, line) {
    const o = s.styleOpts?.[style] || {};
    const scattered = ['float', 'neon', 'outline', 'gradient', 'wave', 'glitch', 'retro', 'ransom'].includes(style);
    root.querySelectorAll('.line').forEach(el => {
      if (!scattered || el.classList.contains('out')) return el.remove();
      el.style.setProperty('--from', getComputedStyle(el).transform);
      el.classList.add('out'); setTimeout(() => el.remove(), 500);
    });
    stats.builds++;
    plan.fx.forEach(f => f.anim.cancel());
    plan = { words: [], letters: [], fx: [], spans: [], scr: [] };
    current = document.createElement('div');
    current.className = 'line';
    const look = style === 'karaoke' ? o.look || 'classic' : 'classic';
    if (look !== 'classic') {
      current.className = `line letters ${look} ${(o.effect || 'pop').split('+').map(x => 'fx-' + x).join(' ')}`;
      current.style.setProperty('--tracking', `${clamp(Number(o.tracking ?? 0.06), 0, 0.18)}em`);
    }

    // Word timing: real if we have it, else estimated. Status text and ♪ just run from "now".
    let timed = [];
    if (real) {
      if (line.words) {
        const cacheKey = `${start}:${end}`;
        if (line._wk !== cacheKey) { line._wk = cacheKey; line._w = normWords(line.words, start, end); }
        timed = line._w || [];
      }
      if (!timed.length) { const k = `${s.wordStretch ?? 1}`; if (line._ek !== k) { line._ek = k; line._e = estimate(text, start, end, model.rate); } timed = line._e; }
    } else timed = estimate(text, now, now + 1.2, model.rate);
    const anchor = real ? start : now;

    if (['wave', 'typewriter', 'ransom', 'assemble', 'ring', 'hollow', 'slot', 'decode', 'hop'].includes(style) || look !== 'classic') {
      // One span per letter, grouped by word so lines still wrap cleanly.
      const times = letterTimes(timed);
      let n = 0;
      const step = style === 'wave' ? 0.05 : 0;
      for (const part of text.split(/(\s+)/)) {
        const word = document.createElement('span');
        word.style.whiteSpace = 'nowrap'; word.className = 'wd';
        if (!part.trim()) { current.append(part); continue; }
        for (const letter of part) {
          const el = document.createElement('span');
          el.className = 'ch'; el.textContent = letter; el.style.setProperty('--h', n * 14);
          el.style.setProperty('--d', `${n * step}s`);
          const when = times[Math.min(n, times.length - 1)] ?? anchor;
          if (style === 'hop') {
            const h = clamp(Number(o.height ?? 0.5), 0.2, 1);
            const anim = el.animate([{ translate: '0 0', scale: '1 1', opacity: 0.4 }, { translate: `0 ${-h}em`, scale: '.92 1.15', opacity: 1, offset: 0.4 }, { translate: '0 0', scale: '1.15 .85', opacity: 1, offset: 0.75 }, { translate: '0 0', scale: '1 1', opacity: 1 }], { duration: 450, easing: 'ease-out', fill: 'both' });
            anim.pause(); plan.fx.push({ anim, t0: when - 0.15, dur: 450, ms: -1 });
          }
          if (style === 'decode') plan.scr.push({ el, ch: letter, t: when, lead: 0.55, phase: -1, q: -2, i: n, chars: [...(SCRAMBLE[o.charset] || SCRAMBLE.letters)] });
          if (style === 'slot') {
            // Odometer: the letter rolls through random characters and stops on the real one when it is sung.
            const rows = clamp(Math.round(Number(o.rolls ?? 6)), 3, 14);
            const pool = /[a-z]/.test(letter) ? 'abcdefghijklmnopqrstuvwxyz' : /[0-9]/.test(letter) ? '0123456789' : /[A-Z]/.test(letter) ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : '#$%&*+=?@';
            const sizer = document.createElement('span'); sizer.className = 'sz'; sizer.textContent = letter;
            const reel = document.createElement('span'); reel.className = 'reel2';
            for (let k = 0; k <= rows; k++) { const cell = document.createElement('span'); cell.textContent = k === rows ? letter : pool[Math.floor(Math.random() * pool.length)]; reel.append(cell); }
            el.textContent = ''; el.append(sizer, reel);
            const d = Math.min(0.7, 0.25 + rows * 0.04), land = Math.max(when, anchor + 0.25);
            const anim = reel.animate([{ translate: '0 0', opacity: 0 }, { translate: '0 0', opacity: 1, offset: 0.08 }, { translate: `0 ${-(rows / (rows + 1)) * 100}%`, opacity: 1 }], { duration: d * 1000, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'both' });
            anim.pause();
            plan.fx.push({ anim, t0: land - d, dur: d * 1000, ms: -1 });
          }
          if (look !== 'classic' || style === 'typewriter' || style === 'hollow') plan.letters.push({ el, t: when, on: null });
          if (style === 'assemble') {
            // Each letter flies in and lands when it is sung (never sooner than GATHER_MIN into the line).
            const land = Math.max(when, anchor + GATHER_MIN + n * 0.015);
            const dur = clamp(land - anchor, 0.22, GATHER_MAX);
            const anim = el.animate([
              { opacity: 0, translate: `${pick(-40, 40)}vw ${pick(-40, 40)}vh`, rotate: '1turn' },
              { opacity: 1, translate: '0px 0px', rotate: '0turn' }
            ], { duration: dur * 1000, easing: 'cubic-bezier(.2, 1, .3, 1)', fill: 'both' });
            anim.pause();
            plan.fx.push({ anim, t0: land - dur, dur: dur * 1000, ms: -1 });
          }
          n++;
          word.append(el);
        }
        current.append(word);
      }
    } else if (style === 'karaoke') {
      // One span per word, each with its own sweep: exact at word edges and correct on wrapped lines.
      for (const w of timed) {
        const el = document.createElement('span');
        el.className = 'kw'; el.textContent = w.text; el.style.setProperty('--p', '0%');
        current.append(el);
        if (w.sp) current.append(' ');
        plan.words.push({ el, t: w.t, d: w.d, p: 0 });
      }
    } else if (style === 'burst') {
      // Each word enters so that the impact lands on the moment it is sung.
      const layout = o.layout || 'line', v = o.variation ?? 0.5, tilt = o.tilt ?? 10, enter = o.enter || 'slam';
      if (layout === 'compact') current.classList.add('compact');
      if (layout === 'scattered') current.classList.add('scatter');
      timed.forEach((w, n) => {
        const el = document.createElement('span');
        el.className = 'w'; el.textContent = w.text;
        const r = pick(-tilt, tilt);
        el.style.setProperty('--r', `${r}deg`);
        el.style.setProperty('--f', `${pick(0.9, 0.9 + 2 * v)}em`);
        const e = (ENTER[enter] || ENTER.slam)(r, n);
        const anim = el.animate(e.f, { duration: e.d * 1000, easing: e.e, fill: 'both' });
        anim.pause();
        plan.fx.push({ anim, t0: w.t - e.pre, dur: e.d * 1000, ms: -1 });
        current.append(el);
      });
    } else if (style === 'redact') {
      // Every word starts blacked out; the bar wipes away as the word is sung.
      timed.forEach(w => {
        const el = document.createElement('span'), bar = document.createElement('i');
        el.className = 'w'; el.textContent = w.text; bar.className = 'bar'; el.append(bar);
        const anim = bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: 280, easing: 'cubic-bezier(.6, 0, .2, 1)', fill: 'both' });
        anim.pause(); plan.fx.push({ anim, t0: w.t - 0.05, dur: 280, ms: -1 });
        current.append(el); if (w.sp) current.append(' ');
      });
    } else if (style === 'underline') {
      // The underline draws left to right over the length of each word; words brighten as they are reached.
      current.style.setProperty('--ul', `${(Number(o.thick ?? 4) / 40).toFixed(3)}em`);
      timed.forEach(w => {
        const el = document.createElement('span');
        el.className = 'w'; el.textContent = w.text;
        const len = Math.max(0.25, Math.min(1.5, w.d || 0.3)) * 1000;
        const draw = el.animate([{ '--p': 0 }, { '--p': 1 }], { duration: len, easing: 'linear', fill: 'both' });
        draw.pause(); plan.fx.push({ anim: draw, t0: w.t, dur: len, ms: -1 });
        const lift = el.animate([{ opacity: 0.5 }, { opacity: 1 }], { duration: 160, fill: 'both' });
        lift.pause(); plan.fx.push({ anim: lift, t0: w.t - 0.05, dur: 160, ms: -1 });
        current.append(el); if (w.sp) current.append(' ');
      });
    } else if (style === 'focus') {
      // Corner brackets jump to the word being sung.
      timed.forEach((w, n) => {
        const el = document.createElement('span');
        el.className = 'w'; el.textContent = w.text;
        plan.spans.push({ el, t0: w.t - 0.03, t1: timed[n + 1] ? timed[n + 1].t - 0.03 : w.t + Math.max(w.d || 0.4, 0.4), on: null });
        current.append(el); if (w.sp) current.append(' ');
      });
    } else if (style === 'slice') {
      // Each word is cut in two; the halves slide in from opposite sides and meet on the beat.
      timed.forEach((w, n) => {
        const el = document.createElement('span'), top = document.createElement('b'), low = document.createElement('b');
        el.className = 'w sl'; top.textContent = low.textContent = w.text; low.className = 'lo'; low.setAttribute('aria-hidden', 'true');
        el.append(top, low);
        const dir = n % 2 ? 1 : -1;
        for (const [part, sign] of [[top, -dir], [low, dir]]) {
          const anim = part.animate([{ opacity: 0, translate: `${sign * 1.4}em 0` }, { opacity: 1, translate: '0 0' }], { duration: 500, easing: 'cubic-bezier(.1, .9, .2, 1)', fill: 'both' });
          anim.pause();
          plan.fx.push({ anim, t0: w.t - 0.22, dur: 500, ms: -1 });
        }
        current.append(el);
        if (w.sp) current.append(' ');
      });
    } else if (WORDFX[style]) {
      const fx = WORDFX[style];
      if (style === 'stamp') current.classList.add(o.frame === 'double' ? 'fd' : o.frame === 'none' ? 'fn' : 'fb');
      timed.forEach((w, n) => {
        const el = document.createElement('span');
        el.className = 'w'; el.textContent = w.text;
        if (style === 'stamp') el.style.setProperty('--r', `${pick(-Number(o.tilt ?? 4), Number(o.tilt ?? 4)).toFixed(1)}deg`);
        if (style === 'kinetic') el.style.setProperty('--f', `${clamp(1.9 - w.text.length * 0.1, 0.8, 1.9) * pick(0.9, 1.1)}em`);
        const anim = el.animate(fx.f(n, o), { duration: fx.d * 1000, easing: fx.e, fill: 'both' });
        anim.pause();
        plan.fx.push({ anim, t0: w.t - fx.pre, dur: fx.d * 1000, ms: -1 });
        if (fx.wrap) { const m = document.createElement('span'); m.className = 'm'; m.append(el); current.append(m); } else current.append(el);
        if (w.sp && style !== 'kinetic') current.append(' ');
      });
    } else if (style === 'solo') {
      // One giant word at a time, replaced by the next as it is sung.
      timed.forEach((w, n) => {
        const el = document.createElement('span');
        el.className = 'w'; el.textContent = w.text;
        plan.spans.push({ el, t0: w.t - 0.04, t1: timed[n + 1] ? timed[n + 1].t - 0.04 : Infinity, on: null });
        current.append(el);
      });
    } else current.textContent = text;

    const css = current.style, rand = (a, b) => a + Math.random() * (b - a);
    const cs = o.case || CASE_DEFAULT[style] || 'normal';
    if (cs !== 'normal') css.textTransform = cs === 'UPPER' ? 'uppercase' : 'lowercase';
    if (scattered) {
      const [dx, dy] = { up: [0, -24], down: [0, 24], left: [-40, 0], right: [40, 0], still: [0, 0] }[o.motion || 'up'];
      css.setProperty('--dx', `${dx}px`); css.setProperty('--dy', `${dy}px`);
    } else {
      const position = o.position || (['pop', 'burst', 'assemble', 'kinetic', 'solo', 'stamp', 'slot', 'decode'].includes(style) ? 'middle' : 'bottom');
      if (position === 'bottom') css.bottom = '6vh';
      else css.top = position === 'top' ? '8vh' : '42vh';
      const align = o.align || 'center';
      css.left = css.right = '4vw';
      css.margin = align === 'left' ? '0 auto 0 0' : align === 'right' ? '0 0 0 auto' : '0 auto';
      css.textAlign = align;
    }
    current.style.maxWidth = `min(${clamp(Number(s.lyricMaxWidth) || 65, 25, 100)}vw, calc(100vw - 32px))`;
    current.style.whiteSpace = s.lyricWrap === false ? 'nowrap' : 'normal';
    stage.append(current);
    current.classList.toggle('fl-occluded', !!occlusion.lyrics);
    decorate(style, start, end);
    if (style === 'ransom') dressRansom(o, letterTimes(timed), anchor);
    if (style === 'decode') for (const el of current.querySelectorAll('.ch')) el.style.width = `${el.getBoundingClientRect().width}px`;   // glyph swaps never reflow the line
    if (current.classList.contains('scatter')) {
      // Word collage: the line takes the whole screen and each word gets its own spot.
      Object.assign(css, { left: '0', top: '0', right: '0', bottom: '0', margin: '0', padding: '0', width: '100%', maxWidth: 'none', height: '100%' });
      current.style.setProperty('--sc', Math.min(1, Math.sqrt(8 / Math.max(1, timed.length))));
      scatterWords(current);
    }
    queueMicrotask(follow);
    if (scattered) {
      const area = o.area || 'sides', W = stage.clientWidth, H = stage.clientHeight;
      css.width = 'max-content';
      css.maxWidth = `${area === 'sides' ? 40 : 60}%`;
      const pad = Math.max(24, W * 0.02);
      fitLyricHeight(current, false, pad);           // height budget first, so the room calculation below sees the final size
      const roomX = Math.max(0, W - current.offsetWidth - pad * 2);
      const roomY = Math.max(0, H - current.offsetHeight - pad * 2);
      spot++;
      const fx = area === 'sides' ? (spot % 2 ? rand(0, 0.05) : rand(0.95, 1))
        : [0, 1, 0.5, 0.15, 0.85][spot % 5];
      const fy = area === 'top' ? rand(0, 0.2) : area === 'bottom' ? rand(0.8, 1)
        : [0.15, 0.7, 0.4, 0.9, 0.05][(spot * 3) % 5];
      css.left = `${pad + roomX * fx}px`;
      css.top = `${pad + roomY * fy}px`;
    }
    if (!current.classList.contains('scatter')) {
      if (!scattered) fitLyricHeight(current, true); // bottom/top/middle styles: the natural position must stay on screen
      requestAnimationFrame(applySmartLyricLayout);
    }
  }

  function tick() {
    const { clock: c, track: t } = s;
    const T = Date.now();
    // DESKTOP: also stay visible while paused when the watcher asks for it (grace period / fade / dim modes).
    const live = s.enabled !== false && (c?.playing || s.showWhilePaused) && t?.key === c.key && T - c.seen < 4000;
    stage.style.opacity = live ? (c.playing ? 1 : s.pausedOpacity ?? 1) : 0;
    if (!live) { shown = ''; shownIdx = -2; return; }
    const { pos, jumped } = clock.read(T);
    const now = pos + (s.offset || 0) + (s.songOffsets?.[c.key] || 0) + LEAD;
    if (T - progAt > 250) {
      progAt = T;
      const prog = c.duration ? Math.min(1, now / c.duration) : 0;
      stage.style.setProperty('--prog', prog);
      extra.querySelectorAll('.piece').forEach(el => el.classList.toggle('set', +el.dataset.order < prog * 20));
    }
    companions();

    const lines = t.lines;
    if (model.for !== lines) model = buildModel(lines);
    if (jumped) stats.jumps++;
    const status = t.loading ? 'Syncing lyrics…' : lines.length ? '' : 'No synced lyrics found';
    const i = status ? -1 : gate(lines, cursor(lines, now), now, T, jumped);
    const start = lines[i]?.t ?? 0, end = lines[i + 1]?.t ?? start + 4;
    // Note for the intro, empty or symbol-only lines, and long gaps after a line.
    let words = lines[i]?.text || '', real = true;
    if (!/[\p{L}\p{N}]/u.test(words) || (end - start > 12 && now - start > 8)) { words = '♪'; real = false; }
    if (status) real = false;
    const text = status || words;
    const id = `${t.key}:${i}:${text}:${s.wordStretch ?? 1}`;
    if (id !== shown) {
      shown = id;
      build(s.style || 'float', text, start, end, now, real, lines[i]);
      viewNow = now;
    } else if (jumped) { if (now < viewNow - 0.05) stats.backs++; viewNow = now; }
    else if (now > viewNow) viewNow = now;
    // Within a line, time only moves forward: a small backward correction can never un-sing a letter.
    // Word-level effects can be nudged independently of line timing (setting: Word sweep timing).
    drive(viewNow - (Number(s.wordOffset) || 0));
    if (s.syncHud) hud(T, pos, now, i, lines.length); else if (hudEl) { hudEl.remove(); hudEl = null; }
  }

  let hudEl = null;
  function hud(T, pos, now, i, n) {
    if (T - hudAt < 200) return;
    hudAt = T;
    if (!hudEl) { hudEl = document.createElement('div'); hudEl.className = 'hud'; stage.append(hudEl); }
    const c = clock.stats();
    hudEl.textContent = `pos ${pos.toFixed(2)}  now ${now.toFixed(2)}\nline ${i}/${n}  vocal ${model.rate.toFixed(1)} syl/s\nbuilds ${stats.builds}  jumps ${stats.jumps}  backs ${stats.backs}  reseeds ${c.reseeds}\noffset ${s.clock?.off?.toFixed(3)}  votes ${s.clock?.votes}\nslew ${(c.err * 1000).toFixed(0)}ms  pending ${c.pending}`;
  }


  // Send only the three independently visible element rectangles. Geometry is sampled at 4 Hz,
  // but IPC is sent only when a rectangle changes materially; lyric layout/sync are not modified.
  let lastRegionSignature = '';
  function reportOverlayRegions() {
    const rect = el => {
      if (!el || !el.isConnected || el.hidden || getComputedStyle(el).display === 'none') return null;
      const r = el.getBoundingClientRect();
      if (!Number.isFinite(r.x) || r.width < 2 || r.height < 2) return null;
      return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const regions = {
      cover: rect(cover), lyrics: rect(current),
      visualizer: s.visualizer ? rect(vizCanvas) : null
    };
    const signature = JSON.stringify(regions);
    if (signature !== lastRegionSignature) {
      lastRegionSignature = signature;
      window.fl?.desktop?.action('overlayRegions', regions);
    }
  }
  setInterval(reportOverlayRegions, 250);
  window.addEventListener('resize', () => { reportOverlayRegions(); requestAnimationFrame(applySmartLyricLayout); });
  window.addEventListener('fl-overlay-report-regions', () => { lastRegionSignature = ''; reportOverlayRegions(); });

  // Start only after the clock and every other lexical binding have initialized.
  chrome.storage.local.get(null).then(v => { s = v; protectedAreas = Array.isArray(v.protectedAreas) ? v.protectedAreas : []; renderProtectedAreas(); clock.ingest(s.clock); paint(); syncVisualizer(); applyOcclusion(); reportOverlayRegions(); requestAnimationFrame(frame); })
    .catch(e => console.error('overlay: initial state failed', e));
  chrome.storage.onChanged.addListener(c => {
    for (const k in c) s[k] = c[k].newValue;
    if (c.protectedAreas) { protectedAreas = Array.isArray(c.protectedAreas.newValue) ? c.protectedAreas.newValue : []; renderProtectedAreas(); }
    if (c.clock) clock.ingest(c.clock.newValue);
    if (c.visualizer || c.visualizerStyle || c.track) visualizerDirty = true;
    if (Object.keys(c).some(k => !['clock', 'debug', 'offset', 'songOffsets', 'showWhilePaused', 'pausedOpacity'].includes(k))) { s.protectedAreas = c.protectedAreas?.newValue ?? s.protectedAreas; paint(); syncVisualizer(); applyOcclusion(); shown = ''; shownIdx = -2; reportOverlayRegions(); requestAnimationFrame(applySmartLyricLayout); }
  });
})();
