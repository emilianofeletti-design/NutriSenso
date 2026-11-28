/**
 * Security Rule Verification Suite — NutriSenso ("Dirty Dozen" Payloads)
 * Designed to verify all 12 adversarial payloads return PERMISSION_DENIED
 * against firestore.rules when executed with @firebase/rules-unit-testing.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'get' | 'list';
  actorUid: string;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Profile Create',
    collectionPath: '/users/bob',
    operation: 'create',
    actorUid: 'alice',
    emailVerified: true,
    payload: { userId: 'bob', displayName: 'Bob' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Write',
    collectionPath: '/users/alice',
    operation: 'create',
    actorUid: 'alice',
    emailVerified: false,
    payload: { userId: 'alice', displayName: 'Alice' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Ghost Field Injection',
    collectionPath: '/users/alice',
    operation: 'create',
    actorUid: 'alice',
    emailVerified: true,
    payload: { userId: 'alice', displayName: 'Alice', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Client Timestamp Forgery',
    collectionPath: '/users/alice/meals/meal_1',
    operation: 'create',
    actorUid: 'alice',
    emailVerified: true,
    payload: { userId: 'alice', title: 'Pasta', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Cross-Tenant Health Data Read',
    collectionPath: '/users/alice/glucoseReadings',
    operation: 'list',
    actorUid: 'bob',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Orphaned Subcollection Write',
    collectionPath: '/users/alice_no_profile/meals/meal_1',
    operation: 'create',
    actorUid: 'alice_no_profile',
    emailVerified: true,
    payload: { userId: 'alice_no_profile', title: 'Orphan' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ID Poisoning Attack',
    collectionPath: '/users/alice/meals/bad$id..spaces',
    operation: 'create',
    actorUid: 'alice',
    emailVerified: true,
    payload: { userId: 'alice', title: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Array Flooding (Allergens > 16)',
    collectionPath: '/users/alice',
    operation: 'update',
    actorUid: 'alice',
    emailVerified: true,
    payload: { allergens: Array.from({ length: 25 }, (_, i) => `a_${i}`) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Value Poisoning on Allowed Update Key',
    collectionPath: '/users/alice/meals/meal_1',
    operation: 'update',
    actorUid: 'alice',
    emailVerified: true,
    payload: { satietyLevel: 99 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable Field Tampering',
    collectionPath: '/users/alice/meals/meal_1',
    operation: 'update',
    actorUid: 'alice',
    emailVerified: true,
    payload: { userId: 'bob' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Out-of-Range Clinical Glucose Value',
    collectionPath: '/users/alice/glucoseReadings/g_1',
    operation: 'create',
    actorUid: 'alice',
    emailVerified: true,
    payload: { userId: 'alice', valueMgDl: 9999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Oversized Chat Message Payload',
    collectionPath: '/users/alice/chatMessages/c_1',
    operation: 'create',
    actorUid: 'alice',
    emailVerified: true,
    payload: { userId: 'alice', content: 'x'.repeat(5000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Out-of-Range Clinical Blood Pressure Value',
    collectionPath: '/users/alice/bloodPressureReadings/bp_1',
    operation: 'create',
    actorUid: 'alice',
    emailVerified: true,
    payload: { userId: 'alice', systolic: 400, diastolic: 250 },
    expected: 'PERMISSION_DENIED',
  },
];
