// Figuras genéricas, usadas até o dono cadastrar a foto do produto.
'use strict';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const sv=b=>`<svg viewBox="0 0 120 100" aria-hidden="true">${b}</svg>`;
const gar=(x,s,l,cor='#8a4b16')=>`<g transform="translate(${x} ${100-96*s}) scale(${s})"><path d="M-6 4h12v22c0 9 11 11 11 24v40q0 5-5 5h-24q-5 0-5-5v-40c0-13 11-15 11-24z" fill="${cor}"/><path d="M6 26c0 9 11 11 11 24v40q0 5-5 5h-6z" fill="#0003"/><path d="M-12 52v36" stroke="#fff5" stroke-width="3" stroke-linecap="round"/><path d="M-7 1h14v7h-14z" fill="#d9d4c7"/><path d="M-17 55h34v24h-34z" fill="#fffaf0"/><text y="74" text-anchor="middle" font-size="19" font-weight="700" fill="#1d1a14" font-family="Barlow,sans-serif">${l}</text></g>`;
const lat=(x,s,l)=>`<g transform="translate(${x} ${98-74*s}) scale(${s})"><path d="M-15 0h30l5 8v58l-5 8h-30l-5-8v-58z" fill="#c9cdd2"/><path d="M-20 10h40v54h-40z" fill="#1747d1"/><path d="M8 10h12v54h-12z" fill="#0003"/><path d="M-15 12v50" stroke="#fff5" stroke-width="3"/><circle cy="37" r="14" fill="#fffaf0"/><text y="44" text-anchor="middle" font-size="19" font-weight="700" fill="#1d1a14" font-family="Barlow,sans-serif">${l}</text></g>`;
const pra=b=>`<ellipse cx="60" cy="80" rx="52" ry="14" fill="#0002"/><ellipse cx="60" cy="74" rx="52" ry="16" fill="#fff"/><ellipse cx="60" cy="72" rx="40" ry="11" fill="#e7e0d0"/>${b}`;
const rep=(a,f)=>a.map(f).join('');
const A={garrafa:l=>gar(60,1,l),long:l=>gar(60,.9,l,'#c98a1b'),lata:l=>lat(60,1.15,l),
agua:()=>`<path d="M50 6h20v10c0 8 10 9 10 20v54q0 6-6 6h-28q-6 0-6-6v-54c0-11 10-12 10-20z" fill="#bfe3f5"/><path d="M50 4h20v9h-20z" fill="#1747d1"/><path d="M40 50h40v22h-40z" fill="#fff"/><path d="M47 34v56" stroke="#fff" stroke-width="3"/>`,
copo:()=>`<path d="M38 14h44l-6 78q0 4-5 4h-22q-5 0-5-4z" fill="#fff9"/><path d="M40 30h40l-5 60q0 3-4 3h-22q-4 0-4-3z" fill="#f59a1c"/><path d="M68 2l-8 60" stroke="#c8281e" stroke-width="4"/><circle cx="82" cy="20" r="14" fill="#f59a1c"/><circle cx="82" cy="20" r="10" fill="#ffd27a"/>`,
caipi:()=>`<path d="M32 26h56l-6 64q0 5-6 5h-32q-6 0-6-5z" fill="#dcebc4"/><path d="M44 44l14-5 5 13-14 5zM62 62l14-4 4 13-14 4z" fill="#fffc"/><path d="M40 72a12 12 0 0 1 22-6zM64 48a12 12 0 0 1 20-8z" fill="#6fa52e"/><circle cx="86" cy="24" r="15" fill="#6fa52e"/><circle cx="86" cy="24" r="11" fill="#cfe59a"/>`,
balde:l=>`${gar(44,.62,l,'#a8641c').replace('<g ','<g ')}`.replace(/translate\((\d+) [\d.]+\)/,'translate($1 4)')+`<g transform="translate(36 0)">${gar(40,.62,l,'#a8641c').replace(/translate\((\d+) [\d.]+\)/,'translate($1 4)')}</g><g transform="translate(18 0)">${gar(42,.66,l,'#8a4b16').replace(/translate\((\d+) [\d.]+\)/,'translate($1 0)')}</g><path d="M22 44h76l-9 48q-1 4-6 4h-46q-5 0-6-4z" fill="#b8bec6"/><path d="M80 44h18l-9 48q-1 4-6 4h-10z" fill="#0002"/><path d="M20 40h80v8h-80z" fill="#dfe3e8"/>`,
trio:l=>gar(34,.82,l)+gar(86,.82,l)+gar(60,.98,l),
batata:()=>pra(rep([24,34,44,54,64,74,84,94],(x,i)=>`<path d="M${x} 76l${i%2?-5:5}-${30+i*7%17} 7-1 1 31z" fill="${i%2?'#ffc629':'#f0a91a'}"/>`)),
calabresa:()=>pra(rep([[36,68],[52,62],[70,62],[86,69],[46,74],[62,72],[76,75]],([x,y])=>`<circle cx="${x}" cy="${y}" r="9" fill="#8f2415"/><circle cx="${x}" cy="${y-1}" r="6.5" fill="#c2452c"/>`)+`<path d="M34 60q14-12 28 0M58 58q14-12 28 2M44 70q14-10 26 0" fill="none" stroke="#fff3d6" stroke-width="3"/>`),
frango:()=>pra(rep([[38,66],[56,58],[74,62],[86,70],[52,72],[68,73]],([x,y],i)=>`<path d="M${x-11} ${y}q0-12 12-11t11 11q-2 9-12 8t-11-8z" fill="${i%2?'#c9781f':'#b0611a'}"/><path d="M${x+8} ${y-7}l8-6" stroke="#fff3d6" stroke-width="4" stroke-linecap="round"/>`)),
torresmo:()=>pra(rep([[32,66],[48,58],[66,56],[80,64],[44,72],[62,70],[78,74]],([x,y],i)=>`<path d="M${x-8} ${y+5}l3-14 13-2 3 13z" fill="#b5651d"/><path d="M${x-7} ${y}l17-2v5l-18 2z" fill="#f2cf9a"/>`)),
pastel:()=>pra(rep([[36,70],[62,66],[84,72],[50,58],[72,56]],([x,y])=>`<path d="M${x-18} ${y+5}a18 17 0 0 1 36 0z" fill="#e9a93a"/><path d="M${x-18} ${y+4}h36" stroke="#b97516" stroke-width="3" stroke-dasharray="3 2"/>`)),
espeto:()=>rep([0,24],y=>`<g transform="translate(0 ${y})"><path d="M6 52l108-22" stroke="#d8b782" stroke-width="4"/>${rep([30,48,66,84],(x,i)=>`<rect x="${x}" y="${34-i*3.6}" width="16" height="20" rx="5" fill="${i%2?'#7a3a1c':'#94492a'}"/>`)}</g>`),
caldo:()=>`<path d="M18 46h84q0 46-42 46t-42-46z" fill="#c8281e"/><path d="M78 46h24q0 46-42 46 20-10 18-46z" fill="#0002"/><ellipse cx="60" cy="46" rx="42" ry="12" fill="#fff"/><ellipse cx="60" cy="47" rx="35" ry="8" fill="#5b2a17"/><path d="M48 45l8 3M64 44l7 4M56 50h8" stroke="#6fa52e" stroke-width="3"/><path d="M46 28q-6-8 0-16M62 26q-6-8 0-16M76 28q-6-8 0-16" stroke="var(--sub)" stroke-width="3" fill="none" opacity=".5"/>`,
outro:()=>pra(`<path d="M28 70a32 30 0 0 1 64 0z" fill="#c9cdd2"/><circle cx="60" cy="37" r="5" fill="#8d939b"/>`)};
const fig = p => {
  if (p.nova) return `<img src="${esc(p.nova)}" alt="">`;
  const [t, n] = String(p.img || 'desenho:outro').split(':');
  if (t === 'foto') return `<img src="foto/${esc(n)}" alt="" loading="lazy">`;
  const letra = (p.nome.match(/[A-Za-zÀ-ú]{3,}/g) || ['?']).filter(w => !/balde/i.test(w))[0]?.[0] || '?';
  return sv((A[n] || A.outro)(esc(letra)));
};
