#!/usr/bin/env python3
"""Demo data seed script for Friends Center Manama branch."""
import json, sys
from urllib.request import urlopen, Request
from urllib.error import HTTPError

BASE = "http://localhost:8000/api"
TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2OGRlYTkxNWEwYjIyMTViYjljMDBhZDIiLCJpYXQiOjE3ODA0NjU3MDEsImV4cCI6MTc4MTA3MDUwMX0.VVdeauN3Rg0HlJn3YIftpJUCBuMGDH53v03To76mEwk"
BRANCH = "698a1b39119c50f2856fe3ee"
ORG    = "69e269d963de99b7272d4dc8"
AY     = "69e2d8b2b71e57cd7ebfd1c1"  # 2026-27

# Class IDs (Friends Center Manama)
CLASS_G7   = "69f33f42b76853b1af1936b4"
CLASS_G8   = "69f33f4cb76853b1af1936bc"
CLASS_HIGH = "69f33f0cb76853b1af193678"

# Division A for G7, G8, HIGHER
DIV_G7_A   = "69f33f61b76853b1af1936da"  # A-HIGHER (reusing closest - actually let me pick correct ones)
# From data: A for HIGHER=69f33f61, B for HIGHER=69f33f6c; A for LOWER=69f33f7b
# Divisions mapped to classes:
# 69f33f90 A -> GRADE1(69f33f14), 69f33f9b B -> GRADE1
# 69f33fad A -> GRADE2(69f33f1b), 69f33fba B -> GRADE2
# 69f33fc6 A -> GRADE3(69f33f21), 69f33fcf B -> GRADE3
# 69f33f61 A -> HIGHER(69f33f0c), 69f33f6c B -> HIGHER

DIV_HIGH_A = "69f33f61b76853b1af1936da"
DIV_HIGH_B = "69f33f6cb76853b1af1936e5"

# Students (Friends Center Manama)
STUDENTS_G8 = [
    {"_id": "69f343edf183a85f3702c2a7", "name": "Aamir. V. M",            "admissionNo": "STD820260001"},
    {"_id": "69f343edf183a85f3702c2ab", "name": "Awwab Subair",            "admissionNo": "STD820260002"},
    {"_id": "69f343edf183a85f3702c2af", "name": "Muhammed Noshin",         "admissionNo": "STD820260003"},
    {"_id": "69f343eef183a85f3702c2b3", "name": "Yaseen Niyas Kanniyan",   "admissionNo": "STD820260004"},
    {"_id": "69f343eef183a85f3702c2b7", "name": "Filza Thotingal Valappil","admissionNo": "STD820260005"},
    {"_id": "69f343eef183a85f3702c2bb", "name": "Thamanna Naseem",         "admissionNo": "STD820260006"},
]
STUDENTS_G7 = [
    {"_id": "69f343e9f183a85f3702c276", "name": "MEHREEN. V. M",           "admissionNo": "STD720260002"},
    {"_id": "69f343eaf183a85f3702c27a", "name": "FATHIMA MUHSIN",          "admissionNo": "STD720260003"},
    {"_id": "69f343eaf183a85f3702c27e", "name": "HANAN MAHAMOOD",          "admissionNo": "STD720260004"},
    {"_id": "69f343eaf183a85f3702c282", "name": "FAIHA ABDUL HAKKIM",      "admissionNo": "STD720260005"},
    {"_id": "69f343eaf183a85f3702c286", "name": "NASHAAT NAJEEB VM",       "admissionNo": "STD720260006"},
    {"_id": "69f343ebf183a85f3702c28a", "name": "JEZA KASIM",              "admissionNo": "STD720260007"},
]
STUDENT_HIGH = {"_id": "69f343eff183a85f3702c2bf", "name": "Thahiyya Farooque", "admissionNo": "STD820260007"}

HEADERS = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}

def api(method, path, body=None):
    url = f"{BASE}/{path.lstrip('/')}"
    data = json.dumps(body).encode() if body else None
    req = Request(url, data=data, headers=HEADERS, method=method)
    try:
        with urlopen(req, timeout=15) as r:
            return json.loads(r.read())
    except HTTPError as e:
        resp = json.loads(e.read())
        print(f"  !! {method} {path} -> {e.code}: {resp.get('message','')}")
        return resp

def post(path, body): return api("POST", path, body)
def ok(r): return r.get("success", False)

created = {}

# ─── 1. SUBJECTS ────────────────────────────────────────────────────────────
print("\n[1] Creating subjects...")
subjects = [
    ("Islamic Studies", "ISL", CLASS_G7),
    ("Arabic Language", "ARA", CLASS_G7),
    ("English Language", "ENG", CLASS_G7),
    ("Mathematics",     "MTH", CLASS_G7),
    ("Science",         "SCI", CLASS_G7),
    ("Islamic Studies", "ISL", CLASS_G8),
    ("Arabic Language", "ARA", CLASS_G8),
    ("English Language","ENG", CLASS_G8),
    ("Mathematics",     "MTH", CLASS_G8),
    ("Science",         "SCI", CLASS_G8),
    ("Islamic Studies", "ISL", CLASS_HIGH),
    ("Fiqh",            "FQH", CLASS_HIGH),
    ("Aqeedah",         "AQD", CLASS_HIGH),
    ("Arabic Grammar",  "AGR", CLASS_HIGH),
    ("English",         "ENG", CLASS_HIGH),
]
subject_ids = {}
for name, code, cid in subjects:
    key = f"{code}_{cid}"
    r = post("subjects", {"name": name, "code": code, "classId": cid, "branchId": BRANCH, "organizationId": ORG})
    if ok(r):
        sid = r["data"]["_id"]
        subject_ids[key] = sid
        print(f"  ✓ {name} ({code}) for class {cid[:8]}")
    else:
        # maybe already exists; try to find it
        print(f"  - skipped {name}")

# ─── 2. EXAMS ────────────────────────────────────────────────────────────────
print("\n[2] Creating exams...")
exams_def = [
    ("First Term Exam",  "term",         "2026-05-01", "2026-05-15"),
    ("Mid Term Exam",    "half_yearly",   "2026-08-01", "2026-08-10"),
    ("Final Term Exam",  "annual",        "2026-11-01", "2026-11-15"),
    ("Class Test - June","class_test",    "2026-06-05", "2026-06-05"),
]
exam_ids = {}
for name, etype, start, end in exams_def:
    r = post("exams", {
        "name": name, "academicYear": "2026-27", "examType": etype,
        "startDate": start, "endDate": end,
        "branchId": BRANCH, "organizationId": ORG
    })
    if ok(r):
        exam_ids[name] = r["data"]["_id"]
        print(f"  ✓ {name}")
    else:
        print(f"  - skipped {name}")

# ─── 3. MARKS ────────────────────────────────────────────────────────────────
print("\n[3] Saving marks...")
import random; random.seed(42)

first_exam = list(exam_ids.values())[0] if exam_ids else None
if first_exam:
    # Marks for Grade 8 students, Islamic Studies
    isl_g8 = subject_ids.get("ISL_" + CLASS_G8)
    if isl_g8:
        entries = [{"studentId": s["_id"], "studentName": s["name"], "admissionNo": s["admissionNo"],
                    "mark": random.randint(60, 98), "grade": "A", "remarks": "Good performance"}
                   for s in STUDENTS_G8]
        r = post("marks/save", {
            "examId": first_exam, "subjectId": isl_g8, "classId": CLASS_G8,
            "examDate": "2026-05-03", "entries": entries, "isFinalized": True,
            "branchId": BRANCH
        })
        print(f"  ✓ Marks G8 Islamic Studies" if ok(r) else f"  - marks G8 ISL: {r.get('message','')}")

    eng_g8 = subject_ids.get("ENG_" + CLASS_G8)
    if eng_g8:
        entries = [{"studentId": s["_id"], "studentName": s["name"], "admissionNo": s["admissionNo"],
                    "mark": random.randint(55, 95), "grade": "B", "remarks": ""}
                   for s in STUDENTS_G8]
        r = post("marks/save", {
            "examId": first_exam, "subjectId": eng_g8, "classId": CLASS_G8,
            "examDate": "2026-05-05", "entries": entries, "isFinalized": True,
            "branchId": BRANCH
        })
        print(f"  ✓ Marks G8 English" if ok(r) else f"  - marks G8 ENG: {r.get('message','')}")

    # Marks for Grade 7
    isl_g7 = subject_ids.get("ISL_" + CLASS_G7)
    if isl_g7:
        entries = [{"studentId": s["_id"], "studentName": s["name"], "admissionNo": s["admissionNo"],
                    "mark": random.randint(65, 99), "grade": "A", "remarks": ""}
                   for s in STUDENTS_G7]
        r = post("marks/save", {
            "examId": first_exam, "subjectId": isl_g7, "classId": CLASS_G7,
            "examDate": "2026-05-03", "entries": entries, "isFinalized": True,
            "branchId": BRANCH
        })
        print(f"  ✓ Marks G7 Islamic Studies" if ok(r) else f"  - marks G7 ISL: {r.get('message','')}")

# ─── 4. ATTENDANCE ───────────────────────────────────────────────────────────
print("\n[4] Saving attendance...")
def make_att_records(students, present_count):
    recs = []
    for i, s in enumerate(students):
        status = "present" if i < present_count else ("late" if i == present_count else "absent")
        recs.append({"studentId": s["_id"], "studentName": s["name"],
                     "admissionNo": s["admissionNo"], "status": status, "remarks": ""})
    return recs

att_dates = [
    ("2026-06-01", CLASS_G8, "STD 8", 5),
    ("2026-06-02", CLASS_G8, "STD 8", 6),
    ("2026-06-03", CLASS_G8, "STD 8", 4),
    ("2026-06-01", CLASS_G7, "STD 7", 5),
    ("2026-06-02", CLASS_G7, "STD 7", 6),
    ("2026-06-03", CLASS_G7, "STD 7", 4),
]
for date, cid, section, present in att_dates:
    students = STUDENTS_G8 if cid == CLASS_G8 else STUDENTS_G7
    records = make_att_records(students, present)
    r = post("attendance", {
        "date": date, "classId": cid, "section": section,
        "academicYear": "2026-27", "records": records,
        "branchId": BRANCH, "organizationId": ORG
    })
    print(f"  ✓ Attendance {date} {section}" if ok(r) else f"  - att {date} {section}: {r.get('message','')}")

# ─── 5. ANNOUNCEMENTS ────────────────────────────────────────────────────────
print("\n[5] Creating announcements...")
announcements = [
    {
        "title": "Welcome Back to School – Academic Year 2026-27",
        "message": "Dear Parents and Students, we warmly welcome you back to Friends Center Manama for the Academic Year 2026-27. Classes commence on June 1, 2026. Please ensure all students are in proper uniform.",
        "type": "general", "priority": "high",
        "targetRoles": ["parent"], "targetBranchIds": [BRANCH], "targetBranchNames": ["Friends Center Manama"],
        "expiresAt": "2026-07-01"
    },
    {
        "title": "First Term Exam Schedule Released",
        "message": "The First Term Exam for academic year 2026-27 is scheduled from May 1 to May 15, 2026. Students must bring their hall tickets. Timetable is available at the front office.",
        "type": "academic", "priority": "high",
        "targetRoles": ["parent"], "targetBranchIds": [BRANCH], "targetBranchNames": ["Friends Center Manama"],
        "expiresAt": "2026-05-16"
    },
    {
        "title": "Eid Al-Adha Holiday Notice",
        "message": "School will remain closed from June 15 to June 20, 2026 on account of Eid Al-Adha. Classes will resume on June 21, 2026. Eid Mubarak to all families!",
        "type": "holiday", "priority": "medium",
        "targetRoles": ["parent"], "targetBranchIds": [BRANCH], "targetBranchNames": ["Friends Center Manama"],
        "expiresAt": "2026-06-21"
    },
    {
        "title": "Fee Payment Reminder – June 2026",
        "message": "This is a reminder that the monthly fee for June 2026 is due by June 10, 2026. Parents are requested to make the payment via the school office or online portal. Late payments attract a penalty.",
        "type": "fee", "priority": "medium",
        "targetRoles": ["parent"], "targetBranchIds": [BRANCH], "targetBranchNames": ["Friends Center Manama"],
        "expiresAt": "2026-06-15"
    },
    {
        "title": "Annual Sports Day – June 25, 2026",
        "message": "Friends Center Manama Annual Sports Day will be held on June 25, 2026. All students are requested to participate. Parents are cordially invited to attend and encourage their children.",
        "type": "event", "priority": "low",
        "targetRoles": ["parent"], "targetBranchIds": [BRANCH], "targetBranchNames": ["Friends Center Manama"],
        "expiresAt": "2026-06-26"
    },
]
for ann in announcements:
    r = post("announcements", ann)
    print(f"  ✓ {ann['title'][:50]}" if ok(r) else f"  - {ann['title'][:40]}: {r.get('message','')}")

# ─── 6. HOMEWORK ─────────────────────────────────────────────────────────────
print("\n[6] Creating homework...")
isl_g8 = subject_ids.get("ISL_" + CLASS_G8)
eng_g8 = subject_ids.get("ENG_" + CLASS_G8)
mth_g7 = subject_ids.get("MTH_" + CLASS_G7)
isl_g7 = subject_ids.get("ISL_" + CLASS_G7)

hw_list = []
if isl_g8: hw_list.append({"title": "Memorise Surah Al-Mulk (verses 1-10)", "description": "Read the translation and write the meaning of each verse in your notebook.", "classId": CLASS_G8, "subjectId": isl_g8, "date": "2026-06-03", "dueDate": "2026-06-07", "branchId": BRANCH})
if eng_g8: hw_list.append({"title": "Essay: My Ideal School", "description": "Write a 200-word essay on 'My Ideal School'. Use proper paragraphs and grammar.", "classId": CLASS_G8, "subjectId": eng_g8, "date": "2026-06-03", "dueDate": "2026-06-08", "branchId": BRANCH})
if mth_g7: hw_list.append({"title": "Chapter 3 – Exercise 3.4", "description": "Solve all problems from Exercise 3.4 in the textbook. Show full working.", "classId": CLASS_G7, "subjectId": mth_g7, "date": "2026-06-03", "dueDate": "2026-06-06", "branchId": BRANCH})
if isl_g7: hw_list.append({"title": "Learn Duas for Daily Life", "description": "Memorise the duas for entering/leaving the house, before eating, and before sleeping.", "classId": CLASS_G7, "subjectId": isl_g7, "date": "2026-06-02", "dueDate": "2026-06-09", "branchId": BRANCH})

# Extra homework without subjects
hw_list += [
    {"title": "Science Project: Water Cycle Diagram", "description": "Draw and label a diagram of the water cycle. Include evaporation, condensation, precipitation, and collection.", "classId": CLASS_G8, "date": "2026-05-28", "dueDate": "2026-06-05", "branchId": BRANCH},
    {"title": "Arabic Handwriting Practice", "description": "Copy the paragraph on page 42 of the Arabic textbook three times in your handwriting book.", "classId": CLASS_G7, "date": "2026-06-01", "dueDate": "2026-06-04", "branchId": BRANCH},
]

for hw in hw_list:
    r = post("homework", hw)
    print(f"  ✓ {hw['title'][:50]}" if ok(r) else f"  - {hw['title'][:40]}: {r.get('message','')}")

# ─── 7. LMS – Chapters & Content ─────────────────────────────────────────────
print("\n[7] Creating LMS chapters & content...")
lms_chapters = []
for code, cid, chaps in [
    ("ISL", CLASS_G8, [("Introduction to Tawheed", 1), ("Pillars of Islam", 2), ("Pillars of Iman", 3)]),
    ("ENG", CLASS_G8, [("Grammar: Parts of Speech", 1), ("Reading Comprehension Skills", 2), ("Creative Writing", 3)]),
    ("ISL", CLASS_G7, [("Seerah of Prophet ﷺ", 1), ("Islamic Etiquettes", 2), ("Surahs & Duas", 3)]),
    ("MTH", CLASS_G7, [("Fractions & Decimals", 1), ("Ratio & Proportion", 2), ("Geometry Basics", 3)]),
]:
    sid = subject_ids.get(f"{code}_{cid}")
    if not sid: continue
    for chap_name, chap_no in chaps:
        r = post("lms/chapters", {
            "subjectId": sid, "classId": cid, "name": chap_name,
            "chapterNumber": chap_no, "description": f"Chapter {chap_no} - {chap_name}",
            "branchId": BRANCH
        })
        if ok(r):
            chap_id = r["data"]["_id"]
            lms_chapters.append((chap_id, sid, cid, chap_name))
            print(f"  ✓ Chapter: {chap_name}")
            # Add a lesson content to first chapter of each subject
            if chap_no == 1:
                post("lms/content", {
                    "chapterId": chap_id, "subjectId": sid, "classId": cid,
                    "title": f"Lesson 1 – Introduction to {chap_name}",
                    "contentType": "lesson",
                    "body": f"<p>Welcome to <strong>{chap_name}</strong>. In this lesson we will explore the key concepts and build a strong foundation.</p><p>Please read carefully and take notes.</p>",
                    "branchId": BRANCH
                })
        else:
            print(f"  - chapter {chap_name}: {r.get('message','')}")

print("\n✅ Done seeding demo data for Friends Center Manama!")
print("   Subjects:", len(subject_ids))
print("   Exams:   ", len(exam_ids))
print("   Chapters:", len(lms_chapters))
