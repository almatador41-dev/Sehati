# Opening Sehati in Android Studio

All web, backend, and native Android Studio project files are gathered in this workspace.

## Project Structure

- `android/` — Complete Gradle project ready to open in Android Studio (`iq.sehati.app`)
- `src/` — React + TypeScript + Tailwind CSS UI source code
- `server.ts` — Express API server & PostgreSQL/Drizzle backend (`/api/v1`)
- `capacitor.config.ts` — Capacitor configuration targeting `dist/`
- `dist/` — Built production web bundle synced to `android/app/src/main/assets/public/`

## Quick Start in Android Studio

1. **Download / Export the project** from AI Studio (or clone it) to your computer.
2. In the project root folder, install dependencies and sync web assets into `android/`:
   ```bash
   npm install
   npm run android:sync
   ```
3. **Connect the backend API** (optional when building standalone APKs):
   - Create a `.env` file in the root directory (based on `.env.example`) and set `VITE_API_BASE_URL`:
     - **Android Emulator + local server**: `VITE_API_BASE_URL=http://10.0.2.2:3000/api/v1` (then run `npm run dev` locally and `npm run android:sync`)
     - **Deployed backend**: `VITE_API_BASE_URL=https://ais-pre-gvp44ztfhczqr5wkqprumc-1024082603446.europe-west2.run.app/api/v1` (then run `npm run android:sync`)
4. **Open `android/` in Android Studio**:
   - Launch Android Studio -> **Open** -> select the `android/` folder inside this project (or run `npm run android:open`).
   - Wait for Gradle Sync to finish, then click **Run** on an Android Emulator or physical Android device.
