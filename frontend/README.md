# QueueSense frontend

The frontend is a React + Vite application using Firebase Authentication and Cloud Firestore. It is not the earlier mock-data prototype.

## Run locally

```bash
npm install
npm run dev
```

Use Node.js 22 or newer. The frontend reads the existing Firebase values from `frontend/.env`; keep that file unchanged when using the project configuration supplied with this ZIP. Do not share the `.env` file publicly.

## Main areas

- Visitor dashboard: India-only registered place search, nearby public-service discovery, queue joining, priority requests, position reports, visit history and completed-visit ratings.
- Staff dashboard: queue management, priority request decisions, analytics and read-only visitor rating summaries. Staff accounts must be assigned to an Admin-created place.
- Admin dashboard: overview analytics, place management, staff assignment approval, account management, queue monitoring, reports/ratings, activity and messages.

See the repository-level `README.md` for Firebase project verification and Firestore rules deployment instructions. Verify the configured Firebase project ID before deploying rules.
