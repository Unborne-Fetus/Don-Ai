"""Stage a same-origin Pages site without committing large model weights."""
from pathlib import Path
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tarfile

ROOT = Path(__file__).resolve().parents[1]
CONFIG = json.loads((ROOT / 'scripts/pages-models.json').read_text())
PART_SIZE = 16 * 1024 * 1024
MAX_SITE_SIZE = 950_000_000
MODEL_METADATA = ('config.json', 'generation_config.json', 'tokenizer.json', 'tokenizer_config.json')
RUNTIME_FILES = ('transformers.min.js','ort-wasm-simd-threaded.jsep.wasm','ort-wasm-simd-threaded.jsep.mjs')


def fetch(url, target, digest=None, algo='sha256', size=None):
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists():
        part=target.with_name(target.name+'.download')
        subprocess.run(['curl','--fail','--silent','--show-error','--location','--retry','2',
                        '--connect-timeout','20','--max-time','300',url,'--output',str(part)],check=True)
        part.replace(target)
    if size and target.stat().st_size != size:
        target.unlink(missing_ok=True)
        raise ValueError('Asset size mismatch: '+url)
    if digest:
        with target.open('rb') as f:
            h=hashlib.file_digest(f,algo)
        value=base64.b64encode(h.digest()).decode() if algo=='sha512' else h.hexdigest()
        if value != digest:
            target.unlink(missing_ok=True)
            raise ValueError('Asset signature mismatch: '+url)
    return target


def stage_model(model, cache, output):
    dest=output/'models'/model['repo']
    dest.mkdir(parents=True,exist_ok=True)
    src='https://huggingface.co/'+model['repo']+'/resolve/'+model['revision']+'/'
    for filename in MODEL_METADATA:
        shutil.copyfile(fetch(src+filename,cache/model['revision']/filename),dest/filename)
    weights=fetch(src+'onnx/'+model['weights'],cache/model['name'],model['sha256'],size=model['size'])
    onnx=dest/'onnx'
    onnx.mkdir(parents=True,exist_ok=True)
    entries=[]
    with weights.open('rb') as f:
        while chunk:=f.read(PART_SIZE):
            filename=model['weights']+'.'+f'{len(entries):02}'+'.part'
            (onnx/filename).write_bytes(chunk)
            entries.append({'file':filename,'bytes':len(chunk),'sha256':hashlib.sha256(chunk).hexdigest()})
    assert sum(i['bytes'] for i in entries)==model['size']
    manifest={'model':model['repo'],'revision':model['revision'],'bytes':model['size'],'sha256':model['sha256'],'parts':entries}
    (onnx/(model['weights']+'.parts.json')).write_text(json.dumps(manifest,separators=(',',':'))+'\n')
    print('Pinned and split',model['repo'],model['size'],'bytes',flush=True)


def stage_runtime(cache,output):
    dest=output/'runtime'
    dest.mkdir()
    pinned=CONFIG['runtime']
    tgz=fetch(pinned['url'],cache/'runtime.tgz',pinned['sha512Base64'],'sha512')
    with tarfile.open(tgz,'r:gz') as t:
        for name in RUNTIME_FILES:
            with t.extractfile('package/dist/'+name) as src,(dest/name).open('wb') as target:
                shutil.copyfileobj(src,target)
        with t.extractfile('package/LICENSE') as src,(dest/'LICENSE').open('wb') as target:
            shutil.copyfileobj(src,target)


def stage_parser(cache,output):
    dest=output/'code-tools'
    dest.mkdir()
    sha='NZyJarBfL7nWwIq+FDL6Zp/yHEhePMNnnJ0y3qfieCrmNvYct8uvtiV41UvlSe6apAfk0fY1FbWx+NwfmpvtTg=='
    package=fetch('https://registry.npmjs.org/acorn/-/acorn-8.15.0.tgz',cache/'acorn-8.15.0.tgz',sha,'sha512')
    with tarfile.open(package,'r:gz') as tar:
        for name,source in {'acorn.mjs':'dist/acorn.mjs','LICENSE':'LICENSE'}.items():
            with tar.extractfile('package/'+source) as original,(dest/name).open('wb') as target:
                shutil.copyfileobj(original,target)


def stage_shell(output):
    for source in ROOT.iterdir():
        if source.is_file() and (source.suffix in {'.html','.mjs','.css','.png','.webmanifest'} or source.name=='.nojekyll'):
            shutil.copyfile(source,output/source.name)
    html=(output/'index.html').read_text()
    match=re.search(r'(<script type="module" src="\./)(chat-[a-z0-9]+\.mjs)("></script>)',html)
    if not match:
        raise ValueError('Expected a single standalone chat entry in index.html')
    app=(output/match[2]).read_text()
    version=match[2].removeprefix('chat-').removesuffix('.mjs')
    hosted_app=f'chat-hosted-{version}.mjs'
    hosted_worker=f'worker-hosted-{version}.mjs'
    app,count=re.subn(r"new URL\('\./worker(?:-[a-z0-9]+)?\.mjs(?:\?[^']*)?',import\.meta\.url\)",
                      f"new URL('./{hosted_worker}',import.meta.url)",app)
    if count!=1:
        raise ValueError('Could not select the hosted worker in the app entry')
    (output/hosted_app).write_text(app)
    shutil.copyfile(ROOT/'worker-hosted.mjs',output/hosted_worker)
    (output/'index.html').write_text(html[:match.start(2)]+hosted_app+html[match.end(2):])
    # Cached earlier HTML/entry modules still lead to the same-site runtime.
    for entry in (*output.glob('chat-v*.mjs'),output/'chat-hosted.mjs',output/'app.mjs'):
        entry.write_text(f"import './{hosted_app}';\n")
    for entry in (*output.glob('worker-v*.mjs'),output/'worker.mjs'):
        entry.write_text(f"import './{hosted_worker}';\n")
    shutil.copyfile(ROOT/'scripts/model-notices.txt',output/'model-notices.txt')
    shutil.copyfile(ROOT/'scripts/Apache-2.0.txt',output/'Apache-2.0.txt')


def main():
    cli=argparse.ArgumentParser()
    cli.add_argument('--output',required=True,type=Path)
    cli.add_argument('--cache',required=True,type=Path)
    args=cli.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    if any(args.output.iterdir()):
        raise ValueError('Use an empty output directory to avoid stale files.')
    stage_shell(args.output)
    with ThreadPoolExecutor(max_workers=3) as pool:
        jobs=[pool.submit(stage_runtime,args.cache,args.output)]
        jobs.extend(pool.submit(stage_model,model,args.cache,args.output) for model in CONFIG['models'])
        for j in jobs:j.result()
    subprocess.run([sys.executable,str(ROOT/'scripts/stage-sprite-assets.py'),'--output',str(args.output),'--cache',str(args.cache)],check=True)
    stage_parser(args.cache,args.output)
    total=sum(p.stat().st_size for p in args.output.rglob('*') if p.is_file())
    if total>=MAX_SITE_SIZE:raise ValueError(f'Staged site {total:,} bytes exceeds the conservative Pages cap.')
    print(f'Pages site: {total:,} bytes; same-origin runtime and two model profiles.',flush=True)


if __name__=='__main__':main()
