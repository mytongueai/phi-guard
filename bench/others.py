# Runs other tools over the same texts: python bench/others.py presidio|openmed|openai bench/out/cases.jsonl bench/out/people.json out.jsonl
# Each tool is counted three ways, the same for all of them:
#   as it comes            everything it finds with its own settings
#   same list              only its finds of people, phones and Social Security numbers, plus every patient's names, phones, IDs and birth dates looked up word for word
#   same list and schedule the same, plus every first and last name on today's schedule
import json, re, sys
tool, cases, people, out = sys.argv[1:5]
MONTHS = "January February March April May June July August September October November December".split()
P = json.load(open(people)); C = [json.loads(l) for l in open(cases)]
def values(p):
    (a, b, c), (y, m, d) = p["phone"], p["dob"]
    return [p["first"] + " " + p["last"], p["last"] + ", " + p["first"], a + b + c, f"{a}-{b}-{c}", f"({a}) {b}-{c}", f"{a}.{b}.{c}", p["ssn"], p["member"], p["chart"],
            f"{m:02}/{d:02}/{y}", f"{m}/{d}/{y}", f"{y}-{m:02}-{d:02}", f"{MONTHS[m - 1]} {d}, {y}"]
LISTED = sorted({v.lower() for p in P for v in values(p)})
# The rule Presidio's own deny list uses: the whole word, in large or small letters.
def look_up(text, words):
    low = text.lower(); return [m.span() for w in words if w in low for m in re.finditer(r"(?<!\w)" + re.escape(w) + r"(?!\w)", low)]
if tool == "presidio":
    from presidio_analyzer import AnalyzerEngine
    from presidio_analyzer.nlp_engine import NlpEngineProvider
    nlp = NlpEngineProvider(nlp_configuration={"nlp_engine_name": "spacy", "models": [{"lang_code": "en", "model_name": "en_core_web_lg"}]}).create_engine()
    engine = AnalyzerEngine(nlp_engine=nlp, supported_languages=["en"]); NAME = "Presidio"; JOB = {"PERSON", "PHONE_NUMBER", "US_SSN"}
    find = lambda t: [(s.start, s.end, s.entity_type) for s in engine.analyze(text=t, language="en")]
if tool == "openmed":
    from openmed import ModelLoader, extract_pii  # the large model its own guide uses for this job; its small one is the default
    loader = ModelLoader()
    NAME = "OpenMed"; JOB = {"first_name", "last_name", "phone_number", "ssn"}
    find = lambda t: [(e.start, e.end, e.label.lower()) for e in extract_pii(t, model_name="OpenMed/OpenMed-PII-SuperClinical-Large-434M-v1", use_smart_merging=True, loader=loader).entities]
if tool == "openai":
    from opf import OPF
    engine = OPF(device="cpu"); NAME = "OpenAI Privacy Filter"; JOB = {"private_person", "private_phone"}  # it has no label of its own for Social Security numbers
    find = lambda t: [(s.start, s.end, s.label) for s in engine.redact(t).detected_spans]
seen = {}
with open(out, "w") as f:
    for c in C:
        t = c["text"]; got = find(t); x = look_up(t, LISTED); day = look_up(t, {n.lower() for p in c["day"] for n in p})
        for g in got: seen[g[2]] = seen.get(g[2], 0) + 1
        job = [g[:2] for g in got if g[2] in JOB] + x
        for way, spans in ((", as it comes", [g[:2] for g in got]), (", same list", job), (", same list and schedule", job + day)):
            f.write(json.dumps({"tool": NAME + way, "id": c["id"], "spans": spans}) + "\n")
print(NAME, "labels found:", seen)
