// node build.mjs   Puts every READY case and the page into one file: dist/index.html
import fs from 'node:fs';import { simText } from './src/engine.mjs';
const r=n=>fs.readFileSync(new URL('./src/'+n,import.meta.url),'utf8'),dir=new URL('./cases/',import.meta.url),skip=new Set(process.argv.slice(2).concat('example-seat')),cases=[];
for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.case.mjs')&&!f.startsWith('tmp-')).sort()){const c=(await import(new URL(f,dir))).default;if(skip.has(c.id))continue;const{alsoFixes,fakes,family,clue,sim,...keep}=c;cases.push({...keep,sim:simText(c)})}
const safe=s=>s.replace(/<\/(script)/gi,'<\\/$1').replace(/<!--/g,'<\\!--').replace(/\u2028|\u2029/g,' ');
const engine=r('engine.mjs').replace(/^export /gm,'');
const js='{\n'+safe('const CASES=[\n'+cases.map(c=>JSON.stringify(c)).join(',\n')+'\n];\n'+engine+'\n'+r('room.js')+r('player.js')+r('street.js')+r('desk.js'))+'}\n';new Function(js);
const page=r('page.html').replace('/*STYLE*/',()=>r('style.css')).replace('/*SCRIPT*/',()=>js);
fs.mkdirSync(new URL('./dist/',import.meta.url),{recursive:true});fs.writeFileSync(new URL('./dist/index.html',import.meta.url),page);
console.log(cases.length-1+' cases and the demo, '+Math.round(page.length/1024)+' KB');
