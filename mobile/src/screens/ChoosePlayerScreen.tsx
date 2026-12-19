// Pantalla para cambiar de jugadora. Al elegir, vuelve a los entrenamientos.
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import PlayerList from '../components/PlayerList';

type Props = NativeStackScreenProps<RootStackParamList, 'ChoosePlayer'>;

export default function ChoosePlayerScreen({ navigation }: Props) {
  return <PlayerList onChosen={() => navigation.popToTop()} />;
}
