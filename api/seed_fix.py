#!/usr/bin/env python3
"""Fix remaining: attendance, announcements, homework."""
import json, random
from urllib.request import urlopen, Request
from urllib.error import HTTPError
from urllib.parse import urlencode

BASE   = "http://localhost:8000/api"
TOKEN  = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2OGRlYTkxNWEwYjIyMTViYjljMDBhZDIiLCJpYXQiOjE3ODA0NjU3MDEsImV4cCI6MTc4MTA3MDUwMX0.VVdeauN3Rg0HlJn3YIftpJUCBuMGDH53v03To76mEwk"
BRANCH = "698a1b39119c50f2856fe3ee"
CLASS_G7   = "69f33f42b76853b1af1936b4"
CLASS_G8   = "69f33f4cb76853b1af1936bc"

STUDENTS_G8 = [
    {"_id":"69f343edf183a85f3702c2a7","name":"Aamir. V. M","admissionNo":"STD820260001"},
    {"_id":"69f343edf183a85f3702c2ab","name":"Awwab Subair","admissionNo":"STD820260002"},
    {"_id":"69f343edf183a85f3702c2af","name":"Muhammed Noshin","admissionNo":"STD820260003"},
    {"_id":"69f343eef183a85f3702c2b3","name":"Yaseen Niyas","admissionNo":"STD820260004"},
    {"_id":"69f343eef183a85f3702c2b7","name":"Filza Thotingal","admissionNo":"STD820260005"},
    {"_id":"69f343eef183a85f3702c2bb","name":"Thamanna Naseem","admissionNo":"STD820260006"},
]
STUDENTS_G7 = [
    {"_id":"69f343e9f183a85f3702c276","name":"MEHREEN. V. M","admissionNo":"STD720260002"},
    {"_id":"69f343eaf183a85f3702c27a","name":"FATHIMA MUHSIN","admissionNo":"STD720260003"},
    {"_id":"69f343eaf183a85f3702c27e","name":"HANAN MAHAMOOD","admissionNo":"STD720260004"},
    {"_id":"69f343eaf183a85f3702c282","name":"FAIHA ABDUL HAKKIM","admissionNo":"STD720260005"},
    {"_id":"69f343eaf183a85f3702c286","name":"NASHAAT NAJEEB","admissionNo":"STD720260006"},
    {"_id":"69f343ebf183a85f3702c28a","name":"JEZA KASIM","admissionNo":"STD720260007"},
]

# Subject IDs (just fetched via GET — using known codes from previous seed)
# Let's fetch them
H = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}

def get_json(path):
    url = f"{BASE}/{path}&branchId={BRANCH}" if "?" in path else f"{BASE}/{path}?branchId={BRANCH}"
    req = Request(url, headers=H)
    with urlopen(req, timeout=15) as r: return json.loads(r.read())

def post(path, body, branch_in_query=True):
    qs = f"?branchId={BRANCH}" if branch_in_query else ""
    req = Request(f"{BASE}/{path}{qs}", json.dumps(body).encode(), H, method="POST")
    try:
        with urlopen(req, timeout=15) as r: return json.loads(r.read())
    except HTTPError as e:
        d = json.loads(e.read()); print(f"  !! {path}: {d.get('message','')}"); return d

def ok(r): return r.get("success", False)

# Fetch subjects
subj_data = get_json("subjects?limit=50")
raw = subj_data.get("data",[])
subjs = raw if isinstance(raw, list) else raw.get("subjects", [])
S = {f"{s['code']}": s["_id"] for s in subjs}
# Map by code+classIds combination for convenience
S_BY_CODE_CLASS = {}
for s in subjs:
    for cid in s.get("classIds",[]):
        S_BY_CODE_CLASS[f"{s['code']}_{cid}"] = s["_id"]
print(f"Loaded {len(subjs)} subjects: {[s['code'] for s in subjs]}")

# ─── ATTENDANCE (branchId via query param) ────────────────────────────────
print("\n[4] Attendance...")
random.seed(42)
for date, cid, section, npresent in [
    ("2026-06-01",CLASS_G8,"STD 8",5),("2026-06-02",CLASS_G8,"STD 8",6),
    ("2026-06-03",CLASS_G8,"STD 8",4),("2026-05-28",CLASS_G8,"STD 8",5),
    ("2026-05-27",CLASS_G8,"STD 8",6),("2026-05-26",CLASS_G8,"STD 8",5),
    ("2026-06-01",CLASS_G7,"STD 7",5),("2026-06-02",CLASS_G7,"STD 7",6),
    ("2026-06-03",CLASS_G7,"STD 7",4),("2026-05-28",CLASS_G7,"STD 7",4),
    ("2026-05-27",CLASS_G7,"STD 7",5),("2026-05-26",CLASS_G7,"STD 7",6),
]:
    students = STUDENTS_G8 if cid == CLASS_G8 else STUDENTS_G7
    recs = [{"studentId":s["_id"],"status":"present" if i<npresent else ("late" if i==npresent else "absent")}
            for i,s in enumerate(students)]
    r = post("attendance", {"date":date,"classId":cid,"section":section,"academicYear":"2026-27","records":recs})
    print(f"  ✓ {date} {section}" if ok(r) else f"  - {date} {section}: {r.get('message','')}")

# ─── ANNOUNCEMENTS ────────────────────────────────────────────────────────
print("\n[5] Announcements...")
for ann in [
    {"title":"Welcome Back – Academic Year 2026-27",
     "message":"Dear Parents, we warmly welcome you back to Friends Center Manama for AY 2026-27. Classes commence June 1. Please ensure students are in proper uniform.",
     "type":"general","priority":"high","targetScope":"branch",
     "targetRoles":["all"],"targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"],"expiresAt":"2026-07-01T00:00:00.000Z"},
    {"title":"First Term Exam Schedule",
     "message":"First Term Exams are scheduled May 1–15, 2026. Hall tickets must be collected from the office. Students should revise all covered chapters.",
     "type":"academic","priority":"high","targetScope":"branch",
     "targetRoles":["all"],"targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"],"expiresAt":"2026-05-16T00:00:00.000Z"},
    {"title":"Eid Al-Adha Holiday Notice",
     "message":"School will be closed June 15–20, 2026 for Eid Al-Adha. Classes resume June 21. Eid Mubarak to all!",
     "type":"event","priority":"normal","targetScope":"branch",
     "targetRoles":["all"],"targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"],"expiresAt":"2026-06-21T00:00:00.000Z"},
    {"title":"Fee Payment Reminder – June 2026",
     "message":"Monthly fee for June 2026 is due by June 10. Late payments attract a penalty. Please pay at the school office.",
     "type":"general","priority":"normal","targetScope":"branch",
     "targetRoles":["all"],"targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"],"expiresAt":"2026-06-15T00:00:00.000Z"},
    {"title":"Annual Sports Day – June 25",
     "message":"Friends Center Annual Sports Day on June 25, 2026. All students participate. Parents are cordially invited.",
     "type":"event","priority":"normal","targetScope":"branch",
     "targetRoles":["all"],"targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"],"expiresAt":"2026-06-26T00:00:00.000Z"},
    {"title":"Parent-Teacher Meeting – July 5",
     "message":"Parent-Teacher meeting July 5, 2026, 9 AM–12 PM. Please bring your child's report card. Attendance is mandatory.",
     "type":"general","priority":"high","targetScope":"branch",
     "targetRoles":["all"],"targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"],"expiresAt":"2026-07-06T00:00:00.000Z"},
    {"title":"Class Test – June 5, 2026",
     "message":"A class test will be conducted on June 5, 2026 for all classes. Syllabus: chapters covered in May 2026.",
     "type":"academic","priority":"urgent","targetScope":"branch",
     "targetRoles":["all"],"targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"],"expiresAt":"2026-06-06T00:00:00.000Z"},
]:
    r = post("announcements", ann, branch_in_query=False)
    print(f"  ✓ {ann['title'][:55]}" if ok(r) else f"  - {ann['title'][:40]}: {r.get('message','')}")

# ─── HOMEWORK (needs className + subjectName, no branchId in body) ────────
print("\n[6] Homework...")
for subcode, cid, cname, hw_title, hw_desc, date, due in [
    ("ISLG7",CLASS_G7,"STD 7","Memorise Surah Al-Mulk (v1-10)","Read translation and write meaning of each verse in notebook.","2026-06-03","2026-06-07"),
    ("ENGG7",CLASS_G7,"STD 7","Essay: My Ideal School","Write a 200-word essay. Use proper paragraphs and grammar.","2026-06-03","2026-06-08"),
    ("MTHG7",CLASS_G7,"STD 7","Chapter 5 – Exercise 5.3","Solve all problems showing full working.","2026-06-01","2026-06-05"),
    ("ISLG8",CLASS_G8,"STD 8","Learn Daily Duas","Memorise duas for entering/leaving house, before eating, before sleeping.","2026-06-02","2026-06-09"),
    ("ENGG8",CLASS_G8,"STD 8","Reading Practice – Chapter 4","Read chapter 4 aloud twice and answer comprehension questions on page 38.","2026-06-03","2026-06-06"),
    ("MTHG8",CLASS_G8,"STD 8","Chapter 3 – Exercise 3.4","Solve all problems in Exercise 3.4. Show full working.","2026-06-03","2026-06-06"),
    ("SCIG8",CLASS_G8,"STD 8","Science Project: Water Cycle Diagram","Draw and label the water cycle diagram. Include evaporation, condensation, precipitation.","2026-05-28","2026-06-04"),
    ("ARAG7",CLASS_G7,"STD 7","Arabic Handwriting Practice","Copy the paragraph on page 42 of the Arabic textbook three times.","2026-06-01","2026-06-04"),
]:
    # Map code to subjectId
    # codes were stored as ISL+G7 => ISLG7 etc.
    sid = S.get(subcode)
    sname = subcode[:3]  # ISL, ENG, MTH etc.
    body = {"classId":cid,"className":cname,"title":hw_title,"description":hw_desc,
            "date":date,"dueDate":due,"subjectName":sname}
    if sid: body["subjectId"] = sid
    r = post("homework", body, branch_in_query=False)
    print(f"  ✓ {hw_title[:50]}" if ok(r) else f"  - {hw_title[:40]}: {r.get('message','')}")

print("\n✅ Fix seed complete!")
