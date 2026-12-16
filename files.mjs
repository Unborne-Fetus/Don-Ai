import {classify,clip,TEXT_LIMIT} from './core.mjs';
let ocr;
async function screenshot(file, progress) {
  let url=URL.createObjectURL(file);
  try{
    const im=new Image(); im.src=url;
    await im.decode();
    const scale=Math.min(1,3000/Math.max(im.naturalWidth,im.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(im.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(im.naturalHeight*scale));
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(im,0,0,canvas.width,canvas.height);
    const input = await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!input)throw Error('This image could not be prepared.');
    if(!ocr){
      progress('Loading screenshot text reader…');
      const {createWorker}=await import('https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/+esm');
      ocr=await createWorker('eng',1,{
        workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js',
        corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',
        langPath:'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int',
      });
    }
    progress('Reading text from screenshot…');
    const {data}=await ocr.recognize(input);
    return data.text;
  } finally {URL.revokeObjectURL(url);}
}
async function pdf(file, progress) {
  const pdfjs=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs';
  const doc=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,enableXfa:false}).promise;
  try{
    let text='', i=1;
    for(;i<=Math.min(doc.numPages,80)&&text.length<TEXT_LIMIT;i++){
      progress('Reading PDF page '+i+'…');
      const page=await doc.getPage(i);
      const {items}=await page.getTextContent();
      const s=items.map(x=>x.str?(x.str+(x.hasEOL?'\n':' ')):'').join('').trim();
      if(s) text+='\n[Page '+i+']\n'+s;
      page.cleanup();
    }
    if(!text.trim())throw Error('This PDF has no selectable text. For scanned pages, attach a screenshot.');
    return {text,partial:i<=doc.numPages};
  } finally {await doc.destroy();}
}
async function docx(file){
  const {ZipReader,BlobReader,TextWriter}=await import('https://cdn.jsdelivr.net/npm/@zip.js/zip.js@2.7.62/+esm');
  const zip=new ZipReader(new BlobReader(file),{useWebWorkers:false});
  try{
    const entries=await zip.getEntries();
    const entry=entries.find(e=>e.filename==='word/document.xml');
    if(!entry||entry.uncompressedSize>5_000_000)throw Error('The Word document body is missing or too large to expand.');
    const xml=await entry.getData(new TextWriter(),{checkSignature:true});
    if(/<!DOCTYPE/i.test(xml))throw Error('Unsupported document structure.');
    const tree=new DOMParser().parseFromString(xml,'application/xml');
    const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    return Array.from(tree.getElementsByTagNameNS(ns,'p'),p=>Array.from(p.getElementsByTagNameNS(ns,'t'),n=>n.textContent).join('')).join('\n');
  } finally{await zip.close();}
}
export async function readAttachment(file, progress=()=>{}){
  const kind=classify(file);
  const raw=kind==='image'?await screenshot(file,progress):kind==='pdf'?await pdf(file,progress):kind==='docx'?await docx(file):await file.text();
  const {text,partial=false}=typeof raw==='string'?{text:raw}:raw;
  return {name:file.name,kind,partial:partial||text.trim().length>TEXT_LIMIT,text:clip(text)};
}
