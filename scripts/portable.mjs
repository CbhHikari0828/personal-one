import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const read = path => readFileSync('dist/'+path, 'utf8')
const data = (path,mime) => 'data:'+mime+';base64,'+readFileSync('dist/'+path).toString('base64')
let html = read('index.html')
const sky = data('range.png','image/png')
html = html.replace('/sakura.svg', data('sakura.svg','image/svg+xml'))
html = html.replace(/<script type="module" crossorigin src="\/([^"]+)"><\/script>/, (_,path)=>{
  const bundle=read(path).replaceAll('/range.png',sky).replace(/<\/script/gi,'<\\/script')
  return '<script type="module">\n'+bundle+'\n</script>'
})
html = html.replace(/<link rel="stylesheet" crossorigin href="\/([^"]+)">/, (_,path)=>{
  const css=read(path).replace(/url\(["']?\/range\.png["']?\)/,'none')
  return '<style>'+css+'</style>'
})
const licenses=read('Three-LICENSE.txt')
html = html.replace('</head>',()=>'<script type="text/plain" id="licenses">'+licenses+'</script></head>')
if (html.includes('"/assets/') || !html.includes(sky)) throw new Error('Missing inline assets')
mkdirSync('demo',{recursive:true})
writeFileSync('demo/Haru.html',html)
console.log('Offline demo ready in demo/Haru.html')
