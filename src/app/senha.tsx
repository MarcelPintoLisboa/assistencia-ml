import { router } from 'expo-router';
import { Alert } from 'react-native';
import { TrocarSenha } from '../components/TrocarSenha';
import { tr } from '../lib/idioma';

export default function TelaSenha() {
  return (
    <TrocarSenha
      aoConcluir={() => {
        Alert.alert(tr('Senha alterada'), tr('Use a nova senha na próxima vez que entrar.'));
        router.back();
      }}
    />
  );
}
