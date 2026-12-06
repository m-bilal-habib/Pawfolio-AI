import { useRouter } from 'expo-router';
import { ProfileView } from '../components/ProfileView';

export default function ProfileScreen() {
  const router = useRouter();
  return (
    <ProfileView
      onClose={() => (router.canGoBack() ? router.back() : router.navigate('/'))}
    />
  );
}
