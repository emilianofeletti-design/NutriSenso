# NutriSenso Security Specification (Phase 0 — Payload-First Security TDD)

## 1. Data Invariants
1. **Strict Owner Isolation (No Cross-User PII/Health Leakage):** Every document in `/users/{userId}` and its subcollections (`meals`, `glucoseReadings`, `bloodPressureReadings`, `chatMessages`, `scannedProducts`) belongs exclusively to `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. **Parent Existence (Master Gate):** No subcollection document (`meals`, `glucoseReadings`, `bloodPressureReadings`, `chatMessages`, `scannedProducts`) can be created unless `/users/{userId}` exists and `userId == request.auth.uid`.
3. **Immutable Audit Fields:** `userId` and `createdAt` can never be mutated after creation. `createdAt` must equal `request.time` on creation; `updatedAt` must equal `request.time` on creation and update.
4. **Volumetric & Type Safety:** Every string has explicit `.size()` bounds; every array has explicit `.size() <= MAX` bounds and element type verification; every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars).
5. **No Ghost Fields:** Every create checks `hasAll(...) && hasOnly(...)`; every update uses explicit action branches with `affectedKeys().hasOnly(...)` wrapped by `isValid[Entity](incoming())`.
6. **Zero Client-Delegated List Rules:** Every `allow list` validates `isSignedIn() && isOwner(userId) && existing().userId == request.auth.uid` without `get()` lookups.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Profile Create:** Authenticated as `alice`, creating `/users/bob` with `userId: "bob"`. -> `PERMISSION_DENIED`.
2. **Unverified Email Write:** Authenticated with `email_verified: false`, attempting to create `/users/alice`. -> `PERMISSION_DENIED`.
3. **Shadow Ghost Field Injection:** Creating `/users/alice` with an extra field `isAdmin: true` or `role: "admin"`. -> `PERMISSION_DENIED`.
4. **Client Timestamp Forgery:** Creating a meal with `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`. -> `PERMISSION_DENIED`.
5. **Cross-Tenant Health Data Read:** Authenticated as `bob`, attempting `get` or `list` on `/users/alice/glucoseReadings` or `/users/alice/bloodPressureReadings`. -> `PERMISSION_DENIED`.
6. **Orphaned Subcollection Write:** Creating `/users/alice/meals/m1` before `/users/alice` profile exists. -> `PERMISSION_DENIED`.
7. **ID Poisoning Attack:** Writing to `/users/alice/meals/bad$id..with..spaces` or a 200-char document ID. -> `PERMISSION_DENIED`.
8. **Array Flooding (Denial of Wallet):** Updating `/users/alice` with 25 entries in `allergens` (exceeds max 16). -> `PERMISSION_DENIED`.
9. **Value Poisoning on Allowed Update Key:** Updating `/users/alice/meals/m1` changing `satietyLevel` to `99` or `"high"`. -> `PERMISSION_DENIED`.
10. **Immutable Field Tampering:** Updating `/users/alice/meals/m1` changing `userId` or `createdAt`. -> `PERMISSION_DENIED`.
11. **Out-of-Range Clinical Data:** Creating a `GlucoseReading` with `valueMgDl: 9999` or a `BloodPressureReading` with `systolic: 500` or `diastolic >= systolic`. -> `PERMISSION_DENIED`.
12. **Oversized String Payload:** Creating a `ChatMessage` with `content` length > 4000 chars or `MealEntry` `imageDataUrl` > 350000 chars. -> `PERMISSION_DENIED`.
