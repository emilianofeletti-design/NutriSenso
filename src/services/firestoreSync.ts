import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  SCHEMA_LIMITS,
  type BloodPressureReading,
  type ChatMessage,
  type GlucoseReading,
  type MealEntry,
  type ScannedProductRecord,
  type UserProfile,
} from '../types/nutrition';

export function makeSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function sanitizeStringList(list: string[], maxItems: number): string[] {
  return list
    .map((item) => String(item).trim().slice(0, 60))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

function clamp(val: number, min: number, max: number): number {
  const num = Number.isFinite(val) ? val : min;
  return Math.min(max, Math.max(min, num));
}

function toIso(ts: unknown, preferredIso?: string): string {
  if (typeof preferredIso === 'string' && preferredIso.length >= 10) {
    return preferredIso;
  }
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function ensureUserProfileDoc(
  uid: string,
  defaults: UserProfile,
): Promise<UserProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        userId: uid,
        displayName: String(data.displayName || defaults.displayName).slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
        conditions: Array.isArray(data.conditions) ? data.conditions.map(String) : [],
        allergens: Array.isArray(data.allergens) ? data.allergens.map(String) : [],
        goals: Array.isArray(data.goals) ? data.goals.map(String) : [],
        glycemicTargetMin: clamp(Number(data.glycemicTargetMin ?? 70), 60, 110),
        glycemicTargetMax: clamp(Number(data.glycemicTargetMax ?? 180), 120, 240),
        wearableSource: String(data.wearableSource || 'none').slice(0, SCHEMA_LIMITS.WEARABLE_SOURCE_MAX),
        consentVersion: String(data.consentVersion || '1.0').slice(0, 20),
        consentAcceptedAt: String(data.consentAcceptedAt || '').slice(0, 40),
      };
    }

    const cleanProfile = {
      userId: uid,
      displayName: (defaults.displayName || 'Utente NutriSenso').trim().slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Utente',
      conditions: sanitizeStringList(defaults.conditions, SCHEMA_LIMITS.CONDITIONS_MAX),
      allergens: sanitizeStringList(defaults.allergens, SCHEMA_LIMITS.ALLERGENS_MAX),
      goals: sanitizeStringList(defaults.goals, SCHEMA_LIMITS.GOALS_MAX),
      glycemicTargetMin: clamp(defaults.glycemicTargetMin, 60, 110),
      glycemicTargetMax: Math.max(
        clamp(defaults.glycemicTargetMin, 60, 110) + 20,
        clamp(defaults.glycemicTargetMax, 120, 240),
      ),
      wearableSource: (defaults.wearableSource || 'none').slice(0, SCHEMA_LIMITS.WEARABLE_SOURCE_MAX) || 'none',
      consentVersion: (defaults.consentVersion || '1.0').slice(0, 20),
      consentAcceptedAt: (defaults.consentAcceptedAt || '').slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, cleanProfile);
    return {
      userId: uid,
      displayName: cleanProfile.displayName,
      conditions: cleanProfile.conditions,
      allergens: cleanProfile.allergens,
      goals: cleanProfile.goals,
      glycemicTargetMin: cleanProfile.glycemicTargetMin,
      glycemicTargetMax: cleanProfile.glycemicTargetMax,
      wearableSource: cleanProfile.wearableSource,
      consentVersion: cleanProfile.consentVersion,
      consentAcceptedAt: cleanProfile.consentAcceptedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileDoc(uid: string, profile: UserProfile): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const minVal = clamp(profile.glycemicTargetMin, 60, 110);
  const maxVal = Math.max(minVal + 20, clamp(profile.glycemicTargetMax, 120, 240));
  try {
    await updateDoc(ref, {
      displayName: (profile.displayName || 'Utente').trim().slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Utente',
      conditions: sanitizeStringList(profile.conditions, SCHEMA_LIMITS.CONDITIONS_MAX),
      allergens: sanitizeStringList(profile.allergens, SCHEMA_LIMITS.ALLERGENS_MAX),
      goals: sanitizeStringList(profile.goals, SCHEMA_LIMITS.GOALS_MAX),
      glycemicTargetMin: minVal,
      glycemicTargetMax: maxVal,
      wearableSource: (profile.wearableSource || 'none').slice(0, SCHEMA_LIMITS.WEARABLE_SOURCE_MAX) || 'none',
      consentVersion: (profile.consentVersion || '1.0').slice(0, 20),
      consentAcceptedAt: (profile.consentAcceptedAt || '').slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * GDPR Art. 17 (Diritto alla cancellazione): removes all user subcollections and profile doc.
 */
export async function deleteAllUserCloudData(uid: string): Promise<void> {
  const subcollections = [
    'meals',
    'glucoseReadings',
    'bloodPressureReadings',
    'chatMessages',
    'scannedProducts',
  ] as const;
  for (const sub of subcollections) {
    const subPath = `users/${uid}/${sub}`;
    try {
      const q = query(collection(db, 'users', uid, sub), where('userId', '==', uid));
      const snap = await getDocs(q);
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, subPath);
    }
  }
  const userPath = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}

export async function saveMealToFirestore(uid: string, meal: MealEntry): Promise<void> {
  const safeId = meal.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || makeSafeDocId('meal');
  const path = `users/${uid}/meals/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'meals', safeId), {
      userId: uid,
      title: meal.title.trim().slice(0, SCHEMA_LIMITS.MEAL_TITLE_MAX) || 'Pasto',
      mealType: meal.mealType,
      notes: meal.notes.slice(0, SCHEMA_LIMITS.MEAL_NOTES_MAX),
      imageDataUrl: meal.imageDataUrl.slice(0, SCHEMA_LIMITS.MEAL_IMAGE_MAX),
      qualityTier: meal.qualityTier,
      novaGroup: clamp(Math.round(meal.novaGroup), 1, 4),
      creaGroups: sanitizeStringList(meal.creaGroups, SCHEMA_LIMITS.CREA_GROUPS_MAX),
      carbsGrams: clamp(meal.carbsGrams, 0, 400),
      fiberGrams: clamp(meal.fiberGrams, 0, 120),
      sugarsGrams: clamp(meal.sugarsGrams, 0, 250),
      glycemicImpact: meal.glycemicImpact,
      satietyLevel: clamp(Math.round(meal.satietyLevel), 1, 5),
      mindfulContext: meal.mindfulContext.slice(0, 60),
      allergenWarnings: sanitizeStringList(meal.allergenWarnings, 12),
      aiInsight: meal.aiInsight.slice(0, SCHEMA_LIMITS.AI_INSIGHT_MAX),
      eatenAt: meal.eatenAt.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMealFromFirestore(uid: string, mealId: string): Promise<void> {
  const path = `users/${uid}/meals/${mealId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'meals', mealId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveGlucoseToFirestore(uid: string, reading: GlucoseReading): Promise<void> {
  const safeId = reading.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || makeSafeDocId('glc');
  const path = `users/${uid}/glucoseReadings/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'glucoseReadings', safeId), {
      userId: uid,
      valueMgDl: clamp(Math.round(reading.valueMgDl), 35, 500),
      trend: reading.trend,
      context: reading.context,
      source: reading.source.trim().slice(0, 60) || 'manuale',
      carbsContextGrams: clamp(reading.carbsContextGrams, 0, 400),
      note: reading.note.slice(0, SCHEMA_LIMITS.GLUCOSE_NOTE_MAX),
      recordedAt: reading.recordedAt.slice(0, 40),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteGlucoseFromFirestore(uid: string, readingId: string): Promise<void> {
  const path = `users/${uid}/glucoseReadings/${readingId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'glucoseReadings', readingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveBloodPressureToFirestore(
  uid: string,
  reading: BloodPressureReading,
): Promise<void> {
  const safeId = reading.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || makeSafeDocId('bp');
  const path = `users/${uid}/bloodPressureReadings/${safeId}`;
  const diastolic = clamp(Math.round(reading.diastolic), 35, 160);
  const systolic = Math.max(diastolic + 5, clamp(Math.round(reading.systolic), 60, 260));
  const pulse =
    reading.pulse && reading.pulse > 0 ? clamp(Math.round(reading.pulse), 30, 220) : 0;

  try {
    await setDoc(doc(db, 'users', uid, 'bloodPressureReadings', safeId), {
      userId: uid,
      systolic,
      diastolic,
      pulse,
      context: reading.context,
      arm: reading.arm,
      note: reading.note.slice(0, SCHEMA_LIMITS.BP_NOTE_MAX),
      recordedAt: reading.recordedAt.slice(0, 40),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteBloodPressureFromFirestore(
  uid: string,
  readingId: string,
): Promise<void> {
  const path = `users/${uid}/bloodPressureReadings/${readingId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bloodPressureReadings', readingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveChatMessageToFirestore(uid: string, msg: ChatMessage): Promise<void> {
  const safeId = msg.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || makeSafeDocId('msg');
  const path = `users/${uid}/chatMessages/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chatMessages', safeId), {
      userId: uid,
      role: msg.role,
      content: msg.content.trim().slice(0, SCHEMA_LIMITS.CHAT_CONTENT_MAX) || '...',
      attachedProductBarcode: msg.attachedProductBarcode.slice(0, 40),
      attachedMealTitle: msg.attachedMealTitle.slice(0, 140),
      allergenAlert: msg.allergenAlert.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveScannedProductToFirestore(
  uid: string,
  record: ScannedProductRecord,
): Promise<void> {
  const safeId = record.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || makeSafeDocId('scan');
  const path = `users/${uid}/scannedProducts/${safeId}`;
  const safeBarcode = record.barcode.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, SCHEMA_LIMITS.BARCODE_MAX) || '0000';
  try {
    await setDoc(doc(db, 'users', uid, 'scannedProducts', safeId), {
      userId: uid,
      barcode: safeBarcode.length >= 4 ? safeBarcode : `${safeBarcode}0000`.slice(0, 4),
      name: record.name.trim().slice(0, SCHEMA_LIMITS.PRODUCT_NAME_MAX) || 'Prodotto',
      brand: record.brand.trim().slice(0, SCHEMA_LIMITS.PRODUCT_BRAND_MAX),
      novaGroup: clamp(Math.round(record.novaGroup), 0, 4),
      nutriScore: record.nutriScore.slice(0, 4),
      carbsPer100g: clamp(record.carbsPer100g, 0, 100),
      sugarsPer100g: clamp(record.sugarsPer100g, 0, 100),
      fiberPer100g: clamp(record.fiberPer100g, 0, 100),
      proteinPer100g: clamp(record.proteinPer100g, 0, 100),
      saltPer100g: clamp(record.saltPer100g, 0, 100),
      allergensFound: sanitizeStringList(record.allergensFound, SCHEMA_LIMITS.ALLERGENS_MAX),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserCollections(
  uid: string,
  callbacks: {
    onMeals: (meals: MealEntry[]) => void;
    onGlucose: (readings: GlucoseReading[]) => void;
    onBloodPressure: (readings: BloodPressureReading[]) => void;
    onChat: (messages: ChatMessage[]) => void;
    onScanned: (products: ScannedProductRecord[]) => void;
  },
): () => void {
  const mealsPath = `users/${uid}/meals`;
  const mealsQuery = query(
    collection(db, 'users', uid, 'meals'),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(60),
  );

  const unsubMeals = onSnapshot(
    mealsQuery,
    (snap) => {
      const items: MealEntry[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: uid,
          title: String(data.title || ''),
          mealType: data.mealType,
          notes: String(data.notes || ''),
          imageDataUrl: String(data.imageDataUrl || ''),
          qualityTier: data.qualityTier,
          novaGroup: Number(data.novaGroup || 1),
          creaGroups: Array.isArray(data.creaGroups) ? data.creaGroups.map(String) : [],
          carbsGrams: Number(data.carbsGrams || 0),
          fiberGrams: Number(data.fiberGrams || 0),
          sugarsGrams: Number(data.sugarsGrams || 0),
          glycemicImpact: data.glycemicImpact || 'moderato',
          satietyLevel: Number(data.satietyLevel || 3),
          mindfulContext: String(data.mindfulContext || 'fame_fisica'),
          allergenWarnings: Array.isArray(data.allergenWarnings) ? data.allergenWarnings.map(String) : [],
          aiInsight: String(data.aiInsight || ''),
          eatenAt: toIso(data.createdAt, String(data.eatenAt || '')),
        };
      });
      callbacks.onMeals(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, mealsPath);
    },
  );

  const glucosePath = `users/${uid}/glucoseReadings`;
  const glucoseQuery = query(
    collection(db, 'users', uid, 'glucoseReadings'),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(120),
  );

  const unsubGlucose = onSnapshot(
    glucoseQuery,
    (snap) => {
      const items: GlucoseReading[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: uid,
          valueMgDl: Number(data.valueMgDl || 100),
          trend: data.trend || 'stabile',
          context: data.context || 'cgm_continuo',
          source: String(data.source || 'manuale'),
          carbsContextGrams: Number(data.carbsContextGrams || 0),
          note: String(data.note || ''),
          recordedAt: toIso(data.createdAt, String(data.recordedAt || '')),
        };
      });
      callbacks.onGlucose(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, glucosePath);
    },
  );

  const chatPath = `users/${uid}/chatMessages`;
  const chatQuery = query(
    collection(db, 'users', uid, 'chatMessages'),
    where('userId', '==', uid),
    orderBy('createdAt', 'asc'),
    limit(80),
  );

  const unsubChat = onSnapshot(
    chatQuery,
    (snap) => {
      const items: ChatMessage[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: uid,
          role: data.role === 'assistant' ? 'assistant' : 'user',
          content: String(data.content || ''),
          attachedProductBarcode: String(data.attachedProductBarcode || ''),
          attachedMealTitle: String(data.attachedMealTitle || ''),
          allergenAlert: String(data.allergenAlert || ''),
          createdAtIso: toIso(data.createdAt),
        };
      });
      callbacks.onChat(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, chatPath);
    },
  );

  const scannedPath = `users/${uid}/scannedProducts`;
  const scannedQuery = query(
    collection(db, 'users', uid, 'scannedProducts'),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(30),
  );

  const unsubScanned = onSnapshot(
    scannedQuery,
    (snap) => {
      const items: ScannedProductRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: uid,
          barcode: String(data.barcode || ''),
          name: String(data.name || ''),
          brand: String(data.brand || ''),
          novaGroup: Number(data.novaGroup || 0),
          nutriScore: String(data.nutriScore || ''),
          carbsPer100g: Number(data.carbsPer100g || 0),
          sugarsPer100g: Number(data.sugarsPer100g || 0),
          fiberPer100g: Number(data.fiberPer100g || 0),
          proteinPer100g: Number(data.proteinPer100g || 0),
          saltPer100g: Number(data.saltPer100g || 0),
          allergensFound: Array.isArray(data.allergensFound) ? data.allergensFound.map(String) : [],
          scannedAtIso: toIso(data.createdAt),
        };
      });
      callbacks.onScanned(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, scannedPath);
    },
  );

  const bpPath = `users/${uid}/bloodPressureReadings`;
  const bpQuery = query(
    collection(db, 'users', uid, 'bloodPressureReadings'),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(120),
  );

  const unsubBloodPressure = onSnapshot(
    bpQuery,
    (snap) => {
      const items: BloodPressureReading[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: uid,
          systolic: Number(data.systolic || 120),
          diastolic: Number(data.diastolic || 80),
          pulse: Number(data.pulse || 0),
          context: data.context || 'mattina_riposo',
          arm: data.arm === 'destro' ? 'destro' : 'sinistro',
          note: String(data.note || ''),
          recordedAt: toIso(data.createdAt, String(data.recordedAt || '')),
        };
      });
      callbacks.onBloodPressure(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, bpPath);
    },
  );

  return () => {
    unsubMeals();
    unsubGlucose();
    unsubBloodPressure();
    unsubChat();
    unsubScanned();
  };
}
