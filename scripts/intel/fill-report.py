# Puts the formatted answers of the 20 questions into tasks/intel1.md where the word ANSWERS stands alone on a line.
#   python3 scripts/intel/fill-report.py <answers.md>
import sys

answers = open(sys.argv[1]).read().strip()
path = "tasks/intel1.md"
doc = open(path).read()
if "\nANSWERS\n" in doc:
    open(path, "w").write(doc.replace("\nANSWERS\n", "\n" + answers + "\n"))
    print("filled")
else:
    print("no ANSWERS line")
