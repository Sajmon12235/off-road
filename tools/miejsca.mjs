// Szuka równych miejsc pod misje i wypisuje SPOTS do game/terrain.js. Uruchom: node tools/miejsca.mjs (przy pustym SPOTS)
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
const three = pathToFileURL(process.argv[2] || '../www/three/build/three.module.js').href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s,c,n){return s==='three'?{url:${JSON.stringify(three)},shortCircuit:true}:n(s,c)}`));
const { Terrain } = await import('../game/terrain.js'), { placeSites } = await import('../game/missions.js');
const t = new Terrain().build(), s = placeSites(t);
console.log('export const SPOTS = { ' + Object.values(s).map(p => `${p.id}: [${Math.round(p.x)}, ${Math.round(p.z)}${p.id === 'ciezarowka' ? ', 1' : ''}]`).join(', ') + ' };');
