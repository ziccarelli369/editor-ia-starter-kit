import json
import sys

from scenedetect import AdaptiveDetector, ContentDetector, detect

video, *opts = sys.argv[1:]
kw = dict(o.split('=') for o in opts)
kind = kw.pop('detector', 'content')
args = {k: float(v) if '.' in v else int(v) for k, v in kw.items()}
det = ContentDetector(**args) if kind == 'content' else AdaptiveDetector(**args)
print(json.dumps([s[0].seconds for s in detect(video, det)[1:]]))
