/**
 * Віконний квест · 7 клас. Опублікуйте як вебзастосунок від імені власника таблиці.
 * Адресу /exec вставте в ENDPOINT у двох файлах index.html.
 */
const RESULTS_SPREADSHEET_ID = "1RPtm_K2cAHDLlH6bNgsYrIqkmoOC1Lkzs5lOoqY2zPU";
const SUMMARY_TAB = "Результати";
const ANSWERS_TAB = "Відповіді";
const QUIZ_VERSION = "window-quest7-2026-v1";
const ANSWER_KEY = {
  1: "Програма з графічним інтерфейсом",
  2: 'root.title("Мій проєкт")',
  3: 'root.geometry("640x360")',
  4: 'root.configure(bg="lightblue")',
  5: "root.resizable(False, False)",
  6: "<Button-1>",
  7: "Функція, яку викликають після події",
  8: 'root.bind("<Button-1>", on_click)',
  9: "root.mainloop()",
  10: "0,1,2,3",
  11: "<Button-1>|<KeyPress>|<Motion>",
  12: "Мій перший застосунок|640x360|lightblue"
};

function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
function doGet() {
  return jsonResponse({ok:true,app:"window-quest7",status:"ready"});
}
function safeCell(value,maxLength) {
  const str = String(value == null ? "" : value).trim().slice(0,maxLength);
  return /^[=+\-@\t\r]/.test(str) ? "'" + str : str;
}
function validStudent(raw) {
  if (!raw || typeof raw !== "object") throw new Error("student");
  const klass=String(raw.klass||""),group=String(raw.group||"");
  const last=safeCell(raw.last,50),first=safeCell(raw.first,50);
  if (!["7-А","7-Б","7-В"].includes(klass)) throw new Error("klass");
  if (!["1","2"].includes(group)) throw new Error("group");
  if (last.length<2 || first.length<2) throw new Error("name");
  return {klass,group,last,first};
}
function parseReport(e) {
  if (!e || !e.postData || !e.postData.contents) throw new Error("empty");
  if (e.postData.contents.length>15000) throw new Error("large");
  const x=JSON.parse(e.postData.contents);
  if (x.type!=="window-quest7" || x.version!==QUIZ_VERSION) throw new Error("type");
  const submissionId=String(x.submissionId||"");
  if (!/^[A-Za-z0-9-]{8,100}$/.test(submissionId)) throw new Error("submissionId");
  const student=validStudent(x.student);
  if (!Array.isArray(x.answers) || x.answers.length!==12) throw new Error("answers");
  const durationSec=Math.max(0,Math.min(7200,Math.round(Number(x.durationSec)||0)));
  const ids=new Set();
  const answers=x.answers.map(a=>{
    const id=Number(a&&a.id);
    if (!Number.isInteger(id) || id<1 || id>12 || ids.has(id)) throw new Error("task id");
    ids.add(id);
    const answer=String(a.answer==null?"":a.answer).slice(0,220);
    const correct=answer===ANSWER_KEY[id];
    return {id,title:safeCell(a.title,80),type:safeCell(a.type,12),
      answer:safeCell(answer,220),expected:ANSWER_KEY[id],correct};
  });
  answers.sort((a,b)=>a.id-b.id);
  const score=answers.reduce((n,a)=>n+(a.correct?1:0),0);
  return {submissionId,student,durationSec,answers,score};
}
function doPost(e) {
  let lock;
  try {
    const report=parseReport(e);
    lock=LockService.getScriptLock();lock.waitLock(20000);
    const ss=SpreadsheetApp.openById(RESULTS_SPREADSHEET_ID);
    const summary=ss.getSheetByName(SUMMARY_TAB),details=ss.getSheetByName(ANSWERS_TAB);
    if(!summary||!details)throw new Error("tabs not found");
    const end=summary.getLastRow();
    if(end>1){
      const firstRow=Math.max(2,end-4999);
      const recorded=summary.getRange(firstRow,11,end-firstRow+1,1).getDisplayValues();
      if(recorded.some(row=>String(row[0])===report.submissionId))
        return jsonResponse({ok:true,duplicate:true});
    }
    const now=new Date(),p=report.student;
    summary.appendRow([now,p.klass,p.group,p.last,p.first,report.score,12,
      Math.round(report.score/12*100),report.durationSec,report.score,report.submissionId,QUIZ_VERSION]);
    const rows=report.answers.map(a=>[now,report.submissionId,p.klass,p.last,p.first,
      a.id,a.title,a.type,a.answer,a.expected,a.correct?"Так":"Ні",a.correct?1:0]);
    details.getRange(details.getLastRow()+1,1,rows.length,12).setValues(rows);
    SpreadsheetApp.flush();
    return jsonResponse({ok:true,score:report.score});
  } catch(err) {
    console.error("Квест: помилка приймання",String(err));
    return jsonResponse({ok:false,error:"Запит не записано. Перевірте налаштування приймача."});
  } finally {
    if(lock){try{lock.releaseLock()}catch(_){}}
  }
}