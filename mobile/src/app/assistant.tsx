import { useRouter } from 'expo-router';
import { AssistantView } from '../components/AssistantView';

export default function AssistantScreen() {
  const router = useRouter();
  return (
    <AssistantView
      onClose={() => (router.canGoBack() ? router.back() : router.navigate('/'))}
    />
  );
}
