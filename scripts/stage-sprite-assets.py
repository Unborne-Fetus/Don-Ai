"""Stage pinned first-party-on-Pages sprite model files; no runtime dependency."""
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha1
from pathlib import Path
import shutil
import subprocess

REV = 'b0ba29f8994082ab1af89351bcce9f2d86919269'
BASE = 'https://raw.githubusercontent.com/AnticPan/mini-pixel-art/' + REV + '/'
ASSETS = {
    'm-p2.bin': ('docs/models/m-p2.bin', 17420608, '30ec0946651c53dd9b8076e6712f64c71ed85df7'),
    'm-p2.json': ('docs/models/m-p2.json', 10133, '336bc5ab48177b8e5aa510e02edd03fd3fcc4126'),
    'vocab.json': ('docs/models/vocab.json', 192974, '4ea24d069d2ed4ebf2b8cfadfd199f06e2cc3331'),
    'palette.bin': ('docs/models/palette.bin', 12291, '86bca92814e6a1bd302e2af110b807eb3b0b2972'),
    'LICENSE': ('LICENSE', 1065, '75df2bcc0e7030cfe23fa7683d5ef4e272f67fd2'),
    'NOTICE': ('NOTICE', 907, 'e4c79bff46f49965b8661f604bd2a1ec235278e0'),
}

def verify(p, size, digest):
    if not p.is_file() or p.stat().st_size != size:
        return False
    return sha1(('blob %d\0' % size).encode() + p.read_bytes()).hexdigest() == digest

def stage(output, cache):
    dest = output / 'sprite-assets'
    saved = cache / 'don-sprite' / REV
    dest.mkdir(parents=True, exist_ok=True)
    saved.mkdir(parents=True, exist_ok=True)
    def stage_one(item):
        name, (source, size, digest) = item
        p = saved / name
        if not verify(p, size, digest):
            temp = p.with_suffix(p.suffix + '.tmp')
            try:
                subprocess.run(['curl', '--fail', '--silent', '--show-error', '--retry','2',
                                '--max-time','65', '--proto', '=https', '--output', str(temp), BASE + source], check=True)
                if not verify(temp, size, digest):
                    raise ValueError('Pinned sprite asset differs: '+name)
                temp.replace(p)
            finally:
                temp.unlink(missing_ok=True)
        shutil.copyfile(p, dest / name)
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(stage_one, ASSETS.items()))
    print('Staged verified sprite assets: '+ str(sum(row[1] for row in ASSETS.values())) +' bytes', flush=True)

if __name__ == '__main__':
    p = ArgumentParser()
    p.add_argument('--output', type=Path, required=True)
    p.add_argument('--cache', type=Path, required=True)
    args = p.parse_args()
    stage(args.output, args.cache)
