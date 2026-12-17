/**
 * Full model letters for the built-in writing tests, by task id. Each uses only facts from that task's case notes.
 * The whole letter, with greeting and sign-off, stays within the exam's 180–200 words.
 */
export const writingModelLetters: Record<string, string> = {
  'write-1': `Dear Dr Smith,

I am writing to refer Mrs Emily Watson, aged 62, for specialist review of her poorly controlled type 2 diabetes mellitus, which is complicated by recurrent hypoglycaemia.

Mrs Watson was diagnosed nine years ago and has taken gliclazide for the past three years. Metformin was stopped in 2024 because of persistent diarrhoea. Over the last six months, her HbA1c has risen from 8.1% to 8.9%. However, she has also had four hypoglycaemic episodes in six weeks, with a lowest reading of 2.9 mmol/L. Two of these occurred at night.

Last week, a neighbour found her confused, and she recovered after a glucose drink. This is particularly concerning because she lives alone and drives. Missed lunches and reduced kidney function, with an eGFR of 52, may be increasing her risk.

Today, I reduced her gliclazide from 160 mg to 80 mg twice daily. I also advised her to eat regularly, carry glucose and check her level before driving and at bedtime.

I would be grateful if you could assess her, recommend a safer treatment plan and advise whether gliclazide should be continued.

Please contact me if you need any further information.

Yours sincerely,

Doctor`,
  'write-2': `Dear Community Nurse,

I am writing to refer Mrs Linda Thompson, aged 72, into your care. She is being discharged today after treatment for community-acquired pneumonia.

Mrs Thompson was admitted five days ago with a fever, a productive cough and an oxygen saturation of 86%. She was treated with intravenous amoxicillin for two days, followed by oral amoxicillin, and with oxygen therapy, which was stopped yesterday. She is now afebrile, and her saturation has returned to its usual level of 92% on room air. However, she still becomes mildly breathless on the stairs.

She also has chronic obstructive pulmonary disease. She uses a salbutamol inhaler when required, but her technique was poor and had to be corrected on the ward. She lives alone, and her daughter visits only at weekends.

I would be grateful if you could visit her at home to monitor her breathing and temperature. Please check her inhaler technique and ensure that she completes the remaining three days of amoxicillin. If her breathlessness worsens or her fever returns, please arrange an urgent medical review. A chest X-ray is booked in six weeks.

Please contact me if you have any questions.

Yours faithfully,

Doctor`,
  'write-3': `Dear Community Health Nurse,

I am writing to refer Mr Peter Dunbar, aged 86, for ongoing monitoring and support. He is moving to Centreville next week to live with his daughter, Susan.

Mr Dunbar has had type 2 diabetes mellitus for 20 years and takes metformin. His condition is complicated by neuropathy, with reduced feeling in both feet. He has no foot ulcers at present, although he wears loose slippers. He also has atrial fibrillation, for which he takes warfarin.

Unfortunately, his HbA1c is 9.1%, as he misses his tablets several times a week and does not follow a suitable diet. His latest INR was 3.8, which is above his target range of 2 to 3. This is a particular concern because he drinks four or five beers a day, which makes warfarin less safe. He has agreed to try to reduce this.

I would be grateful if you could repeat his INR in one week, monitor his blood glucose and examine his feet regularly. Please also support him with his diet, alcohol intake and medication. His daughter is willing to help with meals and tablets.

Please contact me if you require any further information.

Yours faithfully,

Doctor`,
  'write-4': `Dear Emergency Department Consultant,

I am writing to refer Ms Georgine Ponsford, aged 45, for urgent assessment of a suspected relapse of pericarditis.

Ms Ponsford presented today with a 12-hour history of sharp central chest pain. The pain is worse when she lies flat or breathes deeply, and it is relieved when she sits forward. She had a viral sore throat last week.

On examination, a pericardial friction rub was heard. She has a low-grade fever of 37.9°C and a pulse of 108, but her blood pressure is stable at 118/74. Her jugular venous pressure is normal. Her ECG shows widespread ST elevation.

Eight months ago, she had acute pericarditis, which resolved fully after three months of treatment with ibuprofen and colchicine. She has no cardiac risk factors, regular medication or allergies. I have given her paracetamol only.

I would be grateful if you could assess her immediately on arrival. She requires troponin levels and an echocardiogram to confirm the diagnosis and exclude other serious causes of her pain. Please also begin appropriate treatment.

Her husband is travelling with her. Please contact me if you need any further information.

Yours faithfully,

Doctor`,
  'write-5': `Dear Ms Ponsford,

I am writing regarding Mr Lionel Ramamurthy, aged 79, who is recovering from pneumonia. He will be discharged back to your retirement home tomorrow, 11 February.

Mr Ramamurthy was admitted on 4 February with a fever, a cough and confusion. He was treated with intravenous fluids and ceftriaxone for four days, followed by oral amoxicillin. He has now been afebrile for three days, his confusion has resolved, and his oxygen saturation is 96% on room air.

However, he is still weak. Although he was previously independent, he is now ambulating with a walking frame and tires after about 20 metres. He also lost 2 kg during his illness, but his appetite is improving.

I would be grateful if you could supervise him when he walks and encourage him to increase his activity gradually. Please give him a high-protein drink twice daily and monitor his weight. He should take amoxicillin 500 mg three times daily until 14 February. His amlodipine for hypertension remains unchanged.

If his fever, confusion or breathlessness returns, please arrange an urgent medical review. Otherwise, his doctor will see him on 18 February.

Please contact me if you have any questions.

Yours sincerely,

Doctor`,
  'write-6': `Dear Community Care Coordinator,

I am writing to refer Mrs Helen Brown, aged 68, for monitoring and support at home following treatment of a fractured wrist.

Two days ago, Mrs Brown slipped on a wet kitchen floor and fractured her right wrist. The fracture was reduced, and a plaster cast was applied, which she will need for six weeks. Her fingers are warm with normal feeling, although there is mild swelling. She has been prescribed regular paracetamol, with codeine at night if required.

Mrs Brown lives alone and is right-handed. She therefore cannot cook, bathe or dress without help. This was also her second fall this year. She takes alendronate for osteoporosis, so any further fall could cause another fracture.

I would be grateful if your team could arrange daily help with her personal care and meals. Please check her pain and her cast. Increasing swelling, numbness or a change in the colour of her fingers would require urgent medical review. A home safety check would also be helpful, as there are loose rugs in her house.

She will attend the fracture clinic in one week. Please contact me if you need any further information.

Yours faithfully,

Doctor`,
  'write-7': `Dear Dr Ahmed,

I am writing to notify you of a potentially serious drug interaction affecting your patient, Mrs Linda Chen, aged 71. She takes warfarin and was prescribed clarithromycin today.

Mrs Chen has a chest infection, with a productive cough for four days and a temperature of 37.6°C. She is not breathless. An out-of-hours clinic prescribed clarithromycin 500 mg twice daily for seven days but was not told about her warfarin. She takes 3 mg daily for atrial fibrillation, and her INR has been stable between 2.3 and 2.6. It was last checked three weeks ago.

As you are aware, clarithromycin can increase the effect of warfarin, which would put her at risk of an elevated INR and bleeding. For this reason, it has not been supplied. She currently has no bruising or bleeding.

I would be grateful if you could review her treatment today and consider a different antibiotic. Please note that penicillin caused a rash in 2015. If clarithromycin is essential, she will need early INR monitoring and possibly a lower dose of warfarin.

Mrs Chen is waiting at home for advice. Please contact me if you would like to discuss this matter.

Yours sincerely,

Doctor`,
  'write-8': `Dear Dr Patel,

I am writing to refer Mr James Cole, aged 55, for urgent cardiology assessment of central chest pain with new ECG changes.

For two weeks, Mr Cole has had chest pain when climbing stairs, which was relieved by rest. Today, however, the pain occurred at rest. It lasted for 20 minutes, spread to his left arm and was accompanied by sweating. He is now free of pain.

His ECG shows T-wave inversion in leads V2 to V4, which was not present in 2024. His blood pressure is 158/94. His heart sounds are normal, and his chest is clear.

Mr Cole has several risk factors for coronary disease. He takes amlodipine for hypertension and has smoked 20 cigarettes a day for 30 years. His cholesterol is 6.4 mmol/L, and his father had a myocardial infarction at the age of 58.

I have given him aspirin 300 mg and a glyceryl trinitrate spray. These features suggest an acute coronary syndrome. I would therefore be grateful if you could assess him urgently, measure his troponin, and consider angiography.

An ambulance has been booked. Please contact me if you require any further information.

Yours sincerely,

Doctor`,
  'write-9': `Dear Residential Aged Care Manager,

I am writing to arrange the transfer of Mrs Amrit Singh, aged 84, to your residential care facility on Monday. She can no longer be cared for safely at home because of increasing confusion and falls.

Mrs Singh was diagnosed with Alzheimer's dementia in 2023, and her confusion has increased over the past three months. Infection and medication have been excluded as causes. She has left the gas on twice and has been found outside at night.

She has also had four falls in two months. The most recent bruised her hip, but an X-ray showed no fracture. She needs a frame, which she often forgets, and help from one person.

Her son works full time and cannot provide the supervision that she requires. Both Mrs Singh and her family have agreed to this move.

I would be grateful if your staff could supervise her closely, particularly at night and when she walks. She needs to be given her medicines and reminded to eat and drink. She is vegetarian and speaks Punjabi and English.

A medication list is attached. Please contact me if you need any further information.

Yours faithfully,

Doctor`,
  'write-10': `Dear Dr Lewis,

I am writing to refer Mr Ali Khan, aged 47, for urgent assessment of chronic abdominal pain, weight loss and iron deficiency.

For five months, Mr Khan has had intermittent upper abdominal pain, which is worse after meals. He also feels full quickly and has lost 6 kg in three months without trying. He has not had any vomiting, black stools or difficulty swallowing. Eight weeks of omeprazole 20 mg daily did not improve his symptoms.

On examination, he has mild epigastric tenderness but no mass. An abdominal ultrasound scan last month was normal. However, blood tests show a haemoglobin of 118 g/L and a low ferritin level. Tests for Helicobacter pylori and coeliac disease were negative, and his liver and kidney function are normal.

Mr Khan used ibuprofen occasionally, but he has now stopped it. His uncle had stomach cancer at the age of 60, and he is worried about this possibility.

In view of his persistent symptoms, weight loss and low iron, I would be grateful if you could see him urgently and arrange an endoscopy. Please also advise on his further management.

Please contact me if you require any further information.

Yours sincerely,

Doctor`,
  'write-11': `Dear Dr Williams,

I am writing to inform you that Mr Michael O'Brien, aged 68, is being discharged today following treatment for an exacerbation of congestive heart failure.

Mr O'Brien was admitted six days ago with breathlessness at rest and leg swelling. He had been eating salty ready meals and had missed his furosemide for a week. An echocardiogram showed an ejection fraction of 35%.

Following good diuresis with intravenous furosemide, his weight has fallen from 91 kg to 84 kg. He is no longer breathless at rest, his lungs are clear, and his blood pressure is 124/72. His potassium and creatinine are normal.

His ramipril has been increased from 2.5 mg to 5 mg daily, and he now takes furosemide 40 mg twice daily. Bisoprolol 5 mg remains unchanged. He has been advised to weigh himself daily, follow a low-salt diet and take his tablets regularly.

I would be grateful if you could check his blood pressure, kidney function and potassium in one to two weeks. Please review him promptly if his weight rises or his breathlessness returns. A heart failure nurse will visit him in one week.

Please contact me if you have any questions.

Yours sincerely,

Doctor`,
  'write-12': `Dear Community Mental Health Team,

I am writing to refer Ms Sarah Nguyen, aged 22, for community follow-up. She is being discharged today after treatment for severe anxiety and depression.

Ms Nguyen, a university student, was admitted 12 days ago after three months of low mood, poor sleep and reduced appetite. She also had thoughts of suicide, without a plan or an attempt. Her symptoms began after she failed her exams and her relationship ended. She has no previous psychiatric history.

Sertraline 50 mg daily was started ten days ago, and the mild nausea that it caused is settling. Her mood, sleep and appetite have improved, and she has not had any suicidal thoughts for a week. She will stay with her mother and is on leave from university until next term.

I would be grateful if you could see her within seven days. Please monitor her mood, her response to sertraline and her risk, as suicidal thoughts can increase in young adults during the first weeks of treatment. She would also benefit from psychological therapy.

A risk plan is in place, and a copy is enclosed. Please contact me if you require any further information.

Yours faithfully,

Doctor`,
  'write-13': `Dear Colorectal Surgeon,

I am writing to refer Mr David Foster, aged 58, under the two-week-wait pathway for urgent investigation of suspected colorectal cancer.

Mr Foster has had persistent rectal bleeding for six weeks. The blood is dark red and mixed with his stools, which have become looser and more frequent. He has also felt tired and has lost 5 kg in two months.

His abdomen was soft without a mass, and rectal examination did not show a lump or haemorrhoids. However, his haemoglobin is low at 109 g/L, with a ferritin of 8, which suggests iron deficiency caused by blood loss. His stool test for hidden blood was also positive, with a result of 85.

His father had bowel cancer at the age of 62, and Mr Foster has never had a colonoscopy. He takes ramipril for hypertension but no anticoagulants, and he has no allergies. His kidney function is normal.

I would be grateful if you could see him urgently and arrange a colonoscopy. He understands that cancer needs to be excluded, and he is available on any day.

Please contact me if you need any further information about Mr Foster.

Yours faithfully,

Doctor`,
  'write-14': `Dear Cardiac Rehabilitation Coordinator,

I am writing to refer Mr Andreas Papadopoulos, aged 61, to your cardiac rehabilitation programme. He is being discharged today following a myocardial infarction.

Mr Papadopoulos was admitted four days ago with an anterior ST-elevation myocardial infarction. He underwent percutaneous coronary intervention, with a stent to the left anterior descending artery. His ejection fraction is mildly reduced at 48%. He can walk 200 metres without symptoms.

He now takes aspirin, ticagrelor, atorvastatin and bisoprolol, and he has a glyceryl trinitrate spray for chest pain. He must not stop either antiplatelet medicine without advice.

His risk factors include obesity, a cholesterol of 6.1 mmol/L and lack of exercise. He smoked 15 cigarettes a day until his admission, but he wants to stop and is using nicotine patches. He is also anxious about having another heart attack and returning to his restaurant.

I would be grateful if you could provide supervised exercise and education about diet and medication. Please also help him to stop smoking and manage his anxiety. If he develops chest pain during exercise, he will need urgent medical assessment.

Please contact me if you require any further information.

Yours faithfully,

Doctor`,
  'write-15': `Dear Renal Unit Consultant,

I am writing to request the transfer of Mrs Fatima Al-Sayed, aged 70, to your unit for ongoing haemodialysis. She is moving to your city on Saturday 12th to live with her daughter.

Mrs Al-Sayed has end-stage renal disease caused by diabetes. For three years, she has received four hours of haemodialysis three times a week, on Mondays, Wednesdays and Fridays. Her final session here will be on Friday 11th, so she will need her first session with you by Monday 14th.

Her left arm fistula is working well, so this arm should not be used for blood pressure readings or blood tests. Her dry weight is 62 kg, and she is limited to one litre of fluid a day. Her blood pressure often falls during the final hour of treatment.

She takes insulin glargine at night, and penicillin gives her a rash. As she speaks mainly Arabic, an interpreter would be helpful.

I would be grateful if you could accept her into your care and confirm the date of her first session.

Her dialysis records and medication list are enclosed. Please contact me if you need any further information.

Yours faithfully,

Doctor`,
  'write-16': `Dear Emergency Department Team,

I am writing to refer Mr Tomasz Nowak, aged 74, for emergency assessment of suspected sepsis, which is probably due to a urinary tract infection.

Mr Nowak has had burning and frequent urination for two days and has not been drinking well. Today, his wife noticed that he was shivering and confused. He has passed very little urine since last night.

On examination, he is drowsy and disoriented. His temperature is 39.2°C, his pulse is 118, and his respiratory rate is 26. He is hypotensive at 88/54, whereas his usual blood pressure is 135/80. His right loin is tender, and his urine contains nitrites and leucocytes. His chest is clear, and there is no rash or neck stiffness.

He takes tamsulosin for an enlarged prostate, metformin for diabetes, and ramipril, which he took this morning. He has no allergies.

We have started oxygen and intravenous saline but have not given antibiotics. I would therefore be grateful if you could assess him immediately, take cultures, and start intravenous antibiotics without delay. Please also consider urinary obstruction.

He is travelling by ambulance with his wife. Please contact me if you need any further information.

Yours faithfully,

Doctor`,
  'write-17': `Dear Ms Adeyemi,

I am writing to summarise the vaccinations and malaria prevention that you need before your four-week trip to rural Uganda.

As you have not had any travel vaccines before, you will need one injection against yellow fever and one against typhoid. Your appointment is next Tuesday at 10 am, which leaves enough time for both to work. Please keep your yellow fever certificate with your passport, as you must show it when you enter Uganda.

Malaria is a serious illness that is spread by mosquito bites. To prevent it, please take one atovaquone-proguanil tablet every day with food. Start one or two days before you travel, and continue for seven days after you leave. You should also use insect repellent, wear long sleeves in the evening and sleep under a mosquito net.

To avoid stomach infections, drink only bottled or boiled water, and avoid ice and raw salads.

No tablet gives complete protection. If you develop a fever during your trip or in the following year, please see a doctor on the same day and say that you have been in Uganda.

Please contact us if you have any questions.

Yours sincerely,

Doctor`,
  'write-18': `Dear Community Nurse,

I am writing to refer Mrs Carla Espinoza, aged 55, for daily wound care following her discharge today.

Mrs Espinoza had a laparoscopic cholecystectomy six days ago. Two days ago, she developed cellulitis around the wound at her navel and was started on oral flucloxacillin. The infection is now improving. The redness is smaller than yesterday, extending 3 cm around the wound, and there is a little clear fluid. She has no fever or abscess, and her other three wounds have healed.

She also takes metformin for type 2 diabetes. Her glucose has been between 11 and 13 since surgery, which is higher than usual and may delay healing.

I would be grateful if you could visit her daily to clean the wound with saline, apply a dry dressing and measure the redness. Please ensure that she takes flucloxacillin 500 mg four times daily for five more days. A wound swab result is expected in two days.

If the redness spreads, pus appears or she develops a fever, please arrange an urgent medical review. She will attend the surgical clinic in two weeks.

Please contact me if you have any questions.

Yours faithfully,

Doctor`,
  'write-19': `Dear Perinatal Mental Health Team,

I am writing to refer Ms Olivia Bennett, aged 29, for assessment and management of suspected postnatal depression.

Ms Bennett had an emergency caesarean section six weeks ago. For the past four weeks, she has been tearful, with low mood, poor sleep, a poor appetite and feelings of guilt. She also has difficulty bonding with her daughter, although the baby is growing well and is safely cared for.

She scored 19 on the Edinburgh Postnatal Depression Scale. However, she has no thoughts of self-harm or of harming her baby, and she has no psychotic symptoms. Her thyroid function and haemoglobin are normal.

Ms Bennett had depression at the age of 21, which responded well to sertraline. Her supportive partner returns to work next week, and her mother lives overseas.

I would be grateful if you could assess her promptly and help her to bond with her baby. She would prefer talking therapy but will consider medication. As she is breastfeeding, please advise on a suitable choice.

She has a crisis number, and I will review her in one week. Please contact me if you require any further information.

Yours faithfully,

Doctor`,
  'write-20': `Dear Hospice Medical Director,

I am writing to refer Mr Harold Jennings, aged 79, who has metastatic pancreatic cancer, for coordination of his end-of-life care.

Mr Jennings was diagnosed five months ago, and the cancer has spread to his liver. Chemotherapy was stopped three weeks ago, with no further active treatment planned. He and his wife understand that he may have only weeks or a few months to live.

His pain is currently well controlled with slow-release morphine 30 mg twice daily, and he takes 10 mg of oral morphine when he needs it. Metoclopramide controls his nausea, and a laxative was started yesterday for constipation. He is weak and spends most of the day in bed, but he can still swallow safely.

Mr Jennings wishes to die at home but would accept hospice admission if his symptoms became difficult. He does not want resuscitation, and the form has been signed.

I would be grateful if your team could visit him soon, review his symptoms and plan his future medication. His wife is his main carer and is exhausted, so she also needs practical and emotional support.

Please contact me if you need any further information.

Yours faithfully,

Doctor`,
  'write-21': `Dear Paediatric Respiratory Specialist,

I am writing to refer Liam Carter, aged 8, for specialist assessment of poorly controlled asthma.

Yesterday, Liam needed emergency treatment for the third time this year. He was wheezing after a cold, and his oxygen saturation fell to 91%. He improved with salbutamol and was sent home with prednisolone for three days. Today, his chest is clear and his saturation is 98%. He has never needed intensive care.

However, his symptoms continue between attacks. He coughs at night two or three times a week, struggles to run and has missed nine days of school this term.

Liam uses salbutamol and beclometasone 100 micrograms twice daily. He misses about two doses a week, and his inhaler technique was poor, as he was not using his spacer. I corrected this today. His triggers are colds and contact with a cat. In addition, his father smokes in the house.

I would be grateful if you could assess his asthma control, advise whether his preventive treatment should be increased and provide a written action plan. His mother is keen to learn how to manage his condition.

Please contact me if you need any further information.

Yours faithfully,

Doctor`,
  'write-22': `Dear Dr Coleman,

I am writing to request a medication review for your patient, Mrs Doris Whitfield, aged 81, who is not taking her medicines as prescribed.

Mrs Whitfield is prescribed nine medications, taken at five different times of the day. She admits skipping doses three or four times a week because the timetable confuses her. She once took her evening tablets twice. Her memory test was normal, but her eyesight is poor, and she cannot read small labels.

Her conditions are not adequately controlled as a result. She often misses amlodipine and metformin, and today her blood pressure was 168/92 and her glucose was 13.4. Furthermore, zopiclone makes her dizzy when she stands, and she nearly fell last week.

She was also taking ibuprofen for knee pain. As this could damage her kidneys when combined with ramipril and furosemide, I have advised her to take paracetamol instead.

I would be grateful if you could stop any unnecessary medicines, particularly zopiclone, and reduce the number of dosing times. Her daughter is willing to fill a weekly organiser, and large-print instructions would also help.

A medication list is enclosed. Please contact me if you require any further information.

Yours sincerely,

Doctor`,
  'write-23': `Dear Surgical Registrar,

I am writing to refer Mr Hadi Mansour, aged 49, for immediate surgical assessment of suspected necrotising fasciitis of his left leg.

Mr Mansour, who has poorly controlled diabetes, cut his shin on a rusty fence two days ago. Since last night, he has had severe calf pain, which is out of proportion to the injury and was not relieved by intravenous morphine. The erythema extends from his ankle to his knee and has spread by 8 cm in two hours. There is also a purple patch, with crackling under the skin.

He is alert but shows signs of shock. His temperature is 39.4°C, his pulse 128 and his blood pressure 92/58. His lactate is 4.6, his white cell count 24 and his creatinine 150.

Blood cultures have been taken, and intravenous piperacillin-tazobactam was started one hour ago. His blood pressure has not improved despite one litre of fluid. He has no allergies and last ate six hours ago.

I would be grateful if you could review him immediately for surgical exploration. Please do not delay this for imaging. He may also need intensive care.

Please contact me if you need any further information.

Yours faithfully,

Doctor`,
  'write-24': `Dear Dr Verma,

I am writing to inform you that Mrs Judith Parker, aged 76, is being discharged today. She developed an acute kidney injury during her admission and needs blood tests in 48 hours.

Mrs Parker was admitted five days ago with sudden breathlessness and chest pain. CT angiography excluded a pulmonary embolism, and she was treated for a chest infection. On the second day, her creatinine rose from 84 to 192 because of the contrast used for the scan. Dehydration and ibuprofen may also have contributed.

Following intravenous fluids, her creatinine has fallen to 128. Her potassium and urine output are normal.

Metformin and ramipril have both been withheld. Her glucose is between 8 and 10 and her blood pressure 136/78. I would be grateful if you could repeat her urea, electrolytes and creatinine in 48 hours. Please restart these medicines only when her kidney function has recovered.

Mrs Parker should drink up to two litres a day and avoid non-steroidal anti-inflammatory drugs. She can take paracetamol for her back pain. She knows to seek help if she passes little urine, vomits or develops swelling.

Please contact me if you have any questions.

Yours sincerely,

Doctor`,
  'write-25': `Dear Gynaecology Team,

I am writing to refer Mrs Elena Rossi, aged 64, for urgent assessment of postmenopausal bleeding.

Mrs Rossi went through the menopause at the age of 52. In the past three weeks, she has had two episodes of light vaginal bleeding, which lasted four days and two days. She has no pain, weight loss, or urinary or bowel symptoms. She does not take hormone replacement therapy, anticoagulants or tamoxifen.

Her abdominal and pelvic examinations were normal, including the cervix, and her cervical screening in 2025 was also normal. Her haemoglobin is stable at 128 g/L.

Although these findings are reassuring, she has several risk factors for endometrial cancer. Her BMI is 34, and she has type 2 diabetes, hypertension and no children. In addition, her mother had cancer of the womb at the age of 68. Mrs Rossi takes metformin and losartan and has no allergies.

I would be grateful if you could see her urgently and arrange a transvaginal ultrasound scan, followed by a biopsy if necessary. She understands that cancer needs to be excluded and would prefer a female doctor.

Please contact me if you require any further information.

Yours faithfully,

Doctor`,
  'write-26': `Dear Rehabilitation Nurse Coordinator,

I am writing to transfer Mr Samuel Grant, aged 69, to your unit tomorrow for inpatient rehabilitation following a stroke. He needs swallowing precautions at every meal.

Mr Grant had a left middle cerebral artery stroke 12 days ago. His right-sided weakness is improving, and he can walk ten metres with a frame and one person. His speech is slow, but he understands well.

A video swallow study showed that he silently aspirates thin fluids without coughing. He is therefore having a pureed diet and thickened fluids. He must be supervised during meals and remain upright for 30 minutes afterwards. His tablets are crushed in puree, including apixaban, which was started for new atrial fibrillation.

I would be grateful if you could continue these precautions from the time he arrives. Follow-up by speech pathology is essential, with a repeat swallow test in two weeks. Please weigh him weekly, as he has lost 3 kg, and monitor his mood.

If he develops a fever or breathing difficulty, please arrange an urgent medical review. His wife has been trained to feed him safely.

Please contact me if you need any further information.

Yours faithfully,

Doctor`,
  'write-27': `Dear Clinical Genetics Consultant,

I am writing to refer Ms Amara Blake, aged 38, for genetic counselling after testing last week showed that she carries a pathogenic BRCA1 variant.

Ms Blake has a significant family history. Her mother developed ovarian cancer at 47 and died three years later. Her sister, who carries the same variant, developed breast cancer at 41. Ms Blake has no symptoms, and her breast examination today was normal. However, she has not yet had a mammogram or an MRI scan.

She is anxious and has slept poorly since she received the result. She would like to know whether she should have breast surgery or regular screening, and when her ovaries should be removed. She does not plan more children but is concerned about early menopause.

I would be grateful if you could discuss her personal risk and these options with her. She also needs advice about when her daughter, aged 14, and son, aged 11, could be tested. In addition, please arrange cascade testing for her brother and two maternal aunts, who are willing to be contacted.

Both genetic reports are enclosed. Please contact me if you require any further information.

Yours faithfully,

Doctor`,
  'write-28': `Dear Dr Hassan,

I am writing to update you about Mr Victor Chen, aged 54, a renal transplant recipient who has developed tacrolimus nephrotoxicity. He needs repeat blood tests in 48 hours.

Ten days ago, a walk-in clinic prescribed clarithromycin for sinusitis, which he finished three days ago. This medicine can raise tacrolimus levels. Yesterday, his tacrolimus trough level was 18, compared with a target of 5 to 8, and his creatinine had doubled from 110 to 224. His potassium was 5.3. He has a tremor, a headache and a raised blood pressure of 152/90, but he is passing urine normally. An ultrasound scan of his transplant was normal.

We have reduced his tacrolimus from 4 mg to 2 mg twice daily. His mycophenolate and prednisolone are unchanged, and he is following a low-potassium diet.

I would be grateful if you could repeat his tacrolimus level, urea and electrolytes in 48 hours and send us the results. He must not be given macrolide antibiotics or non-steroidal anti-inflammatory drugs.

If his urine output falls, please contact the transplant team immediately. We will review him in one week.

Please contact me if you have any questions.

Yours sincerely,

Doctor`,
  'write-29': `Dear Mrs Nair,

I am writing to explain what you should do after your recent problems with semaglutide, the medicine that you started six weeks ago for diabetes and weight loss.

Since your dose was increased last week, you have been vomiting and have become mildly dehydrated. This is a known side effect. Please do not take any more semaglutide until we say that it is safe. You should also stop metformin until the vomiting has stopped.

Please come for a blood test tomorrow at 9 am, even if you feel better. We need to check your ketones and kidney function. Meanwhile, take small sips of an oral rehydration drink often, eat plain food when you can, and check your glucose twice a day.

Please go to the emergency department immediately if you cannot keep any fluids down for 12 hours or if you have severe stomach pain. Also go there if you pass very little urine, feel confused or very drowsy, or are breathing faster than usual.

We will telephone you in two days and see you in the clinic in one week to discuss your treatment.

Please contact us if you have any questions.

Yours sincerely,

Doctor`,
  'write-30': `Dear Community Speech Pathology Team,

I am writing to refer Ms Nora Ellis, aged 82, for an urgent swallowing assessment and dietitian review following recurrent aspiration pneumonia.

Ms Ellis has had three episodes of aspiration pneumonia in six months. She recovered from the last one a week ago, and her chest is now clear. However, her voice sounds wet after she drinks, and her meals take 45 minutes. As she does not cough, I suspect that she is aspirating silently.

She has Parkinson's disease, which may explain her difficulty. She is frail, has lost 4 kg in three months and lives alone. Her niece supervises her at lunch and a carer at dinner, but nobody is with her at breakfast.

Meanwhile, she needs thickened fluids and supervised meals. Her medicines need to be reviewed to establish which can be crushed, as she must not miss her levodopa.

I would be grateful if you could visit her this week, advise on safe food and fluids, and arrange for a dietitian to assess her nutrition. If she develops a fever or breathlessness, she will need urgent medical review.

Please contact me if you need any further information.

Yours faithfully,

Doctor`,
  'write-31': `Dear Gynaecology Registrar,

I am writing to refer Ms Chloe Martin, aged 31, for emergency management of a right tubal ectopic pregnancy with suspected rupture.

Ms Martin is six weeks pregnant by dates. Since 7 am today, she has had severe pain in the right iliac fossa and pain at the tip of her shoulder. She fainted once at home and has had light vaginal bleeding since yesterday.

On examination, she is pale, with guarding on the right side. Her blood pressure was 94/60 and her pulse 116. An ultrasound scan confirmed a right tubal ectopic pregnancy and showed free fluid in the pelvis. Her haemoglobin is 98 g/L, and her beta-hCG level is 4,800.

Two cannulas have been inserted, and she is receiving one litre of intravenous saline. Blood has been sent for cross-matching. Please note that she is O negative and may need anti-D immunoglobulin.

I would be grateful if you could assess her immediately on arrival, with a view to emergency surgery. She has agreed to this but hopes to have children. She has no allergies and last ate at 8 pm yesterday.

Please contact me if you need any further information.

Yours faithfully,

Doctor`,
  'write-32': `Dear Ophthalmology Registrar,

I am writing to refer Mr Bernard Wu, aged 73, for same-day assessment of suspected giant cell arteritis, which is affecting his vision.

For two weeks, Mr Wu has had a new right temporal headache, a tender scalp and pain in his jaw when he chews. Since yesterday, the vision in his right eye has been blurred, and he lost it completely for ten minutes this morning. He has also had stiff, aching shoulders for two months and has lost 3 kg.

On examination, his right temporal artery was tender and thickened, with a reduced pulse. His vision was 6/18 in the right eye and 6/6 in the left. His erythrocyte sedimentation rate is raised at 88.

Because of the risk of permanent loss of vision, I gave him prednisolone 60 mg at 11 am today, with omeprazole. He has type 2 diabetes, so his glucose will need monitoring while he takes steroids.

I would be grateful if you could examine him immediately, arrange a temporal artery biopsy and advise on his steroid treatment. He will also need an urgent rheumatology review.

Please contact me if you require any further information.

Yours faithfully,

Doctor`,
};
