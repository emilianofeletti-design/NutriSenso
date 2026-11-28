import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGoogle, signOutUser } from '../firebase';
import {
  deleteAllUserCloudData,
  deleteBloodPressureFromFirestore,
  deleteGlucoseFromFirestore,
  deleteMealFromFirestore,
  ensureUserProfileDoc,
  makeSafeDocId,
  saveBloodPressureToFirestore,
  saveChatMessageToFirestore,
  saveGlucoseToFirestore,
  saveMealToFirestore,
  saveScannedProductToFirestore,
  subscribeUserCollections,
  updateUserProfileDoc,
} from '../services/firestoreSync';
import { DEFAULT_ENERGY_PROFILE } from '../services/energyCalculator';
import { getTodayDateKey, sortByIsoDateDesc } from '../services/nutriUtils';
import type {
  BloodPressureReading,
  ChatMessage,
  CreaFoodItem,
  EnergyProfile,
  GlucoseReading,
  MealEntry,
  MealNutritionExtra,
  OpenFoodFactsProduct,
  ScannedProductRecord,
  UserProfile,
} from '../types/nutrition';

const LOCAL_STORAGE_KEY = 'nutrisenso_local_state_v1';
const ENERGY_PROFILE_KEY = 'nutrisenso_energy_prefs_v1';
const MEAL_NUTRITION_KEY = 'nutrisenso_meal_nutrition_v1';
const ONBOARDING_DONE_KEY = 'nutrisenso_onboarding_done_v1';
const WATER_LOG_KEY = 'nutrisenso_water_log_v1';
const FAVORITE_MEALS_KEY = 'nutrisenso_favorite_meals_v1';
const CUSTOM_FOODS_KEY = 'nutrisenso_custom_foods_v1';

const DEFAULT_PROFILE: UserProfile = {
  userId: 'local_guest',
  displayName: 'Ospite',
  conditions: [],
  allergens: [],
  goals: ['qualita_mediterranea', 'meno_ultraprocessati', 'piu_fibre'],
  glycemicTargetMin: 70,
  glycemicTargetMax: 180,
  wearableSource: 'glucometro_manuale',
  consentVersion: '1.0',
  consentAcceptedAt: '',
};

const STARTER_CHAT: ChatMessage[] = [
  {
    id: 'starter_msg_welcome',
    userId: 'local_guest',
    role: 'assistant',
    content:
      'Ciao! Sono la Guida Deterministica di NutriSenso, basata sulle linee guida CREA e del Ministero della Salute.\n\nFunziono al 100% sul tuo dispositivo (anche offline, senza AI esterna): osservo la qualità dei cibi, il grado di lavorazione NOVA, le fibre, il carico glicemico e gli allergeni del tuo profilo.\n\nScegli uno spunto rapido qui sotto, scrivi il nome di un alimento (es. farro, ceci, sgombro) oppure scansiona un codice a barre.',
    attachedProductBarcode: '',
    attachedMealTitle: '',
    allergenAlert: '',
    createdAtIso: new Date().toISOString(),
  },
];

interface LocalPersistedState {
  profile: UserProfile;
  meals: MealEntry[];
  glucoseReadings: GlucoseReading[];
  bloodPressureReadings: BloodPressureReading[];
  chatMessages: ChatMessage[];
  scannedProducts: ScannedProductRecord[];
}

function sortMealsDesc(list: MealEntry[]): MealEntry[] {
  return sortByIsoDateDesc(list, (m) => m.eatenAt);
}

function sortGlucoseDesc(list: GlucoseReading[]): GlucoseReading[] {
  return sortByIsoDateDesc(list, (g) => g.recordedAt);
}

function sortBpDesc(list: BloodPressureReading[]): BloodPressureReading[] {
  return sortByIsoDateDesc(list, (b) => b.recordedAt);
}

function loadLocalState(): LocalPersistedState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      return {
        profile: DEFAULT_PROFILE,
        meals: [],
        glucoseReadings: [],
        bloodPressureReadings: [],
        chatMessages: STARTER_CHAT,
        scannedProducts: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<LocalPersistedState>;
    // Filter out any legacy demo/starter entries so users always see only their real data
    const cleanMeals = Array.isArray(parsed.meals)
      ? sortMealsDesc(parsed.meals.filter((m) => !m.id.startsWith('starter_')))
      : [];
    const cleanGlucose = Array.isArray(parsed.glucoseReadings)
      ? sortGlucoseDesc(parsed.glucoseReadings.filter((g) => !g.id.startsWith('starter_')))
      : [];
    const cleanBp = Array.isArray(parsed.bloodPressureReadings)
      ? sortBpDesc(parsed.bloodPressureReadings)
      : [];

    return {
      profile: parsed.profile || DEFAULT_PROFILE,
      meals: cleanMeals,
      glucoseReadings: cleanGlucose,
      bloodPressureReadings: cleanBp,
      chatMessages:
        Array.isArray(parsed.chatMessages) && parsed.chatMessages.length > 0
          ? parsed.chatMessages
          : STARTER_CHAT,
      scannedProducts: Array.isArray(parsed.scannedProducts) ? parsed.scannedProducts : [],
    };
  } catch {
    return {
      profile: DEFAULT_PROFILE,
      meals: [],
      glucoseReadings: [],
      bloodPressureReadings: [],
      chatMessages: STARTER_CHAT,
      scannedProducts: [],
    };
  }
}

function loadEnergyProfile(): EnergyProfile {
  try {
    const raw = localStorage.getItem(ENERGY_PROFILE_KEY);
    if (!raw) return DEFAULT_ENERGY_PROFILE;
    const parsed = JSON.parse(raw) as Partial<EnergyProfile>;
    return {
      ...DEFAULT_ENERGY_PROFILE,
      ...parsed,
    };
  } catch {
    return DEFAULT_ENERGY_PROFILE;
  }
}

function loadMealNutritionMap(): Record<string, MealNutritionExtra> {
  try {
    const raw = localStorage.getItem(MEAL_NUTRITION_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, MealNutritionExtra>;
  } catch {
    return {};
  }
}

function loadCustomFoods(): CreaFoodItem[] {
  try {
    const raw = localStorage.getItem(CUSTOM_FOODS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CreaFoodItem[]) : [];
  } catch {
    return [];
  }
}

function loadWaterState(): { date: string; glasses: number } {
  const today = getTodayDateKey();
  try {
    const raw = localStorage.getItem(WATER_LOG_KEY);
    if (!raw) return { date: today, glasses: 0 };
    const parsed = JSON.parse(raw) as { date?: string; glasses?: number };
    if (parsed.date !== today) return { date: today, glasses: 0 };
    return {
      date: today,
      glasses: Math.max(0, Math.min(20, Math.round(Number(parsed.glasses) || 0))),
    };
  } catch {
    return { date: today, glasses: 0 };
  }
}

function loadInitialOnboardingDone(initial: LocalPersistedState): boolean {
  try {
    if (localStorage.getItem(ONBOARDING_DONE_KEY) === 'true') return true;
  } catch {
    // Ignore storage errors
  }
  // Returning users who already accepted consent or recorded real data skip onboarding
  if (
    Boolean(initial.profile.consentAcceptedAt) ||
    initial.meals.length > 0 ||
    initial.glucoseReadings.length > 0 ||
    initial.bloodPressureReadings.length > 0
  ) {
    return true;
  }
  return false;
}

export function useNutriData() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [initial] = useState<LocalPersistedState>(() => loadLocalState());
  const [profile, setProfile] = useState<UserProfile>(initial.profile);
  const [energyProfile, setEnergyProfile] = useState<EnergyProfile>(() => loadEnergyProfile());
  const [mealNutritionMap, setMealNutritionMap] = useState<Record<string, MealNutritionExtra>>(() =>
    loadMealNutritionMap(),
  );
  const [meals, setMeals] = useState<MealEntry[]>(initial.meals);
  const [glucoseReadings, setGlucoseReadings] = useState<GlucoseReading[]>(initial.glucoseReadings);
  const [bloodPressureReadings, setBloodPressureReadings] = useState<BloodPressureReading[]>(
    initial.bloodPressureReadings,
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(initial.chatMessages);
  const [scannedProducts, setScannedProducts] = useState<ScannedProductRecord[]>(
    initial.scannedProducts,
  );
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean>(() =>
    loadInitialOnboardingDone(initial),
  );
  const [waterState, setWaterState] = useState<{ date: string; glasses: number }>(() =>
    loadWaterState(),
  );
  const todayKey = getTodayDateKey();
  const waterGlassesToday = waterState.date === todayKey ? waterState.glasses : 0;
  const [customFoods, setCustomFoods] = useState<CreaFoodItem[]>(() => loadCustomFoods());
  const profileRef = useRef(profile);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  // Persist local cache for offline resilience
  useEffect(() => {
    try {
      const payload: LocalPersistedState = {
        profile,
        meals,
        glucoseReadings,
        bloodPressureReadings,
        chatMessages,
        scannedProducts,
      };
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota exceeded
    }
  }, [profile, meals, glucoseReadings, bloodPressureReadings, chatMessages, scannedProducts]);

  useEffect(() => {
    try {
      localStorage.setItem(ENERGY_PROFILE_KEY, JSON.stringify(energyProfile));
    } catch {
      // Ignore storage errors
    }
  }, [energyProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(MEAL_NUTRITION_KEY, JSON.stringify(mealNutritionMap));
    } catch {
      // Ignore storage errors
    }
  }, [mealNutritionMap]);

  useEffect(() => {
    try {
      localStorage.setItem(WATER_LOG_KEY, JSON.stringify(waterState));
    } catch {
      // Ignore storage errors
    }
  }, [waterState]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_FOODS_KEY, JSON.stringify(customFoods));
    } catch {
      // Ignore storage errors
    }
  }, [customFoods]);

  const addCustomFood = useCallback((food: Omit<CreaFoodItem, 'id'>) => {
    const created: CreaFoodItem = {
      ...food,
      id: makeSafeDocId('custom'),
    };
    setCustomFoods((prev) => [created, ...prev]);
    return created;
  }, []);

  const removeCustomFood = useCallback((foodId: string) => {
    setCustomFoods((prev) => prev.filter((f) => f.id !== foodId));
  }, []);

  const completeOnboarding = useCallback(() => {
    setOnboardingCompleted(true);
    try {
      localStorage.setItem(ONBOARDING_DONE_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const incrementWaterGlass = useCallback(() => {
    const today = getTodayDateKey();
    setWaterState((prev) => {
      const current = prev.date === today ? prev.glasses : 0;
      return { date: today, glasses: Math.min(20, current + 1) };
    });
  }, []);

  const decrementWaterGlass = useCallback(() => {
    const today = getTodayDateKey();
    setWaterState((prev) => {
      const current = prev.date === today ? prev.glasses : 0;
      return { date: today, glasses: Math.max(0, current - 1) };
    });
  }, []);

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
        const latestProfile = profileRef.current;
        const syncedProfile = await ensureUserProfileDoc(firebaseUser.uid, {
          ...latestProfile,
          userId: firebaseUser.uid,
          displayName: firebaseUser.displayName || latestProfile.displayName || 'Utente',
        });
        setProfile(syncedProfile);
        if (syncedProfile.consentAcceptedAt) {
          completeOnboarding();
        }
        setCloudSynced(true);

        unsubCollections = subscribeUserCollections(firebaseUser.uid, {
          onMeals: (cloudMeals) => {
            setMeals(sortMealsDesc(cloudMeals));
          },
          onGlucose: (cloudGlucose) => {
            setGlucoseReadings(sortGlucoseDesc(cloudGlucose));
          },
          onBloodPressure: (cloudBp) => {
            setBloodPressureReadings(sortBpDesc(cloudBp));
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

  const updateEnergyProfile = useCallback((next: EnergyProfile) => {
    setEnergyProfile(next);
  }, []);

  const addMeal = useCallback(
    async (mealInput: Omit<MealEntry, 'id' | 'userId'>, extra?: MealNutritionExtra) => {
      const uid = user?.uid || 'local_guest';
      const entry: MealEntry = {
        ...mealInput,
        id: makeSafeDocId('meal'),
        userId: uid,
      };
      setMeals((prev) => sortMealsDesc([entry, ...prev]));
      if (extra) {
        setMealNutritionMap((prev) => ({ ...prev, [entry.id]: extra }));
      }
      if (user) {
        await saveMealToFirestore(user.uid, entry);
      }
      return entry;
    },
    [user],
  );

  const updateMeal = useCallback(
    async (
      mealId: string,
      mealInput: Omit<MealEntry, 'id' | 'userId'>,
      extra?: MealNutritionExtra,
    ) => {
      const uid = user?.uid || 'local_guest';
      // When cloud-synced, create a new meal doc and remove the old one so Firestore rules
      // (which restrict direct field updates) always succeed seamlessly.
      const nextId = user ? makeSafeDocId('meal') : mealId;
      const updatedEntry: MealEntry = {
        ...mealInput,
        id: nextId,
        userId: uid,
      };
      const prevMealsSnapshot = meals;
      const prevMapSnapshot = mealNutritionMap;

      setMeals((prev) =>
        sortMealsDesc([updatedEntry, ...prev.filter((m) => m.id !== mealId)]),
      );
      setMealNutritionMap((prev) => {
        const copy = { ...prev };
        if (nextId !== mealId) delete copy[mealId];
        if (extra) copy[nextId] = extra;
        return copy;
      });
      if (user) {
        try {
          await saveMealToFirestore(user.uid, updatedEntry);
          if (!mealId.startsWith('starter_')) {
            await deleteMealFromFirestore(user.uid, mealId);
          }
        } catch (err) {
          setMeals(prevMealsSnapshot);
          setMealNutritionMap(prevMapSnapshot);
          throw err;
        }
      }
      return updatedEntry;
    },
    [user, meals, mealNutritionMap],
  );

  const removeMeal = useCallback(
    async (mealId: string) => {
      setMeals((prev) => prev.filter((m) => m.id !== mealId));
      setMealNutritionMap((prev) => {
        if (!(mealId in prev)) return prev;
        const copy = { ...prev };
        delete copy[mealId];
        return copy;
      });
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
      setGlucoseReadings((prev) => sortGlucoseDesc([entry, ...prev]));
      if (user) {
        await saveGlucoseToFirestore(user.uid, entry);
      }
      return entry;
    },
    [user],
  );

  const removeGlucoseReading = useCallback(
    async (readingId: string) => {
      setGlucoseReadings((prev) => prev.filter((r) => r.id !== readingId));
      if (user && !readingId.startsWith('starter_')) {
        await deleteGlucoseFromFirestore(user.uid, readingId);
      }
    },
    [user],
  );

  const addBloodPressureReading = useCallback(
    async (readingInput: Omit<BloodPressureReading, 'id' | 'userId'>) => {
      const uid = user?.uid || 'local_guest';
      const entry: BloodPressureReading = {
        ...readingInput,
        id: makeSafeDocId('bp'),
        userId: uid,
      };
      setBloodPressureReadings((prev) => sortBpDesc([entry, ...prev]));
      if (user) {
        await saveBloodPressureToFirestore(user.uid, entry);
      }
      return entry;
    },
    [user],
  );

  const removeBloodPressureReading = useCallback(
    async (readingId: string) => {
      setBloodPressureReadings((prev) => prev.filter((r) => r.id !== readingId));
      if (user) {
        await deleteBloodPressureFromFirestore(user.uid, readingId);
      }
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
      setScannedProducts((prev) =>
        [record, ...prev.filter((p) => p.barcode !== product.barcode)].slice(0, 25),
      );
      if (user) {
        await saveScannedProductToFirestore(user.uid, record);
      }
      return record;
    },
    [user],
  );

  const exportAllUserData = useCallback(() => {
    let weeklyPlanPrefs: unknown = null;
    let weeklyPlanOverrides: unknown = null;
    try {
      const rawPrefs = localStorage.getItem('nutrisenso_weekly_plan_prefs_v1');
      if (rawPrefs) weeklyPlanPrefs = JSON.parse(rawPrefs);
      const rawOverrides = localStorage.getItem('nutrisenso_weekly_plan_overrides_v1');
      if (rawOverrides) weeklyPlanOverrides = JSON.parse(rawOverrides);
    } catch {
      // Ignore parse errors
    }

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      app: 'NutriSenso PWA',
      gdprReference: 'Reg. UE 2016/679 Art. 20 — Portabilità dei dati',
      profile,
      energyProfile,
      waterGlassesToday,
      customFoods,
      weeklyPlanPrefs,
      weeklyPlanOverrides,
      meals,
      mealNutritionMap,
      glucoseReadings,
      bloodPressureReadings,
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
  }, [
    profile,
    energyProfile,
    waterGlassesToday,
    customFoods,
    meals,
    mealNutritionMap,
    glucoseReadings,
    bloodPressureReadings,
    chatMessages,
    scannedProducts,
  ]);

  const eraseAllUserData = useCallback(async () => {
    if (user) {
      await deleteAllUserCloudData(user.uid);
      await signOutUser();
    }
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
      localStorage.removeItem(ENERGY_PROFILE_KEY);
      localStorage.removeItem(MEAL_NUTRITION_KEY);
      localStorage.removeItem(ONBOARDING_DONE_KEY);
      localStorage.removeItem(WATER_LOG_KEY);
      localStorage.removeItem(FAVORITE_MEALS_KEY);
      localStorage.removeItem(CUSTOM_FOODS_KEY);
      localStorage.removeItem('nutrisenso_off_cache_v1');
      localStorage.removeItem('nutrisenso_weekly_plan_prefs_v1');
      localStorage.removeItem('nutrisenso_weekly_plan_overrides_v1');
      localStorage.removeItem('nutrisenso_large_text_v1');
      localStorage.removeItem('nutrisenso_high_contrast_v1');
    } catch {
      // Ignore storage errors
    }
    setProfile(DEFAULT_PROFILE);
    setEnergyProfile(DEFAULT_ENERGY_PROFILE);
    setMealNutritionMap({});
    setMeals([]);
    setGlucoseReadings([]);
    setBloodPressureReadings([]);
    setChatMessages(STARTER_CHAT);
    setScannedProducts([]);
    setWaterState({ date: getTodayDateKey(), glasses: 0 });
    setCustomFoods([]);
    setOnboardingCompleted(false);
    setCloudSynced(false);
    window.dispatchEvent(new Event('nutrisenso:data-erased'));
  }, [user]);

  return {
    user,
    authReady,
    cloudSynced,
    authError,
    profile,
    energyProfile,
    mealNutritionMap,
    meals,
    glucoseReadings,
    bloodPressureReadings,
    chatMessages,
    scannedProducts,
    onboardingCompleted,
    waterGlassesToday,
    customFoods,
    loginGoogle,
    logout,
    updateProfile,
    updateEnergyProfile,
    completeOnboarding,
    incrementWaterGlass,
    decrementWaterGlass,
    addCustomFood,
    removeCustomFood,
    addMeal,
    updateMeal,
    removeMeal,
    addGlucoseReading,
    removeGlucoseReading,
    addBloodPressureReading,
    removeBloodPressureReading,
    addChatMessage,
    recordScannedProduct,
    exportAllUserData,
    eraseAllUserData,
  };
}
