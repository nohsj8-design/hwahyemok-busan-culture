import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)),'dist');
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon'};
const server=http.createServer(async(req,res)=>{
  try{const urlPath=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(['/programs.html','/story.html','/artists.html'].includes(urlPath)){res.writeHead(301,{Location:'/main.html'}).end();return;}const resolved=path.resolve(root,'.'+(urlPath==='/'?'/index.html':urlPath));if(resolved!==root&&!resolved.startsWith(root+path.sep)){res.writeHead(403).end();return;}const contents=await readFile(resolved);res.writeHead(urlPath==='/404.html'?404:200,{'Content-Type':types[path.extname(resolved)]||'application/octet-stream','Cache-Control':'no-cache'}).end(contents);}catch{try{res.writeHead(404,{'Content-Type':'text/html; charset=utf-8'}).end(await readFile(path.join(root,'404.html')));}catch{res.writeHead(404).end('Not found');}}
});
server.listen(4173,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:4173'));
