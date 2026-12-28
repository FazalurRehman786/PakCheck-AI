// All exports are made locally and are given distinct names on Android and the web.
const mime={
  pdf:'application/pdf',
  docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
};

export function saveCopy(bytes,report,extension) {
  const filename=report.id+'-'+report.mode+'.'+extension;
  if (window.PakNative) {
    if (!window.PakNative.beginCopy || !window.PakNative.appendCopy || !window.PakNative.finishCopy) {
      throw new Error('Install the current PakCheck APK to save marked copies.');
    }
    if (!window.PakNative.beginCopy(filename,bytes.length)) {
      throw new Error('Finish the previous save or use a smaller document.');
    }
    try {
      // Keep bridge payloads small even for a multi-megabyte thesis.
      for (let start=0;start<bytes.length;start+=24576) {
        const data=bytes.subarray(start,start+24576);
        if (!window.PakNative.appendCopy(btoa(String.fromCharCode(...data)))) {
          throw new Error('Android could not store this document. Try the web version.');
        }
      }
      if (!window.PakNative.finishCopy()) throw new Error('The copy could not be saved.');
    } catch (error) {
      window.PakNative.cancelCopy();
      throw error;
    }
    return;
  }
  const url=URL.createObjectURL(new Blob([bytes],{type:mime[extension]}));
  const button=document.createElement('a');
  button.href=url;
  button.download=filename;
  document.body.append(button);
  button.click();
  button.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30_000);
}
