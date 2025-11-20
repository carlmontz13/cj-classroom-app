# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Configure Supabase environment

   ```bash
   cp supabase.env.example .env
   ```

   Replace the placeholder URL and anon key with the values from your Supabase project. Expo only exposes variables that start with `EXPO_PUBLIC_`, which is why both Supabase values use that prefix.

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Supabase client usage

The project exposes a pre-configured instance in `lib/supabase/client.ts`. Import it wherever you need database or auth access:

```ts
import { supabase } from '@/lib/supabase/client';

const { data, error } = await supabase.from('profiles').select('*');
```

## Custom fonts (Nexa)

The UI theme expects the Nexa typeface. Add the licensed font files to `assets/fonts` following the naming convention below, then restart the Metro server so the new assets are bundled:

```
assets/fonts/
├── Nexa-Bold.ttf
└── Nexa-Regular.ttf
```

If you use different file names or weights, update the constants in `app/_layout.tsx` and `components/themed-text.tsx` to point to the correct `fontFamily` names.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
