#!/usr/bin/env python3
"""Demo data seed - corrected schemas."""
import json, random
from urllib.request import urlopen, Request
from urllib.error import HTTPError

BASE   = "http://localhost:8000/api"
TOKEN  = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2OGRlYTkxNWEwYjIyMTViYjljMDBhZDIiLCJpYXQiOjE3ODA0NjU3MDEsImV4cCI6MTc4MTA3MDUwMX0.VVdeauN3Rg0HlJn3YIftpJUCBuMGDH53v03To76mEwk"
BRANCH = "698a1b39119c50f2856fe3ee"
CLASS_G7   = "69f33f42b76853b1af1936b4"
CLASS_G8   = "69f33f4cb76853b1af1936bc"
CLASS_HIGH = "69f33f0cb76853b1af193678"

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

H = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}
random.seed(42)

def post(path, body):
    req = Request(f"{BASE}/{path}", json.dumps(body).encode(), H, method="POST")
    try:
        with urlopen(req, timeout=15) as r:
            return json.loads(r.read())
    except HTTPError as e:
        d = json.loads(e.read()); print(f"  !! {path}: {d.get('message','')}"); return d

def ok(r): return r.get("success", False)

S = {}  # subject_ids
E = {}  # exam_ids
C = []  # chapter records

# 1. SUBJECTS  (classIds is array, no organizationId)
print("\n[1] Subjects...")
for name, code, cid, suffix in [
    ("Islamic Studies","ISL",CLASS_G7,"G7"),("Arabic Language","ARA",CLASS_G7,"G7"),
    ("English",        "ENG",CLASS_G7,"G7"),("Mathematics",   "MTH",CLASS_G7,"G7"),
    ("Science",        "SCI",CLASS_G7,"G7"),
    ("Islamic Studies","ISL",CLASS_G8,"G8"),("Arabic Language","ARA",CLASS_G8,"G8"),
    ("English",        "ENG",CLASS_G8,"G8"),("Mathematics",   "MTH",CLASS_G8,"G8"),
    ("Science",        "SCI",CLASS_G8,"G8"),
    ("Islamic Studies","ISL",CLASS_HIGH,"HI"),("Fiqh",         "FQH",CLASS_HIGH,"HI"),
    ("Aqeedah",        "AQD",CLASS_HIGH,"HI"),("Arabic Grammar","AGR",CLASS_HIGH,"HI"),
    ("English",        "ENG",CLASS_HIGH,"HI"),
]:
    r = post("subjects", {"name": name, "code": f"{code}{suffix}", "classIds": [cid], "branchId": BRANCH})
    if ok(r):
        S[f"{code}_{cid}"] = r["data"]["_id"]
        print(f"  ✓ {name} {suffix}")
    else:
        print(f"  - {name} {suffix}")

# 2. EXAMS  (no organizationId)
print("\n[2] Exams...")
for name, etype, start, end in [
    ("First Term Exam","term","2026-05-01","2026-05-15"),
    ("Mid Term Exam","half_yearly","2026-08-01","2026-08-10"),
    ("Final Term Exam","annual","2026-11-01","2026-11-15"),
    ("Class Test June","class_test","2026-06-05","2026-06-05"),
]:
    r = post("exams", {"name":name,"academicYear":"2026-27","examType":etype,"startDate":start,"endDate":end,"branchId":BRANCH})
    if ok(r): E[name]=r["data"]["_id"]; print(f"  ✓ {name}")
    else: print(f"  - {name}")

# 3. MARKS
print("\n[3] Marks...")
first_exam = list(E.values())[0] if E else None
if first_exam:
    for subkey, classId, students, subj_label, date in [
        (f"ISL_{CLASS_G8}", CLASS_G8, STUDENTS_G8, "ISL G8", "2026-05-03"),
        (f"ENG_{CLASS_G8}", CLASS_G8, STUDENTS_G8, "ENG G8", "2026-05-05"),
        (f"MTH_{CLASS_G8}", CLASS_G8, STUDENTS_G8, "MTH G8", "2026-05-07"),
        (f"ISL_{CLASS_G7}", CLASS_G7, STUDENTS_G7, "ISL G7", "2026-05-03"),
        (f"ENG_{CLASS_G7}", CLASS_G7, STUDENTS_G7, "ENG G7", "2026-05-05"),
    ]:
        sid = S.get(subkey)
        if not sid: print(f"  - no subject {subkey}"); continue
        entries = [{"studentId":s["_id"],"studentName":s["name"],"admissionNo":s["admissionNo"],
                    "mark":random.randint(60,98),"grade":"A"} for s in students]
        r = post("marks/save", {"examId":first_exam,"subjectId":sid,"classId":classId,
                                "examDate":date,"entries":entries,"isFinalized":True,"branchId":BRANCH})
        print(f"  ✓ {subj_label}" if ok(r) else f"  - {subj_label}: {r.get('message','')}")

# 4. ATTENDANCE  (records only need studentId + status)
print("\n[4] Attendance...")
for date, cid, section, npresent in [
    ("2026-06-01",CLASS_G8,"STD 8",5),("2026-06-02",CLASS_G8,"STD 8",6),
    ("2026-06-03",CLASS_G8,"STD 8",4),("2026-05-28",CLASS_G8,"STD 8",5),
    ("2026-06-01",CLASS_G7,"STD 7",5),("2026-06-02",CLASS_G7,"STD 7",6),
    ("2026-06-03",CLASS_G7,"STD 7",4),("2026-05-28",CLASS_G7,"STD 7",4),
]:
    students = STUDENTS_G8 if cid == CLASS_G8 else STUDENTS_G7
    recs = [{"studentId":s["_id"],"status":"present" if i<npresent else ("late" if i==npresent else "absent")}
            for i,s in enumerate(students)]
    r = post("attendance", {"date":date,"classId":cid,"section":section,"academicYear":"2026-27","records":recs})
    print(f"  ✓ {date} {section}" if ok(r) else f"  - {date} {section}: {r.get('message','')}")

# 5. ANNOUNCEMENTS
print("\n[5] Announcements...")
for ann in [
    {"title":"Welcome Back – Academic Year 2026-27",
     "message":"Dear Parents, we warmly welcome you back to Friends Center Manama for AY 2026-27. Classes commence June 1. Please ensure students are in proper uniform.",
     "type":"general","priority":"high","targetRoles":["parent"],"targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"],"expiresAt":"2026-07-01"},
    {"title":"First Term Exam Schedule",
     "message":"First Term Exams are scheduled May 1–15, 2026. Hall tickets must be collected from the office. Students should revise all chapters covered this term.",
     "type":"academic","priority":"high","targetRoles":["parent"],"targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"],"expiresAt":"2026-05-16"},
    {"title":"Eid Al-Adha Holiday – June 15–20",
     "message":"School will be closed June 15–20, 2026 for Eid Al-Adha. Classes resume June 21. Eid Mubarak to all!",
     "type":"holiday","priority":"medium","targetRoles":["parent"],"targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"],"expiresAt":"2026-06-21"},
    {"title":"Fee Payment Reminder – June 2026",
     "message":"Monthly fee for June 2026 is due by June 10. Late payments attract a penalty. Please pay at the school office.",
     "type":"fee","priority":"medium","targetRoles":["parent"],"targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"],"expiresAt":"2026-06-15"},
    {"title":"Annual Sports Day – June 25, 2026",
     "message":"Friends Center Manama Annual Sports Day on June 25, 2026. All students participate. Parents are cordially invited.",
     "type":"event","priority":"low","targetRoles":["parent"],"targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"],"expiresAt":"2026-06-26"},
    {"title":"Parent-Teacher Meeting – July 5",
     "message":"Parent-Teacher meeting is scheduled for July 5, 2026, 9 AM – 12 PM. Please bring your child's report card. Attendance is mandatory.",
     "type":"general","priority":"high","targetRoles":["parent"],"targetBranchIds":[BRANCH],"targetBranchNames":["Friends Center Manama"],"expiresAt":"2026-07-06"},
]:
    r = post("announcements", ann)
    print(f"  ✓ {ann['title'][:55]}" if ok(r) else f"  - {ann['title'][:40]}: {r.get('message','')}")

# 6. HOMEWORK
print("\n[6] Homework...")
hw_list = []
for subkey, cid, title, desc, date, due in [
    (f"ISL_{CLASS_G8}", CLASS_G8, "Memorise Surah Al-Mulk (v1-10)", "Read translation and write meaning of each verse in notebook.", "2026-06-03","2026-06-07"),
    (f"ENG_{CLASS_G8}", CLASS_G8, "Essay: My Ideal School", "Write a 200-word essay. Use proper paragraphs and grammar.", "2026-06-03","2026-06-08"),
    (f"MTH_{CLASS_G8}", CLASS_G8, "Chapter 5 – Exercise 5.3", "Solve all problems showing full working.", "2026-06-01","2026-06-05"),
    (f"ISL_{CLASS_G7}", CLASS_G7, "Learn Daily Duas", "Memorise duas for entering/leaving house, before eating, before sleeping.", "2026-06-02","2026-06-09"),
    (f"ENG_{CLASS_G7}", CLASS_G7, "Reading Practice – Chapter 4", "Read chapter 4 aloud twice and answer the comprehension questions on page 38.", "2026-06-03","2026-06-06"),
    (f"MTH_{CLASS_G7}", CLASS_G7, "Chapter 3 – Exercise 3.4", "Solve all problems in Exercise 3.4. Show full working.", "2026-06-03","2026-06-06"),
]:
    sid = S.get(subkey)
    body = {"title":title,"description":desc,"classId":cid,"date":date,"dueDate":due,"branchId":BRANCH}
    if sid: body["subjectId"] = sid
    r = post("homework", body)
    print(f"  ✓ {title[:50]}" if ok(r) else f"  - {title[:40]}: {r.get('message','')}")

# 7. LMS chapters + content
print("\n[7] LMS Chapters...")
for code, cid, suffix, chapters in [
    ("ISL",CLASS_G8,"G8",[("Introduction to Tawheed",1),("Pillars of Islam",2),("Pillars of Iman",3),("Seerah Basics",4)]),
    ("ENG",CLASS_G8,"G8",[("Parts of Speech",1),("Reading Comprehension",2),("Creative Writing",3)]),
    ("ISL",CLASS_G7,"G7",[("Seerah of the Prophet ﷺ",1),("Islamic Etiquettes",2),("Surahs & Duas",3)]),
    ("MTH",CLASS_G7,"G7",[("Fractions & Decimals",1),("Ratio & Proportion",2),("Geometry Basics",3)]),
    ("ISL",CLASS_HIGH,"HI",[("Tafseer Al-Baqarah (Intro)",1),("Principles of Fiqh",2),("Aqeedah: Asmaul Husna",3)]),
]:
    sid = S.get(f"{code}_{cid}")
    if not sid: print(f"  - no subject {code} {suffix}"); continue
    for cname, cnum in chapters:
        r = post("lms/chapters", {"subjectId":sid,"classId":cid,"name":cname,"chapterNumber":cnum,"description":f"Chapter {cnum}: {cname}","branchId":BRANCH})
        if ok(r):
            chap_id = r["data"]["_id"]
            C.append(chap_id)
            print(f"  ✓ {cname}")
            if cnum <= 2:  # add lesson content to first 2 chapters
                post("lms/content", {"chapterId":chap_id,"subjectId":sid,"classId":cid,
                    "title":f"Lesson 1 – {cname}",
                    "contentType":"lesson",
                    "body":f"<p><strong>{cname}</strong> — Study this chapter carefully. Take notes as you read.</p>",
                    "branchId":BRANCH})
        else:
            print(f"  - {cname}: {r.get('message','')}")

print(f"\n✅ Seed complete — subjects:{len(S)} exams:{len(E)} chapters:{len(C)}")
