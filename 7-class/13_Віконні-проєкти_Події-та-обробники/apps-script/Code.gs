/**
 * Віконний квест · 7 клас. Опублікуйте як вебзастосунок від імені власника таблиці.
 * Адресу /exec вставте в ENDPOINT у двох файлах index.html.
 */
const RESULTS_SPREADSHEET_ID = "1RPtm_K2cAHDLlH6bNgsYrIqkmoOC1Lkzs5lOoqY2zPU";
const SUMMARY_TAB = "Результати";
const ANSWERS_TAB = "Відповіді";
const QUIZ_VERSION = "window-quest7-2026-v2";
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
  const klass=String(raw.klass||""),group="";
  const last=safeCell(raw.last,50),first=safeCell(raw.first,50);
  if (!["7-А","7-Б","7-В"].includes(klass)) throw new Error("klass");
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
  const caps=[90,60,200,90,90], counts=[3,6,8,6,2];
  if(!Array.isArray(x.levels)||x.levels.length!==5)throw new Error("levels");
  const durationSec=Math.max(0,Math.min(14400,Math.round(Number(x.durationSec)||0)));
  const seen=new Set();
  const answers=x.levels.map(a=>{
    const id=Number(a.id),xp=Number(a.xp),errors=Number(a.errors),stars=Number(a.stars);
    if(!Number.isInteger(id)||id<1||id>5||seen.has(id)||!Number.isInteger(xp)||xp<0||xp>caps[id-1]||!Number.isInteger(errors)||errors<0||errors>10000||!Number.isInteger(stars)||stars<1||stars>3||a.completed!==true)throw new Error("level");
    seen.add(id);
    return {id,title:safeCell(a.title,80),type:"Рівень",answer:xp+" XP; "+errors+" помилок; "+stars+" зірок",expected:caps[id-1]+" XP",correct:true,xp};
  });
  answers.sort((a,b)=>a.id-b.id);
  const xp=answers.reduce((n,a)=>n+a.xp,0);
  const score=Math.max(1,Math.round(xp/530*12));
  return {submissionId,student,durationSec,answers,score,xp};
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
      Math.round(report.score/12*100),report.durationSec,report.xp,report.submissionId,QUIZ_VERSION]);
    const rows=report.answers.map(a=>[now,report.submissionId,p.klass,p.last,p.first,
      a.id,a.title,a.type,a.answer,a.expected,a.correct?"Так":"Ні",a.xp]);
    details.getRange(details.getLastRow()+1,1,rows.length,12).setValues(rows);
    SpreadsheetApp.flush();
    return jsonResponse({ok:true,score:report.score,xp:report.xp});
  } catch(err) {
    console.error("Квест: помилка приймання",String(err));
    return jsonResponse({ok:false,error:"Запит не записано. Перевірте налаштування приймача."});
  } finally {
    if(lock){try{lock.releaseLock()}catch(_){}}
  }
}