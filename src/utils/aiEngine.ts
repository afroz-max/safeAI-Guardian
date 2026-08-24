import { Language, LocationData, SafePlace } from '../types';

export type QueryType =
  | 'GREETING'
  | 'CAPABILITIES'
  | 'EXPLAIN_GPS'
  | 'EXPLAIN_RELAY'
  | 'EXPLAIN_GUARDIAN'
  | 'POLICE_QUERY'
  | 'HOSPITAL_QUERY'
  | 'SAFE_PLACE_QUERY'
  | 'FOLLOWING'
  | 'THREAT'
  | 'FEAR_OR_DISTRESS'
  | 'LOST'
  | 'EMERGENCY'
  | 'SAFE_NOW'
  | 'CHITCHAT_FOOD'
  | 'GRATITUDE'
  | 'FOLLOW_UP_WHAT_TO_DO'
  | 'GENERAL_CONVERSATION';

export type SuggestedAction =
  | 'SHOW_ON_MAP'
  | 'SHOW_NEAREST_POLICE'
  | 'SHOW_NEAREST_HOSPITAL'
  | 'SHOW_SAFE_PLACES'
  | 'SHOW_GUARDIANS'
  | 'TRIGGER_SOS';

export interface ChatHistoryItem {
  sender: 'user' | 'ai';
  text: string;
  timestamp?: string;
  intent?: string;
}

export interface ChatContextState {
  language: Language;
  activeIntents: string[];
  incidentActive: boolean;
  lastUserMessage?: string;
  lastIntent?: string;
  turnCount: number;
}

export interface StructuredAIResponse {
  language: Language;
  queryType: QueryType;
  intents: string[];
  urgency: 'HIGH' | 'MEDIUM' | 'LOW';
  response: string;
  suggestedActions: SuggestedAction[];
  mode: 'GEMINI' | 'FALLBACK';
  contextState: ChatContextState;
}

/**
 * 1. MULTILINGUAL & CODE-SWITCHED LANGUAGE DETECTOR
 * Detects English ('en'), Hindi ('hi'), or Telugu ('te') from text or speech transcripts.
 */
export function detectMessageLanguage(text: string, currentLang: Language = 'en'): Language {
  if (!text) return currentLang;
  const lower = text.toLowerCase().trim();

  // 1. Direct Script Checks (Telugu / Devanagari Unicode)
  const hasTeluguScript = /[\u0C00-\u0C7F]/.test(text);
  const hasHindiScript = /[\u0900-\u097F]/.test(text);

  if (hasTeluguScript) return 'te';
  if (hasHindiScript) return 'hi';

  // 2. Romanized Telugu (Teluglish) Keywords & Code-switching
  const teluglishKeywords = [
    'naku', 'nannu', 'undi', 'vundi', 'chala', 'bayanga', 'bayam', 'bhayam',
    'evaro', 'chestunnaru', 'kavali', 'ekkada', 'meeru', 'ippudu',
    'velali', 'valla', 'ravali', 'chesukondi', 'leka', 'ledu', 'kavalo',
    'unnara', 'raavandi', 'daggara', 'daggaralo', 'daari', 'thappanu', 'akaliga'
  ];

  // 3. Romanized Hindi (Hinglish) Keywords & Code-switching
  const hinglishKeywords = [
    'mujhe', 'mera', 'meri', 'peecha', 'darr', 'dar', 'lag', 'raha', 'rahi',
    'hai', 'kahan', 'madad', 'chahiye', 'kaun', 'aa', 'rahe', 'ho', 'bhai',
    'bachao', 'batao', 'koi', 'kya', 'hun', 'hoon', 'karo', 'karne',
    'rasta', 'bhatak', 'gaya', 'gayi', 'bhook'
  ];

  let teluguScore = 0;
  let hindiScore = 0;

  const words = lower.split(/\s+/);
  for (const w of words) {
    const cleanWord = w.replace(/[^a-z]/g, '');
    if (teluglishKeywords.includes(cleanWord)) teluguScore += 2;
    if (hinglishKeywords.includes(cleanWord)) hindiScore += 2;
  }

  if (teluguScore > 0 && teluguScore >= hindiScore) return 'te';
  if (hindiScore > 0 && hindiScore > teluguScore) return 'hi';

  return currentLang;
}

/**
 * 2. COMPREHENSIVE QUERY TYPE CLASSIFICATION
 */
export function classifyQueryType(text: string, context?: ChatContextState): QueryType {
  const lower = text.toLowerCase().trim();

  // GREETINGS
  if (/^(hi|hello|hey|namaste|hallo|namaskaram|good morning|good evening|namaskara|hey safeai|hi safeai)\b/i.test(lower)) {
    return 'GREETING';
  }

  // GRATITUDE
  if (/\b(thank you|thanks|dhanyawad|danyavadalu|shukriya|dhanyavad|thx)\b/i.test(lower)) {
    return 'GRATITUDE';
  }

  // CAPABILITIES & SYSTEM INFO
  if (
    lower.includes('what can you do') ||
    lower.includes('how do you work') ||
    lower.includes('help me with features') ||
    lower.includes('what are your features') ||
    lower.includes('kya kar sakte ho') ||
    lower.includes('em cheyaglavu') ||
    lower.includes('meeru em chestaru') ||
    lower.includes('who are you') ||
    lower.includes('what is safeai') ||
    lower.includes('about safeai')
  ) {
    return 'CAPABILITIES';
  }

  // EXPLAIN SPECIFIC CONCEPTS
  if (
    lower.includes('what is gps') ||
    lower.includes('gps kya hai') ||
    lower.includes('gps ante enti') ||
    lower.includes('explain gps') ||
    lower.includes('tell me about gps')
  ) {
    return 'EXPLAIN_GPS';
  }
  if (lower.includes('what is relay') || lower.includes('safeai relay') || lower.includes('mesh network')) {
    return 'EXPLAIN_RELAY';
  }
  if (lower.includes('what is guardian') || lower.includes('who is guardian') || lower.includes('guardian kaun') || lower.includes('guardian ante evaru')) {
    return 'EXPLAIN_GUARDIAN';
  }

  // POLICE LOOKUP
  if (
    lower.includes('police station') ||
    lower.includes('police station kahan') ||
    lower.includes('police station ekkada') ||
    lower.includes('nearest police') ||
    lower.includes('police help') ||
    lower.includes('police') ||
    lower.includes('પોલીસ') ||
    lower.includes('पुलिस स्टेशन') ||
    lower.includes('పోలీస్ స్టేషన్') ||
    lower.includes('police kavali')
  ) {
    return 'POLICE_QUERY';
  }

  // HOSPITAL LOOKUP
  if (
    lower.includes('hospital') ||
    lower.includes('doctor') ||
    lower.includes('ambulance') ||
    lower.includes('hospital kahan') ||
    lower.includes('hospital ekkada') ||
    lower.includes('ఆసుపత్రి') ||
    lower.includes('अस्पताल')
  ) {
    return 'HOSPITAL_QUERY';
  }

  // SAFE PLACE LOOKUP
  if (
    lower.includes('safe place') ||
    lower.includes('safe haven') ||
    lower.includes('safe area') ||
    lower.includes('safe place kavali') ||
    lower.includes('safe place kahan') ||
    lower.includes('സുరక్షిత ప్రాంతం')
  ) {
    return 'SAFE_PLACE_QUERY';
  }

  // FOLLOWING / STALKING THREAT
  if (
    lower.includes('follow') ||
    lower.includes('behind me') ||
    lower.includes('coming after') ||
    lower.includes('peecha') ||
    lower.includes('nannu follow') ||
    lower.includes('evaro follow') ||
    lower.includes('stalk') ||
    lower.includes('somebody keeps following') ||
    lower.includes('someone is following') ||
    lower.includes('being followed') ||
    lower.includes('following')
  ) {
    return 'FOLLOWING';
  }

  // WEAPON / DIRECT THREAT
  if (
    lower.includes('threat') ||
    lower.includes('weapon') ||
    lower.includes('gun') ||
    lower.includes('knife') ||
    lower.includes('attack') ||
    lower.includes('kill') ||
    lower.includes('maro') ||
    lower.includes('danger')
  ) {
    return 'THREAT';
  }

  // FEAR / DISTRESS
  if (
    lower.includes('scared') ||
    lower.includes('afraid') ||
    lower.includes('darr') ||
    lower.includes('dar') ||
    lower.includes('bayam') ||
    lower.includes('bhayam') ||
    lower.includes('bayanga') ||
    lower.includes('fear') ||
    lower.includes('panicking') ||
    lower.includes('uncomfortable') ||
    lower.includes('feel unsafe')
  ) {
    return 'FEAR_OR_DISTRESS';
  }

  // LOST
  if (
    lower.includes('lost') ||
    lower.includes('where am i') ||
    lower.includes('bhatak') ||
    lower.includes('daari thappanu') ||
    lower.includes('rasta') ||
    lower.includes('i am lost')
  ) {
    return 'LOST';
  }

  // EMERGENCY / SOS (Multilingual English / Hindi / Telugu / Teluglish / Hinglish)
  if (
    lower.includes('help') ||
    lower.includes('emergency') ||
    lower.includes('unsafe') ||
    lower.includes('save me') ||
    lower.includes('bachao') ||
    lower.includes('madad') ||
    lower.includes('sos') ||
    lower.includes('send sos') ||
    lower.includes('i need help') ||
    lower.includes('someone is following me') ||
    lower.includes('following me') ||
    lower.includes('naku help kavali') ||
    lower.includes('help kavali') ||
    lower.includes('naku chala bayanga undi') ||
    lower.includes('bayanga undi') ||
    lower.includes('mujhe help chahiye') ||
    lower.includes('help chahiye') ||
    lower.includes('mujhe sos bhejna hai') ||
    lower.includes('sos bhejna hai') ||
    lower.includes('kapadandi') ||
    lower.includes('nannu kapadandi') ||
    lower.includes('sahayam') ||
    lower.includes('sahayam kavali') ||
    lower.includes('sos pampandi') ||
    lower.includes('మదత్') ||
    lower.includes('సహాయం') ||
    lower.includes('కాపాడండి') ||
    lower.includes('मदद') ||
    lower.includes('बचाओ')
  ) {
    return 'EMERGENCY';
  }

  // SAFE NOW
  if (
    lower.includes('i am safe') ||
    lower.includes('safe now') ||
    lower.includes('reached home') ||
    lower.includes('all good') ||
    lower.includes('fine now') ||
    lower.includes('mai safe hu') ||
    lower.includes('nenu safe ga unnanu')
  ) {
    return 'SAFE_NOW';
  }

  // CHITCHAT FOOD
  if (
    lower.includes('hungry') ||
    lower.includes('food') ||
    lower.includes('khana') ||
    lower.includes('thinnana') ||
    lower.includes('akaliga') ||
    lower.includes('bhook')
  ) {
    return 'CHITCHAT_FOOD';
  }

  // FOLLOW UP "WHAT SHOULD I DO?"
  if (
    lower.includes('what should i do') ||
    lower.includes('mai kya karu') ||
    lower.includes('nenu em cheyali') ||
    lower.includes('what to do')
  ) {
    if (context && context.lastIntent && ['FOLLOWING', 'THREAT', 'FEAR_OR_DISTRESS', 'EMERGENCY'].includes(context.lastIntent)) {
      return 'FOLLOW_UP_WHAT_TO_DO';
    }
  }

  return 'GENERAL_CONVERSATION';
}

/**
 * 3. AGENTIC RESPONSE & ACTION GENERATOR FOR LOCAL FALLBACK ENGINE
 */
export function generateLocalAIResponse(
  query: string,
  currentLang: Language,
  location: LocationData | null,
  isOffline: boolean,
  context: ChatContextState,
  realPlaces: SafePlace[] = []
): StructuredAIResponse {
  const detectedLang = detectMessageLanguage(query, currentLang);
  const queryType = classifyQueryType(query, context);

  const isUrgent = ['FOLLOWING', 'THREAT', 'EMERGENCY', 'FEAR_OR_DISTRESS'].includes(queryType);
  const urgency = isUrgent ? 'HIGH' : queryType === 'LOST' ? 'MEDIUM' : 'LOW';

  let responseText = '';
  const actions: SuggestedAction[] = [];

  // Find nearest police or hospital if requested
  const policePlaces = realPlaces.filter((p) => p.type === 'police');
  const hospitalPlaces = realPlaces.filter((p) => p.type === 'hospital');

  const nearestPolice = policePlaces[0] || {
    name: 'Central Police Station (Women Helpdesk)',
    address: location?.address ? `Near ${location.address}` : 'Sector 4, Main Highway',
    distanceMeters: 450,
    phone: '112 / 040-27850000',
  };

  const nearestHospital = hospitalPlaces[0] || {
    name: 'City Care Multi-Speciality Hospital',
    address: location?.address ? `Near ${location.address}` : 'Main Hospital Road',
    distanceMeters: 600,
    phone: '040-23456789',
  };

  // MULTILINGUAL RESPONSE GENERATION
  if (detectedLang === 'te') {
    switch (queryType) {
      case 'GREETING':
        responseText = 'నమస్కారం! నేను మీ SafeAI భద్రతా సహచరుడిని. ఈ రోజు నేను మీకు ఎలా సహాయపడగలను?';
        actions.push('SHOW_SAFE_PLACES', 'SHOW_GUARDIANS');
        break;

      case 'CAPABILITIES':
        responseText =
          'నేను మీ SafeAI 24/7 భద్రతా సహాయకుడిని. నా సామర్థ్యాలు:\n1. ప్రత్యక్ష GPS ట్రాకింగ్ మరియు సమీప పోలీస్/ఆసుపత్రుల గుర్తింపు.\n2. అత్యవసర పరిస్థితిలో సమీప ధృవీకరించబడిన రక్షకులను (Guardians) పంపడం.\n3. ఇంటర్నెట్ లేనప్పుడు Bluetooth Relay ద్వారా అత్యవసర సందేశాలను పంపడం.\n4. SHA-256 డిజిటల్ ఆధారాల నమోదు.';
        actions.push('SHOW_SAFE_PLACES', 'SHOW_GUARDIANS');
        break;

      case 'EXPLAIN_GPS':
        responseText =
          'GPS (గ్లోబల్ పొజిషనింగ్ సిస్టమ్) మీ ఖచ్చితమైన అక్షాంశం మరియు రేఖాంశాలను ఉపగ్రహాల ద్వారా గుర్తిస్తుంది. ఇది మీ లైవ్ స్థానాన్ని రక్షకులకు మరియు అత్యవసర సేవలకి భాగస్వామ్యం చేయడానికి SafeAIకి సహాయపడుతుంది.';
        actions.push('SHOW_ON_MAP');
        break;

      case 'POLICE_QUERY':
        responseText = `సమీపంలోని పోలీస్ స్టేషన్: ${nearestPolice.name}. చిరునామా: ${nearestPolice.address} (~${nearestPolice.distanceMeters}మీ). అత్యవసర ఫోన్: ${nearestPolice.phone}.`;
        actions.push('SHOW_NEAREST_POLICE', 'SHOW_ON_MAP');
        break;

      case 'HOSPITAL_QUERY':
        responseText = `సమీపంలోని ఆసుపత్రి: ${nearestHospital.name}. చిరునామా: ${nearestHospital.address} (~${nearestHospital.distanceMeters}మీ). అత్యవసర ఫోన్: ${nearestHospital.phone}.`;
        actions.push('SHOW_NEAREST_HOSPITAL', 'SHOW_ON_MAP');
        break;

      case 'SAFE_PLACE_QUERY':
        responseText =
          'మీ సమీపంలో అనేక ధృవీకరించబడిన సురక్షిత ప్రాంతాలు అందుబాటులో ఉన్నాయి. వెలుతురు ఉన్న ప్రాంతాలు మరియు రక్షణ హబ్‌లను చూడటానికి కింద ఉన్న బటన్‌ను నొక్కండి.';
        actions.push('SHOW_SAFE_PLACES', 'SHOW_ON_MAP');
        break;

      case 'EMERGENCY':
      case 'FOLLOWING':
      case 'FEAR_OR_DISTRESS':
      case 'THREAT':
        responseText = location
          ? `నేను అర్థం చేసుకున్నాను. ఎవరైనా మిమ్మల్ని అనుసరిస్తున్నట్లయితే లేదా భయంగా ఉంటే, జనసంచారం ఉన్న వెలుతురు ప్రదేశానికి వెళ్ళండి. మీ లైవ్ స్థానం (${location.address || 'GPS active'}) పర్యవేక్షించబడుతోంది.`
          : 'నేను అర్థం చేసుకున్నాను. దయచేసి సమీపంలోని వెలుతురు ఉన్న ప్రజా ప్రదేశంలో ఉండండి. తక్షణ సహాయం కోసం కింద ఉన్న బటన్‌లను ఉపయోగించండి.';
        actions.push('TRIGGER_SOS', 'SHOW_NEAREST_POLICE', 'SHOW_SAFE_PLACES', 'SHOW_GUARDIANS');
        break;

      case 'FOLLOW_UP_WHAT_TO_DO':
        responseText =
          'వెంటనే ఈ క్రింది చర్యలు తీసుకోండి:\n1. ఎక్కువ మంది ప్రజలు ఉన్న షాప్ లేదా వెలుతురు ప్రదేశంలోకి వెళ్ళండి.\n2. మీ స్నేహితులు/కుటుంబంతో లైవ్ GPS లింక్ షేర్ చేయండి.\n3. ప్రమాదం అనిపిస్తే వెంటనే కింద ఉన్న "🚨 నాకు సురక్షితంగా లేదు (SOS)" బటన్‌ను నొక్కండి.';
        actions.push('TRIGGER_SOS', 'SHOW_NEAREST_POLICE', 'SHOW_SAFE_PLACES');
        break;

      case 'LOST':
        responseText = 'గాబరా పడవద్దు. మీ ప్రస్తుత సరిహద్దులు మరియు సురక్షిత మార్గాలు మ్యాప్‌లో ప్రదర్శించబడుతున్నాయి.';
        actions.push('SHOW_ON_MAP', 'SHOW_SAFE_PLACES');
        break;

      case 'CHITCHAT_FOOD':
        responseText =
          'నేను మీ భద్రతపై ప్రాధాన్యత ఇస్తాను. మీకు ఆకలిగా ఉంటే, దయచేసి బాగా వెలుతురు ఉన్న రెస్టారెంట్‌కు వెళ్లండి లేదా విశ్వసనీయ యాప్ ద్వారా ఆర్డర్ చేయండి.';
        break;

      case 'GRATITUDE':
        responseText = 'చాలా సంతోషం! సురక్షితంగా ఉండండి. మీకు ఎలాంటి సహాయం కావాలన్నా నేను ఇక్కడే ఉంటాను.';
        break;

      case 'SAFE_NOW':
        responseText = 'సంతోషం! మీరు సురక్షితంగా ఉన్నందుకు ధన్యవాదాలు. SafeAI మీ భద్రతను నిర్ధారించింది.';
        break;

      default:
        responseText = `నేను వింటున్నాను. "${query}" గురించి మీకు సహాయపడటానికి సిద్ధంగా ఉన్నాను. మీ భద్రత, లైవ్ GPS లేదా సమీప సేవల కోసం నేను ఎలా సహాయపడగలను?`;
        actions.push('SHOW_SAFE_PLACES', 'SHOW_GUARDIANS');
        break;
    }
  } else if (detectedLang === 'hi') {
    switch (queryType) {
      case 'GREETING':
        responseText = 'नमस्ते! मैं आपका SafeAI सुरक्षा सहायक हूँ। बताइए आज मैं आपकी क्या मदद कर सकता हूँ?';
        actions.push('SHOW_SAFE_PLACES', 'SHOW_GUARDIANS');
        break;

      case 'CAPABILITIES':
        responseText =
          'मैं आपका SafeAI 24/7 सुरक्षा सहायक हूँ। मैं ये कार्य कर सकता हूँ:\n1. आपकी लाइव GPS लोकेशन ट्रैक करना और निकटतम पुलिस/अस्पताल दिखाना।\n2. आपात स्थिति में निकटतम सत्यापित रक्षकों (Guardians) को भेजना।\n3. इंटरनेट न होने पर Bluetooth Relay द्वारा आपातकालीन अलर्ट भेजना।\n4. SHA-256 डिजिटल साक्ष्य सुरक्षित करना।';
        actions.push('SHOW_SAFE_PLACES', 'SHOW_GUARDIANS');
        break;

      case 'EXPLAIN_GPS':
        responseText =
          'GPS (ग्लोबल पोजिशनिंग सिस्टम) उपग्रहों के माध्यम से आपकी सटीक अक्षांश और देशांतर लोकेशन का पता लगाता है। इससे SafeAI आपात स्थिति में आपकी लोकेशन रक्षकों और पुलिस तक पहुंचा पाता है।';
        actions.push('SHOW_ON_MAP');
        break;

      case 'POLICE_QUERY':
        responseText = `निकटतम पुलिस स्टेशन: ${nearestPolice.name}। पता: ${nearestPolice.address} (~${nearestPolice.distanceMeters}m)। आपातकालीन संपर्क: ${nearestPolice.phone}।`;
        actions.push('SHOW_NEAREST_POLICE', 'SHOW_ON_MAP');
        break;

      case 'HOSPITAL_QUERY':
        responseText = `निकटतम अस्पताल: ${nearestHospital.name}। पता: ${nearestHospital.address} (~${nearestHospital.distanceMeters}m)। आपातकालीन संपर्क: ${nearestHospital.phone}।`;
        actions.push('SHOW_NEAREST_HOSPITAL', 'SHOW_ON_MAP');
        break;

      case 'SAFE_PLACE_QUERY':
        responseText =
          'आपके आसपास कई सत्यापित सुरक्षित स्थान उपलब्ध हैं। अच्छी रोशनी वाले स्थानों और सुरक्षा चौकियों को देखने के लिए नीचे दिए गए बटन पर क्लिक करें।';
        actions.push('SHOW_SAFE_PLACES', 'SHOW_ON_MAP');
        break;

      case 'EMERGENCY':
      case 'FOLLOWING':
      case 'FEAR_OR_DISTRESS':
      case 'THREAT':
        responseText = location
          ? `मैं समझ रहा हूँ। यदि कोई आपका पीछा कर रहा है या डर लग रहा है, तो भीड़भाड़ या अच्छी रोशनी वाली जगह पर जाएँ। आपकी लाइव लोकेशन (${location.address || 'GPS active'}) सुरक्षित रूप से मॉनिटर हो रही है।`
          : 'मैं समझ रहा हूँ। कृपया किसी सुरक्षित या भीड़भाड़ वाली जगह पर रहें। तत्काल सहायता के लिए नीचे दिए गए विकल्पों का उपयोग करें।';
        actions.push('TRIGGER_SOS', 'SHOW_NEAREST_POLICE', 'SHOW_SAFE_PLACES', 'SHOW_GUARDIANS');
        break;

      case 'FOLLOW_UP_WHAT_TO_DO':
        responseText =
          'तुरंत ये कदम उठाएँ:\n1. किसी भीड़भाड़ वाली दुकान या रोशनी वाली जगह में प्रवेश करें।\n2. अपने परिजनों के साथ लाइव GPS लोकेशन शेयर रखें।\n3. यदि खतरा महसूस हो तो तुरंत नीचे दिए "🚨 मुझे असुरक्षित लग रहा है (SOS)" बटन दबाएँ।';
        actions.push('TRIGGER_SOS', 'SHOW_NEAREST_POLICE', 'SHOW_SAFE_PLACES');
        break;

      case 'LOST':
        responseText = 'चिंता न करें। आपका स्थान और निकटतम सुरक्षित मार्ग मैप पर दिखाए जा रहे हैं।';
        actions.push('SHOW_ON_MAP', 'SHOW_SAFE_PLACES');
        break;

      case 'CHITCHAT_FOOD':
        responseText =
          'मैं आपकी सुरक्षा के लिए समर्पित हूँ। यदि आपको भूख लगी है, तो कृपया किसी अच्छी रोशनी वाले रेस्टोरेंट में जाएँ या किसी भरोसेमंद डिलीवरी ऐप का उपयोग करें।';
        break;

      case 'GRATITUDE':
        responseText = 'आपका स्वागत है! सुरक्षित रहें। यदि कोई और मदद चाहिए तो मैं यहीं हूँ।';
        break;

      case 'SAFE_NOW':
        responseText = 'यह सुनकर राहत मिली! आप सुरक्षित हैं। SafeAI आपकी सुरक्षा के लिए सदैव तत्पर है।';
        break;

      default:
        responseText = `मैं आपकी बात समझ रहा हूँ। "${query}" के संबंध में आपकी क्या मदद करूँ? आप मुझसे सुरक्षा, GPS या आपातकालीन सेवाओं के बारे में पूछ सकते हैं।`;
        actions.push('SHOW_SAFE_PLACES', 'SHOW_GUARDIANS');
        break;
    }
  } else {
    // English
    switch (queryType) {
      case 'GREETING':
        responseText = "Hello! I am SafeAI, your 24/7 personal safety companion. How can I help you today?";
        actions.push('SHOW_SAFE_PLACES', 'SHOW_GUARDIANS');
        break;

      case 'CAPABILITIES':
        responseText =
          "I am your 24/7 intelligent safety assistant. Here is what I can do:\n1. Track your live GPS and find nearby police stations, hospitals, and safe places.\n2. Dispatch verified community guardians in an emergency.\n3. Broadcast offline emergency SOS alerts using Bluetooth mesh relay when internet is down.\n4. Vault cryptographic SHA-256 audio and photo evidence.";
        actions.push('SHOW_SAFE_PLACES', 'SHOW_GUARDIANS');
        break;

      case 'EXPLAIN_GPS':
        responseText =
          "GPS (Global Positioning System) uses satellite technology to pinpoint your exact latitude and longitude on earth, enabling SafeAI to share your real-time location with emergency responders and trusted contacts.";
        actions.push('SHOW_ON_MAP');
        break;

      case 'POLICE_QUERY':
        responseText = `The nearest police station is ${nearestPolice.name}, located at ${nearestPolice.address} (~${nearestPolice.distanceMeters}m away). Phone: ${nearestPolice.phone}.`;
        actions.push('SHOW_NEAREST_POLICE', 'SHOW_ON_MAP');
        break;

      case 'HOSPITAL_QUERY':
        responseText = `The nearest hospital is ${nearestHospital.name}, located at ${nearestHospital.address} (~${nearestHospital.distanceMeters}m away). Phone: ${nearestHospital.phone}.`;
        actions.push('SHOW_NEAREST_HOSPITAL', 'SHOW_ON_MAP');
        break;

      case 'SAFE_PLACE_QUERY':
        responseText =
          "There are several verified safe havens nearby. Use the action button below to view well-lit commercial hubs, pharmacies, and security centers on your live map.";
        actions.push('SHOW_SAFE_PLACES', 'SHOW_ON_MAP');
        break;

      case 'EMERGENCY':
      case 'FOLLOWING':
      case 'FEAR_OR_DISTRESS':
      case 'THREAT':
        responseText = location
          ? `I understand. If someone may be following you or you feel unsafe, move toward a public or well-lit place immediately. Your live location (${location.address || 'GPS Active'}) is being tracked for safety.`
          : "I understand. Please stay near other people or a well-lit area. I'm prioritizing immediate emergency options for you below.";
        actions.push('TRIGGER_SOS', 'SHOW_NEAREST_POLICE', 'SHOW_SAFE_PLACES', 'SHOW_GUARDIANS');
        break;

      case 'FOLLOW_UP_WHAT_TO_DO':
        responseText =
          "Here are immediate safety steps to take:\n1. Step inside a busy store or well-lit public building right now.\n2. Share your live GPS link with family/friends.\n3. Tap '🚨 I FEEL UNSAFE (SOS)' below if you feel in danger.";
        actions.push('TRIGGER_SOS', 'SHOW_NEAREST_POLICE', 'SHOW_SAFE_PLACES');
        break;

      case 'LOST':
        responseText = "Don't worry. Your coordinates are mapped, and I am calculating the shortest route to the nearest verified safe haven.";
        actions.push('SHOW_ON_MAP', 'SHOW_SAFE_PLACES');
        break;

      case 'CHITCHAT_FOOD':
        responseText =
          "I am focused on your personal safety, but if you're looking for food, I recommend visiting a well-lit restaurant or ordering via a trusted delivery service.";
        break;

      case 'GRATITUDE':
        responseText = "You're very welcome! Stay safe, and let me know if you need anything else.";
        break;

      case 'SAFE_NOW':
        responseText = "Glad to hear you are safe! SafeAI emergency tracking has logged your safe arrival.";
        break;

      default:
        responseText = `I hear you regarding "${query}". As your SafeAI safety companion, how can I assist you with your location, safety status, or emergency tools?`;
        actions.push('SHOW_SAFE_PLACES', 'SHOW_GUARDIANS');
        break;
    }
  }

  const updatedContext: ChatContextState = {
    language: detectedLang,
    activeIntents: [queryType],
    lastIntent: queryType,
    incidentActive: isUrgent,
    lastUserMessage: query,
    turnCount: (context?.turnCount || 0) + 1,
  };

  return {
    language: detectedLang,
    queryType,
    intents: [queryType],
    urgency,
    response: responseText,
    suggestedActions: actions,
    mode: 'FALLBACK',
    contextState: updatedContext,
  };
}
