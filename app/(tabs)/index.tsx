// import WelcomeScreen from "../../src/screens/WelcomeScreen";

// export default function Index() {
//   return <WelcomeScreen />;
// }
import { useRouter } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { useEffect } from "react";
import { auth } from "../../src/firebase/config";
import WelcomeScreen from "../../src/screens/WelcomeScreen";

export default function Index() {
  const router = useRouter();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        // User is signed in, navigate to main app
        router.replace("/(tabs)/HomeScreen");
      }
      // If no user, stay on welcome screen
    });

    return unsubscribe;
  }, [router]);

  return <WelcomeScreen />;
}
