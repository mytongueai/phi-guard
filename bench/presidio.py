# Runs Microsoft Presidio over the same texts, three ways: as it comes, as it comes plus the patient list, and set up for this job
# (only the detectors for people, phones and Social Security numbers, plus a list with names, phones, IDs and birth dates).
import json, sys
from presidio_analyzer import AnalyzerEngine, PatternRecognizer
from presidio_analyzer.nlp_engine import NlpEngineProvider
MODEL = "en_core_web_lg"  # the model Presidio uses when you do not pick one
MONTHS = "January February March April May June July August September October November December".split()
cases, people, out = sys.argv[1:4]
nlp = NlpEngineProvider(nlp_configuration={"nlp_engine_name": "spacy", "models": [{"lang_code": "en", "model_name": MODEL}]}).create_engine()
engine = AnalyzerEngine(nlp_engine=nlp, supported_languages=["en"])
P = json.load(open(people))
def phones(p):
    a, b, c = p["phone"]
    return [a + b + c, f"{a}-{b}-{c}", f"({a}) {b}-{c}", f"{a}.{b}.{c}"]
def births(p):
    y, m, d = p["dob"]
    return [f"{m:02}/{d:02}/{y}", f"{m}/{d}/{y}", f"{y}-{m:02}-{d:02}", f"{MONTHS[m - 1]} {d}, {y}"]
names = [n for p in P for n in (p["first"] + " " + p["last"], p["last"] + ", " + p["first"])]
values = [v for p in P for v in (*phones(p), p["ssn"], p["member"], p["chart"])]
dates = sorted({v for p in P for v in births(p)})
listed = [PatternRecognizer(supported_entity="PERSON", deny_list=names), PatternRecognizer(supported_entity="LISTED", deny_list=values)]
born = PatternRecognizer(supported_entity="LISTED", deny_list=dates)
JOB = {"PERSON", "PHONE_NUMBER", "US_SSN"}
with open(out, "w") as f:
    for line in open(cases):
        c = json.loads(line); r = engine.analyze(text=c["text"], language="en")
        find = lambda recs: [(s.start, s.end) for rec in recs for s in rec.analyze(c["text"], rec.supported_entities, None)]
        every, x = [(s.start, s.end) for s in r], find(listed)
        job = [(s.start, s.end) for s in r if s.entity_type in JOB] + x + find([born])
        f.write(json.dumps({"id": c["id"], "default": every, "list": every + x, "job": job}) + "\n")
