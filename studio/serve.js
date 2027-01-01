// Shows the lamp studio on this computer and saves its pictures into ../lamp
const http=require('http'),fs=require('fs'),path=require('path');
http.createServer((q,r)=>{
  const m=q.method==='POST'&&/^\/save\/((?:wide|tall)-(?:warm|lit)\.webp)$/.exec(q.url);
  if(m){const f=fs.createWriteStream(path.join(__dirname,'../lamp',m[1]));q.pipe(f);f.on('finish',()=>r.end('ok'));return}
  if(q.url!=='/'){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});r.end(fs.readFileSync(path.join(__dirname,'index.html')));
}).listen(4180,'127.0.0.1',()=>console.log('http://127.0.0.1:4180'));
