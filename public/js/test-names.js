// What a test or a condition is, in a few plain words, for someone who has
// never heard its name (Krish, 25 Dec 2026: "explain the test names everywhere",
// "then explain the condition names too"). Used on every screen that names one. Each reads after "X is ...", says what is
// measured and never what a result means. First match wins. Pure.
const WHAT = [
  [/liver enzyme ratio|aspartate over alanine|(sgot|ast)\s*\/\s*(sgpt|alt)/i, 'a liver test'],
  [/cholesterol to hdl|ratio.*hdl/i, 'total against “good” cholesterol'],
  [/\bnon-?hdl\b/i, 'all but the “good” cholesterol'], [/\bVLDL\b|triglyceride/i, 'a fat in your blood'],
  [/total\s*\/\s*LDL|cholesterol,? total|total cholesterol/i, 'fats in your blood'], [/\bLDL\b/i, 'the “bad” cholesterol'], [/\bHDL\b/i, 'the “good” cholesterol'],
  [/\bGGT\b|gamma.?gt|gamma.?glutamyl|\bALT\b|SGPT|\bAST\b|SGOT|bilirubin/i, 'a liver test'], [/\bALP\b|alkaline phos/i, 'a liver and bone test'],
  [/\bMRI liver|MRCP/i, 'a scan of the liver'], [/angiogram/i, 'a scan of the heart’s arteries'], [/\b2D echo|echocardiogram/i, 'a heart scan'], [/\bCBCT\b/i, 'a 3D X-ray'], [/\bDXA\b|\bDEXA\b/i, 'a bone strength scan'],
  [/\bIgE\b/i, 'an allergy test'], [/\bIgG\b|immunoglobulin/i, 'an immune system protein'], [/albumin|globulin|total protein/i, 'a blood protein'],
  [/neutrophil|lymphocyte|eosinophil|monocyte|basophil/i, 'a type of white blood cell'], [/leu[ck]ocyte|\bWBC\b/i, 'all your white blood cells'],
  [/platelet/i, 'cells that help blood clot'], [/\bRDW\b/i, 'a red blood cell test'], [/ha?emoglobin(?!\s*a1c)|red blood cell/i, 'what carries oxygen in blood'],
  [/hba1c|glycated|average estimated glucose/i, 'your average blood sugar'], [/fasting/i, 'blood sugar before eating'], [/homa/i, 'an insulin test'],
  [/cortisol/i, 'your body’s own steroid'], [/dhea|\bFSH\b/i, 'a hormone'], [/\bSHBG\b/i, 'a protein that carries hormones'], [/\bTSH\b|\b(free )?T[34]\b/i, 'a thyroid test'],
  [/creatinine|\beGFR\b|\burea\b|\bBUN\b/i, 'a kidney test'], [/uric acid/i, 'a waste product in blood'],
  [/ferritin/i, 'your iron stores'], [/\bTIBC\b|\bUIBC\b|iron.binding|serum iron/i, 'an iron test'],
  [/homocyst/i, 'a blood test tied to B vitamins'], [/\bfolate\b|folic/i, 'vitamin B9'], [/\bB-?12\b|vitamin d|25.?oh/i, 'a vitamin'],
  [/sodium/i, 'salt in your blood'], [/chloride|phosphorus|calcium|potassium|zinc|selenium|magnesium/i, 'a mineral in your blood'],
  [/\bCRP\b|\bESR\b/i, 'a test for inflammation'], [/rheumatoid|anti-?ccp/i, 'a joint disease test'], [/\bCK\b|\bCPK\b|creatine kinase/i, 'a muscle test'],
];
export const whatIs = name => WHAT.find(([re]) => re.test(String(name || '')))?.[1] || '';
// "GGT, a liver test", in a sentence or a title.
export const plainTest = name => { const w = whatIs(name); return w ? `${name}, ${w}` : String(name || ''); };
// A general glossary of common conditions, not a list of hers: this repository
// is public, so never add one because it is in the record. What is missing is
// read from the condition's own words in the Sheet. Matched on every name the
// Sheet gives, since a short name alone may not say what it is. Each says what
// it is in general, never how bad it is. First match wins.
const CONDITION = [
  [/acid reflux|GERD/i, 'stomach acid rising into the throat'],
  [/anaemi|anemi/i, 'too few healthy red blood cells'],
  [/angina/i, 'chest pain from the heart'],
  [/anxiety.*depress|depress.*anxiety/i, 'anxiety and low mood'],
  [/anxiety/i, 'worry that is hard to switch off'],
  [/arrhythmi|atrial fib/i, 'an uneven heartbeat'],
  [/asthma/i, 'airways that tighten'],
  [/autoimmune hepatitis/i, 'liver inflamed by the immune system'],
  [/bronchitis|COPD/i, 'airways that stay inflamed'],
  [/bursitis|tendin/i, 'a sore, inflamed joint or tendon'],
  [/cataract/i, 'a cloudy lens in the eye'],
  [/cirrhosis/i, 'scarring of the liver'],
  [/coeliac|celiac/i, 'gluten harms the gut'],
  [/cholesterol|lipid/i, 'too much fat in the blood'],
  [/coronary|heart disease/i, 'build-up in the heart’s arteries'],
  [/crohn|ulcerative colitis/i, 'a gut inflamed by the immune system'],
  [/cystitis|urinary tract/i, 'an infection when passing urine'],
  [/dementia|alzheimer/i, 'memory loss that gets worse'],
  [/depress/i, 'low mood that lasts'],
  [/diastolic/i, 'heart muscle that relaxes stiffly'],
  [/diverticul/i, 'small pouches in the bowel wall'],
  [/eczema|dermatitis/i, 'itchy, inflamed skin'],
  [/endometriosis/i, 'womb-like tissue outside the womb'],
  [/epilepsy/i, 'a tendency to have seizures'],
  [/fatty liver|MASLD|NAFLD/i, 'extra fat stored in the liver'],
  [/fibroid/i, 'harmless growths of the womb'],
  [/fibromyalgia/i, 'pain and tiredness all over the body'],
  [/gallstone/i, 'small stones in the gallbladder'],
  [/gastritis/i, 'an inflamed stomach lining'],
  [/glaucoma/i, 'pressure that harms the eye'],
  [/gout/i, 'sharp joint pain from uric acid'],
  [/gum disease|periodont|gingivitis/i, 'inflamed gums'],
  [/haemorrhoid|hemorrhoid|piles/i, 'swollen veins near the bottom'],
  [/heart failure/i, 'a heart that pumps too weakly'],
  [/hepatitis/i, 'an inflamed liver'],
  [/hernia/i, 'tissue pushing through a weak spot'],
  [/high blood pressure|hypertension/i, 'blood pressing too hard on the arteries'],
  [/homocyst/i, 'a high blood test tied to B vitamins'],
  [/hypothyroid|underactive thyroid/i, 'a thyroid that is too slow'],
  [/hyperthyroid|overactive thyroid/i, 'a thyroid that is too fast'],
  [/insomnia/i, 'trouble falling or staying asleep'],
  [/intolerance/i, 'a food that upsets the stomach'],
  [/iron deficiency/i, 'low iron stores'],
  [/irritable bowel|\bIBS\b/i, 'a sensitive gut'],
  [/kidney disease|\bCKD\b/i, 'kidneys that filter less well'],
  [/kidney stone/i, 'small hard stones in the kidney'],
  [/low cortisol|adrenal insuff/i, 'less of the body’s own steroid'],
  [/low (total |free )?T[34]\b/i, 'a low thyroid result'],
  [/lupus/i, 'the immune system inflaming the body'],
  [/menopaus/i, 'periods have stopped for good'],
  [/migraine/i, 'strong headaches that come back'],
  [/neuropath|neuralgia/i, 'pain from a nerve'],
  [/obes/i, 'above the healthy weight for height'],
  [/osteoarthritis/i, 'worn joints'],
  [/osteopor|osteopen/i, 'bones that are thinner than usual'],
  [/pancreatitis/i, 'an inflamed pancreas'],
  [/polycystic|\bPCOS\b/i, 'a hormone problem of the ovaries'],
  [/prediabet|insulin resistance/i, 'sugar between normal and diabetes'],
  [/diabetes/i, 'blood sugar that is too high'],
  [/psoriasis/i, 'scaly patches of skin'],
  [/raised liver|high liver/i, 'high liver blood tests'],
  [/rheumatoid arthritis/i, 'joints inflamed by the immune system'],
  [/sciatica/i, 'leg pain from a nerve in the back'],
  [/sinusitis/i, 'blocked, inflamed sinuses'],
  [/sleep apno?ea/i, 'breathing that pauses in sleep'],
  [/stroke/i, 'blood cut off to part of the brain'],
  [/tinnitus/i, 'ringing in the ears'],
  [/ulcer/i, 'a sore in the lining'],
  [/vertigo/i, 'a feeling that the room spins'],
  [/vitamin .*(insuff|defic)/i, 'too little of a vitamin'],
];
// A condition not in the list uses the first sentence of its own plain words in
// the Sheet, when that is short enough to sit under a name.
export function whatCondition(c) {
  if (/corrected|resolved/i.test(c?.name || '')) return 'a past problem, now put right';
  const hit = CONDITION.find(([re]) => re.test(`${c?.name || ''}; ${c?.aliases || ''}`))?.[1];
  const own = String(c?.plain || '').trim().split(/(?<=[.!?])\s/)[0].replace(/\.$/, '');
  return hit || (own.length <= 48 ? own : '');
}
// By id. Medicines and feelings share these screens and get none.
export const whatOf = (canon, id, label) => (/^LAB_/.test(id || '') ? whatIs(label) : /^COND_/.test(id || '') ? whatCondition((canon?.conditions || []).find(c => c.key === id)) : '');
// The small second line under a name. Escaped: a condition's words can come
// from the Sheet.
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const under = w => (w ? `<i class="wh">${esc(w)}</i>` : '');
