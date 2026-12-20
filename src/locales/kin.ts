// Relation words per language. Missing entries fall back to a described form
// ("father's brother's son"), built with each language's possessive (see JOIN).
// Keys ending in @m / @f apply only when the person looking is male / female.
import type { Lang } from '../types';

type Table = Record<string, string>;

const ta: Table = {
  father: 'அப்பா', mother: 'அம்மா',
  gfP: 'தாத்தா', gmP: 'பாட்டி', gfM: 'தாத்தா', gmM: 'பாட்டி',
  son: 'மகன்', daughter: 'மகள்',
  grandsonS: 'பேரன்', grandsonD: 'பேரன்', granddaughterS: 'பேத்தி', granddaughterD: 'பேத்தி',
  husband: 'கணவர்', wife: 'மனைவி',
  broE: 'அண்ணன்', broY: 'தம்பி', bro: 'சகோதரன்', sisE: 'அக்கா', sisY: 'தங்கை', sis: 'சகோதரி',
  fBroE: 'பெரியப்பா', fBroY: 'சித்தப்பா', fBro: 'பெரியப்பா / சித்தப்பா',
  mSisE: 'பெரியம்மா', mSisY: 'சித்தி', mSis: 'பெரியம்மா / சித்தி',
  fBroEW: 'பெரியம்மா', fBroYW: 'சித்தி', fBroW: 'பெரியம்மா / சித்தி',
  mSisEH: 'பெரியப்பா', mSisYH: 'சித்தப்பா', mSisH: 'பெரியப்பா / சித்தப்பா',
  fSis: 'அத்தை', mBro: 'மாமா', fSisH: 'மாமா', mBroW: 'அத்தை',
  fil: 'மாமனார்', mil: 'மாமியார்', dil: 'மருமகள்', sil: 'மருமகன்',
  broEW: 'அண்ணி', sisEH: 'மாமா',
  wBro: 'மச்சான்', wSis: 'கொழுந்தியாள்', hBroE: 'மைத்துனர்', hBroY: 'கொழுந்தன்', hBro: 'மைத்துனர்', hSis: 'நாத்தனார்',
  cofilM: 'சம்பந்தி', cofilF: 'சம்பந்தி',
  'sisSon@m': 'மருமகன்', 'sisDau@m': 'மருமகள்', 'broSon@f': 'மருமகன்', 'broDau@f': 'மருமகள்',
  ggf: 'கொள்ளுத் தாத்தா', ggm: 'கொள்ளுப் பாட்டி', gggf: 'எள்ளுத் தாத்தா', gggm: 'எள்ளுப் பாட்டி',
  ggs: 'கொள்ளுப் பேரன்', ggd: 'கொள்ளுப் பேத்தி',
};

const hi: Table = {
  father: 'पिता', mother: 'माँ',
  gfP: 'दादा', gmP: 'दादी', gfM: 'नाना', gmM: 'नानी',
  son: 'बेटा', daughter: 'बेटी',
  grandsonS: 'पोता', granddaughterS: 'पोती', grandsonD: 'नाती', granddaughterD: 'नातिन',
  husband: 'पति', wife: 'पत्नी',
  broE: 'बड़ा भाई', broY: 'छोटा भाई', bro: 'भाई', sisE: 'बड़ी बहन', sisY: 'छोटी बहन', sis: 'बहन',
  fBroE: 'ताऊ', fBroY: 'चाचा', fBro: 'ताऊ / चाचा',
  mSisE: 'मौसी', mSisY: 'मौसी', mSis: 'मौसी',
  fBroEW: 'ताई', fBroYW: 'चाची', fBroW: 'ताई / चाची',
  mSisEH: 'मौसा', mSisYH: 'मौसा', mSisH: 'मौसा',
  fSis: 'बुआ', mBro: 'मामा', fSisH: 'फूफा', mBroW: 'मामी',
  fil: 'ससुर', mil: 'सास', dil: 'बहू', sil: 'दामाद',
  broEW: 'भाभी', broYW: 'भाभी', broW: 'भाभी', sisEH: 'जीजा', sisYH: 'बहनोई', sisH: 'जीजा',
  wBro: 'साला', wSis: 'साली', hBroE: 'जेठ', hBroY: 'देवर', hBro: 'जेठ / देवर', hSis: 'ननद',
  cofilM: 'समधी', cofilF: 'समधन',
  broSon: 'भतीजा', broDau: 'भतीजी', sisSon: 'भांजा', sisDau: 'भांजी',
  ggf: 'परदादा', ggm: 'परदादी', ggs: 'परपोता', ggd: 'परपोती',
};

const te: Table = {
  father: 'నాన్న', mother: 'అమ్మ',
  gfP: 'తాత', gmP: 'నానమ్మ', gfM: 'తాత', gmM: 'అమ్మమ్మ',
  son: 'కొడుకు', daughter: 'కూతురు',
  grandsonS: 'మనవడు', grandsonD: 'మనవడు', granddaughterS: 'మనవరాలు', granddaughterD: 'మనవరాలు',
  husband: 'భర్త', wife: 'భార్య',
  broE: 'అన్నయ్య', broY: 'తమ్ముడు', bro: 'సోదరుడు', sisE: 'అక్క', sisY: 'చెల్లెలు', sis: 'సోదరి',
  fBroE: 'పెదనాన్న', fBroY: 'బాబాయి', fBro: 'పెదనాన్న / బాబాయి',
  mSisE: 'పెద్దమ్మ', mSisY: 'పిన్ని', mSis: 'పెద్దమ్మ / పిన్ని',
  fBroEW: 'పెద్దమ్మ', fBroYW: 'పిన్ని', fBroW: 'పెద్దమ్మ / పిన్ని',
  mSisEH: 'పెదనాన్న', mSisYH: 'బాబాయి', mSisH: 'పెదనాన్న / బాబాయి',
  fSis: 'అత్త', mBro: 'మామయ్య', fSisH: 'మామయ్య', mBroW: 'అత్త',
  fil: 'మామగారు', mil: 'అత్తగారు', dil: 'కోడలు', sil: 'అల్లుడు',
  broEW: 'వదిన', sisEH: 'బావ',
  wBro: 'బావమరిది', wSis: 'మరదలు', hBroE: 'బావగారు', hBroY: 'మరిది', hBro: 'మరిది', hSis: 'ఆడపడుచు',
  cofilM: 'వియ్యంకుడు', cofilF: 'వియ్యపురాలు',
  'sisSon@m': 'మేనల్లుడు', 'sisDau@m': 'మేనకోడలు', 'broSon@f': 'మేనల్లుడు', 'broDau@f': 'మేనకోడలు',
  ggf: 'ముత్తాత', ggm: 'ముత్తవ్వ', ggs: 'ముని మనవడు', ggd: 'ముని మనవరాలు',
};

const kn: Table = {
  father: 'ಅಪ್ಪ', mother: 'ಅಮ್ಮ',
  gfP: 'ಅಜ್ಜ', gmP: 'ಅಜ್ಜಿ', gfM: 'ಅಜ್ಜ', gmM: 'ಅಜ್ಜಿ',
  son: 'ಮಗ', daughter: 'ಮಗಳು',
  grandsonS: 'ಮೊಮ್ಮಗ', grandsonD: 'ಮೊಮ್ಮಗ', granddaughterS: 'ಮೊಮ್ಮಗಳು', granddaughterD: 'ಮೊಮ್ಮಗಳು',
  husband: 'ಗಂಡ', wife: 'ಹೆಂಡತಿ',
  broE: 'ಅಣ್ಣ', broY: 'ತಮ್ಮ', bro: 'ಸಹೋದರ', sisE: 'ಅಕ್ಕ', sisY: 'ತಂಗಿ', sis: 'ಸಹೋದರಿ',
  fBroE: 'ದೊಡ್ಡಪ್ಪ', fBroY: 'ಚಿಕ್ಕಪ್ಪ', fBro: 'ದೊಡ್ಡಪ್ಪ / ಚಿಕ್ಕಪ್ಪ',
  mSisE: 'ದೊಡ್ಡಮ್ಮ', mSisY: 'ಚಿಕ್ಕಮ್ಮ', mSis: 'ದೊಡ್ಡಮ್ಮ / ಚಿಕ್ಕಮ್ಮ',
  fBroEW: 'ದೊಡ್ಡಮ್ಮ', fBroYW: 'ಚಿಕ್ಕಮ್ಮ', fBroW: 'ದೊಡ್ಡಮ್ಮ / ಚಿಕ್ಕಮ್ಮ',
  mSisEH: 'ದೊಡ್ಡಪ್ಪ', mSisYH: 'ಚಿಕ್ಕಪ್ಪ', mSisH: 'ದೊಡ್ಡಪ್ಪ / ಚಿಕ್ಕಪ್ಪ',
  fSis: 'ಅತ್ತೆ', mBro: 'ಮಾವ', fSisH: 'ಮಾವ', mBroW: 'ಅತ್ತೆ',
  fil: 'ಮಾವ', mil: 'ಅತ್ತೆ', dil: 'ಸೊಸೆ', sil: 'ಅಳಿಯ',
  broEW: 'ಅತ್ತಿಗೆ', sisEH: 'ಭಾವ',
  wBro: 'ಭಾಮೈದ', wSis: 'ನಾದಿನಿ', hBro: 'ಮೈದುನ', hBroE: 'ಭಾವ', hBroY: 'ಮೈದುನ', hSis: 'ನಾದಿನಿ',
  cofilM: 'ಬೀಗರು', cofilF: 'ಬೀಗಿತ್ತಿ',
  'sisSon@m': 'ಸೋದರಳಿಯ', 'sisDau@m': 'ಸೋದರ ಸೊಸೆ', 'broSon@f': 'ಸೋದರಳಿಯ', 'broDau@f': 'ಸೋದರ ಸೊಸೆ',
  ggf: 'ಮುತ್ತಜ್ಜ', ggm: 'ಮುತ್ತಜ್ಜಿ', ggs: 'ಮರಿ ಮೊಮ್ಮಗ', ggd: 'ಮರಿ ಮೊಮ್ಮಗಳು',
};

const ml: Table = {
  father: 'അച്ഛൻ', mother: 'അമ്മ',
  gfP: 'മുത്തച്ഛൻ', gmP: 'മുത്തശ്ശി', gfM: 'മുത്തച്ഛൻ', gmM: 'മുത്തശ്ശി',
  son: 'മകൻ', daughter: 'മകൾ',
  grandsonS: 'ചെറുമകൻ', grandsonD: 'ചെറുമകൻ', granddaughterS: 'ചെറുമകൾ', granddaughterD: 'ചെറുമകൾ',
  husband: 'ഭർത്താവ്', wife: 'ഭാര്യ',
  broE: 'ചേട്ടൻ', broY: 'അനിയൻ', bro: 'സഹോദരൻ', sisE: 'ചേച്ചി', sisY: 'അനിയത്തി', sis: 'സഹോദരി',
  fBroE: 'വല്യച്ഛൻ', fBroY: 'ചെറിയച്ഛൻ', fBro: 'വല്യച്ഛൻ / ചെറിയച്ഛൻ',
  mSisE: 'വല്യമ്മ', mSisY: 'ചെറിയമ്മ', mSis: 'വല്യമ്മ / ചെറിയമ്മ',
  fBroEW: 'വല്യമ്മ', fBroYW: 'ചെറിയമ്മ', fBroW: 'വല്യമ്മ / ചെറിയമ്മ',
  mSisEH: 'വല്യച്ഛൻ', mSisYH: 'ചെറിയച്ഛൻ', mSisH: 'വല്യച്ഛൻ / ചെറിയച്ഛൻ',
  fSis: 'അമ്മായി', mBro: 'അമ്മാവൻ', fSisH: 'അമ്മാവൻ', mBroW: 'അമ്മായി',
  fil: 'അമ്മായിയച്ഛൻ', mil: 'അമ്മായിയമ്മ', dil: 'മരുമകൾ', sil: 'മരുമകൻ',
  broEW: 'ഏടത്തി', sisEH: 'അളിയൻ', sisYH: 'അളിയൻ', sisH: 'അളിയൻ',
  wBro: 'അളിയൻ', wSis: 'നാത്തൂൻ', hSis: 'നാത്തൂൻ',
  'sisSon@m': 'മരുമകൻ', 'sisDau@m': 'മരുമകൾ', 'broSon@f': 'മരുമകൻ', 'broDau@f': 'മരുമകൾ',
  ggf: 'മുതുമുത്തച്ഛൻ', ggm: 'മുതുമുത്തശ്ശി',
};

const bn: Table = {
  father: 'বাবা', mother: 'মা',
  gfP: 'ঠাকুরদা', gmP: 'ঠাকুমা', gfM: 'দাদু', gmM: 'দিদিমা',
  son: 'ছেলে', daughter: 'মেয়ে',
  grandsonS: 'নাতি', grandsonD: 'নাতি', granddaughterS: 'নাতনি', granddaughterD: 'নাতনি',
  husband: 'স্বামী', wife: 'স্ত্রী',
  broE: 'দাদা', broY: 'ভাই', bro: 'ভাই', sisE: 'দিদি', sisY: 'বোন', sis: 'বোন',
  fBroE: 'জেঠু', fBroY: 'কাকা', fBro: 'জেঠু / কাকা',
  mSisE: 'মাসি', mSisY: 'মাসি', mSis: 'মাসি',
  fBroEW: 'জেঠিমা', fBroYW: 'কাকিমা', fBroW: 'জেঠিমা / কাকিমা',
  mSisEH: 'মেসো', mSisYH: 'মেসো', mSisH: 'মেসো',
  fSis: 'পিসি', mBro: 'মামা', fSisH: 'পিসেমশাই', mBroW: 'মামি',
  fil: 'শ্বশুর', mil: 'শাশুড়ি', dil: 'বৌমা', sil: 'জামাই',
  broEW: 'বৌদি', sisEH: 'জামাইবাবু',
  wBro: 'শালা', wSis: 'শালি', hBroE: 'ভাসুর', hBroY: 'দেওর', hBro: 'ভাসুর / দেওর', hSis: 'ননদ',
  cofilM: 'বেয়াই', cofilF: 'বেয়ান',
  broSon: 'ভাইপো', broDau: 'ভাইঝি', sisSon: 'ভাগ্নে', sisDau: 'ভাগ্নি',
  ggf: 'প্রপিতামহ', ggm: 'প্রপিতামহী',
};

const mr: Table = {
  father: 'वडील', mother: 'आई',
  gfP: 'आजोबा', gmP: 'आजी', gfM: 'आजोबा', gmM: 'आजी',
  son: 'मुलगा', daughter: 'मुलगी',
  grandsonS: 'नातू', grandsonD: 'नातू', granddaughterS: 'नात', granddaughterD: 'नात',
  husband: 'पती', wife: 'पत्नी',
  broE: 'दादा', broY: 'लहान भाऊ', bro: 'भाऊ', sisE: 'ताई', sisY: 'लहान बहीण', sis: 'बहीण',
  fBroE: 'मोठे काका', fBroY: 'काका', fBro: 'काका',
  mSisE: 'मावशी', mSisY: 'मावशी', mSis: 'मावशी',
  fBroEW: 'मोठी काकू', fBroYW: 'काकू', fBroW: 'काकू',
  mSisEH: 'काका', mSisYH: 'काका', mSisH: 'काका',
  fSis: 'आत्या', mBro: 'मामा', fSisH: 'मामा', mBroW: 'मामी',
  fil: 'सासरे', mil: 'सासू', dil: 'सून', sil: 'जावई',
  broEW: 'वहिनी', broYW: 'वहिनी', broW: 'वहिनी', sisEH: 'भावोजी', sisYH: 'मेहुणे', sisH: 'भावोजी',
  wBro: 'मेहुणा', wSis: 'मेहुणी', hBro: 'दीर', hBroE: 'दीर', hBroY: 'दीर', hSis: 'नणंद',
  cofilM: 'व्याही', cofilF: 'विहीण',
  broSon: 'पुतण्या', broDau: 'पुतणी', sisSon: 'भाचा', sisDau: 'भाची',
  ggf: 'पणजोबा', ggm: 'पणजी', ggs: 'पणतू', ggd: 'पणती',
};

const gu: Table = {
  father: 'પિતા', mother: 'માતા',
  gfP: 'દાદા', gmP: 'દાદી', gfM: 'નાના', gmM: 'નાની',
  son: 'દીકરો', daughter: 'દીકરી',
  grandsonS: 'પૌત્ર', granddaughterS: 'પૌત્રી', grandsonD: 'દોહિત્ર', granddaughterD: 'દોહિત્રી',
  husband: 'પતિ', wife: 'પત્ની',
  broE: 'મોટાભાઈ', broY: 'નાનો ભાઈ', bro: 'ભાઈ', sisE: 'મોટી બહેન', sisY: 'નાની બહેન', sis: 'બહેન',
  fBroE: 'મોટા કાકા', fBroY: 'કાકા', fBro: 'કાકા',
  mSisE: 'માસી', mSisY: 'માસી', mSis: 'માસી',
  fBroEW: 'મોટાં કાકી', fBroYW: 'કાકી', fBroW: 'કાકી',
  mSisEH: 'માસા', mSisYH: 'માસા', mSisH: 'માસા',
  fSis: 'ફોઈ', mBro: 'મામા', fSisH: 'ફુવા', mBroW: 'મામી',
  fil: 'સસરા', mil: 'સાસુ', dil: 'વહુ', sil: 'જમાઈ',
  broEW: 'ભાભી', broYW: 'ભાભી', broW: 'ભાભી', sisEH: 'બનેવી', sisYH: 'બનેવી', sisH: 'બનેવી',
  wBro: 'સાળો', wSis: 'સાળી', hBroE: 'જેઠ', hBroY: 'દિયર', hBro: 'જેઠ / દિયર', hSis: 'નણંદ',
  cofilM: 'વેવાઈ', cofilF: 'વેવાણ',
  broSon: 'ભત્રીજો', broDau: 'ભત્રીજી', sisSon: 'ભાણેજ', sisDau: 'ભાણી',
  ggf: 'પરદાદા', ggm: 'પરદાદી',
};

const pa: Table = {
  father: 'ਪਿਤਾ', mother: 'ਮਾਂ',
  gfP: 'ਦਾਦਾ', gmP: 'ਦਾਦੀ', gfM: 'ਨਾਨਾ', gmM: 'ਨਾਨੀ',
  son: 'ਪੁੱਤਰ', daughter: 'ਧੀ',
  grandsonS: 'ਪੋਤਾ', granddaughterS: 'ਪੋਤੀ', grandsonD: 'ਦੋਹਤਾ', granddaughterD: 'ਦੋਹਤੀ',
  husband: 'ਪਤੀ', wife: 'ਪਤਨੀ',
  broE: 'ਵੱਡਾ ਭਰਾ', broY: 'ਛੋਟਾ ਭਰਾ', bro: 'ਭਰਾ', sisE: 'ਵੱਡੀ ਭੈਣ', sisY: 'ਛੋਟੀ ਭੈਣ', sis: 'ਭੈਣ',
  fBroE: 'ਤਾਇਆ', fBroY: 'ਚਾਚਾ', fBro: 'ਤਾਇਆ / ਚਾਚਾ',
  mSisE: 'ਮਾਸੀ', mSisY: 'ਮਾਸੀ', mSis: 'ਮਾਸੀ',
  fBroEW: 'ਤਾਈ', fBroYW: 'ਚਾਚੀ', fBroW: 'ਤਾਈ / ਚਾਚੀ',
  mSisEH: 'ਮਾਸੜ', mSisYH: 'ਮਾਸੜ', mSisH: 'ਮਾਸੜ',
  fSis: 'ਭੂਆ', mBro: 'ਮਾਮਾ', fSisH: 'ਫੁੱਫੜ', mBroW: 'ਮਾਮੀ',
  fil: 'ਸਹੁਰਾ', mil: 'ਸੱਸ', dil: 'ਨੂੰਹ', sil: 'ਜਵਾਈ',
  broEW: 'ਭਰਜਾਈ', broYW: 'ਭਰਜਾਈ', broW: 'ਭਰਜਾਈ', sisEH: 'ਜੀਜਾ', sisYH: 'ਜੀਜਾ', sisH: 'ਜੀਜਾ',
  wBro: 'ਸਾਲਾ', wSis: 'ਸਾਲੀ', hBroE: 'ਜੇਠ', hBroY: 'ਦਿਓਰ', hBro: 'ਜੇਠ / ਦਿਓਰ', hSis: 'ਨਣਦ',
  cofilM: 'ਕੁੜਮ', cofilF: 'ਕੁੜਮਣੀ',
  broSon: 'ਭਤੀਜਾ', broDau: 'ਭਤੀਜੀ', sisSon: 'ਭਾਣਜਾ', sisDau: 'ਭਾਣਜੀ',
  ggf: 'ਪੜਦਾਦਾ', ggm: 'ਪੜਦਾਦੀ',
};

const or: Table = {
  father: 'ବାପା', mother: 'ମା',
  gfP: 'ଜେଜେବାପା', gmP: 'ଜେଜେମା', gfM: 'ଅଜା', gmM: 'ଆଈ',
  son: 'ପୁଅ', daughter: 'ଝିଅ',
  grandsonS: 'ନାତି', grandsonD: 'ନାତି', granddaughterS: 'ନାତୁଣୀ', granddaughterD: 'ନାତୁଣୀ',
  husband: 'ସ୍ୱାମୀ', wife: 'ସ୍ତ୍ରୀ',
  broE: 'ଭାଇନା', broY: 'ସାନ ଭାଇ', bro: 'ଭାଇ', sisE: 'ଅପା', sisY: 'ସାନ ଭଉଣୀ', sis: 'ଭଉଣୀ',
  fBroE: 'ବଡ଼ବାପା', fBroY: 'ଦାଦା', fBro: 'ବଡ଼ବାପା / ଦାଦା',
  mSisE: 'ମାଉସୀ', mSisY: 'ମାଉସୀ', mSis: 'ମାଉସୀ',
  fBroEW: 'ବଡ଼ମା', fBroYW: 'ଖୁଡ଼ୀ', fBroW: 'ବଡ଼ମା / ଖୁଡ଼ୀ',
  mSisEH: 'ମଉସା', mSisYH: 'ମଉସା', mSisH: 'ମଉସା',
  fSis: 'ପିଉସୀ', mBro: 'ମାମୁଁ', fSisH: 'ପିଉସା', mBroW: 'ମାଇଁ',
  fil: 'ଶ୍ୱଶୁର', mil: 'ଶାଶୁ', dil: 'ବୋହୂ', sil: 'ଜ୍ୱାଇଁ',
  broEW: 'ଭାଉଜ', sisEH: 'ଭିଣୋଇ', sisYH: 'ଭିଣୋଇ', sisH: 'ଭିଣୋଇ',
  wBro: 'ଶଳା', wSis: 'ଶାଳୀ', hBroE: 'ଦେଢ଼ଶୁର', hBroY: 'ଦିଅର', hSis: 'ନଣନ୍ଦ',
  cofilM: 'ସମୁଦି', cofilF: 'ସମୁଦୁଣୀ',
  broSon: 'ପୁତୁରା', broDau: 'ଝିଆରୀ', sisSon: 'ଭଣଜା', sisDau: 'ଭାଣିଜୀ',
};

// English: short label for the tree, full meaning for the details panel
const enShort: Table = {
  father: 'Father', mother: 'Mother',
  gfP: 'Grandfather', gmP: 'Grandmother', gfM: 'Grandfather', gmM: 'Grandmother',
  son: 'Son', daughter: 'Daughter',
  grandsonS: 'Grandson', grandsonD: 'Grandson', granddaughterS: 'Granddaughter', granddaughterD: 'Granddaughter',
  husband: 'Husband', wife: 'Wife',
  broE: 'Elder brother', broY: 'Younger brother', bro: 'Brother', sisE: 'Elder sister', sisY: 'Younger sister', sis: 'Sister',
  fBroE: 'Uncle', fBroY: 'Uncle', fBro: 'Uncle', mSisE: 'Aunt', mSisY: 'Aunt', mSis: 'Aunt',
  fBroEW: 'Aunt', fBroYW: 'Aunt', fBroW: 'Aunt', mSisEH: 'Uncle', mSisYH: 'Uncle', mSisH: 'Uncle',
  fSis: 'Aunt', mBro: 'Uncle', fSisH: 'Uncle', mBroW: 'Aunt',
  fil: 'Father-in-law', mil: 'Mother-in-law', dil: 'Daughter-in-law', sil: 'Son-in-law',
  broEW: 'Sister-in-law', broYW: 'Sister-in-law', broW: 'Sister-in-law',
  sisEH: 'Brother-in-law', sisYH: 'Brother-in-law', sisH: 'Brother-in-law',
  wBro: 'Brother-in-law', wSis: 'Sister-in-law', hBroE: 'Brother-in-law', hBroY: 'Brother-in-law', hBro: 'Brother-in-law', hSis: 'Sister-in-law',
  cofilM: 'Co-father-in-law', cofilF: 'Co-mother-in-law',
  broSon: 'Nephew', broDau: 'Niece', sisSon: 'Nephew', sisDau: 'Niece',
  ggf: 'Great-grandfather', ggm: 'Great-grandmother', gggf: 'Great-great-grandfather', gggm: 'Great-great-grandmother',
  ggs: 'Great-grandson', ggd: 'Great-granddaughter',
};

export const EN_DESC: Table = {
  gfP: "Father's father", gmP: "Father's mother", gfM: "Mother's father", gmM: "Mother's mother",
  grandsonS: "Son's son", grandsonD: "Daughter's son", granddaughterS: "Son's daughter", granddaughterD: "Daughter's daughter",
  fBroE: "Father's elder brother", fBroY: "Father's younger brother", fBro: "Father's brother",
  mSisE: "Mother's elder sister", mSisY: "Mother's younger sister", mSis: "Mother's sister",
  fBroEW: "Father's elder brother's wife", fBroYW: "Father's younger brother's wife", fBroW: "Father's brother's wife",
  mSisEH: "Mother's elder sister's husband", mSisYH: "Mother's younger sister's husband", mSisH: "Mother's sister's husband",
  fSis: "Father's sister", mBro: "Mother's brother", fSisH: "Father's sister's husband", mBroW: "Mother's brother's wife",
  fil: "Spouse's father", mil: "Spouse's mother", dil: "Son's wife", sil: "Daughter's husband",
  broEW: "Elder brother's wife", broYW: "Younger brother's wife", broW: "Brother's wife",
  sisEH: "Elder sister's husband", sisYH: "Younger sister's husband", sisH: "Sister's husband",
  wBro: "Wife's brother", wSis: "Wife's sister", hBroE: "Husband's elder brother", hBroY: "Husband's younger brother", hBro: "Husband's brother", hSis: "Husband's sister",
  cofilM: "Child's father-in-law", cofilF: "Child's mother-in-law",
  broSon: "Brother's son", broDau: "Brother's daughter", sisSon: "Sister's son", sisDau: "Sister's daughter",
};

export const KIN: Record<Lang, Table> = { en: enShort, ta, hi, te, kn, ml, bn, mr, gu, pa, or };

const BN_MATRA = /[\u09BE-\u09CC\u09D7]$/;
const BN_VOWEL = /[\u0985-\u0994]$/;

/** "<owner>'s <relation>" in each language. `male` is the relation person's gender. */
export const JOIN: Record<Lang, (owner: string, rel: string, male: boolean) => string> = {
  en: (o, r) => `${o}'s ${r.toLowerCase()}`,
  ta: (o, r) => `${o} ${r}`,
  te: (o, r) => `${o} ${r}`,
  kn: (o, r) => `${o} ${r}`,
  ml: (o, r) => `${o} ${r}`,
  hi: (o, r, m) => `${o} ${m ? 'का' : 'की'} ${r}`,
  pa: (o, r, m) => `${o} ${m ? 'ਦਾ' : 'ਦੀ'} ${r}`,
  gu: (o, r, m) => `${o}${m ? 'નો' : 'ની'} ${r}`,
  mr: (o, r, m) => `${o}${m ? 'चा' : 'ची'} ${r}`,
  bn: (o, r) => `${o}${BN_MATRA.test(o) ? 'র' : BN_VOWEL.test(o) ? 'য়ের' : 'ের'} ${r}`,
  or: (o, r) => `${o}ଙ୍କ ${r}`,
};
