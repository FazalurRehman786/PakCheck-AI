const labels = {
  en: {
    title:'AI-content screening', words:'Words screened', passages:'Passages screened', excerpts:'Screened passages',
    ai_signal:['AI-like writing patterns', 'Several writing patterns resembled the generated examples the model learned from. Human writing can show the same patterns.'],
    low_signal:['No strong AI signal', 'The model found limited evidence of AI-like writing patterns. Generated and edited text can receive this result.'],
    mixed_signals:['Mixed screening signals', 'Different passages received different findings. Review the passages individually.'],
    uncertain:['Inconclusive', 'The model could not distinguish the writing patterns reliably.'],
    insufficient:['Insufficient continuous prose', 'The report requires 300 eligible English words in continuous sections of at least 160 words. Short sections, headings and tables can reduce coverage.'],
    coverage:(flagged,all,skipped)=>'Flagged passages cover '+flagged+' of '+all+' screened words. '+skipped+' words were outside the analysis. Only continuous prose sections of at least 160 words qualify. A flag applies to an entire passage.',
    unsupported_language:['Language unsupported', 'Screening is available for English prose. Urdu and other languages require human review.'],
    model_unavailable:['Screening unavailable', 'Reopen PakCheck with an internet connection and run the check again.'],
    legacy:['Earlier screening result', 'Run the document through the updated app for a current screening result.'],
    limit:'Treat this finding as a prompt for human review. Authorship cannot be established by this check.',
    sampled:'Screening used the first 96 eligible passages.',
    observed:(fp,human,tp,generated)=>`On the held-out English essay set, the model flagged ${fp} of ${human} human essays and detected ${tp} of ${generated} generated essays. Performance on other types of writing may differ.`
  },
  ur: {
    title:'مصنوعی ذہانت کی ابتدائی جانچ',words:'جانچ میں شامل الفاظ',passages:'جانچ میں شامل حصے',excerpts:'جانچے گئے حصے',
    ai_signal:['مصنوعی ذہانت سے ملتے جلتے انداز', 'تحریر کی بعض خصوصیات ماڈل کی مصنوعی مثالوں سے ملتی ہیں۔ انسانی تحریر میں بھی یہ خصوصیات ہو سکتی ہیں۔'],
    low_signal:['کوئی مضبوط اشارہ نہیں ملا', 'مصنوعی ذہانت کے استعمال کے شواہد کمزور تھے۔ مصنوعی یا ترمیم شدہ تحریر میں بھی یہ نتیجہ آ سکتا ہے۔'],
    mixed_signals:['ملے جلے اشارے', 'تحریر کے مختلف حصوں سے مختلف اشارے ملے۔ ہر حصے کا الگ جائزہ لیں۔'],
    uncertain:['غیر فیصلہ کن نتیجہ', 'ماڈل تحریر کے انداز میں قابلِ اعتماد فرق نہیں کر سکا۔'],
    insufficient:['ناکافی متن', 'ایک حصے میں کم از کم ۱۶۰ انگریزی الفاظ کی مسلسل عبارت درکار ہے۔'],
    coverage:(flagged,all,skipped)=>'جانچے گئے '+all+' الفاظ میں سے '+flagged+' نشان زدہ حصوں میں ہیں۔ '+skipped+' الفاظ جانچ سے باہر رہے۔ کم از کم ۱۶۰ الفاظ کی مسلسل انگریزی عبارت درکار ہے۔ اشارہ پورے حصے پر لاگو ہوتا ہے۔',
    unsupported_language:['اردو کا اسکور دستیاب نہیں', 'جانچ انگریزی نثر کے لیے دستیاب ہے۔ اردو اور دوسری زبانوں کے لیے انسانی جائزہ ضروری ہے۔'],
    model_unavailable:['جانچ دستیاب نہیں', 'انٹرنیٹ سے منسلک ہو کر پاک چیک دوبارہ کھولیں اور جانچ کریں۔'],
    legacy:['سابقہ جانچ کا نتیجہ', 'موجودہ نتیجے کے لیے نئی ایپ میں دستاویز کی دوبارہ جانچ کریں۔'],
    limit:'یہ نتیجہ انسانی جائزے میں مدد دے سکتا ہے۔ اس جانچ سے مصنف کی شناخت ثابت نہیں ہو سکتی۔',
    sampled:'جانچ میں پہلے ۹۶ اہل حصے استعمال ہوئے۔',
    observed:(fp,human,tp,generated)=>`ایک آزاد آزمائش میں ${human} میں سے ${fp} انسانی مضامین پر اشارہ آیا اور ${generated} میں سے ${tp} مصنوعی مضامین شناخت ہوئے۔ ترمیم شدہ متن کی شناخت کی شرح کم تھی۔`
  }
};

export function screeningView(result, language) {
  const copy=labels[language] || labels.en;
  const current=result.format==='pakcheck-screening-2';
  const screened=current && result.status==='screened';
  const key=screened?result.classification:current?result.status:'legacy';
  const [finding,reason]=copy[key] || copy.uncertain;
  const trial=screened?result.validation:null;
  return {
    title:copy.title, finding, reason, screened, words:copy.words, passages:copy.passages,
    coverage:screened && result.segmentation ? copy.coverage(result.flaggedWords,result.screenedWords,result.unscreenedWords) : null,
    excerpts:copy.excerpts, band:key=>(copy[key] || copy.uncertain)[0],
    evidence:screened?(result.evidence || []):[], model:screened?result.model:null,
    benchmark:trial?copy.observed(trial.falseFlags,trial.human,trial.generatedFlags,trial.generated):null,
    limit:screened?copy.limit:null, sampled:screened && result.sampled?copy.sampled:null
  };
}
