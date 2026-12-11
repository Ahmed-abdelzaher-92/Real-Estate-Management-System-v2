// Checks the chatbot keyword matching: node test-chatbot.js
const fs = require('fs'), os = require('os'), path = require('path');
const tmp = path.join(os.tmpdir(), 'rems-kn-' + process.pid + '.mjs');
fs.copyFileSync(path.join(__dirname, 'client/src/chatbot/knowledge.js'), tmp);
import(tmp).then(({ match }) => {
  const T = [['اقدر احجز معاينة؟','visit'],['can I book a viewing','visit'],['هيجيلي تذكير بالقسط؟','notify'],['do you send reminders','notify'],['الدفع ازاي؟','pay'],['ازاي ادفع','pay'],['هدفع كام','pay'],['how do I pay?','pay'],['can I pay by visa','online_pay'],['بفودافون كاش؟','online_pay'],['هل الدفع اونلاين','online_pay'],['كام قسط','plan'],['فيه فوايد؟','plan'],['فين الايصال','receipt'],['اقدر اطبع الايصال','receipt'],['اتاخرت في القسط','overdue'],['فيه غرامه تاخير','overdue'],['الطلب بعد ما ابعته بيحصل ايه','flow'],['what happens after I request','flow'],['العقد','contract'],['بكام الشقة','price'],['عايز اعاين الشقة','visit'],['for rent?','rent'],['نسيت الباسورد','password'],['how do I export reports','admin_work'],['3 bedroom in Tanta','search'],['help','help'],['اقدر اشتري ازاي','request'],['hi','greet'],['xyzzy','none'],['who can approve deals','roles'],['مين يقدر يوافق على الصفقات','roles'],['هيجيلي تذكير بالقسط؟','notify'],['is there a reminder','notify'],['فين سجل النشاط','audit'],['البيانات امنه؟','security'],['فيه باك اب؟','backup'],['فيه ذكاء اصطناعي؟','ai'],['will you recommend properties','ai'],['الرقم القومي متكرر','dupes'],['فيه اوفلاين؟','future'],['دورة حالة العقار','status']];
  let bad = 0;
  for (const [q, want] of T) {
    const got = match(q).intent?.id || 'none';
    if (got !== want) { bad++; console.log('FAIL', q, 'got', got, 'want', want); }
  }
  fs.unlinkSync(tmp);
  console.log(bad ? bad + ' FAILED' : 'CHATBOT OK (' + T.length + ' questions)');
  process.exit(bad ? 1 : 0);
});
