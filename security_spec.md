# Security Specification — Arcon Burguer Firestore Rules

## 1. Data Invariants
- Collection `/promocoes/{promocaoId}` stores public storefront promotional offers (no PII).
- Public visitors may read (`get`, `list`) promotions to display active offers in the floating banner and promotions page.
- Only authenticated admin users (`request.auth != null`) may `create`, `update`, or `delete` documents in `/promocoes/{promocaoId}`.
- Every document ID must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
- No shadow/ghost keys are allowed on `create` or `update`.
- `criadoEm` must equal `request.time` on creation and is immutable on updates.
- `atualizadoEm` must equal `request.time` when present on update.
- All string lengths (`titulo <= 120`, `descricao <= 500`, `imagemUrl <= 350000`, `dataInicio/dataFim <= 40`) and numeric bounds (`precoPromocional > 0 && <= 10000`, `ordem >= 0 && <= 10000`) are strictly enforced.
- All other paths default to deny (`allow read, write: if false;`).

## 2. The Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Create:** Anonymous client sends valid `Promocao` payload to `/promocoes/promo-1`.
2. **Unauthenticated Update:** Anonymous client attempts to flip `ativa: false` on `/promocoes/promo-1`.
3. **Unauthenticated Delete:** Anonymous client attempts to delete `/promocoes/promo-1`.
4. **Shadow Field Injection on Create:** Authenticated user adds `"isAdmin": true` ghost field alongside valid fields.
5. **Shadow Field Injection on Update:** Authenticated user updates `ativa` plus ghost field `"role": "superadmin"`.
6. **ID Poisoning:** Authenticated user creates document at `/promocoes/<200-char-invalid-id!@#>` violating `isValidId()`.
7. **Title Length Overflow:** Authenticated user sends `titulo` with 121+ characters.
8. **Negative / Zero Promo Price:** Authenticated user sets `precoPromocional: -5` or `0`.
9. **Type Poisoning on Update:** Authenticated user updates `ativa` to `"true"` (string instead of bool).
10. **Immutable `criadoEm` Tampering:** Authenticated user attempts to backdate `criadoEm` during update.
11. **Forged Client Timestamp on Create:** Authenticated user sends client timestamp different from `request.time` for `criadoEm`.
12. **Unauthorized Collection Access:** Authenticated user attempts to read or write `/users/admin` or `/config/secrets` (blocked by default-deny catch-all).
