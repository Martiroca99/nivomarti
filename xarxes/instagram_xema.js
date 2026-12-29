// Gruix de neu d'ara a les estacions XEMA per al paquet d'Instagram (xarxes/instagram.py).
//   node xarxes/instagram_xema.js lectures.json estacions.json sortida.json
// Fa servir les mateixes funcions del web (comu.js: altXema, netejaGruix i gruixAra), així el número és el mateix que al mapa.
const fs=require('fs'), path=require('path');
const [fL,fE,fS]=process.argv.slice(2);
const src=fs.readFileSync(path.join(__dirname,'..','comu.js'),'utf8');
const a=src.indexOf('window.altXema'), b=src.indexOf('window.gruixAra');
let fi=src.indexOf('\n};',b)+3;
const window={}; eval(src.slice(a,fi));
const L=JSON.parse(fs.readFileSync(fL)), E=JSON.parse(fs.readFileSync(fE));
const per={}; const t=s=>new Date(String(s).replace(/\.\d+$/,'')+'Z').getTime();
L.forEach(l=>(per[l.codi_estacio]=per[l.codi_estacio]||[]).push({x:t(l.data_lectura),y:Number(l.valor_lectura),v:l.codi_estat==='V'}));
// Sensor inestable: quant ha anat amunt i avall en 12 hores, descomptant el canvi net. Una nevada o un assentament van en un
// sol sentit i donen gairebé 0; Bonabé, el 24-12-2026, en va fer 116 (de 47 a 69 cm i tornar, tota la nit). El web ensenya
// la lectura tal com és, igual que meteo.cat, però una xifra així no pot quedar fixa en un post: l'estació no surt al paquet.
// 40 cm: de l'1-12-2025 al 31-3-2026 i des de l'1-11-2026 ho passen 9 de 3.434 matins d'estació.
const VAIVE=40, H12=12*3600000;
const vaive=p=>{const u=Math.max(...p.map(q=>q.x)), y=p.filter(q=>u-q.x<=H12&&isFinite(q.y)&&q.y<=400).map(q=>Math.max(0,q.y));
 return y.length<2?0:y.slice(1).reduce((s,v,i)=>s+Math.abs(v-y[i]),0)-Math.abs(y[y.length-1]-y[0]);};
// Canvi en 24 h, com a la frase «Des d'ahir…» de la portada: mediana de les últimes 3 h menys la de les mateixes hores d'ahir.
const med=(p,u)=>{const y=p.filter(q=>q.x>u-3*3600000&&q.x<=u&&isFinite(q.y)).map(q=>Math.max(0,q.y)).sort((a,b)=>a-b);return y.length<3?null:y[y.length>>1];};
const canvi=(s,u)=>{const a=med(s,u-24*3600000),b=med(s,u);return a===null||b===null?null:Math.round(b-a);};
const ara=Math.max(...L.map(l=>t(l.data_lectura))); const out=[];
E.forEach(e=>{const alt=window.altXema(e.altitud); if(!(alt>=1400)||!per[e.codi_estacio])return;
 const s=window.netejaGruix(per[e.codi_estacio]); const u=window.gruixAra(s); if(!u||ara-u.x>12*3600000)return;
 const w=vaive(per[e.codi_estacio]); if(w>=VAIVE){console.log('Fora del paquet, sensor inestable: '+e.nom_estacio+' ('+Math.round(w)+' cm amunt i avall en 12 h)');return;}
 out.push({codi:e.codi_estacio,nom:String(e.nom_estacio).replace(/\s*\([\d.]+ m\)/,''),alt,comarca:e.nom_comarca,gruix:Math.max(0,Math.round(u.y)),t:new Date(u.x).toISOString(),b:Math.round(u.b||0),d24:canvi(s,u.x)});});
out.sort((p,q)=>q.gruix-p.gruix); fs.writeFileSync(fS,JSON.stringify({ara:new Date(ara).toISOString(),est:out},null,1));
console.log(out.length+' estacions');
