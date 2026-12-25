import { mascararDocumento, type TipoDocumento } from '../lib/cpfCnpj';
import { Campo } from './ui';

/** Campo de CPF e/ou CNPJ com máscara. A validação fica no formulário, com erroDocumento. */
export function CampoDocumento({ label, valor, onChange, tipo = 'ambos', erro }: {
  label: string; valor: string; onChange: (v: string) => void; tipo?: TipoDocumento; erro?: string;
}) {
  return (
    <Campo
      label={label}
      value={valor}
      onChangeText={(t) => onChange(mascararDocumento(t, tipo))}
      placeholder={tipo === 'cnpj' ? '00.000.000/0000-00' : '000.000.000-00'}
      // o CNPJ novo pode ter letras
      keyboardType="numbers-and-punctuation"
      autoCapitalize="characters"
      autoCorrect={false}
      erro={erro}
    />
  );
}
