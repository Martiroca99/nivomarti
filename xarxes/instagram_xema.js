// Gruix de neu d'ara a les estacions XEMA per al paquet d'Instagram (xarxes/instagram.py).
//   node xarxes/instagram_xema.js lectures.json estacions.json sortida.json
// Fa servir les mateixes funcions del web (comu.js: netejaGruix + gruixAra), així el número és el mateix que al mapa.
const fs=require('fs'), path=require('path');
const [fL,fE,fS]=process.argv.slice(2);
const src=fs.readFileSync(path.join(__dirname,'..','comu.js'),'utf8');
const a=src.indexOf('window.netejaGruix'), b=src.indexOf('window.gruixAra');
let fi=src.indexOf('\n};',b)+3;
const window={}; eval(src.slice(a,fi));
const L=JSON.parse(fs.readFileSync(fL)), E=JSON.parse(fs.readFileSync(fE));
const per={}; const t=s=>new Date(String(s).replace(/\.\d+$/,'')+'Z').getTime();
L.forEach(l=>(per[l.codi_estacio]=per[l.codi_estacio]||[]).push({x:t(l.data_lectura),y:Number(l.valor_lectura),v:l.codi_estat==='V'}));
const ara=Math.max(...L.map(l=>t(l.data_lectura))); const out=[];
E.forEach(e=>{const alt=Number(e.altitud); if(!(alt>=1400)||!per[e.codi_estacio])return;
 const s=window.netejaGruix(per[e.codi_estacio]); const u=window.gruixAra(s); if(!u||ara-u.x>12*3600000)return;
 out.push({codi:e.codi_estacio,nom:String(e.nom_estacio).replace(/\s*\([\d.]+ m\)/,''),alt,comarca:e.nom_comarca,gruix:Math.max(0,Math.round(u.y)),t:new Date(u.x).toISOString(),b:Math.round(u.b||0)});});
out.sort((p,q)=>q.gruix-p.gruix); fs.writeFileSync(fS,JSON.stringify({ara:new Date(ara).toISOString(),est:out},null,1));
console.log(out.length+' estacions');
