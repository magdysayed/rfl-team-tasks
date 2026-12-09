// RFL Team Tasks: Arabic / English switch.
// The app is written in English; when Arabic is chosen, this file translates the page text as it is drawn
// (exact phrases + patterns) and switches the page to right-to-left.
(() => {
let lang = 'en';
try { lang = localStorage.getItem('rfl_lang') || 'en'; } catch(e){}
const AR = lang === 'ar';
document.documentElement.lang = AR ? 'ar' : 'en';
document.documentElement.dir = AR ? 'rtl' : 'ltr';

const W = {
  // header / navigation
  'Team Tasks':'مهام الفريق', 'Assign. Practise. Report progress.':'وزّع المهام. تدرّب. تابع التقدم.',
  'Dashboard':'لوحة المتابعة', 'My tasks':'مهامي', 'Schedule':'الجدول', 'New task':'مهمة جديدة', 'Team':'الفريق',
  'Change my PIN':'تغيير الرقم السري', 'Sign out':'تسجيل الخروج', 'Signed in as':'مسجّل باسم',
  'owner':'المالك', 'lead':'القائد', 'admin':'الإدارة', 'instructor':'مدرب',
  // login
  'Welcome to Team Tasks':'أهلاً بك في مهام الفريق', 'Choose your name and enter your PIN.':'اختر اسمك وأدخل الرقم السري.',
  'Your name…':'اسمك…', 'PIN':'الرقم السري', 'Sign in':'دخول', 'Wrong PIN. Ask your lead for your PIN.':'الرقم السري غير صحيح. اطلبه من القائد.',
  'Loading the team tracker…':'جارٍ التحميل…', 'Loading the schedule…':'جارٍ تحميل الجدول…', 'Please sign in again':'من فضلك سجّل الدخول مرة أخرى',
  // dashboard / tasks
  'open tasks':'مهام مفتوحة', 'instructors working':'مدربون يعملون', 'updates this week':'تحديثات هذا الأسبوع',
  'Latest updates':'آخر التحديثات', 'No open tasks':'لا توجد مهام مفتوحة', 'Create the first task with “New task”.':'أنشئ أول مهمة من “مهمة جديدة”.',
  'Your lead has not created a task yet.':'لم يتم إنشاء مهام بعد.', 'No updates yet. Updates from instructors appear here.':'لا توجد تحديثات بعد. ستظهر تحديثات المدربين هنا.',
  'Open a task to tick items, set your status and send an update.':'افتح المهمة لتعلّم على البنود وتحدد حالتك وترسل تحديثاً.',
  'You have no tasks yet. New tasks assigned to you will appear here.':'ليس لديك مهام بعد. ستظهر هنا المهام المسندة إليك.',
  'Update progress':'تحديث التقدم', '← Dashboard':'→ لوحة المتابعة', 'No due date':'بدون موعد نهائي', 'no due date':'بدون موعد نهائي',
  'Overdue':'متأخرة', 'Closed':'مغلقة', 'Not started':'لم تبدأ', 'In progress':'قيد التنفيذ', 'Blocked':'متوقفة', 'Done':'تمت',
  'My status':'حالتي', 'Send an update':'أرسل تحديثاً', 'What did you practise? Any problem or question?':'ماذا تدربت؟ هل توجد مشكلة أو سؤال؟',
  'Send update':'إرسال التحديث', 'Team progress':'تقدم الفريق', 'Team checklist':'قائمة الفريق', 'Item':'البند',
  'Manager tools':'أدوات الإدارة', 'Edit task & people':'تعديل المهمة والأشخاص', 'Close task':'إغلاق المهمة', 'Reopen':'إعادة فتح',
  'Delete':'حذف', 'Delete this task and all its progress?':'حذف هذه المهمة وكل تقدمها؟', 'Yes, delete':'نعم، احذف',
  'Updates on this task':'تحديثات هذه المهمة', 'No one assigned yet. Edit the task to assign people.':'لم يُسند أحد بعد. عدّل المهمة لإسناد الأشخاص.',
  'This task was not found. It may have been deleted.':'لم يتم العثور على المهمة. ربما تم حذفها.', 'Back to dashboard':'العودة للوحة المتابعة',
  'Reset':'إعادة ضبط', 'Click again to reset':'اضغط مرة أخرى لإعادة الضبط', 'Click again to delete':'اضغط مرة أخرى للحذف',
  'Edit task':'تعديل المهمة', 'Task title':'عنوان المهمة', 'Description and instructions':'الوصف والتعليمات', 'Due date':'الموعد النهائي',
  'Checklist (one item per line)':'قائمة البنود (بند في كل سطر)', 'Assign people':'إسناد الأشخاص',
  'Only the people you tick can see this task. Add new people on the Team page.':'فقط من تختارهم يرون هذه المهمة. أضف أشخاصاً جدداً من صفحة الفريق.',
  'Save changes':'حفظ التغييرات', 'Create task':'إنشاء المهمة', 'Cancel':'إلغاء',
  'e.g. Practise PRO Level 1 sessions':'مثال: التدرب على جلسات المستوى الأول', 'What should instructors do, and how should they report?':'ماذا يفعل المدربون وكيف يرسلون التحديث؟',
  // team page
  'Each person signs in with their own name and PIN. Instructors only see tasks assigned to them.':'كل شخص يدخل باسمه ورقمه السري. المدرب يرى فقط المهام المسندة إليه.',
  ' As owner you can change roles, rename, reset PINs, remove or delete anyone.':' بصفتك المالك يمكنك تغيير الأدوار وإعادة التسمية وتغيير الأرقام السرية وإزالة أو حذف أي شخص.',
  ' You can add, remove and reset PINs for instructors.':' يمكنك إضافة المدربين وإزالتهم وتغيير أرقامهم السرية.',
  'Each person signs in with their own name and PIN. Instructors only see tasks assigned to them. As owner you can change roles, rename, reset PINs, remove or delete anyone.':'كل شخص يدخل باسمه ورقمه السري. المدرب يرى فقط المهام المسندة إليه. بصفتك المالك يمكنك تغيير الأدوار وإعادة التسمية وتغيير الأرقام السرية وإزالة أو حذف أي شخص.',
  'Each person signs in with their own name and PIN. Instructors only see tasks assigned to them. You can add, remove and reset PINs for instructors.':'كل شخص يدخل باسمه ورقمه السري. المدرب يرى فقط المهام المسندة إليه. يمكنك إضافة المدربين وإزالتهم وتغيير أرقامهم السرية.',
  '(admin)':'(الإدارة)', '(lead)':'(القائد)', '(owner)':'(المالك)', '(instructor)':'(مدرب)',
  'Session 1: run all code and tasks\nSession 2: ...':'الجلسة 1: تشغيل كل الأكواد والمهام\nالجلسة 2: ...',
  'Rename':'إعادة تسمية', 'New PIN':'رقم سري جديد', 'Remove':'إزالة', 'Restore':'استعادة', 'removed':'أزيل', '(you)':'(أنت)',
  '“Remove” hides a person from the sign-in list and keeps their history. “Delete” erases the person with all their progress and updates.':'“إزالة” تخفي الشخص من قائمة الدخول وتحتفظ بسجله. “حذف” يمسح الشخص مع كل تقدمه وتحديثاته.',
  'Add a person':'إضافة شخص', 'Name':'الاسم', 'PIN (at least 4 digits)':'الرقم السري (4 أرقام على الأقل)', 'Role':'الدور', 'Add person':'إضافة',
  'e.g. 2026':'مثال: 2026', 'Enter a name and a PIN of at least 4 digits':'أدخل اسماً ورقماً سرياً من 4 أرقام على الأقل',
  'PIN must be at least 4 digits':'الرقم السري يجب أن يكون 4 أرقام على الأقل', 'Your PIN was changed':'تم تغيير رقمك السري',
  // change PIN
  'Current PIN':'الرقم السري الحالي', 'New PIN (at least 4 digits)':'الرقم السري الجديد (4 أرقام على الأقل)', 'Repeat new PIN':'أعد كتابة الرقم الجديد',
  'Save new PIN':'حفظ الرقم الجديد', 'The new PIN needs at least 4 digits.':'الرقم الجديد يحتاج 4 أرقام على الأقل.',
  'The two new PINs are different.':'الرقمان الجديدان غير متطابقين.', 'Your current PIN is wrong.':'الرقم السري الحالي غير صحيح.',
  // schedule
  'My schedule':'جدولي', 'View only. Hanan (admin) adds and changes sessions.':'للعرض فقط. حنان (الإدارة) تضيف الجلسات وتعدّلها.',
  'Click a session to change it, or + to add one.':'اضغط على الجلسة لتعديلها، أو + لإضافة جلسة.',
  'Your sessions this week. Tick a session when you have given it.':'جلساتك هذا الأسبوع. علّم على الجلسة بعد إعطائها.',
  '+ Add session':'+ إضافة جلسة', 'This week':'هذا الأسبوع', 'Week table':'جدول الأسبوع', 'By day':'حسب اليوم', 'My sessions':'جلساتي',
  'All trainers':'كل المدربين', 'Trainer':'المدرب', 'Previous week':'الأسبوع السابق', 'Next week':'الأسبوع التالي',
  'sessions this week':'جلسات هذا الأسبوع', 'teaching hours':'ساعات تدريس', 'marked done':'تم تعليمها كمكتملة', 'finished but not ticked':'انتهت ولم يُعلَّم عليها',
  'No sessions':'لا توجد جلسات', 'Today':'اليوم', 'No trainers yet.':'لا يوجد مدربون بعد.',
  'Academy':'الأكاديمية', 'School':'مدرسة', '🏠 Academy':'🏠 الأكاديمية', '🏫 School':'🏫 مدرسة', 'Session':'الجلسة', 'Competition':'مسابقة',
  '✓ Done':'✓ تمت', 'Cancelled':'ملغاة', 'Scheduled':'مجدولة', 'Mark as done':'تمت', 'Undo':'تراجع', 'Undo done':'إلغاء “تمت”', 'Close':'إغلاق',
  'Status:':'الحالة:', 'Status':'الحالة', 'Add session':'إضافة جلسة', 'Edit session':'تعديل الجلسة', 'Date':'التاريخ', 'From':'من', 'To':'إلى', 'Where':'المكان',
  '+ Other school':'+ مدرسة أخرى', 'Other…':'أخرى…', 'New school name (it is added to the list)':'اسم المدرسة الجديدة (ستضاف للقائمة)',
  'Session name':'اسم الجلسة', 'Competition name':'اسم المسابقة', 'Notes (optional)':'ملاحظات (اختياري)',
  'Group, level, room, parent contact…':'المجموعة، المستوى، القاعة، رقم ولي الأمر…',
  'How many sessions?':'كم جلسة؟', 'Days of the week':'أيام الأسبوع', 'Number of sessions':'عدد الجلسات',
  'Only this day':'هذا اليوم فقط', '6 sessions · twice a week':'6 جلسات · مرتين في الأسبوع', '6 sessions · once a week':'6 جلسات · مرة في الأسبوع',
  '4 sessions · once a week (1 month)':'4 جلسات · مرة في الأسبوع (شهر)', 'Custom':'مخصص',
  'Monthly · once a week (4)':'شهري · مرة في الأسبوع (4)', 'Monthly · twice a week (8)':'شهري · مرتين في الأسبوع (8)',
  'Half semester · once a week (6)':'نصف ترم · مرة في الأسبوع (6)', 'Half semester · twice a week (12)':'نصف ترم · مرتين في الأسبوع (12)',
  'Full semester · once a week (12)':'ترم كامل · مرة في الأسبوع (12)', 'Full semester · twice a week (24)':'ترم كامل · مرتين في الأسبوع (24)',
  'Delete this and later weeks':'حذف هذه والأسابيع التالية', 'Click again: delete this and later weeks':'اضغط مرة أخرى: حذف هذه والأسابيع التالية',
  'Choose a trainer.':'اختر المدرب.', 'Choose the date and time.':'اختر التاريخ والوقت.', 'The end time must be after the start time.':'وقت النهاية يجب أن يكون بعد وقت البداية.',
  'Choose the school.':'اختر المدرسة.', 'Session added':'تمت إضافة الجلسة', 'Session saved':'تم حفظ الجلسة', 'Session deleted':'تم حذف الجلسة',
  'Sessions deleted':'تم حذف الجلسات', 'Marked as done':'تم التعليم كمكتملة', 'Saved':'تم الحفظ', 'Could not save':'تعذر الحفظ',
  'School added':'تمت إضافة المدرسة', 'School removed':'تمت إزالة المدرسة', 'Add a school':'إضافة مدرسة', 'School name':'اسم المدرسة', 'Add':'إضافة',
  'Could not load the schedule':'تعذر تحميل الجدول', 'Session':'الجلسة', 'Competition competition':'مسابقة',
  'Only the timetable admin can edit the schedule':'التعديل في الجدول للإدارة فقط', 'End time must be after start time':'وقت النهاية يجب أن يكون بعد وقت البداية',
  'Ask the admin to cancel a session':'اطلب من الإدارة إلغاء الجلسة',
  // toasts
  'Progress saved':'تم حفظ التقدم', 'Update sent':'تم إرسال التحديث', 'Write a short update first':'اكتب تحديثاً قصيراً أولاً',
  'Task saved':'تم حفظ المهمة', 'Task created':'تم إنشاء المهمة', 'Task deleted':'تم حذف المهمة', 'Could not save the task':'تعذر حفظ المهمة',
  'Could not delete':'تعذر الحذف', 'Update deleted':'تم حذف التحديث', 'Progress reset':'تمت إعادة ضبط التقدم', 'Could not reset':'تعذرت إعادة الضبط',
  'PIN changed':'تم تغيير الرقم السري', 'Could not load tasks':'تعذر تحميل المهام', 'Could not add':'تعذرت الإضافة',
  'Could not save. Sign out and sign in again.':'تعذر الحفظ. سجّل الخروج ثم الدخول مرة أخرى.', 'Could not send. Sign out and sign in again.':'تعذر الإرسال. سجّل الخروج ثم الدخول مرة أخرى.',
  'Only the owner can do this':'هذا الإجراء للمالك فقط', 'The platform needs at least one owner':'المنصة تحتاج مالكاً واحداً على الأقل',
  'You cannot delete yourself':'لا يمكنك حذف نفسك', 'The lead can only manage instructors':'القائد يدير المدربين فقط',
  'Could not reach the database. Check your connection, or that setup.sql was run in Supabase.':'تعذر الاتصال بقاعدة البيانات. تحقق من الإنترنت.',
  'just now':'الآن', 'no updates yet':'لا تحديثات بعد', 'Someone':'شخص', 'Task':'مهمة'
};
// patterns for text that contains numbers or names
const P = [
  [/^(\d+) sessions? · (.+) h$/, (m,a,b) => `${a} ${+a===1?'جلسة':'جلسات'} · ${b} س`],
  [/^(\d+) sessions?$/, (m,a) => `${a} ${+a===1?'جلسة':'جلسات'}`],
  [/^(\d+) sessions added$/, (m,a) => `تمت إضافة ${a} جلسات`],
  [/^(\d+) checklist items? · $/, (m,a) => `${a} بند · `],
  [/^(\d+) checklist items? · (due|no due date)(.*)$/, (m,a,b,c) => `${a} بند · ${b === 'due' ? 'الموعد' : 'بدون موعد نهائي'}${c}`],
  [/^due (\S+)\s*$/, (m,a) => `الموعد ${a}`], [/^Due (\S+)\s*$/, (m,a) => `الموعد ${a}`],
  [/^·? ?last update (.+)$/, (m,a) => `· آخر تحديث ${trAgo(a)}`],
  [/^(\d+) min ago$/, (m,a) => `منذ ${a} دقيقة`], [/^(\d+) h ago$/, (m,a) => `منذ ${a} ساعة`], [/^(\d+) days? ago$/, (m,a) => `منذ ${a} يوم`],
  [/^My progress: (\d+)%$/, (m,a) => `تقدمي: ${a}%`],
  [/^(\d+)% · (.+)$/, (m,a,b) => `${a}% · ${W[b] || b}`],
  [/^(\d+) blocked · (\d+) overdue$/, (m,a,b) => `${a} متوقفة · ${b} متأخرة`],
  [/^Closed tasks \((\d+)\)$/, (m,a) => `المهام المغلقة (${a})`],
  [/^Schools list \((\d+)\)$/, (m,a) => `قائمة المدارس (${a})`],
  [/^Signed in as (.+) \((\w+)\) ·$/, (m,a,b) => `مسجّل باسم ${a} (${W[b] || b}) · `],
  [/^\+ Add session on (.+)$/, (m,a) => `+ إضافة جلسة يوم ${a}`],
  [/^(.+) is now (\w+)$/, (m,a,b) => `${a} أصبح ${W[b] || b}`],
  [/^(.+) added$/, (m,a) => `تمت إضافة ${a}`], [/^(.+) deleted$/, (m,a) => `تم حذف ${a}`], [/^Renamed to (.+)$/, (m,a) => `تمت إعادة التسمية إلى ${a}`],
  [/^(.+) removed from the sign-in list$/, (m,a) => `تمت إزالة ${a} من قائمة الدخول`], [/^(.+) restored$/, (m,a) => `تمت استعادة ${a}`],
  [/^(.+)’s PIN changed$/, (m,a) => `تم تغيير الرقم السري لـ ${a}`],
  [/^Click again: delete (.+) and all their history$/, (m,a) => `اضغط مرة أخرى: حذف ${a} وكل سجله`],
  [/^(.+) competition$/, (m,a) => `مسابقة ${a}`],
  [/^(.+) already has (.+) at (.+) that day\. Press save again to keep both\.$/, (m,a,b,c) => `${a} لديه ${tr1(b)} في ${c} في نفس اليوم. اضغط حفظ مرة أخرى للإبقاء على الاثنين.`],
  [/^New PIN for (.+) \(at least 4 digits\)$/, (m,a) => `رقم سري جديد لـ ${a} (4 أرقام على الأقل)`],
  [/^New name for (.+)$/, (m,a) => `اسم جديد لـ ${a}`],
  [/^Add session for (.+) on (.+)$/, (m,a,b) => `إضافة جلسة لـ ${a} يوم ${b}`]
];
const DAYS_EN = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const DAYS_AR = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const trAgo = s => tr1(s);
function tr1(s){
  if (!AR || !s) return s;
  const k = s.trim(); if (!k) return s;
  if (W[k] !== undefined) return s.replace(k, W[k]);
  for (const [re, f] of P){ const m = k.match(re); if (m) return s.replace(k, k.replace(re, f)); }
  return s;
}
const LATIN = /[A-Za-z]/;
function trNode(n){
  if (n.nodeType === 3){ const v = n.nodeValue; if (LATIN.test(v)){ const t = tr1(v); if (t !== v) n.nodeValue = t; } return; }
  if (n.nodeType !== 1 || n.closest && n.closest('[data-notr]')) return;
  for (const at of ['placeholder','aria-label','title']){ const v = n.getAttribute && n.getAttribute(at); if (v && LATIN.test(v)){ const t = tr1(v); if (t !== v) n.setAttribute(at, t); } }
  if (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA') return;
  n.childNodes.forEach(trNode);
}
window.I18N = {
  lang, ar: AR, tr: tr1,
  days: AR ? DAYS_AR : DAYS_EN,
  short: AR ? DAYS_AR : DAYS_EN.map(d => d.slice(0,3)),
  months: AR ? ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'] : ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
  am: AR ? 'ص' : 'AM', pm: AR ? 'م' : 'PM'
};
window.addEventListener('DOMContentLoaded', () => {
  const b = document.getElementById('lang');
  if (b){ b.textContent = AR ? 'English' : 'العربية'; b.lang = AR ? 'en' : 'ar';
    b.onclick = () => { try { localStorage.setItem('rfl_lang', AR ? 'en' : 'ar'); } catch(e){} location.reload(); }; }
  if (!AR) return;
  document.title = 'مهام الفريق - أكاديمية RFL';
  trNode(document.body);
  new MutationObserver(ms => ms.forEach(m => { if (m.type === 'characterData') trNode(m.target); else m.addedNodes.forEach(trNode); }))
    .observe(document.body, {childList:true, subtree:true, characterData:true});
});
// prompt() texts
const _p = window.prompt; window.prompt = (m, d) => _p.call(window, tr1(m), d);
})();
