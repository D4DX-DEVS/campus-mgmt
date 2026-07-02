#!/usr/bin/env python3
"""Full demo data seed for grade A (2026-27) – Friends Center Manama."""
import json, time
from urllib.request import urlopen, Request
from urllib.error import HTTPError

BASE   = "http://localhost:8000/api"
TOKEN  = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2OGRlYTkxNWEwYjIyMTViYjljMDBhZDIiLCJpYXQiOjE3ODA0NjU3MDEsImV4cCI6MTc4MTA3MDUwMX0.VVdeauN3Rg0HlJn3YIftpJUCBuMGDH53v03To76mEwk"
BRANCH = "698a1b39119c50f2856fe3ee"
ORG    = "69e269d963de99b7272d4dc8"
CLASS_A = "6a1fd3d4dcec7a9b453f473c"
CLASS_NAME = "grade A"
AY_ID  = "69e2d8b2b71e57cd7ebfd1c1"
AY     = "2026-27"

H = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}

def get_json(path):
    sep = "&" if "?" in path else "?"
    url = f"{BASE}/{path}{sep}branchId={BRANCH}"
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
        print(f"  !! POST {path}: {d.get('message','?')} | {d.get('error','')[:100]}")
        return d

def ok(r): return r.get("success", False)

# ─────────────────────────────────────────────────────────────────────────────
# 1. ADD MORE STUDENTS TO GRADE A
# ─────────────────────────────────────────────────────────────────────────────
print("\n[1] Students in grade A...")
new_students = [
    {"admissionNo":"GRADEA20260002","name":"Aisha Rashid","gender":"female",
     "fatherName":"Rashid Ali","fatherPhone":"+97336112233","fatherEmail":"rashid@gmail.com",
     "motherName":"Fatima Rashid","motherPhone":"+97339887766",
     "dateOfBirth":"2020-03-12","dateOfAdmission":"2026-06-03",
     "address":"Block 316, Manama","transport":"school","transportRoute":"ST Z1"},
    {"admissionNo":"GRADEA20260003","name":"Omar Hameed","gender":"male",
     "fatherName":"Hameed Nasser","fatherPhone":"+97336445566","fatherEmail":"hameed@gmail.com",
     "motherName":"Nour Hameed","motherPhone":"+97333221144",
     "dateOfBirth":"2020-07-25","dateOfAdmission":"2026-06-03",
     "address":"Block 320, Manama","transport":"school","transportRoute":"ST Z2"},
    {"admissionNo":"GRADEA20260004","name":"Mariam Khalid","gender":"female",
     "fatherName":"Khalid Yusuf","fatherPhone":"+97336778899","fatherEmail":"khalid@gmail.com",
     "motherName":"Sara Khalid","motherPhone":"+97339001122",
     "dateOfBirth":"2020-11-05","dateOfAdmission":"2026-06-03",
     "address":"Block 330, Manama","transport":"own","transportRoute":""},
    {"admissionNo":"GRADEA20260005","name":"Hassan Ibrahim","gender":"male",
     "fatherName":"Ibrahim Saeed","fatherPhone":"+97336334455","fatherEmail":"ibrahim@gmail.com",
     "motherName":"Zainab Ibrahim","motherPhone":"+97337665544",
     "dateOfBirth":"2020-04-18","dateOfAdmission":"2026-06-03",
     "address":"Block 318, Manama","transport":"school","transportRoute":"ST Z1"},
]

STUDENTS = [{"_id":"6a1fd53bdcec7a9b453f4786","name":"test st","admissionNo":"GRADEA20260001"}]
for s in new_students:
    # Student route: "class" field = classId, branchId from query param
    body = {k: v for k, v in s.items() if k not in ("dateOfBirth","dateOfAdmission")}
    body["class"] = CLASS_A   # route uses req.body.class as classId
    body["section"] = ""
    body["dateOfBirth"] = s["dateOfBirth"] + "T00:00:00.000Z"
    body["dateOfAdmission"] = s["dateOfAdmission"] + "T00:00:00.000Z"
    body["status"] = "active"
    r = post("students", body)
    if ok(r):
        sid = r.get("data", {}).get("_id") or r.get("_id")
        if sid:
            STUDENTS.append({"_id": sid, "name": s["name"], "admissionNo": s["admissionNo"]})
            print(f"  ✓ {s['name']} ({s['admissionNo']}) → {sid}")
        else:
            print(f"  ✓ {s['name']} (no id in response)")
    else:
        # student may already exist – try to look it up
        r2 = get_json(f"students?admissionNo={s['admissionNo']}&limit=1")
        data = r2.get("data", [])
        if isinstance(data, list) and data:
            STUDENTS.append({"_id": data[0]["_id"], "name": s["name"], "admissionNo": s["admissionNo"]})
            print(f"  ~ {s['name']} already exists → {data[0]['_id']}")

print(f"  Total students: {len(STUDENTS)}")

# ─────────────────────────────────────────────────────────────────────────────
# 2. SUBJECTS
# ─────────────────────────────────────────────────────────────────────────────
print("\n[2] Subjects for grade A...")
SUBJECT_DEFS = [
    {"code":"ISLA","name":"Islamic Studies","maxMark":100,"passMark":40},
    {"code":"ENGA","name":"English Language","maxMark":100,"passMark":40},
    {"code":"MTHA","name":"Mathematics","maxMark":100,"passMark":40},
    {"code":"SCAA","name":"Science","maxMark":100,"passMark":40},
    {"code":"ARBA","name":"Arabic Language","maxMark":100,"passMark":40},
    {"code":"SSTA","name":"Social Studies","maxMark":100,"passMark":40},
]
SUBJECTS = {}
for s in SUBJECT_DEFS:
    r = post("subjects", {**s, "classIds": [CLASS_A], "isOptional": False, "status": "active"})
    if ok(r):
        sid = r.get("data", {}).get("_id")
        SUBJECTS[s["code"]] = {"_id": sid, "name": s["name"]}
        print(f"  ✓ {s['name']} → {sid}")
    else:
        # May already exist – look up
        r2 = get_json(f"subjects?code={s['code']}&limit=5")
        data = r2.get("data", [])
        if isinstance(data, list):
            match = [x for x in data if x.get("code") == s["code"]]
            if match:
                SUBJECTS[s["code"]] = {"_id": match[0]["_id"], "name": s["name"]}
                print(f"  ~ {s['name']} exists → {match[0]['_id']}")

# ─────────────────────────────────────────────────────────────────────────────
# 3. EXAMS
# ─────────────────────────────────────────────────────────────────────────────
print("\n[3] Exams for grade A...")
EXAM_DEFS = [
    {"name":"First Term Exam","startDate":"2026-05-01","endDate":"2026-05-15","examType":"term"},
    {"name":"Mid Term Exam","startDate":"2026-08-01","endDate":"2026-08-12","examType":"term"},
    {"name":"Final Term Exam","startDate":"2026-11-01","endDate":"2026-11-15","examType":"annual"},
    {"name":"Class Test – June","startDate":"2026-06-05","endDate":"2026-06-05","examType":"class_test"},
]
EXAMS = {}
for e in EXAM_DEFS:
    body = {**e, "academicYear": AY,
            "status": "completed" if e["startDate"] < "2026-06-03" else "upcoming"}
    r = post("exams", body)
    if ok(r):
        eid = r.get("data", {}).get("_id")
        EXAMS[e["name"]] = eid
        print(f"  ✓ {e['name']} → {eid}")
    else:
        print(f"  - {e['name']}: skipped")

# ─────────────────────────────────────────────────────────────────────────────
# 4. MARKS (for First Term & Class Test)
# ─────────────────────────────────────────────────────────────────────────────
print("\n[4] Marks for grade A...")
import random
random.seed(99)

# Grades map: student index → nice marks per subject
MARK_PROFILES = [
    [88, 76, 82, 91, 79, 85],   # test st
    [95, 88, 92, 89, 94, 91],   # Aisha
    [72, 68, 75, 70, 65, 73],   # Omar
    [84, 79, 88, 77, 80, 82],   # Mariam
    [91, 85, 95, 88, 90, 87],   # Hassan
]
SUBJ_CODES = ["ISLA","ENGA","MTHA","SCAA","ARBA","SSTA"]

def marks_for_exam(exam_name, exam_id, profiles):
    if not exam_id: return
    for si, subcode in enumerate(SUBJ_CODES):
        subj = SUBJECTS.get(subcode)
        if not subj: continue
        student_marks = []
        for pi, st in enumerate(STUDENTS):
            base = profiles[pi % len(profiles)][si]
            score = max(40, min(100, base + random.randint(-3, 3)))
            student_marks.append({
                "studentId": st["_id"],
                "marksObtained": score,
                "grade": "A+" if score>=90 else "A" if score>=80 else "B" if score>=70 else "C" if score>=60 else "D",
                "remarks": "Excellent" if score>=90 else "Good" if score>=75 else "Satisfactory"
            })
        body = {"examId": exam_id, "subjectId": subj["_id"], "classId": CLASS_A,
                "academicYear": AY, "students": student_marks}
        r = post("marks", body, with_branch=False)
        print(f"  ✓ {exam_name[:25]} | {subj['name']}" if ok(r) else f"  - {exam_name[:20]} | {subj['name']}: {r.get('message','')}")

marks_for_exam("First Term Exam", EXAMS.get("First Term Exam"), MARK_PROFILES)
marks_for_exam("Class Test – June", EXAMS.get("Class Test – June"),
               [[70,68,72,65,71,69],[80,78,82,76,81,79],[62,60,65,58,63,61],[75,73,78,70,76,74],[85,83,88,81,86,84]])

# ─────────────────────────────────────────────────────────────────────────────
# 5. ATTENDANCE
# ─────────────────────────────────────────────────────────────────────────────
print("\n[5] Attendance for grade A...")
random.seed(77)
dates = [
    "2026-05-25","2026-05-26","2026-05-27","2026-05-28",
    "2026-06-01","2026-06-02","2026-06-03",
]
for date in dates:
    recs = []
    for st in STUDENTS:
        r_val = random.random()
        status = "present" if r_val > 0.15 else "absent" if r_val > 0.05 else "late"
        recs.append({"studentId": st["_id"], "status": status})
    body = {"date": date, "classId": CLASS_A, "section": CLASS_NAME,
            "academicYear": AY, "records": recs}
    r = post("attendance", body)
    n_present = sum(1 for rec in recs if rec["status"] == "present")
    print(f"  ✓ {date} – {n_present}/{len(recs)} present" if ok(r) else f"  - {date}: {r.get('message','')}")

# ─────────────────────────────────────────────────────────────────────────────
# 6. ANNOUNCEMENTS
# ─────────────────────────────────────────────────────────────────────────────
print("\n[6] Announcements...")
ANNOUNCEMENTS = [
    {"title":"Welcome to Grade A – Academic Year 2026-27",
     "message":"Dear Parents and Students, welcome to Grade A! We are excited to begin AY 2026-27. Please ensure your child attends school in proper uniform starting June 1.",
     "type":"general","priority":"high","expiresAt":"2026-07-15T00:00:00.000Z"},
    {"title":"First Term Exam Results Published",
     "message":"First Term Exam results for Grade A are now available. Students scored well overall. Please review the mark sheet and discuss with the class teacher if needed.",
     "type":"academic","priority":"normal","expiresAt":"2026-06-30T00:00:00.000Z"},
    {"title":"Class Test – June 5, 2026",
     "message":"A class test covering all subjects taught in May will be held on June 5, 2026. Ensure students revise all completed chapters and exercises.",
     "type":"academic","priority":"urgent","expiresAt":"2026-06-06T00:00:00.000Z"},
    {"title":"Eid Al-Adha Holiday – June 15-20",
     "message":"School will be closed from June 15 to June 20, 2026 for Eid Al-Adha. Classes resume June 21. Eid Mubarak!",
     "type":"event","priority":"normal","expiresAt":"2026-06-21T00:00:00.000Z"},
    {"title":"Parent-Teacher Meeting – July 5",
     "message":"Parent-Teacher meeting for Grade A will be held July 5, 2026, 9 AM–11 AM. Please bring your child's report card. Attendance is mandatory for all parents.",
     "type":"general","priority":"high","expiresAt":"2026-07-06T00:00:00.000Z"},
    {"title":"Fee Payment Due – June 10",
     "message":"Monthly fee for June 2026 is due by June 10. Kindly pay at the school office to avoid late penalty charges.",
     "type":"general","priority":"normal","expiresAt":"2026-06-11T00:00:00.000Z"},
    {"title":"Annual Sports Day – June 25, 2026",
     "message":"Friends Center Manama Annual Sports Day will be held on June 25, 2026. Grade A students participate in relay race, drawing, and spelling bee competitions.",
     "type":"event","priority":"normal","expiresAt":"2026-06-26T00:00:00.000Z"},
]
for ann in ANNOUNCEMENTS:
    body = {**ann, "targetScope":"branch", "targetRoles":["all"],
            "targetBranchIds":[BRANCH], "targetBranchNames":["Friends Center Manama"]}
    r = post("announcements", body, with_branch=False)
    print(f"  ✓ {ann['title'][:55]}" if ok(r) else f"  - {ann['title'][:40]}: {r.get('message','')}")

# ─────────────────────────────────────────────────────────────────────────────
# 7. LMS – CHAPTERS & LESSONS
# ─────────────────────────────────────────────────────────────────────────────
print("\n[7] LMS for grade A...")
LMS_CURRICULUM = [
    {"subjectCode":"ISLA","chapters":[
        {"title":"Introduction to Islamic Belief","order":1,"lessons":[
            {"title":"Pillars of Islam","content":"The five pillars of Islam are Shahada, Salah, Zakat, Sawm, and Hajj. Each pillar is a foundation of a Muslim's faith and practice.","duration":30},
            {"title":"Pillars of Iman","content":"The six pillars of Iman: belief in Allah, His Angels, His Books, His Messengers, the Last Day, and Divine Decree.","duration":25},
        ]},
        {"title":"Daily Duas and Supplications","order":2,"lessons":[
            {"title":"Morning and Evening Duas","content":"Learn the duas for morning (Asbahna) and evening (Amsayna). Practice daily recitation and understand the meanings.","duration":30},
            {"title":"Duas Before and After Eating","content":"Bismillah before eating, Alhamdulillah after eating. Learn the full supplications and their English translations.","duration":20},
        ]},
        {"title":"Stories of the Prophets","order":3,"lessons":[
            {"title":"Story of Prophet Adam (AS)","content":"Prophet Adam AS was the first human and the first Prophet. Allah created him from clay and breathed life into him. He and Hawa AS lived in Jannah before descending to Earth.","duration":35},
            {"title":"Story of Prophet Nuh (AS)","content":"Prophet Nuh AS called his people to worship Allah for 950 years. When they refused, Allah commanded him to build an Ark. The great flood came and only believers were saved.","duration":35},
        ]},
    ]},
    {"subjectCode":"ENGA","chapters":[
        {"title":"Reading and Comprehension","order":1,"lessons":[
            {"title":"Reading Strategies","content":"Good readers preview text, make predictions, visualise, ask questions, and summarise. Practice these strategies with short passages every day.","duration":30},
            {"title":"Comprehension: The New School","content":"Read the passage about Ahmed's first day at a new school. Answer: What was Ahmed feeling? What did he do to make friends? How did the day end?","duration":35},
        ]},
        {"title":"Grammar – Nouns and Verbs","order":2,"lessons":[
            {"title":"Common and Proper Nouns","content":"A common noun names any person, place, or thing (e.g., school, city). A proper noun names a specific one (e.g., Friends Center, Manama). Exercise: Identify nouns in sentences.","duration":25},
            {"title":"Action Verbs","content":"Verbs show action (run, write, think). Every sentence needs a subject and a verb. Exercise: Fill in the blanks with correct verbs from the word bank.","duration":25},
        ]},
        {"title":"Writing Skills","order":3,"lessons":[
            {"title":"Writing a Paragraph","content":"A paragraph has a topic sentence, supporting details, and a concluding sentence. Practice writing a paragraph about your favourite hobby in 5 sentences.","duration":40},
            {"title":"Descriptive Writing","content":"Descriptive writing uses sensory details (sight, sound, smell, touch, taste). Write a 100-word description of your school garden.","duration":35},
        ]},
    ]},
    {"subjectCode":"MTHA","chapters":[
        {"title":"Numbers and Place Value","order":1,"lessons":[
            {"title":"Place Value up to 1000","content":"Units, tens, hundreds, thousands. The digit 4 in 432 means 400. Practice: Write 567 in expanded form = 500 + 60 + 7. Exercises on page 12-14.","duration":30},
            {"title":"Comparing and Ordering Numbers","content":"Use <, >, = to compare numbers. Order 324, 243, 432, 234 from smallest to largest: 234 < 243 < 324 < 432.","duration":25},
        ]},
        {"title":"Addition and Subtraction","order":2,"lessons":[
            {"title":"Addition with Regrouping","content":"When digits in a column add up to 10 or more, regroup (carry). Example: 347 + 286 = 633. Work through column addition with regrouping step by step.","duration":35},
            {"title":"Subtraction with Borrowing","content":"When the top digit is smaller, borrow from the next column. Example: 503 − 267 = 236. Step-by-step borrowing practice.","duration":35},
        ]},
        {"title":"Multiplication","order":3,"lessons":[
            {"title":"Times Tables 2 to 5","content":"Memorise multiplication tables 2, 3, 4, 5. Use the skip-counting method. Practice: 3 × 7 = 21, 4 × 8 = 32. Complete the multiplication grid.","duration":30},
            {"title":"Multiplication Word Problems","content":"Read word problems carefully. Find the key numbers and operation. Example: 5 baskets, each has 8 apples. Total = 5 × 8 = 40 apples.","duration":30},
        ]},
    ]},
    {"subjectCode":"SCAA","chapters":[
        {"title":"Living and Non-Living Things","order":1,"lessons":[
            {"title":"Characteristics of Living Things","content":"Living things grow, reproduce, respond to stimuli, need food and water, and breathe. Non-living things do not do these. Sort objects into living and non-living.","duration":30},
            {"title":"Plants Around Us","content":"Plants have roots, stem, leaves, flowers, and fruit. Roots absorb water, leaves make food through photosynthesis. Label a plant diagram.","duration":35},
        ]},
        {"title":"The Water Cycle","order":2,"lessons":[
            {"title":"Evaporation and Condensation","content":"The sun heats water → it evaporates (liquid to gas). High up in the sky, water vapour cools → condensation (gas to liquid) forms clouds.","duration":30},
            {"title":"Precipitation and Collection","content":"When clouds get heavy, water falls as rain, hail, or snow (precipitation). Water collects in rivers, lakes, and oceans. The cycle repeats.","duration":30},
        ]},
    ]},
    {"subjectCode":"ARBA","chapters":[
        {"title":"Arabic Alphabet and Sounds","order":1,"lessons":[
            {"title":"Letters ا to ز","content":"Review the first 9 Arabic letters: ا، ب، ت، ث، ج، ح، خ، د، ذ، ر، ز. Practice writing each letter in its initial, medial, and final forms.","duration":30},
            {"title":"Letters س to ق","content":"Learn letters س، ش، ص، ض، ط، ظ، ع، غ، ف، ق. Pay attention to letters with dots. Trace and copy each letter three times.","duration":30},
        ]},
        {"title":"Basic Arabic Vocabulary","order":2,"lessons":[
            {"title":"Classroom Objects (أدوات المدرسة)","content":"Vocabulary: كتاب (book)، قلم (pen)، مدرسة (school)، فصل (classroom)، طالب (student)، معلم (teacher). Use each word in a short sentence.","duration":25},
            {"title":"Family Members (أفراد الأسرة)","content":"Vocabulary: أب (father)، أم (mother)، أخ (brother)، أخت (sister)، جد (grandfather)، جدة (grandmother). Practise by drawing and labelling your family tree.","duration":25},
        ]},
    ]},
    {"subjectCode":"SSTA","chapters":[
        {"title":"My Community","order":1,"lessons":[
            {"title":"Our Neighbourhood","content":"A neighbourhood has homes, shops, schools, mosques, and parks. People in a community help each other. Name 5 places in your neighbourhood and their purpose.","duration":25},
            {"title":"Community Helpers","content":"Doctors, teachers, police, firefighters, and shopkeepers are community helpers. Each has an important role. Draw and write about your favourite community helper.","duration":25},
        ]},
        {"title":"Bahrain – Our Home","order":2,"lessons":[
            {"title":"Kingdom of Bahrain","content":"Bahrain is an island nation in the Arabian Gulf. Capital: Manama. Official language: Arabic. Currency: Bahraini Dinar (BD). Flag: red and white.","duration":30},
            {"title":"Bahrain's History and Culture","content":"Bahrain has a rich history as a pearl diving centre and trade hub. Famous landmarks: Al Fateh Mosque, Bahrain Fort, Tree of Life. Cultural practices: traditional dress, hospitality.","duration":30},
        ]},
    ]},
]

for curr in LMS_CURRICULUM:
    sc = curr["subjectCode"]
    subj = SUBJECTS.get(sc)
    if not subj:
        print(f"  !! No subject for {sc}, skip")
        continue
    for ch_i, ch in enumerate(curr["chapters"], 1):
        ch_body = {"name": ch["title"], "subjectId": subj["_id"],
                   "classId": CLASS_A, "chapterNumber": ch["order"],
                   "description": "", "status": "active"}
        r = post("lms/chapters", ch_body, with_branch=False)
        if ok(r):
            ch_id = r.get("data", {}).get("_id")
            print(f"  ✓ Chapter: {ch['title'][:45]}")
            for ls_i, ls in enumerate(ch.get("lessons", []), 1):
                ls_body = {"title": ls["title"], "chapterId": ch_id,
                           "subjectId": subj["_id"], "classId": CLASS_A,
                           "body": ls["content"], "contentType": "lesson",
                           "duration": ls["duration"], "sortOrder": ls_i,
                           "status": "published"}
                lr = post("lms/content", ls_body, with_branch=False)
                print(f"    ✓ Lesson: {ls['title'][:40]}" if ok(lr) else f"    - Lesson {ls['title'][:30]}: {lr.get('message','')}")
        else:
            print(f"  - Chapter {ch['title'][:35]}: {r.get('message','')}")

# ─────────────────────────────────────────────────────────────────────────────
# 8. HOMEWORK
# ─────────────────────────────────────────────────────────────────────────────
print("\n[8] Homework for grade A...")
HOMEWORK = [
    ("ISLA","ISL","Learn the Five Pillars of Islam","Write each pillar, its Arabic name, and one sentence explaining it. Memorise all five for the next class.","2026-06-01","2026-06-05"),
    ("ISLA","ISL","Dua Practice Sheet","Write the dua before eating and dua before sleeping in Arabic. Practise reciting them with correct pronunciation.","2026-06-03","2026-06-08"),
    ("ENGA","ENG","Reading: The New School – Q&A","Read pages 22-24 in your English reader. Answer all 5 comprehension questions in full sentences.","2026-06-01","2026-06-04"),
    ("ENGA","ENG","Write a Paragraph About Your Hobby","Write a paragraph of at least 6 sentences describing your favourite hobby. Include a topic sentence and concluding sentence.","2026-06-03","2026-06-09"),
    ("MTHA","MTH","Exercise 2.3 – Addition with Regrouping","Solve all 10 problems in Exercise 2.3 (page 28). Show full column-addition working for each problem.","2026-06-01","2026-06-05"),
    ("MTHA","MTH","Times Tables Practice: 3, 4, 5","Write out the 3, 4, and 5 times tables (up to ×12) three times each. Then solve the 10 mixed practice problems on page 35.","2026-06-03","2026-06-07"),
    ("SCAA","SCI","Water Cycle Diagram","Draw and label a complete water cycle diagram. Include: evaporation, condensation, precipitation, and collection. Add arrows showing the flow.","2026-06-02","2026-06-07"),
    ("ARBA","ARA","Arabic Handwriting – Page 42","Copy the paragraph on page 42 of the Arabic textbook three times. Focus on neat letter formation and correct joining.","2026-06-01","2026-06-04"),
    ("SSTA","SST","My Community Map","Draw a simple map of your neighbourhood. Label at least 6 places (school, mosque, shop, park, etc.) and write one sentence about each.","2026-06-02","2026-06-09"),
]
for subcode, sname, title, desc, date, due in HOMEWORK:
    subj = SUBJECTS.get(subcode)
    body = {"classId": CLASS_A, "className": CLASS_NAME, "title": title,
            "description": desc, "date": date, "dueDate": due, "subjectName": sname}
    if subj: body["subjectId"] = subj["_id"]
    r = post("homework", body, with_branch=False)
    print(f"  ✓ {title[:50]}" if ok(r) else f"  - {title[:40]}: {r.get('message','')}")

print("\n✅ Grade A seed complete!")
print(f"   Students: {len(STUDENTS)}")
print(f"   Subjects: {len(SUBJECTS)}")
print(f"   Exams: {len(EXAMS)}")
