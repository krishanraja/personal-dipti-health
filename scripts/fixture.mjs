// Invented record for local runs, screenshots and the simulation. It has the
// shape of Dipti's Sheet but none of her data: names, doses and values are
// made up. Real data lives only in her private Google Sheet.
const DAY = 86400000;
const iso = d => new Date(Date.now() - d * DAY).toISOString();

export function fixture() {
  const checkins = [];
  for (let d = 13; d >= 1; d--) {
    checkins.push({ tsUTC: iso(d), tsLocal: iso(d).slice(0, 16).replace('T', ' '), by: 'Dipti', tooth: String(Math.max(2, 8 - Math.floor((13 - d) / 3))), abdomen: String(3 + (d % 3)), fatigue: String(6 + (d % 2)), sleep: d % 3 ? 'ok' : 'poor', bowels: 'normal', mood: 'ok', verdict: 'Steady', notes: '' });
  }
  return {
    meta: { schema: 'v1' },
    profile: { summary: 'Woman, about 50. Example profile for local testing.', city: 'Pune', phone: 'MUST-NOT-LEAK' },
    priorities: [
      { id: 'P1', rank: '1', title: 'Tooth pain', status: 'now', why: 'Hurts to bite, even soft food.', plan: 'See an endodontist this week for a second opinion\nAsk for a bite test and a fresh X-ray\nAsk whether a crown would protect the tooth\nNight guard for grinding', nextStep: 'Book an endodontist appointment this week', askWhom: 'Dr Example (dentist)', updated: '' },
      { id: 'P2', rank: '2', title: 'Right-side tummy pain', status: 'waiting', why: 'Seven weeks; scan and bloods were clear.', plan: 'Get the stool test results\nAsk for a plan for the pain', nextStep: 'Call the clinic for the stool test results', askWhom: 'Dr Sample (gastro)', updated: '' },
      { id: 'P3', rank: '3', title: 'Tiredness', status: 'now', why: 'Tired all day, most days.', plan: 'Same bedtime every night\nAsk which medicines add to tiredness\nAsk about an adrenal test before any steroid change', nextStep: 'Ask at the next endocrine visit', askWhom: 'Dr Placeholder (endocrine)', updated: '' },
    ],
    conditions: [
      { name: 'Example autoimmune condition', status: 'long-term', since: '2024', evidence: 'Stated', notes: 'Example only', source: 'mock', updated: '', key: 'COND_EX1', aliases: 'Autoimmune example; liver', plain: 'An invented long-term condition, kept calm with Medicine A.' },
      { name: 'Example liver finding', status: 'watching', since: '2026-10-06', evidence: 'Doc', notes: 'Example ultrasound finding', source: 'mock', updated: '', key: 'COND_EX2', aliases: 'Liver finding', plain: 'An invented scan finding that is being watched.' },
      { name: 'Example tooth pain', status: 'watching', since: '2026-09-01', evidence: 'Doc', notes: 'Example dental note', source: 'mock', updated: '', key: 'COND_EX3', aliases: 'Tooth pain; dental', plain: 'Invented pain on biting, being looked into.' },
      { name: 'Example settled finding', status: 'settled', since: '2025', evidence: 'Doc', notes: 'Back to normal', source: 'mock', updated: '', key: 'COND_EX4', aliases: 'Settled example', plain: 'An invented finding that is back in range.' },
    ],
    medications: [
      { name: 'Medicine A', generic: 'alphazole', dose: '10 mg', timing: 'morning', rx: 'Same', purpose: 'Example', status: 'current', source: 'mock', updated: '' },
      { name: 'Medicine B', generic: 'betamine', dose: '20 mg', timing: 'morning and night', rx: '10 mg at night', purpose: 'Example pain', status: 'check', source: 'mock', updated: '' },
      { name: 'Medicine C', generic: 'gammacet', dose: '½ tablet', timing: 'morning', rx: 'Not on it', purpose: 'Example', status: 'check', source: 'mock', updated: '' },
      { name: 'Supplement D', generic: 'vitamin mix', dose: '1 tablet', timing: 'after lunch', rx: 'Same', purpose: 'Supplement', status: 'current', source: 'mock', updated: '' },
      { name: 'Old medicine E', generic: 'epsilonol', dose: '5 mg', timing: 'night', rx: '', purpose: 'Example', status: 'stopped', source: 'mock', updated: '' },
    ],
    testResults: [
      // A recent result that speaks for a clue (invented).
      { date: iso(6).slice(0, 10), test: 'Sodium', result: '138 mmol/L', range: '136-146', lab: 'Example Labs', notes: '', source: 'mock' },
      { date: '2026-04-10', test: 'GGT', result: '80 U/L', range: '5-38', lab: 'Example Labs', notes: '', source: 'mock' },
      { date: '2026-06-10', test: 'GGT', result: '90 U/L', range: '5-38', lab: 'Example Labs', notes: '', source: 'mock' },
      { date: '2026-10-05', test: 'GGT', result: '100 U/L', range: '5-38', lab: 'Example Labs', notes: '', source: 'mock' },
      { date: '2026-04-10', test: 'HbA1c', result: '6.2 %', range: '4.2-5.7', lab: 'Example Labs', notes: '', source: 'mock' },
      { date: '2026-10-05', test: 'HbA1c', result: '5.6 %', range: '4.2-5.7', lab: 'Example Labs', notes: '', source: 'mock' },
      { date: '2026-04-10', test: 'Vitamin D 25-OH', result: '25 ng/mL', range: '30-100', lab: 'Example Labs', notes: '', source: 'mock' },
      { date: '2026-10-05', test: 'Vitamin D 25-OH', result: '60 ng/mL', range: '30-100', lab: 'Example Labs', notes: '', source: 'mock' },
      { date: '2026-04-10', test: 'Cortisol, morning', result: '<1 ug/dL', range: '6.6-22.6', lab: 'Example Labs', notes: '', source: 'mock' },
      { date: '2026-10-05', test: 'Cortisol, morning', result: '1.5 ug/dL', range: '6.6-22.6', lab: 'Example Labs', notes: '', source: 'mock' },
    ],
    checkins,
    appointments: [
      { id: 'A1', date: iso(-12).slice(0, 10), time: '10:30', with: 'Dr Sample (gastro)', where: 'Example clinic', for: 'Tummy pain and liver tests', status: 'booked', notes: '', updated: '', checked: '' },
    ],
    questions: [
      { id: 'Q1', question: 'Would a crown protect the tooth?', askWhom: 'Dr Example (dentist)', priority: '1', status: 'open', answer: '', updated: '' },
      { id: 'Q2', question: 'Can you do a bite test and a fresh X-ray?', askWhom: 'Dr Example (dentist)', priority: '1', status: 'open', answer: '', updated: '' },
      { id: 'Q3', question: 'What did the stool tests show?', askWhom: 'Dr Sample (gastro)', priority: '2', status: 'open', answer: '', updated: '' },
      { id: 'Q4', question: 'Should I have an adrenal test before any steroid change?', askWhom: 'Dr Placeholder (endocrine)', priority: '2', status: 'open', answer: '', updated: '' },
    ],
    gaps: [
      { id: 'G1', gap: 'Two medicine lists disagree for Medicine B', whatAnswersIt: 'The prescriber', stepToClose: 'Show both lists at the next visit', status: 'open', updated: '' },
      { id: 'G2', gap: 'Was the tooth root-canal treated?', whatAnswersIt: 'The dentist', stepToClose: 'Ask the dentist', status: 'open', updated: '' },
    ],
    clinicians: [
      { name: 'Dr Example', role: 'Dentist', owns: 'Tooth pain', contact: '', lastSeen: '', notes: '' },
      { name: 'Dr Sample', role: 'Gastroenterologist', owns: 'Tummy pain, liver', contact: '', lastSeen: iso(40).slice(0, 10), notes: '' },
      { name: 'Dr Placeholder', role: 'Endocrinologist', owns: 'Steroids, sugar, tiredness', contact: '', lastSeen: '', notes: '' },
    ],
    evidence: [
      { id: 'HY01', kind: 'hypothesis', title: 'Clue: example salt clue', severity: 'high', grade: 'E', appliesWhen: 'both', entities: 'HYP_SODIUM MED_B MED_A SYM_DIZZY SYM_FATIGUE LAB_NA', ask: 'Example question?', text: 'Example clue text, invented.', sources: 'S1', plain: 'An invented clue about blood salt.', askPlain: 'Can I have an example blood test?' },
      { id: 'HY02', kind: 'hypothesis', title: 'Clue: example steroid clue', severity: 'high', grade: 'E', appliesWhen: 'both', entities: 'HYP_ADRENAL MED_A SYM_FATIGUE', ask: 'Example question two?', text: 'Example clue text two, invented.', sources: 'S1 S2 S3', plain: 'An invented clue about the steroid dose.', askPlain: 'Could my tiredness be from the dose change?' },
      { id: 'HY03', kind: 'hypothesis', title: 'Clue: example grinding clue', severity: 'moderate', grade: 'E', appliesWhen: 'both', entities: 'HYP_BRUXISM MED_B', ask: '', text: 'Example clue text three, invented.', sources: 'S1', plain: 'An invented clue about grinding.', askPlain: 'Could I be grinding more?' },
      { id: 'MED_A', kind: 'medication', title: 'Medicine A (alphazole)', severity: '', grade: '', appliesWhen: 'both', entities: 'MED_A', text: 'Medicine A (alphazole), example notes.', sources: 'S1', plain: 'Medicine A' },
      { id: 'MED_B', kind: 'medication', title: 'Medicine B (betamine)', severity: '', grade: '', appliesWhen: 'both', entities: 'MED_B', text: 'Medicine B (betamine), example notes.', sources: 'S1', plain: 'Medicine B' },
      { id: 'LAB_GGT', kind: 'lab', title: 'GGT', severity: '', grade: 'A', appliesWhen: 'both', entities: 'LAB_GGT', text: 'Example lab notes.', sources: 'S1', plain: 'GGT' },
      { id: 'MAP_SYM_FATIGUE', kind: 'symptom_attribution', title: 'What can add to: Tiredness', severity: '', grade: 'E', appliesWhen: 'both', entities: 'SYM_FATIGUE MED_B', text: 'Example list of causes, never shown.', sources: '', plain: 'Tiredness' },
      { id: 'MAP_SYM_DIZZY', kind: 'symptom_attribution', title: 'What can add to: Dizziness', severity: '', grade: 'E', appliesWhen: 'both', entities: 'SYM_DIZZY', text: 'Example list of causes, never shown.', sources: '', plain: 'Dizziness' },
      { id: 'MAP_SYM_TOOTH', kind: 'symptom_attribution', title: 'What can add to: Tooth pain', severity: '', grade: 'E', appliesWhen: 'both', entities: 'SYM_TOOTH', text: 'Example list, never shown.', sources: '', plain: 'Tooth pain' },
      { id: 'MAP_SYM_RUQ', kind: 'symptom_attribution', title: 'What can add to: Tummy pain', severity: '', grade: 'E', appliesWhen: 'both', entities: 'SYM_RUQ', text: 'Example list, never shown.', sources: '', plain: 'Tummy pain' },
      { id: 'MAP_SYM_INSOM', kind: 'symptom_attribution', title: 'What can add to: Poor sleep', severity: '', grade: 'E', appliesWhen: 'both', entities: 'SYM_INSOM', text: 'Example list, never shown.', sources: '', plain: 'Poor sleep' },
      // Approved known effects (invented): first entity acts on the second.
      { id: 'EF01', kind: 'effect', title: 'Example effect: sleep', severity: '', grade: 'B', appliesWhen: 'both', entities: 'MED_A SYM_INSOM', text: 'Example effect text, invented.', sources: 'S1', plain: 'Can keep you awake' },
      { id: 'EF02', kind: 'effect', title: 'Example effect: tummy', severity: '', grade: 'B', appliesWhen: 'both', entities: 'MED_B SYM_RUQ', text: 'Example effect text, invented.', sources: 'S1', plain: 'Can upset it' },
      { id: 'LAB_NA', kind: 'lab', title: 'Example sodium', severity: '', grade: '', appliesWhen: 'both', entities: 'LAB_NA', text: 'Example lab notes.', sources: 'S1', plain: 'Sodium (blood salt)' },
      { id: 'IX03', kind: 'interaction', title: 'Example: salt with Medicine B', severity: 'high', grade: 'B', appliesWhen: 'both', entities: 'MED_B MED_A LAB_NA SYM_DIZZY', text: 'Example interaction text three.', sources: 'S1', plain: 'Medicine A and Medicine B can each lower blood salt a little (example).', askPlain: 'Can I have an example salt test?' },
      { id: 'MED_OLD', kind: 'name', title: 'Old medicine E (epsilonol)', severity: '', grade: '', appliesWhen: '', entities: 'MED_OLD', text: '', sources: '', plain: 'Old medicine E (stopped)' },
      { id: 'IX01', kind: 'interaction', title: 'Example: steroid cover when unwell', severity: 'critical', grade: 'A', appliesWhen: 'both', entities: 'MED_A COND_EX1 SYM_FATIGUE', text: 'Example interaction text for testing.', sources: 'S1', ask: 'Example technical question for the doctor?', plain: 'Medicine A and how tired you feel affect each other (example).', askPlain: 'What should I do with Medicine A when I am unwell?' },
      { id: 'IX02', kind: 'interaction', title: 'Example: liver tests on Medicine B', severity: 'high', grade: 'B', appliesWhen: 'both', entities: 'MED_B COND_EX1 COND_EX2 LAB_GGT MED_OLD', text: 'Example interaction text two.', sources: 'S1', plain: 'Medicine B is processed by the liver, so liver tests matter (example).', askPlain: 'Is Medicine B still right for my liver?' },
      { id: 'REC_1', kind: 'recommendation', title: 'Example recommendation', severity: '', grade: 'A', appliesWhen: 'both', entities: 'IX01', text: 'Carry a steroid card (example).', sources: 'S1' },
    ],
    sources: [{ id: 'S1', type: 'guideline', grade: 'A', title: 'Example guideline', year: '2024', url: 'https://example.org/guideline' }, { id: 'S2', type: 'label', grade: '', title: 'Example medicine label, with a long enough name to wrap', year: '2025', url: 'https://example.org/label' }, { id: 'S3', type: 'review', grade: 'C', title: 'Example review of the same question', year: '2023', url: 'https://example.org/review' }],
    notes: [
      // Two files the weekly Drive pull read (invented), waiting to be looked over.
      { tsUTC: iso(2), by: 'Holistic (from Drive)', tag: 'drive', text: 'FROM A REPORT: Example Labs, 9 Dec 2026. A blood test report with liver, sugar and salt tests (invented).\nFILE: Example report.pdf\nDATA: {"drive":"results","fileId":"fx-report-1","name":"Example report.pdf","modified":"2026-12-10T09:00:00.000Z","source":"ai","kind":"report","date":"2026-12-09","who":"Example Labs","summary":"A blood test report with liver, sugar and salt tests (invented).","decided":[],"medicines":[],"tests":[],"results":[{"test":"GGT","value":"95","unit":"U/L","range":"5 - 38","flag":""},{"test":"HbA1c","value":"5.8","unit":"%","range":"4.2 - 5.7","flag":""},{"test":"Sodium","value":"138","unit":"mmol/L","range":"136 - 146","flag":""},{"test":"Cortisol","value":"3.1","unit":"ug/dl","range":"6.6 - 22.6","flag":""},{"test":"Folate","value":">20","unit":"ng/mL","range":"> 6.5","flag":""},{"test":"Haemoglobin","value":"13.1","unit":"g/dL","range":"12.0-15.0","flag":""}],"next":[]}' },
      { tsUTC: iso(1), by: 'Holistic (from Drive)', tag: 'drive', text: 'FROM AN APPOINTMENT: Dr Example, 11 Dec 2026. The doctor reviewed the pain medicine (invented).\nFILE: Example visit.docx\nDATA: {"drive":"transcripts","fileId":"fx-appt-1","name":"Example visit.docx","modified":"2026-12-11T09:00:00.000Z","source":"ai","kind":"appointment","date":"2026-12-11","who":"Dr Example","summary":"The doctor reviewed the pain medicine (invented).","decided":["Keep Medicine A as it is"],"medicines":[{"name":"Medicine B","change":"10 mg at night only","dose":"10 mg","timing":"night","stop":false}],"tests":[],"results":[],"next":["Come back in four weeks"]}' },
      { tsUTC: iso(3), by: 'Dipti', tag: 'symptom-log', text: 'SYMPTOM: Tooth or gum pain, earlier today, moderate. Biting bread\nDATA: {"symptom":"tooth","when":"today","severity":"moderate","note":"Biting bread","level":"routine"}' },
      { tsUTC: iso(2), by: 'Krish', tag: 'fact', text: 'FACT: Dentist wants a specialist opinion (example)\nDATA: {"topic":"care","from":"chat"}' },
      // For the due list, the run card and My progress (all invented).
      { tsUTC: iso(27), by: 'Krish', tag: 'fact', text: 'FACT: The example doctor said to repeat the sugar test in 1 month (example)' },
      { tsUTC: iso(20), by: 'Krish', tag: 'record', text: 'REPORTED: Example tummy check; stool tests ordered.' },
      { tsUTC: iso(9), by: 'Dipti', tag: 'dipti-says', text: 'Tiredness: worse than before (fact check)' },
      { tsUTC: iso(3), by: 'Dipti', tag: 'dipti-says', text: 'Tiredness: worse than before (fact check)' },
    ],
    changelog: [
      { ts: iso(30), tab: 'Priorities', key: 'P1.nextStep', old: '', new: 'Consult with the example dentist', by: 'Dipti', source: 'app' },
      { ts: iso(25), tab: 'Priorities', key: 'P1.nextStep', old: 'Consult with the example dentist', new: 'Cancelled', by: 'Dipti', source: 'app' },
      { ts: iso(10), tab: 'Medications', key: 'Supplement D', old: '(none)', new: 'current', by: 'Dipti', source: 'app' },
      { ts: iso(7), tab: 'Medications', key: 'Medicine B.dose', old: '10 mg', new: '20 mg', by: 'Dipti', source: 'app' },
    ],
    feedback: [
      { ts: iso(20), by: 'Dipti', chip: "Something's missing", text: 'Example: a chart of my progress over time', screen: 'today', status: 'new' },
    ],
  };
}
