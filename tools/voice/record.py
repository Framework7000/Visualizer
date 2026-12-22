"""Records every sentence with the Kokoro voice "af_heart" (Apache 2.0) and packs them as MP3.

  pip install kokoro-onnx soundfile    # plus ffmpeg
  python3 record.py sentences.json kokoro-v1.0.onnx voices-v1.0.bin cache/ ../../public/voice/
Finished sentences stay in cache/, so running it again only records new ones.
"""
import collections, hashlib, json, os, subprocess, sys
import numpy as np, soundfile as sf

src, model, voices, cache, out = sys.argv[1:6]
packs = json.load(open(src)); os.makedirs(cache, exist_ok=True); os.makedirs(out, exist_ok=True)
key = lambda t: hashlib.sha1(t.encode()).hexdigest()[:16]
count = collections.Counter(t for v in packs.values() for t in v)
todo = [t for t in count if not os.path.exists(f'{cache}/{key(t)}.mp3')]
part, parts = map(int, os.environ.get('PART', '0/1').split('/'))  # PART=0/2 and PART=1/2 share the work
todo = todo[part::parts]
print(len(count), 'sentences,', len(todo), 'to record', flush=True)
if todo:
    from kokoro_onnx import Kokoro
    k = Kokoro(model, voices)
    for n, t in enumerate(todo):
        a, rate = k.create(t, voice='af_heart', speed=1.0, lang='en-us')
        loud = np.abs(a) > 0.012  # cut the silence around the sentence
        i = np.flatnonzero(loud)
        if len(i): a = a[max(0, i[0] - rate // 40): i[-1] + rate // 12]
        a = a * (0.09 / max(1e-4, np.sqrt(np.mean(a[np.abs(a) > 0.01] ** 2))))  # same loudness everywhere
        a = np.clip(a, -0.98, 0.98)
        f = rate // 60; a[:f] *= np.linspace(0, 1, f); a[-f:] *= np.linspace(1, 0, f)
        sf.write(f'{cache}/{key(t)}.wav', a, rate)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{cache}/{key(t)}.wav', '-ac', '1', '-b:a', '40k', '-write_xing', '0', '-id3v2_version', '0', '-map_metadata', '-1', f'{cache}/{key(t)}.tmp.mp3'], check=True)
        os.replace(f'{cache}/{key(t)}.tmp.mp3', f'{cache}/{key(t)}.mp3'); os.remove(f'{cache}/{key(t)}.wav')
        if n % 50 == 0: print(n, t, flush=True)
if parts > 1: sys.exit()
# Sentences used by 3 or more programs, and those for learners' own code, share one pack.
common = {t for t, n in count.items() if n > 2} | set(packs['own'])
files = {'common': sorted(common), **{p: [t for t in v if t not in common] for p, v in packs.items() if p != 'own'}}
index = []
for name, texts in files.items():
    at = 0
    if not texts: continue
    with open(f'{out}/{name}.mp3', 'wb') as f:
        for t in texts:
            b = open(f'{cache}/{key(t)}.mp3', 'rb').read(); f.write(b)
            index.append({'text': t, 'pack': name, 'at': at, 'size': len(b)}); at += len(b)
seen, rows = set(), []
for r in index:
    if r['text'] not in seen: seen.add(r['text']); rows.append(r)
open(f'{out}/index.json', 'w').write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in rows) + '\n]\n')
print('packs', len(files), 'bytes', sum(os.path.getsize(f'{out}/{f}') for f in os.listdir(out)))
