import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGoogle, signOutUser } from '../firebase';
import {
  deleteAllUserCloudData,
  deleteMealFromFirestore,
  ensureUserProfileDoc,
  makeSafeDocId,
  saveChatMessageToFirestore,
  saveGlucoseToFirestore,
  saveMealToFirestore,
  saveScannedProductToFirestore,
  subscribeUserCollections,
  updateUserProfileDoc,
} from '../services/firestoreSync';
import type {
  ChatMessage,
  GlucoseReading,
  MealEntry,
  OpenFoodFactsProduct,
  ScannedProductRecord,
  UserProfile,
} from '../types/nutrition';

const LOCAL_STORAGE_KEY = 'nutrisenso_local_state_v1';

const DEFAULT_PROFILE: UserProfile = {
  userId: 'local_guest',
  displayName: 'Ospite',
  conditions: ['diabete_t2'],
  allergens: ['lattosio'],
  goals: ['qualita_mediterranea', 'stabilita_glicemica', 'meno_ultraprocessati'],
  glycemicTargetMin: 70,
  glycemicTargetMax: 180,
  wearableSource: 'freestyle_libre_3',
  consentVersion: '1.0',
  consentAcceptedAt: '',
};

function hoursAgoIso(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

const STARTER_MEALS: MealEntry[] = [
  {
    id: 'starter_lunch_1',
    userId: 'local_guest',
    title: 'Ciotola di farro integrale, ceci arrostiti e rucola',
    mealType: 'pranzo',
    notes: 'Mangiato con calma vicino alla finestra, buona sazietà duratura.',
    imageDataUrl: '/src/assets/images/meal_mediterranean_bowl_1795732568758.jpg',
    qualityTier: 'ottimo',
    novaGroup: 1,
    creaGroups: ['cereali_integrali', 'legumi', 'verdure', 'olio_evo'],
    carbsGrams: 54,
    fiberGrams: 11.4,
    sugarsGrams: 4.2,
    glycemicImpact: 'basso',
    satietyLevel: 4,
    mindfulContext: 'fame_fisica',
    allergenWarnings: [],
    aiInsight:
      'Abbinamento esemplare secondo le linee guida CREA: cereali integrali e legumi offrono aminoacidi completi e 11g di fibre che smorzano la risposta glicemica.',
    eatenAt: hoursAgoIso(3.5),
  },
  {
    id: 'starter_breakfast_1',
    userId: 'local_guest',
    title: 'Yogurt greco, fichi freschi, noci e fiocchi di avena',
    mealType: 'colazione',
    notes: 'Colazione lenta, energia costante tutta la mattina.',
    imageDataUrl: '/src/assets/images/meal_breakfast_yogurt_1795732568993.jpg',
    qualityTier: 'ottimo',
    novaGroup: 1,
    creaGroups: ['latticini', 'frutta', 'frutta_secca', 'cereali_integrali'],
    carbsGrams: 34,
    fiberGrams: 6.2,
    sugarsGrams: 13.5,
    glycemicImpact: 'basso',
    satietyLevel: 4,
    mindfulContext: 'piacere',
    allergenWarnings: ['Attenzione: verifica che lo yogurt sia senza lattosio'],
    aiInsight:
      'I beta-glucani dell’avena e i grassi buoni delle noci rallentano gli zuccheri naturali della frutta. Ottima scelta NOVA 1.',
    eatenAt: hoursAgoIso(8),
  },
  {
    id: 'starter_dinner_1',
    userId: 'local_guest',
    title: 'Filetto di branzino alle erbe con finocchi e asparagi',
    mealType: 'cena',
    notes: 'Cena leggera e appagante, digestione molto serena.',
    imageDataUrl: '/src/assets/images/meal_fish_vegetables_1795732570662.jpg',
    qualityTier: 'ottimo',
    novaGroup: 1,
    creaGroups: ['pesce', 'verdure', 'olio_evo'],
    carbsGrams: 9,
    fiberGrams: 6.8,
    sugarsGrams: 4.1,
    glycemicImpact: 'basso',
    satietyLevel: 4,
    mindfulContext: 'convivialita',
    allergenWarnings: [],
    aiInsight:
      'Cena mediterranea ricca di omega-3 e fibra prebiotica. Mantiene la glicemia notturna molto stabile.',
    eatenAt: hoursAgoIso(19),
  },
];

const STARTER_GLUCOSE: GlucoseReading[] = [
  {
    id: 'starter_g_1',
    userId: 'local_guest',
    valueMgDl: 96,
    trend: 'stabile',
    context: 'digiuno',
    source: 'FreeStyle Libre 3',
    carbsContextGrams: 0,
    note: 'Risveglio sereno',
    recordedAt: hoursAgoIso(9),
  },
  {
    id: 'starter_g_2',
    userId: 'local_guest',
    valueMgDl: 134,
    trend: 'salita_lenta',
    context: 'post_pasto_2h',
    source: 'FreeStyle Libre 3',
    carbsContextGrams: 34,
    note: 'Post colazione avena e noci',
    recordedAt: hoursAgoIso(6.5),
  },
  {
    id: 'starter_g_3',
    userId: 'local_guest',
    valueMgDl: 102,
    trend: 'stabile',
    context: 'pre_pasto',
    source: 'FreeStyle Libre 3',
    carbsContextGrams: 0,
    note: 'Prima di pranzo',
    recordedAt: hoursAgoIso(4),
  },
  {
    id: 'starter_g_4',
    userId: 'local_guest',
    valueMgDl: 142,
    trend: 'stabile',
    context: 'post_pasto_2h',
    source: 'FreeStyle Libre 3',
    carbsContextGrams: 54,
    note: 'Dopo farro e ceci',
    recordedAt: hoursAgoIso(2),
  },
  {
    id: 'starter_g_5',
    userId: 'local_guest',
    valueMgDl: 114,
    trend: 'discesa_lenta',
    context: 'cgm_continuo',
    source: 'FreeStyle Libre 3',
    carbsContextGrams: 0,
    note: 'Passeggiata 15 min',
    recordedAt: hoursAgoIso(0.5),
  },
];

const STARTER_CHAT: ChatMessage[] = [
  {
    id: 'starter_msg_welcome',
    userId: 'local_guest',
    role: 'assistant',
    content:
      'Ciao! Sono NutriSenso, il tuo spazio di alimentazione consapevole basato sulle linee guida CREA e del Ministero della Salute.\n\nQui non inseguiamo calorie ossessive: osserviamo la qualità dei cibi, il grado di lavorazione NOVA, i tuoi segnali di sazietà e — per il tuo profilo — l’equilibrio dei carboidrati, la glicemia e gli allergeni.\n\nRaccontami cosa hai mangiato o vorresti preparare, oppure inviami una foto del piatto o scansiona un codice a barre.',
    attachedProductBarcode: '',
    attachedMealTitle: '',
    allergenAlert: '',
    createdAtIso: hoursAgoIso(1),
  },
];

interface LocalPersistedState {
  profile: UserProfile;
  meals: MealEntry[];
  glucoseReadings: GlucoseReading[];
  chatMessages: ChatMessage[];
  scannedProducts: ScannedProductRecord[];
}

function loadLocalState(): LocalPersistedState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      return {
        profile: DEFAULT_PROFILE,
        meals: STARTER_MEALS,
        glucoseReadings: STARTER_GLUCOSE,
        chatMessages: STARTER_CHAT,
        scannedProducts: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<LocalPersistedState>;
    return {
      profile: parsed.profile || DEFAULT_PROFILE,
      meals: Array.isArray(parsed.meals) && parsed.meals.length > 0 ? parsed.meals : STARTER_MEALS,
      glucoseReadings:
        Array.isArray(parsed.glucoseReadings) && parsed.glucoseReadings.length > 0
          ? parsed.glucoseReadings
          : STARTER_GLUCOSE,
      chatMessages:
        Array.isArray(parsed.chatMessages) && parsed.chatMessages.length > 0
          ? parsed.chatMessages
          : STARTER_CHAT,
      scannedProducts: Array.isArray(parsed.scannedProducts) ? parsed.scannedProducts : [],
    };
  } catch {
    return {
      profile: DEFAULT_PROFILE,
      meals: STARTER_MEALS,
      glucoseReadings: STARTER_GLUCOSE,
      chatMessages: STARTER_CHAT,
      scannedProducts: [],
    };
  }
}

export function useNutriData() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const initial = loadLocalState();
  const [profile, setProfile] = useState<UserProfile>(initial.profile);
  const [meals, setMeals] = useState<MealEntry[]>(initial.meals);
  const [glucoseReadings, setGlucoseReadings] = useState<GlucoseReading[]>(initial.glucoseReadings);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(initial.chatMessages);
  const [scannedProducts, setScannedProducts] = useState<ScannedProductRecord[]>(
    initial.scannedProducts,
  );

  // Persist local cache for offline resilience
  useEffect(() => {
    try {
      const payload: LocalPersistedState = {
        profile,
        meals,
        glucoseReadings,
        chatMessages,
        scannedProducts,
      };
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota exceeded
    }
  }, [profile, meals, glucoseReadings, chatMessages, scannedProducts]);

  // Listen to Firebase Auth state & attach Firestore realtime listeners ONLY when authenticated
  useEffect(() => {
    let unsubCollections: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (unsubCollections) {
        unsubCollections();
        unsubCollections = null;
      }

      if (!firebaseUser) {
        setCloudSynced(false);
        return;
      }

      try {
        const syncedProfile = await ensureUserProfileDoc(firebaseUser.uid, {
          ...profile,
          userId: firebaseUser.uid,
          displayName: firebaseUser.displayName || profile.displayName || 'Utente',
        });
        setProfile(syncedProfile);
        setCloudSynced(true);

        unsubCollections = subscribeUserCollections(firebaseUser.uid, {
          onMeals: (cloudMeals) => {
            if (cloudMeals.length > 0) setMeals(cloudMeals);
          },
          onGlucose: (cloudGlucose) => {
            if (cloudGlucose.length > 0) setGlucoseReadings(cloudGlucose);
          },
          onChat: (cloudChat) => {
            if (cloudChat.length > 0) {
              setChatMessages(cloudChat);
            } else {
              setChatMessages(STARTER_CHAT);
            }
          },
          onScanned: (cloudScanned) => {
            setScannedProducts(cloudScanned);
          },
        });
      } catch (err) {
        console.error('Errore sincronizzazione profilo cloud:', err);
      }
    });

    return () => {
      unsubAuth();
      if (unsubCollections) unsubCollections();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loginGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Accesso Google non riuscito.';
      setAuthError(msg);
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthError(null);
    await signOutUser();
    setCloudSynced(false);
  }, []);

  const updateProfile = useCallback(
    async (next: UserProfile) => {
      setProfile(next);
      if (user) {
        await updateUserProfileDoc(user.uid, { ...next, userId: user.uid });
      }
    },
    [user],
  );

  const addMeal = useCallback(
    async (mealInput: Omit<MealEntry, 'id' | 'userId'>) => {
      const uid = user?.uid || 'local_guest';
      const entry: MealEntry = {
        ...mealInput,
        id: makeSafeDocId('meal'),
        userId: uid,
      };
      setMeals((prev) => [entry, ...prev]);
      if (user) {
        await saveMealToFirestore(user.uid, entry);
      }
      return entry;
    },
    [user],
  );

  const removeMeal = useCallback(
    async (mealId: string) => {
      setMeals((prev) => prev.filter((m) => m.id !== mealId));
      if (user && !mealId.startsWith('starter_')) {
        await deleteMealFromFirestore(user.uid, mealId);
      }
    },
    [user],
  );

  const addGlucoseReading = useCallback(
    async (readingInput: Omit<GlucoseReading, 'id' | 'userId'>) => {
      const uid = user?.uid || 'local_guest';
      const entry: GlucoseReading = {
        ...readingInput,
        id: makeSafeDocId('glc'),
        userId: uid,
      };
      setGlucoseReadings((prev) => [entry, ...prev]);
      if (user) {
        await saveGlucoseToFirestore(user.uid, entry);
      }
      return entry;
    },
    [user],
  );

  const addChatMessage = useCallback(
    async (msgInput: Omit<ChatMessage, 'id' | 'userId' | 'createdAtIso'>) => {
      const uid = user?.uid || 'local_guest';
      const entry: ChatMessage = {
        ...msgInput,
        id: makeSafeDocId('msg'),
        userId: uid,
        createdAtIso: new Date().toISOString(),
      };
      setChatMessages((prev) => [...prev, entry]);
      if (user) {
        await saveChatMessageToFirestore(user.uid, entry);
      }
      return entry;
    },
    [user],
  );

  const recordScannedProduct = useCallback(
    async (product: OpenFoodFactsProduct, alertsFound: string[]) => {
      const uid = user?.uid || 'local_guest';
      const record: ScannedProductRecord = {
        id: makeSafeDocId('scan'),
        userId: uid,
        barcode: product.barcode,
        name: product.name,
        brand: product.brand,
        novaGroup: product.novaGroup,
        nutriScore: product.nutriScore,
        carbsPer100g: product.carbsPer100g,
        sugarsPer100g: product.sugarsPer100g,
        fiberPer100g: product.fiberPer100g,
        proteinPer100g: product.proteinPer100g,
        saltPer100g: product.saltPer100g,
        allergensFound: alertsFound,
        scannedAtIso: new Date().toISOString(),
      };
      setScannedProducts((prev) => [record, ...prev.filter((p) => p.barcode !== product.barcode)].slice(0, 25));
      if (user) {
        await saveScannedProductToFirestore(user.uid, record);
      }
      return record;
    },
    [user],
  );

  const exportAllUserData = useCallback(() => {
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      app: 'NutriSenso PWA',
      gdprReference: 'Reg. UE 2016/679 Art. 20 — Portabilità dei dati',
      profile,
      meals,
      glucoseReadings,
      chatMessages,
      scannedProducts,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nutrisenso-dati-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [profile, meals, glucoseReadings, chatMessages, scannedProducts]);

  const eraseAllUserData = useCallback(async () => {
    if (user) {
      await deleteAllUserCloudData(user.uid);
      await signOutUser();
    }
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
      localStorage.removeItem('nutrisenso_off_cache_v1');
    } catch {
      // Ignore storage errors
    }
    setProfile(DEFAULT_PROFILE);
    setMeals([]);
    setGlucoseReadings([]);
    setChatMessages(STARTER_CHAT);
    setScannedProducts([]);
    setCloudSynced(false);
  }, [user]);

  return {
    user,
    authReady,
    cloudSynced,
    authError,
    profile,
    meals,
    glucoseReadings,
    chatMessages,
    scannedProducts,
    loginGoogle,
    logout,
    updateProfile,
    addMeal,
    removeMeal,
    addGlucoseReading,
    addChatMessage,
    recordScannedProduct,
    exportAllUserData,
    eraseAllUserData,
  };
}
