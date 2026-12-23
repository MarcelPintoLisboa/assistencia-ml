import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Busca, Card } from '../components/ui';
import { useConta } from '../lib/conta';
import { colors, radius } from '../theme';

/** Escolhe a empresa aberta neste aparelho. Todo o app passa a mostrar os dados dela. */
export default function TrocarEmpresa() {
  const { empresas, dono, trocarEmpresa } = useConta();
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const termo = busca.trim().toLowerCase();

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      {empresas.length > 5 && <Busca value={busca} onChangeText={setBusca} placeholder="Buscar empresa" />}
      <Card style={{ paddingVertical: 4 }}>
        {empresas
          .filter((e) => !termo || e.nome.toLowerCase().includes(termo))
          .map((e, k) => {
            const aberta = e.id === dono;
            return (
              <Pressable
                key={e.id}
                disabled={aberta || !!abrindo}
                onPress={() => {
                  setAbrindo(e.id);
                  trocarEmpresa(e.id).finally(() => setAbrindo(null));
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: aberta }}
                accessibilityLabel={`Abrir ${e.nome}`}
                style={({ pressed }) => [st.linha, k > 0 && st.borda, pressed && { opacity: 0.7 }]}
              >
                <View style={[st.icone, aberta && { backgroundColor: colors.primary + '33' }]}>
                  <Ionicons name="storefront-outline" size={20} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }} numberOfLines={1}>{e.nome || 'Empresa sem nome'}</Text>
                  <Text style={{ color: colors.textSec, fontSize: 12 }}>
                    {aberta ? 'Aberta agora · ' : ''}{e.admin ? 'Administrador' : 'Usuário'}
                  </Text>
                </View>
                {abrindo === e.id ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <Ionicons name={aberta ? 'checkmark-circle' : 'chevron-forward'} size={aberta ? 22 : 18} color={aberta ? colors.good : colors.textMuted} />
                )}
              </Pressable>
            );
          })}
      </Card>
      <Text style={st.nota}>
        Clientes, ordens, agenda, produtos, vendas, etiquetas e documentos são separados por empresa. Ao trocar, o app
        mostra só os dados da empresa escolhida. A escolha vale para este aparelho.
      </Text>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  borda: { borderTopWidth: 1, borderTopColor: colors.border },
  icone: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.primary + '18', alignItems: 'center', justifyContent: 'center' },
  nota: { color: colors.textMuted, fontSize: 12, marginTop: 12, lineHeight: 18 },
});
