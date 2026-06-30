#!/usr/bin/env python3
"""Full demo data seed for grade A (2026-27) – Friends Center Manama. v2"""
import json, random
from urllib.request import urlopen, Request
from urllib.error import HTTPError

BASE   = "http://localhost:8000/api"
TOKEN  = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2OGRlYTkxNWEwYjIyMTViYjljMDBhZDIiLCJpYXQiOjE3ODA0NjU3MDEsImV4cCI6MTc4MTA3MDUwMX0.VVdeauN3Rg0HlJn3YIftpJUCBuMGDH53v03To76mEwk"
BRANCH = "698a1b39119c50f2856fe3ee"
ORG    = "69e269d963de99b7272d4dc8"
CLASS_A = "6a1fd3d4dcec7a9b453f473c"
CLASS_NAME = "grade A"
AY     = "2026-27"

H = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}

def get_json(path, extra_qs=""):
    sep = "&" if "?" in path else "?"
    url = f"{BASE}/{path}{sep}branchId={BRANCH}{extra_qs}"
    req = Request(url, headers=H)
    try:
        with urlopen(req, timeout=15) as r: return json.loads(r.read())
    except HTTPError as e:
        return json.loads(e.read())

def post(path, body, with_branch=True):
    qs = f"?branchId={BRANCH}" if with_branch else ""
    req = Request(f"{BASE}/{path}{qs}", json.dumps(body).encode(), H, method="POST")
    try:
        with urlopen(req, timeout=15) as r: return json.loads(r.read())
    except HTTPError as e:
        d = json.loads(e.read())
        print(f"  !! POST {path}: {d.get('message','?')} | {d.get('error','')[:80]}")
        return d

def ok(r): return r.get("success", False)

# ─── LOAD EXISTING STUDENTS ───────────────────────────────────────────────────
print("[0] Loading existing grade A students...")
resp = get_json(f"students?classId={CLASS_A}&limit=50")
data = resp.get("data", [])
STUDENTS = []
for s in (data if isinstance(data, list) else data.get("students", [])):
    STUDENTS.append({"_id": s["_id"], "name": s["name"], "admissionNo": s["admissionNo"]})
    print(f"   existing: {s['name']} ({s['admissionNo']})")

# ─── ADD STUDENTS IF < 5 ─────────────────────────────────────────────────────
print(f"\n[1] Students (have {len(STUDENTS)}, need 5)...")
NEW_STUDENTS = [
    {"admissionNo":"GRADEA20260002","name":"Aisha Rashid","gender":"female",
     "fatherName":"Rashid Ali","fatherPhone":"+97336112233","fatherEmail":"rashid@gmail.com",
     "motherName":"Fatima Rashid","motherPhone":"+97339887766",
     "dateOfBirth":"2020-03-12T00:00:00.000Z","dateOfAdmission":"2026-06-03T00:00:00.000Z",
     "address":"Block 316, Manama","transport":"school","transportRoute":"ST Z1"},
    {"admissionNo":"GRADEA20260003","name":"Omar Hameed","gender":"male",
     "fatherName":"Hameed Nasser","fatherPhone":"+97336445566","fatherEmail":"hameed@gmail.com",
     "motherName":"Nour Hameed","motherPhone":"+97333221144",
     "dateOfBirth":"2020-07-25T00:00:00.000Z","dateOfAdmission":"2026-06-03T00:00:00.000Z",
     "address":"Block 320, Manama","transport":"school","transportRoute":"ST Z2"},
    {"admissionNo":"GRADEA20260004","name":"Mariam Khalid","gender":"female",
     "fatherName":"Khalid Yusuf","fatherPhone":"+97336778899","fatherEmail":"khalid@gmail.com",
     "motherName":"Sara Khalid","motherPhone":"+97339001122",
     "dateOfBirth":"2020-11-05T00:00:00.000Z","dateOfAdmission":"2026-06-03T00:00:00.000Z",
     "address":"Block 330, Manama","transport":"own","transportRoute":""},
    {"admissionNo":"GRADEA20260005","name":"Hassan Ibrahim","gender":"male",
     "fatherName":"Ibrahim Saeed","fatherPhone":"+97336334455","fatherEmail":"ibrahim@gmail.com",
     "motherName":"Zainab Ibrahim","motherPhone":"+97337665544",
     "dateOfBirth":"2020-04-18T00:00:00.000Z","dateOfAdmission":"2026-06-03T00:00:00.000Z",
     "address":"Block 318, Manama","transport":"school","transportRoute":"ST Z1"},
]
existing_nos = {s["admissionNo"] for s in STUDENTS}
for s in NEW_STUDENTS:
    if s["admissionNo"] in existing_nos:
        print(f"  ~ {s['name']} already exists")
        continue
    body = {**s, "class": CLASS_A, "section": "", "status": "active"}
    r = post("students", body)
    if ok(r):
        sid = r.get("data", {}).get("_id")
        STUDENTS.append({"_id": sid, "name": s["name"], "admissionNo": s["admissionNo"]})
        print(f"  ✓ {s['name']} → {sid}")
    else:
        # Already exists from previous run — look up
        r2 = get_json(f"students?limit=50", f"&classId={CLASS_A}")
        slist = r2.get("data", [])
        found = next((x for x in slist if x.get("admissionNo") == s["admissionNo"]), None)
        if found:
            STUDENTS.append({"_id": found["_id"], "name": found["name"], "admissionNo": found["admissionNo"]})
            print(f"  ~ {s['name']} found → {found['_id']}")
print(f"  Total: {len(STUDENTS)} students")

# ─── LOAD OR CREATE SUBJECTS ──────────────────────────────────────────────────
print("\n[2] Subjects for grade A...")
SUBJECT_DEFS = [
    {"code":"ISLA","name":"Islamic Studies","maxMark":100,"passMark":40},
    {"code":"ENGA","name":"English Language","maxMark":100,"passMark":40},
    {"code":"MTHA","name":"Mathematics","maxMark":100,"passMark":40},
    {"code":"SCAA","name":"Science","maxMark":100,"passMark":40},
    {"code":"ARBA","name":"Arabic Language","maxMark":100,"passMark":40},
    {"code":"SSTA","name":"Social Studies","maxMark":100,"passMark":40},
]
# Pre-load all subjects to avoid re-creating
all_subj = get_json("subjects?limit=100").get("data", [])
subj_by_code = {s["code"]: s for s in (all_subj if isinstance(all_subj, list) else [])}

SUBJECTS = {}
for s in SUBJECT_DEFS:
    existing = subj_by_code.get(s["code"])
    if existing:
        SUBJECTS[s["code"]] = {"_id": existing["_id"], "name": s["name"]}
        print(f"  ~ {s['name']} ({s['code']}) → {existing['_id']}")
    else:
        r = post("subjects", {**s, "classIds": [CLASS_A], "isOptional": False, "status": "active"})
        if ok(r):
            sid = r.get("data", {}).get("_id")
            SUBJECTS[s["code"]] = {"_id": sid, "name": s["name"]}
            print(f"  ✓ {s['name']} → {sid}")
        else:
            print(f"  - {s['name']}: failed")

# ─── LOAD OR CREATE EXAMS ─────────────────────────────────────────────────────
print("\n[3] Exams for grade A...")
all_exams = get_json(f"exams?limit=50&academicYear={AY}").get("data", [])
exam_by_name = {e["name"]: e for e in (all_exams if isinstance(all_exams, list) else [])}

EXAM_DEFS = [
    {"name":"First Term Exam","startDate":"2026-05-01","endDate":"2026-05-15","examType":"term","status":"completed"},
    {"name":"Mid Term Exam","startDate":"2026-08-01","endDate":"2026-08-12","examType":"term","status":"upcoming"},
    {"name":"Final Term Exam","startDate":"2026-11-01","endDate":"2026-11-15","examType":"annual","status":"upcoming"},
    {"name":"Class Test – June","startDate":"2026-06-05","endDate":"2026-06-05","examType":"class_test","status":"upcoming"},
]
EXAMS = {}
for e in EXAM_DEFS:
    if e["name"] in exam_by_name:
        eid = exam_by_name[e["name"]]["_id"]
        EXAMS[e["name"]] = eid
        print(f"  ~ {e['name']} → {eid}")
    else:
        r = post("exams", {k:v for k,v in e.items()}, with_branch=True)
        if ok(r):
            eid = r.get("data", {}).get("_id")
            EXAMS[e["name"]] = eid
            print(f"  ✓ {e['name']} → {eid}")
        else:
            print(f"  - {e['name']}: failed")

# ─── MARKS ───────────────────────────────────────────────────────────────────
print("\n[4] Marks for grade A (POST /marks/save)...")
random.seed(99)
MARK_PROFILES = [
    [88, 76, 82, 91, 79, 85],
    [95, 88, 92, 89, 94, 91],
    [72, 68, 75, 70, 65, 73],
    [84, 79, 88, 77, 80, 82],
    [91, 85, 95, 88, 90, 87],
]
SUBJ_CODES = ["ISLA","ENGA","MTHA","SCAA","ARBA","SSTA"]

def grade_from_mark(m):
    if m >= 90: return "A+"
    if m >= 80: return "A"
    if m >= 70: return "B"
    if m >= 60: return "C"
    return "D"

def save_marks(exam_name, profiles, extra_offset=0):
    eid = EXAMS.get(exam_name)
    if not eid:
        print(f"  !! No exam id for {exam_name}")
        return
    for si, sc in enumerate(SUBJ_CODES):
        subj = SUBJECTS.get(sc)
        if not subj: continue
        entries = []
        for pi, st in enumerate(STUDENTS):
            base = profiles[pi % len(profiles)][si]
            m = max(40, min(100, base + random.randint(-3, 3) + extra_offset))
            entries.append({"studentId": st["_id"], "studentName": st["name"],
                            "admissionNo": st["admissionNo"], "mark": m,
                            "grade": grade_from_mark(m), "remarks": ""})
        body = {"examId": eid, "subjectId": subj["_id"], "classId": CLASS_A,
                "entries": entries, "isFinalized": True}
        r = post("marks/save", body, with_branch=True)
        print(f"  ✓ {exam_name[:22]:22} | {subj['name']}" if ok(r) else f"  - {exam_name[:18]} | {subj['name']}: {r.get('message','')}")

save_marks("First Term Exam", MARK_PROFILES)
save_marks("Class Test – June", [
    [70,68,72,65,71,69],[80,78,82,76,81,79],[62,60,65,58,63,61],
    [75,73,78,70,76,74],[85,83,88,81,86,84]
])

# ─── ATTENDANCE ───────────────────────────────────────────────────────────────
print("\n[5] Attendance for grade A...")
random.seed(77)
for date in ["2026-05-25","2026-05-26","2026-05-27","2026-05-28",
             "2026-06-01","2026-06-02","2026-06-03"]:
    recs = []
    for st in STUDENTS:
        rv = random.random()
        recs.append({"studentId": st["_id"],
                     "status": "present" if rv > 0.15 else "absent" if rv > 0.05 else "late"})
    body = {"date": date, "classId": CLASS_A, "section": CLASS_NAME,
            "academicYear": AY, "records": recs}
    r = post("attendance", body)
    np = sum(1 for x in recs if x["status"] == "present")
    print(f"  ✓ {date} – {np}/{len(recs)} present" if ok(r) else f"  - {date}: {r.get('message','')}")

# ─── ANNOUNCEMENTS ────────────────────────────────────────────────────────────
print("\n[6] Announcements...")
for ann in [
    {"title":"Welcome to Grade A – AY 2026-27",
     "message":"Dear Parents and Students, welcome to Grade A! Classes begin June 1. Uniform is mandatory from day one.",
     "type":"general","priority":"high","expiresAt":"2026-07-15T00:00:00.000Z"},
    {"title":"First Term Exam Results Published",
     "message":"First Term Exam results for Grade A are now available. Please review the mark sheet with the class teacher.",
     "type":"academic","priority":"normal","expiresAt":"2026-06-30T00:00:00.000Z"},
    {"title":"Class Test – June 5, 2026",
     "message":"Class test for Grade A covering all May topics on June 5. Revise all completed chapters.",
     "type":"academic","priority":"urgent","expiresAt":"2026-06-06T00:00:00.000Z"},
    {"title":"Eid Al-Adha Holiday – June 15-20",
     "message":"School closed June 15–20 for Eid Al-Adha. Classes resume June 21. Eid Mubarak!",
     "type":"event","priority":"normal","expiresAt":"2026-06-21T00:00:00.000Z"},
    {"title":"Parent-Teacher Meeting – July 5",
     "message":"PTM for Grade A: July 5, 2026, 9 AM–11 AM. Bring report card. Attendance mandatory.",
     "type":"general","priority":"high","expiresAt":"2026-07-06T00:00:00.000Z"},
    {"title":"Fee Payment Due – June 10",
     "message":"June 2026 fee due by June 10. Late payments incur a penalty. Pay at the school office.",
     "type":"general","priority":"normal","expiresAt":"2026-06-11T00:00:00.000Z"},
    {"title":"Annual Sports Day – June 25",
     "message":"Sports Day on June 25. Grade A students join relay race, drawing & spelling bee. Parents are invited!",
     "type":"event","priority":"normal","expiresAt":"2026-06-26T00:00:00.000Z"},
]:
    body = {**ann, "targetScope":"branch","targetRoles":["all"],
            "targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"]}
    r = post("announcements", body, with_branch=False)
    print(f"  ✓ {ann['title'][:55]}" if ok(r) else f"  - {ann['title'][:40]}: {r.get('message','')}")

# ─── LMS ─────────────────────────────────────────────────────────────────────
print("\n[7] LMS for grade A...")
LMS = [
    ("ISLA",[
        ("Introduction to Islamic Belief", 1, [
            ("Pillars of Islam","The five pillars of Islam are Shahada, Salah, Zakat, Sawm, and Hajj. Each pillar is a foundation of a Muslim's faith and practice.",30),
            ("Pillars of Iman","The six pillars of Iman: belief in Allah, His Angels, His Books, His Messengers, the Last Day, and Divine Decree.",25),
        ]),
        ("Daily Duas and Supplications", 2, [
            ("Morning and Evening Duas","Learn the duas for morning (Asbahna) and evening (Amsayna). Practise daily recitation and understand the meanings.",30),
            ("Duas Before and After Eating","Bismillah before eating, Alhamdulillah after. Learn the full supplications and their English translations.",20),
        ]),
        ("Stories of the Prophets", 3, [
            ("Story of Prophet Adam (AS)","Prophet Adam AS was the first human and first Prophet. Allah created him from clay. He and Hawa AS lived in Jannah before descending to Earth.",35),
            ("Story of Prophet Nuh (AS)","Prophet Nuh AS called his people to worship Allah for 950 years. When they refused, Allah commanded him to build an Ark. Only believers were saved.",35),
        ]),
    ]),
    ("ENGA",[
        ("Reading and Comprehension", 1, [
            ("Reading Strategies","Good readers preview, predict, visualise, question, and summarise. Practise these strategies with short passages daily.",30),
            ("Comprehension: The New School","Read the passage about Ahmed's first day at a new school. Answer: What was Ahmed feeling? What did he do to make friends?",35),
        ]),
        ("Grammar – Nouns and Verbs", 2, [
            ("Common and Proper Nouns","A common noun names any person/place/thing (school). A proper noun names a specific one (Friends Center). Exercise: Identify nouns.",25),
            ("Action Verbs","Verbs show action (run, write, think). Every sentence needs a subject and a verb. Exercise: Fill blanks with correct verbs.",25),
        ]),
        ("Writing Skills", 3, [
            ("Writing a Paragraph","A paragraph has a topic sentence, supporting details, and a concluding sentence. Write about your favourite hobby in 5 sentences.",40),
            ("Descriptive Writing","Use sensory details (sight, sound, smell, touch, taste). Write a 100-word description of your school garden.",35),
        ]),
    ]),
    ("MTHA",[
        ("Numbers and Place Value", 1, [
            ("Place Value up to 1000","Units, tens, hundreds. The digit 4 in 432 means 400. Practice: 567 = 500 + 60 + 7. Exercises on pages 12–14.",30),
            ("Comparing and Ordering Numbers","Use <, >, = to compare. Order 324, 243, 432, 234 from smallest: 234 < 243 < 324 < 432.",25),
        ]),
        ("Addition and Subtraction", 2, [
            ("Addition with Regrouping","When digits add to 10+, regroup (carry). Example: 347 + 286 = 633. Work through column addition step by step.",35),
            ("Subtraction with Borrowing","When top digit is smaller, borrow from the next column. Example: 503 − 267 = 236. Step-by-step borrowing practice.",35),
        ]),
        ("Multiplication", 3, [
            ("Times Tables 2 to 5","Memorise tables 2, 3, 4, 5 using skip-counting. Practice: 3×7=21, 4×8=32. Complete the multiplication grid.",30),
            ("Multiplication Word Problems","Read carefully, find key numbers. Example: 5 baskets × 8 apples = 40 apples. Solve 6 word problems.",30),
        ]),
    ]),
    ("SCAA",[
        ("Living and Non-Living Things", 1, [
            ("Characteristics of Living Things","Living things grow, reproduce, respond, need food/water, breathe. Non-living things don't. Sort 10 objects into groups.",30),
            ("Plants Around Us","Plants: roots, stem, leaves, flowers, fruit. Roots absorb water; leaves do photosynthesis. Label the plant diagram.",35),
        ]),
        ("The Water Cycle", 2, [
            ("Evaporation and Condensation","Sun heats water → evaporates (liquid to gas). High up, vapour cools → condensation (gas to liquid) → clouds.",30),
            ("Precipitation and Collection","Heavy clouds release rain/snow (precipitation). Water collects in rivers/lakes/oceans. The cycle repeats.",30),
        ]),
    ]),
    ("ARBA",[
        ("Arabic Alphabet and Sounds", 1, [
            ("Letters ا to ز","Review letters ا ب ت ث ج ح خ د ذ ر ز. Practise initial, medial, and final forms. Trace each letter three times.",30),
            ("Letters س to ق","Learn س ش ص ض ط ظ ع غ ف ق. Focus on letters with dots. Trace and copy each letter three times.",30),
        ]),
        ("Basic Arabic Vocabulary", 2, [
            ("Classroom Objects (أدوات المدرسة)","كتاب (book)، قلم (pen)، مدرسة (school)، فصل (classroom)، طالب (student)، معلم (teacher). Use each in a sentence.",25),
            ("Family Members (أفراد الأسرة)","أب (father)، أم (mother)، أخ (brother)، أخت (sister)، جد (grandfather)، جدة (grandmother). Draw and label your family tree.",25),
        ]),
    ]),
    ("SSTA",[
        ("My Community", 1, [
            ("Our Neighbourhood","A neighbourhood has homes, shops, schools, mosques, parks. People help each other. Name 5 places and their purpose.",25),
            ("Community Helpers","Doctors, teachers, police, firefighters, shopkeepers serve the community. Draw and write about your favourite helper.",25),
        ]),
        ("Bahrain – Our Home", 2, [
            ("Kingdom of Bahrain","Island nation in the Arabian Gulf. Capital: Manama. Language: Arabic. Currency: Bahraini Dinar. Flag: red and white.",30),
            ("Bahrain History and Culture","Famous for pearl diving and trade. Landmarks: Al Fateh Mosque, Bahrain Fort, Tree of Life. Traditional dress, hospitality.",30),
        ]),
    ]),
]

for sc, chapters in LMS:
    subj = SUBJECTS.get(sc)
    if not subj:
        print(f"  !! No subject {sc}")
        continue
    for ch_title, ch_num, lessons in chapters:
        r = post("lms/chapters", {"name": ch_title, "subjectId": subj["_id"],
                                   "classId": CLASS_A, "chapterNumber": ch_num,
                                   "description": "", "status": "active"}, with_branch=False)
        if ok(r):
            ch_id = r.get("data", {}).get("_id")
            print(f"  ✓ [{sc}] Ch{ch_num}: {ch_title[:42]}")
            for ls_i, (ls_title, ls_body, ls_dur) in enumerate(lessons, 1):
                lr = post("lms/content", {"title": ls_title, "chapterId": ch_id,
                                          "subjectId": subj["_id"], "classId": CLASS_A,
                                          "body": ls_body, "contentType": "lesson",
                                          "duration": ls_dur, "sortOrder": ls_i,
                                          "status": "published"}, with_branch=False)
                print(f"    ✓ {ls_title[:40]}" if ok(lr) else f"    - {ls_title[:35]}: {lr.get('message','')}")
        else:
            print(f"  - [{sc}] {ch_title[:35]}: {r.get('message','')}")

# ─── HOMEWORK ─────────────────────────────────────────────────────────────────
print("\n[8] Homework for grade A...")
for sc, sname, title, desc, date, due in [
    ("ISLA","ISL","Learn the Five Pillars of Islam","Write each pillar, its Arabic name, and one sentence explaining it. Memorise all five.","2026-06-01","2026-06-05"),
    ("ISLA","ISL","Dua Practice Sheet","Write the dua before eating and dua before sleeping in Arabic. Practise daily recitation.","2026-06-03","2026-06-08"),
    ("ENGA","ENG","Reading Q&A – The New School","Read pages 22–24. Answer all 5 comprehension questions in full sentences.","2026-06-01","2026-06-04"),
    ("ENGA","ENG","Write a Paragraph About Your Hobby","Write a 6-sentence paragraph about your favourite hobby. Include topic and concluding sentences.","2026-06-03","2026-06-09"),
    ("MTHA","MTH","Exercise 2.3 – Addition with Regrouping","Solve all 10 problems in Exercise 2.3 (page 28). Show full column working.","2026-06-01","2026-06-05"),
    ("MTHA","MTH","Times Tables 3, 4, 5 Practice","Write the 3, 4, and 5 tables (×12) three times. Then solve 10 mixed problems on page 35.","2026-06-03","2026-06-07"),
    ("SCAA","SCI","Water Cycle Diagram","Draw and label a complete water cycle. Include evaporation, condensation, precipitation, collection.","2026-06-02","2026-06-07"),
    ("ARBA","ARA","Arabic Handwriting – Page 42","Copy the paragraph on page 42 three times. Focus on neat letter formation and joining.","2026-06-01","2026-06-04"),
    ("SSTA","SST","My Community Map","Draw your neighbourhood map. Label 6+ places and write a sentence about each.","2026-06-02","2026-06-09"),
]:
    subj = SUBJECTS.get(sc)
    body = {"classId": CLASS_A, "className": CLASS_NAME, "title": title,
            "description": desc, "date": date, "dueDate": due, "subjectName": sname}
    if subj: body["subjectId"] = subj["_id"]
    r = post("homework", body, with_branch=False)
    print(f"  ✓ {title[:52]}" if ok(r) else f"  - {title[:42]}: {r.get('message','')}")

# ─── SUMMARY ─────────────────────────────────────────────────────────────────
print("\n✅ Grade A seed v2 complete!")
print(f"   Students : {len(STUDENTS)}")
print(f"   Subjects : {len(SUBJECTS)}")
print(f"   Exams    : {len(EXAMS)}")
