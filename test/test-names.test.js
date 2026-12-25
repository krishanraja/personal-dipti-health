// Every test named on a screen says what it is, in a few plain words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whatIs, plainTest, whatOf } from '../public/js/test-names.js';

test('common tests are explained, and near names are not mixed up', () => {
  const want = {
    'GGT': 'a liver test', 'ALT (SGPT)': 'a liver test', 'Bilirubin, direct': 'a liver test', 'ALP (alkaline phosphatase)': 'a liver and bone test',
    'Liver enzyme ratio (aspartate over alanine aminotransferase)': 'a liver test', 'Total IgE': 'an allergy test', 'IgG': 'an immune system protein', 'Globulin': 'a blood protein',
    'Haemoglobin': 'what carries oxygen in blood', 'HbA1c': 'your average blood sugar', 'Glucose, fasting': 'blood sugar before eating',
    'HDL cholesterol': 'the “good” cholesterol', 'LDL cholesterol (calculated)': 'the “bad” cholesterol', 'Non-HDL cholesterol': 'all but the “good” cholesterol', 'VLDL cholesterol (calculated)': 'a fat in your blood',
    'Total cholesterol to HDL ratio': 'total against “good” cholesterol', 'Cholesterol, total': 'fats in your blood', 'Cortisol, morning': 'your body’s own steroid', 'DHEA-S': 'a hormone', 'Total T3': 'a thyroid test',
    'eGFR': 'a kidney test', 'Blood urea nitrogen (BUN)': 'a kidney test', 'Ferritin': 'your iron stores', 'TIBC': 'an iron test', 'Homocysteine': 'a blood test tied to B vitamins',
    'Vitamin B12': 'a vitamin', 'Sodium': 'salt in your blood', 'Bone density, spine L1-L4 (DXA)': 'a bone strength scan', 'MRI liver (4 phase) with MRCP': 'a scan of the liver', 'Neutrophils': 'a type of white blood cell',
  };
  for (const [name, what] of Object.entries(want)) assert.equal(whatIs(name), what, name);
  assert.equal(whatIs('Sleep study'), ''); assert.equal(plainTest('Sleep study'), 'Sleep study'); assert.equal(plainTest('GGT'), 'GGT, a liver test');
});
test('a medicine or a feeling is never given a test explanation', () => {
  assert.equal(whatOf('MED_VITD', 'Vitamin D'), ''); assert.equal(whatOf('SYM_X', 'Iron taste'), ''); assert.equal(whatOf('LAB_VITD', 'Vitamin D'), 'a vitamin');
});
