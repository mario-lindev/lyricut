import { defineEdit, footage, type, picture, prop, doodle, framePoints, sparkles, strokeWord, solid, draw, TRANSITIONS as T, kf, ease, lerp, prog, wiggle, W, H, THREE } from 'lyricut';
import { lyricScreen, postScreen, pinScreen, cardMove, hit, strobe, pulse, handleTag, signOff, smooth } from 'lyricut/kit';

defineEdit({ size: [1080, 810], fps: 30, audio: { file: 'song.wav', start: 0 },
  shots: [
    { start: 0, end: .8, async build(s) {
      const f = footage({ src: 'shai.mp4', in: 11.14, speed: .2, grade: 'bw', focus: [.5, .42], fill: 1.12, subject: true }); s.add(f.bg);
      const w = type('TOO COLD', { font: 'impact', size: 270, at: .12, wordGap: .22, anim: 'kick', color: '#fff', tracking: .01 }); s.add(w); s.add(f.subject);
      return (t, lt) => { w.update(t); w.position.set(0, 120, 0); f.bg.set('exposure', .62); return { zoom: 1.02 + lt * .1, rot: -.02 + lt * .03, bulge: .14, edge: 8 }; };
    } },
    { start: .8, end: 2.17, enter: T.punch(), async build(s) {
      const f = footage({ src: 'shai.mp4', in: 11.5, speed: .2, grade: 'warm', focus: [.52, .36], fill: 1.0, subject: true }); s.add(f.bg);
      const a = type([['watch', .8], ['this', 1.03]], { font: 'helv', size: 150, anim: 'kick', color: '#ffeeb0', shadow: .95, glow: .5, glowColor: '#ff9d2e', tracking: -.03 }); const b = type([['MINE', 1.55]], { font: 'helv', size: 270, anim: 'kick', color: '#ffe2a0', shadow: .6, tracking: -.03 });
      s.add(f.subject); s.add(a, b); const fr = s.add(doodle(framePoints(40), { closed: true, width: 8, boil: 5, dur: .01, at: 0 })); const sp = s.add(sparkles(30));
      const B = [.8, 1.03, 1.55];
      return (t, lt) => { a.update(t); b.update(t); fr.update(t); sp.update(t); a.visible = t < 1.55; b.visible = t >= 1.55; const p = pulse(t, B, .4);
        a.scale.setScalar(hit(t, 1.03, 1.5, .3) || hit(t, .8, 5, .22)); a.position.y = -215; b.position.y = -190; b.scale.setScalar(hit(t, 1.55, 3.4, .26) || 1);
        f.subject.set('white', strobe(t, [.9, 1.55], .05)); f.subject.set('outline', t < 1.0 || (t > 1.55 && t < 1.7) ? 7 : 0);
        return { zoom: 1 + .06 * lt + .16 * p, lens: 14 * pulse(t, [1.55], .3), rot: wiggle(t, 3, 1.2) * .012, x: wiggle(t, 1, 5) * 14 * p, y: wiggle(t, 2, 5) * 14 * p, bulge: .2, bloom: .5 }; };
    } },
    { start: 2.17, end: 4.4, enter: T.drop(), async build(s) {
      const card = await prop('smile.jpg', 430, { bend: .35 });
      const L = await lyricScreen(s, { title: 'Demo track', artist: 'yourhandle', art: 'smile.jpg', behind: [card], lines: [
        { words: [['the', 1], ['line', 1.1], ['before', 1.2], ['this', 1.3], ['one', 1.4]] },
        { words: [['every', 2.2], ['word', 2.5], ['lands', 2.85], ['right', 3.2], ['on', 3.55], ['time', 3.8]] }, { words: [['then', 9], ['the', 9], ['next', 9], ['line', 9]] }] });
      return t => { const e = ease.expoOut(prog(t, 2.45, .7)), o = ease.in(prog(t, 3.35, .35)); card.position.set(lerp(1300, 560, e), lerp(-900, -40, e) + o * 200, -30); card.rotation.set(lerp(1.2, .1, e), lerp(-1.4, .25, e) + wiggle(t, 4, .6) * .1, lerp(2.2, -.3, e) - (t - 2.45) * .08); card.body.set('opacity', 1 - o); card.shadowLayer.set('opacity', .55 * (1 - o)); return L.update(t); };
    } },
    { start: 4.4, end: 5.9, enter: T.flash('#cfe4ff', -1), async build(s) {
      const f = footage({ src: 'kyrie.mp4', in: 6.91, speed: t => .16 - .07 * ease.inOut(prog(t, .1, .5)), grade: 'cool', focus: [.5, .4], fill: 1.0, subject: true }); s.add(f.bg);
      const big = type([['show', 4.75]], { font: 'impact', size: 430, anim: 'type', tracking: .0 }); s.add(big); const fr = s.add(doodle([[-260, -330], [-230, 250], [330, 300], [380, -280]], { closed: true, width: 13, at: 5.0, dur: .4, boil: 2, glow: 4 })); s.add(f.subject);
      const sm = type([['em', 5.2], ['how', 5.4]], { font: 'helv', size: 84 }); s.add(sm);
      return (t, lt) => { big.update(t); fr.update(t); sm.update(t); big.position.set(-20, 130, 0); sm.position.set(0, -230, 0); f.bg.set('exposure', lerp(1.06, .6, prog(t, 4.7, .3))); const p = pulse(t, [4.75, 5.2], .35); return { zoom: 1 + .07 * lt + .05 * p, bulge: .15, rot: .015 * Math.sin(lt * 2) }; };
    } },
    { start: 5.9, end: 7.8, enter: T.punch(), async build(s) {
      const m = footage({ src: 'other-kobe.mp4', in: 5.32, speed: .22, w: W * .92, h: H * .92, grade: 'none', fill: 1.3, focus: [.42, .4] });
      const P = await postScreen(s, { media: m, name: 'yourhandle', handle: 'yourhandle', avatar: 'smile.jpg', words: [['this', 6.2], ['one', 6.42], ['is', 6.62], ['a', 6.8], ['bucket', 7.02]], highlight: 'bucket' }); return t => P.update(t);
    } },
    { start: 7.8, end: 9.8, enter: T.whip(0, 1), async build(s) {
      const B = pinScreen.slots, F = (src, a, i, o = {}) => footage({ src, in: a, w: B[i][2], h: B[i][3], speed: .4, grade: 'cool', ...o });
      const P = await pinScreen(s, { search: 'edit by yourhandle', into: 1, avatar: 'smile.jpg', tiles: [F('shai.mp4', 11.5, 0, { fill: 1.1, focus: [.5, .4], speed: .14 }), F('shai.mp4', 10.55, 1, { focus: [.5, .42], speed: .16 }), F('kyrie.mp4', 5.95, 2, { speed: .28 }), F('kyrie.mp4', 8.24, 3, { speed: .1 }), F('other-kobe.mp4', 5.32, 4, { speed: .2, grade: 'none' })] }); return t => P.update(t);
    } },
    { start: 9.8, end: 10.75, async build(s) {
      const f = footage({ src: 'shai.mp4', in: 10.62, speed: .28, grade: 'cool', focus: [.5, .38], subject: true }); s.add(f.bg); const w = strokeWord('easy', { font: 'bubble', size: 400, at: 9.95, dur: .4, width: 9 }); w.at(0, 120); s.add(w); s.add(f.subject);
      return (t, lt) => { w.update(t); f.bg.set('exposure', lerp(1.06, .5, prog(t, 9.9, .2))); return { zoom: 1 + .1 * lt, bulge: .12 * prog(t, 9.8, .3), bloom: .5 }; };
    } },
    { start: 10.75, end: 12.4, enter: T.punch(), async build(s) {
      const c = footage({ src: 'kyrie.mp4', in: 5.84, speed: .42, w: 860, h: 580, grade: 'bright', focus: [.5, .5] }); const C = cardMove(s, c); const w = type([['one', 11.1], ['more', 11.35], ['time', 11.6]], { font: 'impact', size: 130, color: '#f4e23c', shadow: .8 }); C.group.add(w); w.position.set(0, -190, 60);
      return t => { w.update(t); return C.update(t); };
    } },
    { start: 12.4, end: 14, enter: T.glitch(), async build(s) { const o = signOff(s, [['yourhandle x demo', 12.6, 13.3], ['okay bye', 13.3]]); return t => o.update(t); } },
  ],
});
