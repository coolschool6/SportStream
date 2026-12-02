import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import ExcelJS from 'exceljs';
const folder=path.resolve(process.argv[2]||'reports');
const raw=await readFile(path.join(folder,'stream-audit-results.json'),'utf8');
const report=JSON.parse(raw),records=report.sourceResults;
assert.equal(new Set(report.channelInventory.map(r=>r.id)).size,report.channelInventory.length,'Duplicate catalog IDs');
assert.equal(report.summary.catalogRouteIds,report.channelInventory.length);
assert.equal(Object.values(report.summary.primaryChannelClassifications).reduce((a,b)=>a+b,0),report.channelInventory.length);
const primary=records.filter(r=>r.browser==='chrome'&&r.mode==='standard'&&!r.autoFailoverObserved&&Number.isInteger(r.sourceIndex));
assert.equal(primary.length,report.summary.primarySourceChecks);
const good=primary.filter(r=>['WORKING','SLOW STARTUP'].includes(r.classification));
assert.equal(good.length/primary.filter(r=>r.classification!=='INACTIVE').length,report.summary.primarySourceSuccessRate);
for(const r of records.filter(r=>['WORKING','SLOW STARTUP','UNSTABLE'].includes(r.classification))){
 assert.ok(r.videoWidth>0&&r.videoHeight>0&&r.presentedFrameCallbacksDuringObservation>0&&r.mediaTimeAdvanceSeconds>1,'Missing actual playback evidence');
 assert.ok(r.samples?.length>=3,'Safe time/frame samples missing');
 assert.ok(r.samples.some(s=>s.frames>0&&s.width>0),'No observed frame samples');
}
for(const env of report.environment)assert.ok(env.completedAt,'Incomplete run included');
assert.ok(!/https?:\/\/(?!cricfy-israe-sports\.israel0909\.chatgpt\.site)[^\s"<>]+/i.test(raw),'Unexpected remote URL in exported data');
assert.ok(!/\b[0-9a-f]{32,}\b/i.test(raw),'Potential opaque hex material retained');
const book=new ExcelJS.Workbook();await book.xlsx.readFile(path.join(folder,'stream-audit-results.xlsx'));
assert.equal(book.getWorksheet('Source results').rowCount,records.length+1);
assert.equal(book.getWorksheet('Channel inventory').rowCount,report.channelInventory.length+1);
const checkedAt=new Date().toISOString();
await writeFile(path.join(folder,'verification.json'),JSON.stringify({checkedAt,reportInvariants:'PASS',workbookRows:'PASS',exportedURLAndHexScan:'PASS',workingFrameAndTimeEvidence:'PASS',completedRuns:report.environment.length,sourceObservations:records.length,repositoryUnitChecks:report.repositoryUnitChecks||{status:'NOT RUN in supplied evidence'}},null,2));
console.log(JSON.stringify({verified:true,sourceObservations:records.length,catalogIds:report.channelInventory.length}));
