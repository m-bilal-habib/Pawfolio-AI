import Constants from 'expo-constants';

/** The app's version from app.json (shown in Profile and About). */
export const appVersion: string = Constants.expoConfig?.version ?? '1.0.0';
