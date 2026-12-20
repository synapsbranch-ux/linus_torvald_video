#!/usr/bin/env python3
"""Record the voice-over in takes (groups of script lines), with character-level timestamps.

Needs ELEVEN_LABS_API in the environment. Every take is recorded once per variant in script.json ("a", "b")
into audio/vo/v2/take<k><variant>.mp3 + .json. A file that already exists is skipped, so a retake is: delete
it and run again (or pass the take numbers: tools/vo.py 2 5).
Lines are recorded a few at a time because single sentences come out slower and more theatrical;
tools/timeline.py cuts the takes back into lines at the pauses.
"""
import os, sys, json, base64, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = json.load(open(os.path.join(ROOT, 'script.json')))
OUT = os.path.join(ROOT, 'audio', 'vo', 'v2'); os.makedirs(OUT, exist_ok=True)
T = {l['id']: l['text'] for l in S['lines']}
want = set(int(x) for x in sys.argv[1:])
for k, ids in enumerate(S['takes'], 1):
  for v in S.get('variants', ['']):
    base = os.path.join(OUT, f'take{k}{v}')
    if (want and k not in want) or (not want and os.path.exists(base + '.mp3')): continue
    prev = ' '.join(T[i] for i in S['takes'][k - 2]) if k > 1 else None
    nxt = ' '.join(T[i] for i in S['takes'][k]) if k < len(S['takes']) else None
    body = {'text': ' '.join(T[i] for i in ids), 'model_id': S['voice']['model'], 'voice_settings': S['voice']['settings']}
    if prev: body['previous_text'] = prev
    if nxt: body['next_text'] = nxt
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{S['voice']['voice_id']}/with-timestamps?output_format=mp3_44100_128",
                                 data=json.dumps(body).encode(), headers={'xi-api-key': os.environ['ELEVEN_LABS_API'], 'Content-Type': 'application/json'})
    try: d = json.load(urllib.request.urlopen(req, timeout=180))
    except urllib.error.HTTPError as e: sys.exit(f"take {k}{v}: HTTP {e.code} {e.read()[:300]}")
    open(base + '.mp3', 'wb').write(base64.b64decode(d['audio_base64']))
    json.dump(dict(lines=ids, alignment=d['alignment']), open(base + '.json', 'w'))
    print('take', f'{k}{v}', ids, round(d['alignment']['character_end_times_seconds'][-1], 2), 's')
