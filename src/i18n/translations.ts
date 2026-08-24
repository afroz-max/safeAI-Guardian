import { Language } from '../types';

export interface Translations {
  appName: string;
  tagline: string;
  iFeelUnsafe: string;
  safetyModeActive: string;
  protectionActive: string;
  online: string;
  offline: string;
  talkToSafeAI: string;
  shareLocation: string;
  findSafePlace: string;
  trustedCircle: string;
  journeyCheckIn: string;
  imSafe: string;
  imSafeConfirmTitle: string;
  imSafeConfirmDesc: string;
  silentMode: string;
  loudAlarm: string;
  capturePhoto: string;
  recordAudio: string;
  contactTrusted: string;
  nearbyGuardians: string;
  safeRoute: string;
  evidenceSecured: string;
  lowLiteracyTalk: string;
  lowLiteracyHelp: string;
  lowLiteracySafe: string;
  inclusiveQuote: string;
  manifestoLead: string;
  manifesto1: string;
  manifesto2: string;
  manifesto3: string;
  manifestoPillars: string;
  aiStatus: {
    detect: string;
    understand: string;
    assess: string;
    findHelp: string;
    coordinate: string;
    escalate: string;
    confirmSafety: string;
  };
  samplePhrases: string[];
}

export const translations: Record<Language, Translations> = {
  en: {
    appName: 'SafeAI Guardian',
    tagline: 'Your AI-powered safety companion — always with you.',
    iFeelUnsafe: '🚨 I FEEL UNSAFE',
    safetyModeActive: '🚨 SAFETY MODE ACTIVE',
    protectionActive: '🟢 SafeAI Protection Active',
    online: '🟢 Online',
    offline: '🔴 Offline',
    talkToSafeAI: '🎙️ Talk to SafeAI',
    shareLocation: '📍 Share Location',
    findSafePlace: '🗺️ Find Safe Place',
    trustedCircle: '👥 Trusted Circle',
    journeyCheckIn: '⏱️ Journey Check-In',
    imSafe: "🛑 I'M SAFE",
    imSafeConfirmTitle: 'Are you sure you are safe?',
    imSafeConfirmDesc: 'This will stop live tracking, notify assigned guardians and your trusted circle that you are secure, and save the incident timeline to your private vault.',
    silentMode: '🔇 Silent Mode',
    loudAlarm: '🔊 Loud Alarm',
    capturePhoto: '📸 Capture Photo',
    recordAudio: '🎙️ Record Audio',
    contactTrusted: '📞 Call Trusted Circle',
    nearbyGuardians: 'Verified Nearby Guardians',
    safeRoute: 'Recommended Safe Route',
    evidenceSecured: 'Web3 Cryptographic Proof Generated',
    lowLiteracyTalk: 'TALK',
    lowLiteracyHelp: 'HELP',
    lowLiteracySafe: "I'M SAFE",
    inclusiveQuote: "Designed for women's safety, built for everyone.",
    manifestoLead: "We don't just send an SOS.",
    manifesto1: 'SafeAI understands.',
    manifesto2: 'SafeAI coordinates.',
    manifesto3: "SafeAI stays until you're safe.",
    manifestoPillars: 'AI + Community + Offline Safety + Web3 Trust',
    aiStatus: {
      detect: 'Detecting emergency trigger...',
      understand: 'Understanding safety situation...',
      assess: 'Assessing threat level & acquiring GPS...',
      findHelp: 'Locating verified community responders...',
      coordinate: 'Coordinating guardian dispatch...',
      escalate: 'Escalating emergency pathway...',
      confirmSafety: 'Monitoring user safety status...',
    },
    samplePhrases: [
      'Someone is following me.',
      'I am lost in the dark.',
      'Someone is threatening me.',
      'I feel unsafe in this vehicle.',
      'I need immediate assistance.',
    ],
  },
  te: {
    appName: 'SafeAI గార్డియన్',
    tagline: 'మీ ఏఐ-రక్షక సహచరుడు — ఎల్లప్పుడూ మీతో.',
    iFeelUnsafe: '🚨 నాకు భయంగా ఉంది / సహాయం కావాలి',
    safetyModeActive: '🚨 సేఫ్టీ మోడ్ యాక్టివ్‌లో ఉంది',
    protectionActive: '🟢 SafeAI రక్షణ యాక్టివ్',
    online: '🟢 ఆన్‌లైన్',
    offline: '🔴 ఆఫ్‌లైన్',
    talkToSafeAI: '🎙️ SafeAI తో మాట్లాడండి',
    shareLocation: '📍 లొకేషన్ షేర్ చేయండి',
    findSafePlace: '🗺️ సురక్షిత ప్రదేశం వెతకండి',
    trustedCircle: '👥 నమ్మకమైన వ్యక్తులు',
    journeyCheckIn: '⏱️ జర్నీ చెక్-ఇన్',
    imSafe: '🛑 నేను సురక్షితంగా ఉన్నాను',
    imSafeConfirmTitle: 'మీరు సురక్షితంగా ఉన్నారా?',
    imSafeConfirmDesc: 'ఇది లైవ్ ట్రాకింగ్‌ను ఆపివేస్తుంది, మీరు సురక్షితంగా ఉన్నారని గార్డియన్లు మరియు కుటుంబ సభ్యులకు తెలియజేస్తుంది.',
    silentMode: '🔇 సైలెంట్ మోడ్',
    loudAlarm: '🔊 లౌడ్ సైరన్ అలారం',
    capturePhoto: '📸 ఫోటో తీయండి',
    recordAudio: '🎙️ ఆడియో రికార్డ్ చేయండి',
    contactTrusted: '📞 కాల్ చేయండి',
    nearbyGuardians: 'సమీపంలోని వెరిఫైడ్ గార్డియన్లు',
    safeRoute: 'సిఫార్సు చేయబడిన సురక్షిత మార్గం',
    evidenceSecured: 'Web3 క్రిప్టోగ్రాఫిక్ ప్రూఫ్ సేవ్ చేయబడింది',
    lowLiteracyTalk: 'మాట్లాడండి',
    lowLiteracyHelp: 'సహాయం',
    lowLiteracySafe: 'సురక్షితం',
    inclusiveQuote: 'మహిళల భద్రత కోసం ప్రత్యేకంగా రూపకల్పన చేయబడింది, అందరికీ అందుబాటులో ఉంటుంది.',
    manifestoLead: 'మేము కేవలం SOS మాత్రమే పంపము.',
    manifesto1: 'SafeAI పరిస్థితిని అర్థం చేసుకుంటుంది.',
    manifesto2: 'SafeAI సహాయాన్ని సమన్వయం చేస్తుంది.',
    manifesto3: 'మీరు సురక్షితంగా ఉండే వరకు SafeAI మీతోనే ఉంటుంది.',
    manifestoPillars: 'AI + సంఘం + ఆఫ్‌లైన్ భద్రత + Web3 విశ్వసనీయత',
    aiStatus: {
      detect: 'ఎమర్జెన్సీ గుర్తింపు జరుగుతోంది...',
      understand: 'పరిస్థితిని అర్థం చేసుకుంటోంది...',
      assess: 'ముప్పు తీవ్రతను అంచనా వేస్తోంది...',
      findHelp: 'సమీప గార్డియన్లను శోధిస్తోంది...',
      coordinate: 'గార్డియన్ సహాయాన్ని సమన్వయం చేస్తోంది...',
      escalate: 'అత్యవసర విభాగానికి చేరవేస్తోంది...',
      confirmSafety: 'భద్రతా స్థితిని పర్యవేక్షిస్తోంది...',
    },
    samplePhrases: [
      'ఎవరో నన్ను వెంటపడుతున్నారు.',
      'నేను దారి తప్పాను, చీకటిగా ఉంది.',
      'ఎవరో నన్ను బెదిరిస్తున్నారు.',
      'నాకు వెంటనే సహాయం కావాలి.',
    ],
  },
  hi: {
    appName: 'SafeAI गार्जियन',
    tagline: 'आपका AI सुरक्षा साथी — हमेशा आपके साथ।',
    iFeelUnsafe: '🚨 मुझे असुरक्षित लग रहा है',
    safetyModeActive: '🚨 सुरक्षा मोड सक्रिय है',
    protectionActive: '🟢 SafeAI सुरक्षा सक्रिय',
    online: '🟢 ऑनलाइन',
    offline: '🔴 ऑफलाइन',
    talkToSafeAI: '🎙️ SafeAI से बात करें',
    shareLocation: '📍 लोकेशन शेयर करें',
    findSafePlace: '🗺️ सुरक्षित स्थान खोजें',
    trustedCircle: '👥 विश्वस्त संपर्क',
    journeyCheckIn: '⏱️ यात्रा चेक-इन',
    imSafe: '🛑 मैं सुरक्षित हूँ',
    imSafeConfirmTitle: 'क्या आप पूरी तरह सुरक्षित हैं?',
    imSafeConfirmDesc: 'यह लाइव ट्रैकिंग बंद कर देगा, गार्जियन और आपके परिवार को सूचित करेगा कि आप सुरक्षित हैं, और सबूतों को सुरक्षित रखेगा।',
    silentMode: '🔇 शांत मोड',
    loudAlarm: '🔊 तेज़ अलार्म सायरन',
    capturePhoto: '📸 फोटो कैप्चर',
    recordAudio: '🎙️ ऑडियो रिकॉर्ड',
    contactTrusted: '📞 संपर्क को कॉल करें',
    nearbyGuardians: 'निकटतम सत्यापित संरक्षक (Guardians)',
    safeRoute: 'अनुशंसित सुरक्षित मार्ग',
    evidenceSecured: 'Web3 क्रिप्टोग्राफ़िक प्रमाण सुरक्षित',
    lowLiteracyTalk: 'बोलें',
    lowLiteracyHelp: 'मदद',
    lowLiteracySafe: 'सुरक्षित',
    inclusiveQuote: 'महिला सुरक्षा के लिए विशेष रूप से डिज़ाइन, सभी के लिए निर्मित।',
    manifestoLead: 'हम सिर्फ SOS संदेश नहीं भेजते।',
    manifesto1: 'SafeAI स्थिति को समझता है।',
    manifesto2: 'SafeAI सहायता का समन्वय करता है।',
    manifesto3: 'जब तक आप सुरक्षित न हों, SafeAI आपके साथ रहता है।',
    manifestoPillars: 'AI + समुदाय + ऑफ़लाइन सुरक्षा + Web3 विश्वास',
    aiStatus: {
      detect: 'आपातकालीन संकेत की पहचान...',
      understand: 'स्थिति को समझ रहा है...',
      assess: 'खतरे के स्तर का आकलन और GPS प्राप्ति...',
      findHelp: 'सत्यापित संरक्षकों को खोज रहा है...',
      coordinate: 'संरक्षक सहायता का समन्वय...',
      escalate: 'आपातकालीन मार्ग पर भेजना...',
      confirmSafety: 'आपकी सुरक्षा की पुष्टि की प्रतीक्षा...',
    },
    samplePhrases: [
      'कोई मेरा पीछा कर रहा है।',
      'मैं रास्ता भटक गया हूँ और अँधेरा है।',
      'कोई मुझे डरा/धमका रहा है।',
      'मुझे तुरंत मदद की जरूरत है।',
    ],
  },
};
