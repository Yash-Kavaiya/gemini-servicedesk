// Regenerates index.html + compositions/. Narration durations are the clock.
import fs from 'fs';
import { execFileSync } from 'child_process';
const dur = i => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `assets/voice/${i}.wav`]).toString();
fs.mkdirSync('compositions', { recursive: true });
const LEAD = .35, TAIL = .45, DEMO = 'Demo data, simulated Gemini responses';
const q = JSON.stringify;
// img: [file, showAt]; cam: [t, cx, cy, scale] in page units; click: [t, x, y]; titles: [t, text]
const UI = {
  '03': { w: 1280, h: 800, note: 'Illustration of the Chat card', img: [['chat', 0]], titles: [[0, 'Ask in plain English'], [4.85, 'Gemini answers with a ticket card']], cam: [[0, 720, 300, 1.5], [2.0, 960, 200, 2], [4.9, 620, 430, 1.9], [9, 640, 540, 2.2]], click: [] },
  '04': { img: [['reg1', 0], ['reg2', 2.6], ['reg3', 4.9]], titles: [[0, 'Or file it in the web console'], [4.9, 'Gemini sets priority and category']], cam: [[0, 720, 360, 1.3334], [1.5, 650, 480, 1.9]], click: [] },
  '05': { h: 3103, img: [['overview-full', 0]], titles: [[0, 'The health of the whole queue'], [3.0, 'Eight live indicators']], cam: [[0, 720, 360, 1.3334], [3.0, 844, 474, 1.7], [5.2, 770, 420, 2.2], [7.5, 960, 560, 2.2]], click: [] },
  '06': { h: 3103, img: [['overview-full', 0]], titles: [[0, 'Volume and priority'], [2.0, 'SLA risk'], [3.4, 'When requests arrive'], [5.3, 'What needs attention first']], cam: [[0, 844, 876, 1.7], [2.0, 470, 1247, 2.2], [3.4, 566, 2166, 2.2], [5.3, 1122, 2166, 2.2]], click: [] },
  '07': { img: [['queue1', 0], ['queue2', 6.2]], titles: [[0, 'Search and filter the queue'], [5.9, 'Saved views find breaches'], [8.6, 'Export to CSV']], cam: [[0, 720, 360, 1.3334], [1.5, 850, 310, 1.75], [5.2, 560, 400, 1.55], [6.9, 850, 480, 1.6], [8.6, 1180, 300, 1.9]], click: [[6.2, 132, 445]] },
  '08': { img: [['tick1', 0], ['tick2', 4], ['tick3', 6.2], ['tick4', 7.4]], titles: [[0, 'One page per ticket'], [3.7, 'Gemini suggests a fix'], [5.9, 'Change the status'], [7.4, 'Every step is in the audit log']], cam: [[0, 720, 360, 1.3334], [2.6, 950, 300, 1.5], [4.4, 650, 400, 1.6], [5.4, 650, 600, 1.6], [7.4, 650, 480, 1.6]], click: [[4, 1191, 144], [6.2, 563, 752]] },
  '09': { img: [['overview', 0], ['dark', 2.5]], titles: [[0, 'Google Material Design'], [2.5, 'Light, dark, desktop and phone']], cam: [[0, 720, 360, 1.3334]], click: [], phone: 3.3 },
};
const css = `#root{position:absolute;inset:0;font-family:Roboto,sans-serif;color:#1F1F1F;overflow:hidden}
.bg{position:absolute;inset:0;background:#F0F4F9}.stage{position:absolute;left:0;top:0;width:1920px;height:960px;overflow:hidden}
.cam{position:absolute;left:0;top:0;transform-origin:0 0}.cam img{position:absolute;left:0;top:0;width:100%}
.bar{position:absolute;left:0;top:960px;width:1920px;height:120px;background:#fff;border-top:2px solid #D3E3FD}
.ti{position:absolute;left:100px;top:986px;font-size:52px;line-height:60px;font-weight:700;color:#0B57D0;white-space:nowrap}
.note{position:absolute;right:100px;top:1000px;font-size:28px;line-height:36px;color:#5F6368}
.cur{position:absolute;left:0;top:0;width:72px;height:72px}`;
function write(id, d, body, js, extra = '') {
  // Root width scoping: prefix every class rule's reach via unique ids; each scene is mounted in its own host.
  fs.writeFileSync(`compositions/s${id}.html`, `<template>
<style>${css}${extra}</style>
<div id="root" data-composition-id="s${id}" data-width="1920" data-height="1080">
<div class="bg"></div>
${body}
</div>
<script>
const tl = gsap.timeline({ paused: true });
${js}
tl.set({}, {}, ${d});
window.__timelines["s${id}"] = tl;
</script>
</template>
`);
}
const titles = (id, list, d) => list.map(([t, x], k) => {
  const s = k ? t + LEAD : 0, e = k + 1 < list.length ? list[k + 1][0] + LEAD : d;
  return `<div id="s${id}-t${k}" class="clip ti" data-start="${s.toFixed(2)}" data-duration="${(e - s).toFixed(2)}" data-track-index="2">${x}</div>`;
}).join('\n');
function ui(id, s, d) {
  const W = s.w || 1440, H = s.h || 810;
  const xf = ([, cx, cy, k]) => ({ x: Math.round(Math.min(0, Math.max(1920 - W * k, 960 - cx * k))), y: Math.round(Math.min(0, Math.max(960 - H * k, 480 - cy * k))), scale: k });
  let js = `tl.set("#s${id}-cam", ${q(xf(s.cam[0]))}, 0);\n`;
  s.cam.slice(1).forEach((c, i) => { js += `tl.fromTo("#s${id}-cam", ${q(xf(s.cam[i]))}, {...${q(xf(c))}, duration: .8, ease: "power3.inOut", immediateRender: false}, ${(c[0] + LEAD - .4).toFixed(2)});\n`; });
  s.img.forEach(([, t], k) => { if (k) js += `tl.fromTo("#s${id}-i${k}", {opacity: 0}, {opacity: 1, duration: .2}, ${(t + LEAD).toFixed(2)});\n`; });
  s.click.forEach(([t, x, y], k) => {
    let c = s.cam[0]; for (const m of s.cam) if (m[0] + .4 <= t) c = m;
    const v = xf(c), X = Math.round(v.x + x * v.scale), Y = Math.round(v.y + y * v.scale), T = t + LEAD;
    js += `tl.set("#s${id}-c${k}", {opacity: 1}, ${(T - .6).toFixed(2)});
tl.fromTo("#s${id}-c${k}", {x: 1940, y: ${Math.min(Y + 260, 900)}}, {x: ${X - 12}, y: ${Y - 8}, duration: .5, ease: "power3.out"}, ${(T - .6).toFixed(2)});
tl.to("#s${id}-c${k}", {scale: .8, duration: .08, yoyo: true, repeat: 1}, ${(T - .08).toFixed(2)});
tl.to("#s${id}-c${k}", {opacity: 0, duration: .15}, ${(T + .25).toFixed(2)});\n`;
  });
  if (s.phone) js += `tl.fromTo("#s${id}-ph", {y: 1000}, {y: 0, duration: .7, ease: "power3.out"}, ${s.phone + LEAD});\n`;
  write(id, d, `<div class="stage"><div id="s${id}-cam" class="cam" style="width:${W}px;height:${H}px" data-layout-allow-overflow>${s.img.map(([f], k) => `<img id="s${id}-i${k}" src="assets/ui/${f}.png" alt=""${k ? ' style="opacity:0"' : ''}>`).join('')}</div>
${s.phone ? `<img id="s${id}-ph" src="assets/ui/mobile.png" alt="" style="position:absolute;right:200px;top:50px;height:860px;border-radius:40px;border:12px solid #fff" data-layout-allow-overflow>` : ''}
${s.click.map((_, k) => `<svg id="s${id}-c${k}" class="cur" style="opacity:0" viewBox="0 0 24 24" data-layout-ignore><path d="M4 2l15 11-7 1 4 7-3 1.5-4-7-5 5z" fill="#1F1F1F" stroke="#fff" stroke-width="1.5"/></svg>`).join('')}</div><div class="bar"></div>
${titles(id, s.titles, d)}<div class="note">${s.note || DEMO}</div>`, js);
}
const mark = `<svg id="mk11" width="300" height="300" viewBox="0 0 48 48"><path d="M24 4a20 20 0 0 1 17.32 10L32.66 19A10 10 0 0 0 24 14z" fill="#EA4335"/><path d="M41.32 14A20 20 0 0 1 34 41.32L29 32.66A10 10 0 0 0 32.66 19z" fill="#FBBC04"/><path d="M34 41.32A20 20 0 0 1 6.68 34l8.66-5A10 10 0 0 0 29 32.66z" fill="#34A853"/><path d="M6.68 34A20 20 0 0 1 24 4v10a10 10 0 0 0-8.66 15z" fill="#4285F4"/><path d="M24 17.5l1.6 4.9 4.9 1.6-4.9 1.6L24 30.5l-1.6-4.9-4.9-1.6 4.9-1.6z" fill="#4285F4"/></svg>`;
const inn = (s, t) => `tl.fromTo("${s}", {opacity: 0, scale: .9}, {opacity: 1, scale: 1, duration: .3, ease: "power3.out"}, ${t});\n`;
const fade = (s, t) => `tl.fromTo("${s}", {opacity: 0}, {opacity: 1, duration: .3}, ${t});\n`;
const wipe = (s, t) => `tl.fromTo("${s}", {clipPath: "inset(0 100% 0 0)"}, {clipPath: "inset(0 0% 0 0)", duration: .6, ease: "power3.out"}, ${t});\n`;
let t = 0, hosts = '', aud = '';
for (const id of ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11']) {
  const v = dur(id), d = +(v + LEAD + TAIL + (id === '11' ? 2 : 0)).toFixed(2);
  if (UI[id]) ui(id, UI[id], d);
  if (id === '01') {
    const chat = ['Anyone up for lunch?', 'Deck is in the shared folder', 'Standup moved to 10:30'];
    let js = `tl.fromTo("#m0", {scale: .94}, {scale: 1, duration: .4, ease: "power3.out"}, 0);\n`;
    [1, 2, 3].forEach(i => { js += `tl.fromTo("#m${i}", {opacity: 0, y: 40}, {opacity: 1, y: 0, duration: .3, ease: "power3.out"}, ${(LEAD + 1.9 + i * .45).toFixed(2)});\n`; });
    js += `tl.to("#m0", {opacity: .4, duration: .4}, 4.2);\ntl.to(["#m1", "#m2", "#m3"], {opacity: 0, duration: .25}, 5.05);\n`;
    [5.06, 6.21, 7.46].forEach((x, i) => { js += `tl.fromTo("#n${i}", {opacity: 0, x: -60}, {opacity: 1, x: 0, duration: .25, ease: "power4.out"}, ${(x + LEAD - .05).toFixed(2)});\n`; });
    write(id, d, `<div id="m0" class="msg me">My laptop won't connect to the VPN</div>${chat.map((c, i) => `<div id="m${i + 1}" class="msg" style="top:${380 + i * 160}px">${c}</div>`).join('')}${['No ticket number', 'No priority', 'No deadline'].map((x, i) => `<div id="n${i}" class="no" style="top:${390 + i * 150}px">${x}</div>`).join('')}`, js,
      `.msg{position:absolute;left:160px;padding:34px 52px;border-radius:40px;background:#fff;font-size:52px}.me{top:150px;background:#D3E3FD;font-weight:700;font-size:76px}.no{position:absolute;left:160px;font-size:112px;line-height:130px;font-weight:700;color:#B3261E}`);
  }
  if (id === '02') write(id, d, `<div class="bl"></div><div id="h2a" class="b">My laptop won't connect to the VPN</div><div id="h2b" class="n">Gemini Service Desk</div><div id="h2c" class="s">From message to tracked ticket, in Google Workspace</div>`,
    `tl.fromTo("#h2a", {y: 260, scale: 1.3}, {y: 0, scale: 1, duration: .8, ease: "power3.inOut"}, .1);\n` + wipe('#h2b', .5) + fade('#h2c', 2.2),
    `.bl{position:absolute;inset:0;background:#0B57D0}.b{position:absolute;left:160px;top:230px;padding:30px 48px;border-radius:40px;background:#D3E3FD;font-size:50px;font-weight:700;transform-origin:0 0}.n{position:absolute;left:150px;top:420px;font-size:160px;line-height:200px;font-weight:700;color:#fff;white-space:nowrap}.s{position:absolute;left:160px;top:660px;font-size:60px;color:#fff}`);
  if (id === '10') {
    const bx = (i, x, y, w, txt, bg, fg) => `<div id="a${i}" class="bx" style="left:${x}px;top:${y}px;width:${w}px;background:${bg};color:${fg}">${txt}</div>`;
    write(id, d, `<svg width="1920" height="960" style="position:absolute;left:0;top:0">${[[500, 265], [500, 480], [500, 695]].map(([x, y], i) => `<line id="l${i}" x1="${x}" y1="${y}" x2="710" y2="480" stroke="#5F6368" stroke-width="6"/>`).join('')}<line id="l3" x1="1210" y1="480" x2="1400" y2="340" stroke="#5F6368" stroke-width="6"/><line id="l4" x1="1210" y1="480" x2="1400" y2="620" stroke="#5F6368" stroke-width="6"/></svg>
${bx(0, 100, 200, 400, 'Google Chat', '#fff', '#1F1F1F')}${bx(1, 100, 415, 400, 'Web console', '#fff', '#1F1F1F')}${bx(2, 100, 630, 400, 'Daily trigger', '#fff', '#1F1F1F')}${bx(3, 710, 415, 500, 'Apps Script', '#0B57D0', '#fff')}${bx(4, 1400, 275, 420, 'Google Sheets', '#188038', '#fff')}${bx(5, 1400, 555, 420, 'Gemini', '#FBBC04', '#1F1F1F')}<div class="bar"></div>
${titles(id, [[0, 'One Apps Script project'], [2.6, 'Sheets is the system of record'], [4.7, 'Gemini via AI Studio or Vertex AI'], [8.1, 'No servers to manage']], d)}`,
      inn('#a3', .1) + [0, 1, 2].map(i => inn('#a' + i, +(.9 + i * .3).toFixed(1)) + fade('#l' + i, +(1.1 + i * .3).toFixed(1))).join('') + inn('#a4', 3) + fade('#l3', 3) + inn('#a5', 5.1) + fade('#l4', 5.1),
      `.bx{position:absolute;height:130px;border-radius:32px;font-size:52px;font-weight:700;line-height:130px;text-align:center}`);
  }
  if (id === '11') write(id, d, `<div class="w"></div><div class="mk">${mark}</div><div id="e1" class="n">Gemini Service Desk</div><div id="e2" class="u">github.com/Yash-Kavaiya/gemini-servicedesk</div>`,
    `tl.fromTo("#mk11", {rotation: -180, scale: .2, transformOrigin: "50% 50%"}, {rotation: 0, scale: 1, duration: .9, ease: "back.out(1.4)"}, 0);\n` + wipe('#e1', .5) + fade('#e2', 1.8),
    `.w{position:absolute;inset:0;background:#fff}.mk{position:absolute;left:810px;top:190px}.n{position:absolute;left:0;width:1920px;top:540px;text-align:center;font-size:130px;line-height:150px;font-weight:700}.u{position:absolute;left:0;width:1920px;top:740px;text-align:center;font-size:54px;color:#0B57D0}`);
  hosts += `<div id="s${id}" data-composition-id="s${id}" data-composition-src="compositions/s${id}.html" data-start="${t.toFixed(2)}" data-duration="${d}" data-track-index="0" data-track-kind="graphics" data-width="1920" data-height="1080"></div>\n`;
  aud += `<audio id="vo${id}" class="clip" src="assets/voice/${id}.wav" data-start="${(t + LEAD).toFixed(2)}" data-duration="${v}" data-track-index="5" data-volume="1.2"></audio>\n`;
  t += d;
}
fs.writeFileSync('index.html', `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1920, height=1080">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>*{margin:0;padding:0;box-sizing:border-box}html,body{width:1920px;height:1080px;overflow:hidden;background:#F0F4F9}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${t.toFixed(2)}" data-width="1920" data-height="1080">
${hosts}${aud}</div>
<script>window.__timelines = window.__timelines || {}; window.__timelines["main"] = gsap.timeline({ paused: true });</script>
</body></html>
`);
console.log('total', t.toFixed(2));
