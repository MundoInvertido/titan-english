import {initializeApp} from 'firebase/app';
import {initializeAppCheck, ReCaptchaEnterpriseProvider} from 'firebase/app-check';
import {getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, type User} from 'firebase/auth';
import {initializeFirestore, persistentLocalCache, persistentMultipleTabManager} from 'firebase/firestore';
import {firebaseConfig, recaptchaSiteKey} from './firebase-config';

export const app = initializeApp(firebaseConfig);

const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
if (local) {
  // Token de depuração do App Check, registrado no console do Firebase.
  const saved = localStorage.getItem('titan.appcheck.debug');
  (self as unknown as {FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean}).FIREBASE_APPCHECK_DEBUG_TOKEN = saved || true;
}
initializeAppCheck(app, {provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey), isTokenAutoRefreshEnabled: true});

export const auth = getAuth(app);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({tabManager: persistentMultipleTabManager()})
});

export const signIn = () => signInWithPopup(auth, new GoogleAuthProvider());
export const logOut = () => signOut(auth);
export const watchUser = (cb: (user: User | null) => void) => onAuthStateChanged(auth, cb);
export const currentUid = (): string => {
  if (!auth.currentUser) throw new Error('Entre na sua conta para continuar.');
  return auth.currentUser.uid;
};
