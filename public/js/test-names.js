// What a test is, in a few plain words, for someone who has never heard its
// name (Krish, 25 Dec 2026: "explain the test names everywhere"). One list, used
// on every screen that names a test. Each reads after "X is ...", says what is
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
// Only a test gets an explanation: medicines and feelings share these screens.
export const whatOf = (id, label) => (/^LAB_/.test(id || '') ? whatIs(label) : '');
// The small second line under a name. The words here are ours, never input.
export const under = w => (w ? `<i class="wh">${w}</i>` : '');
