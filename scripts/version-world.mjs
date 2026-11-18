import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const base=new URL('../dist/worlds/seomyeon/',import.meta.url);
const names=['index.html',...readdirSync(new URL('css/',base)).filter(f=>/\.css$/.test(f)).sort().map(f=>'css/'+f),...readdirSync(new URL('js/',base)).filter(f=>/\.m?js$/.test(f)).sort().map(f=>'js/'+f)];
const clean=text=>text.replace(/\?v=[a-f0-9]{12}/g,'');
const hash=createHash('sha256');
for(const name of names)hash.update(name).update(clean(readFileSync(new URL(name,base),'utf8')));
const version=hash.digest('hex').slice(0,12);
for(const name of names){
 let text=clean(readFileSync(new URL(name,base),'utf8'));
 if(/\.m?js$/.test(name))text=text.replace(/(['"])(\.\.?\/[^'"?]+\.m?js)\1/g,`$1$2?v=${version}$1`);
 if(name==='index.html')text=text.replace(/((?:src|href)="(?:js|css)\/[^"?]+\.(?:js|css))"/g,`$1?v=${version}"`);
 writeFileSync(new URL(name,base),text);
}
console.log('Versioned static world assets:',version);
