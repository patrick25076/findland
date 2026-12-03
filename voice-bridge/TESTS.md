# Self-test runs

An AI owner answers the assistant's call over the bridge's own audio path (`harness/simulate.py`).
One thing is changed at a time. The "change" column says what was different from the row above.

- first audio: seconds from pickup to the assistant's first sound
- spoke over: times the assistant talked over the owner (started while the owner was talking or pausing
  mid-answer, or kept talking more than 1.5 s after the owner started)
- cut own: times the assistant's own sentence was cut in the middle
- gap: seconds from the owner's last word to the assistant's first, median / worst
- a run is clean when the right answer is recorded, spoke over is 0, cut own is 0 (1 allowed when the owner
  talks over it), first audio is within 1.5 s (or 1 s after the owner's hello), median gap up to 1.5 s,
  worst gap up to 2.5 s, and the model never stalled

| time (UTC) | change | owner | model | first audio s | spoke over | cut own | gap s | recorded | verdict |
|---|---|---|---|---|---|---|---|---|---|
