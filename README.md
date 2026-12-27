# QueueSense — React + Firebase

QueueSense is a mobile-friendly live queue tracker for India-based hospitals, clinics, diagnostic centres and government offices.

## Project layout

- `frontend/` — React 19, Vite, React Router, Tailwind CSS, Lucide icons, Recharts and Firebase Auth/Firestore.
- `backend/` — Firestore security rules, Firebase CLI configuration and admin setup scripts.

Use Node.js 22 or newer.

## Important: verify the Firebase project before deploying

The Firebase configuration files have been kept exactly as supplied in the original ZIP, as requested:

- `frontend/.env`
- `backend/.firebaserc`

Both currently point to project ID `personal-expense-tracker-851fb`. Verify in the Firebase Console that this is the intended QueueSense project before running any Firebase deploy command. Do not deploy the updated Firestore rules if this project ID belongs to the Expense Tracker app: deploying rules replaces that project's existing Firestore rules.

The frontend config is intentionally not replaced with generic/default values. Keep your existing `.env` file private. `frontend/.env.example` is only a template.

## Firebase setup / rules

The app uses Firebase Authentication (Email/Password) and Cloud Firestore. The updated rules are in `backend/firestore.rules`.

After verifying the project ID and signing in to the correct Firebase account, deploy rules from `backend/` with:

```bash
npm install
npx firebase login
npm run deploy
```

Create or maintain the administrator account using the existing seed script:

```bash
npm run create-admin -- "your-password"
```

Never put a Firebase Admin service-account private key in the frontend or share it in a ZIP.

## Run the frontend

```bash
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite.

## Main workflows

- **Visitors:** search the registered India-only directory, use nearby public-service discovery, join one active queue at a time, request priority on the same queue entry, leave a queue, and rate a completed visit once.
- **Staff:** choose an existing place during registration. The request waits for admin approval; Staff cannot create or edit directory places. Assigned Staff can manage queues and review priority requests. Visitor ratings are read-only in the Staff dashboard.
- **Admins:** manage places, staff assignments, visitor/staff accounts, queue availability, queue activity, ratings/reviews, analytics and contact messages.
- **Live updates:** Firestore listeners are used for queue, line and entry changes. Listener errors now identify the collection/path in the browser console.
- **Nearby services:** public discovery uses OpenStreetMap/Nominatim/Overpass and limits place search to India. Public map results do not have QueueSense live queue data unless the place is registered in the QueueSense directory.

## Queue and rating behavior

- A visitor can have only one active `Waiting` or `Called` entry across all places. A per-visitor Firestore lock enforces this across devices.
- A priority request is attached to the visitor's existing entry/token; it does not create a second token.
- Visitors can rate only their own completed visits, once per visit. Public rating summaries contain the star score; written feedback is stored separately and is admin-only.

## Notes

- Queue wait predictions depend on the accuracy and volume of recorded queue data; they are estimates, not guarantees.
- Contact form submissions are stored in Firestore. Email delivery uses the existing FormSubmit integration.
- Public nearby place information depends on OpenStreetMap coverage and availability.
