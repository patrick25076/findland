# Turns the output of ask.mts --live --full into the short list in tasks/intel1.md: each question, its time, its first two tips.
#   python3 scripts/intel/format-answers.py <ask output> <answers.md>
import re
import sys

out = []
n = 0
tips = 0
for line in open(sys.argv[1]).read().split("\n"):
    if line.startswith("Q: "):
        n += 1
        tips = 0
        out.append(f"\n**{n}. {line[3:]}**")
    elif re.match(r"^   [0-9.]+ ms", line):
        m = re.match(r"^   ([0-9.]+) ms \(lookup on the server ([0-9.]+) ms\), (\d+) tips", line)
        thin = " Marked thin." if "THIN" in line else ""
        out.append(f"{round(float(m.group(1)))} ms from this machine, {m.group(2)} ms lookup on the server, {m.group(3)} tips.{thin}")
    elif line.startswith("   - ") and tips < 2:
        tips += 1
        out.append(f"- {line[5:]}")
    elif line.startswith("     ") and out and out[-1].startswith("- "):
        out.append(f"  ({line.strip()})")
    elif line.startswith("lookups:"):
        out.append("\n" + line)
open(sys.argv[2], "w").write("\n".join(out))
