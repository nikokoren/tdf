"""Build the standalone review board without downloading any private results."""
import json
from bundle import bundle, here

bundle('review.html', here.parent / 'Flamme-Rouge-review.html',
       json.loads((here / 'review-schedule.json').read_text()),
       STYLE=(here / 'review.css').read_text(),
       CASES=(here / 'fictional.js').read_text() + (here / 'cases.js').read_text(),
       REVIEW=(here / 'review.js').read_text())
