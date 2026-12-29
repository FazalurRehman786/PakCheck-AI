import { scan } from './engine.mjs?v=1.19.0';
import { detectAI } from './ai.mjs?v=1.19.0';

export function checkSubmission(data, progress) {
  const result={};
  if (data.mode!=='ai') result.similarity=scan(data.text,data.sources,data.filters,data.structure,progress);
  if (data.mode==='ai' || data.mode==='combined') result.ai=detectAI(data.text,data.model,progress,{minimumProse:300,format:data.format,structure:data.structure});
  return result;
}
