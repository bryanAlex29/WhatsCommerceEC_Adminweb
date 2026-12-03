// Owner-approved background-only adaptation. Keeps original canvas, composition and RGB colors.
// Uses the already installed Edge + playwright-core; no new image dependency or network.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'

const source=new URL('../src/assets/whatscommerce-logo.png',import.meta.url)
const target=new URL('../src/assets/whatscommerce-logo-transparent.png',import.meta.url)
const original=await readFile(source)
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true})
try{
 const page=await browser.newPage()
 const result=await page.evaluate(async encoded=>{
  const image=new Image();image.src=`data:image/png;base64,${encoded}`;await image.decode()
  const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw new Error('Canvas unavailable')
  ctx.drawImage(image,0,0);const frame=ctx.getImageData(0,0,canvas.width,canvas.height),pixels=frame.data
  const n=canvas.width*canvas.height,visited=new Uint8Array(n),queue=new Uint32Array(n);let start=0,end=0,removed=0
  const background=i=>{const k=i*4,min=Math.min(pixels[k],pixels[k+1],pixels[k+2]),max=Math.max(pixels[k],pixels[k+1],pixels[k+2]);return min>=225&&max-min<=28}
  const visit=i=>{if(!visited[i]&&background(i)){visited[i]=1;queue[end++]=i}}
  for(let x=0;x<canvas.width;x++){visit(x);visit((canvas.height-1)*canvas.width+x)}
  for(let y=0;y<canvas.height;y++){visit(y*canvas.width);visit(y*canvas.width+canvas.width-1)}
  while(start<end){const i=queue[start++],x=i%canvas.width;pixels[i*4+3]=0;removed++
   if(x>0)visit(i-1);if(x<canvas.width-1)visit(i+1);if(i>=canvas.width)visit(i-canvas.width);if(i<n-canvas.width)visit(i+canvas.width)
  }
  // Enclosed whites are kept, including the shop awning/cart and EC lettering.
  ctx.putImageData(frame,0,0)
  return{data:canvas.toDataURL('image/png').split(',')[1],width:canvas.width,height:canvas.height,removed,total:n}
 },original.toString('base64'))
 assert(result.removed>result.total*.5&&result.removed<result.total*.95)
 await writeFile(target,Buffer.from(result.data,'base64'))
 assert.deepEqual(await readFile(source),original,'Original logo must not change')
 console.log(`TRANSPARENT_LOGO_OK canvas=${result.width}x${result.height} exteriorBackgroundRemoved=true interiorWhitesPreserved=true originalUnchanged=true`)
}finally{await browser.close()}
