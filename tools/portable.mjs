import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
const read = file => readFileSync(file,'utf8')
const dataUrl = (file,mime)=>'data:'+mime+';base64,'+readFileSync(file).toString('base64')
let html = read('dist/index.html')
html=html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/,(_,path)=>{
  const js=read('dist/'+path).replace(/<\/script/gi,'<\\/script')
  return '<script type="module">'+js+'</script>'
})
const code=html.match(/<script type="module">([\s\S]+?)<\/script>/)[1]
const digest=createHash('sha256').update(code).digest('base64')
html=html.replace("default-src 'self';","default-src 'none'; script-src 'sha256-"+digest+"'; font-src data:;")
  .replace("connect-src 'self'","connect-src 'none'")
  .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/,(_,path)=>{
    const css=read('dist/'+path).replace(/url\(\.\/([^)]+)\)/g,(_,font)=>'url('+dataUrl('dist/assets/'+font,'font/woff2')+')')
    return '<style>'+css+'</style>'
  })
  .replace(/href="(\.\/assets\/[^"]+\.svg)"/,(_,path)=>'href="'+dataUrl('dist/'+path,'image/svg+xml')+'"')
const notices = ['NOTICES.md','licenses/wordfreq.md','licenses/Inter.txt','licenses/PlayfairDisplay.txt','licenses/Lucide.txt'].map(read).join('\n\n')
html+='\n<!--\n'+notices.replaceAll('--','—')+'\n-->\n'
mkdirSync('release',{recursive:true})
writeFileSync('release/MovaFlip.html',html)
