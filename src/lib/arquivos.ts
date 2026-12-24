import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Alert, Platform } from 'react-native';
import { tr } from './idioma';

type Desktop = { salvarJson?: (nome: string, texto: string) => Promise<boolean> };
const desktop = (globalThis as { desktop?: Desktop }).desktop;

const cancelou = (e: unknown) => /cancel/i.test(String((e as { code?: string })?.code ?? '') + String(e));

/** Android: a janela de compartilhar nem sempre oferece salvar no aparelho, então pergunta. */
const ondeSalvar = () =>
  new Promise<'pasta' | 'compartilhar' | null>((resolve) =>
    Alert.alert(
      tr('Salvar arquivo'),
      tr('Onde você quer guardar o arquivo dos produtos?'),
      [
        { text: tr('Cancelar'), style: 'cancel', onPress: () => resolve(null) },
        { text: tr('Compartilhar'), onPress: () => resolve('compartilhar') },
        { text: tr('Salvar no aparelho'), onPress: () => resolve('pasta') },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    ),
  );

/** Salva ou compartilha um arquivo JSON. false = a pessoa desistiu. (Ao compartilhar, o sistema não informa se ela concluiu.) */
export async function salvarJson(nome: string, texto: string): Promise<boolean> {
  if (desktop?.salvarJson) return desktop.salvarJson(nome, texto);
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
    const a = globalThis.document.createElement('a');
    a.href = url;
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }
  const destino = Platform.OS === 'android' ? await ondeSalvar() : 'compartilhar';
  if (!destino) return false;
  if (destino === 'pasta') {
    try {
      const pasta = await Directory.pickDirectoryAsync();
      await pasta.createFile(nome, 'application/json').write(texto);
      return true;
    } catch (e) {
      if (cancelou(e)) return false;
      throw e;
    }
  }
  if (!(await Sharing.isAvailableAsync())) throw new Error(tr('Compartilhamento indisponível neste aparelho.'));
  const arquivo = new File(Paths.cache, nome);
  arquivo.create({ overwrite: true });
  await arquivo.write(texto);
  await Sharing.shareAsync(arquivo.uri, { mimeType: 'application/json', dialogTitle: nome, UTI: 'public.json' });
  return true;
}

/** Abre a escolha de arquivo e devolve o texto dele. null = a pessoa desistiu. */
export async function abrirTexto(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return new Promise((resolve, reject) => {
      const entrada = globalThis.document.createElement('input');
      entrada.type = 'file';
      entrada.accept = '.json,application/json';
      entrada.onchange = () => {
        const f = entrada.files?.[0];
        if (f) f.text().then(resolve, reject);
        else resolve(null);
      };
      entrada.oncancel = () => resolve(null);
      entrada.click();
    });
  }
  try {
    // qualquer tipo: arquivo recebido por WhatsApp ou e-mail nem sempre vem marcado como JSON
    const r = await File.pickFileAsync({ mimeTypes: '*/*' });
    return r.canceled ? null : await r.result.text();
  } catch (e) {
    if (cancelou(e)) return null;
    throw e;
  }
}
