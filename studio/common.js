$('logo').innerHTML=brandLogo()
const favicon=document.createElement('link')
favicon.rel='icon'
favicon.href='data:image/svg+xml,'+encodeURIComponent(brandLogo())
document.head.append(favicon)

const base=[[0,3,6],[1,4,8],[2,3,7]]
$('filters').innerHTML=[2,4,16].map(n=>{
 const steps=Array.from({length:n},(_,i)=>i/(n-1)).join(' ')
 return '<filter id="tones'+n+'" color-interpolation-filters="sRGB"><feComponentTransfer>'+
  ['R','G','B'].map(c=>'<feFunc'+c+' type="discrete" tableValues="'+steps+'"/>').join('')+
  '</feComponentTransfer></filter>'
}).join('')

const phoneCSS=document.createElement('style')
phoneCSS.textContent=phoneStyle()
document.head.append(phoneCSS)
