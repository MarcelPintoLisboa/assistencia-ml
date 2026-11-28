// Contatos do responsável pela assistência — altere aqui se mudarem.
export const CONTATO = {
  instagram: 'marcellisboa',
  celular: '81988055220',
  email: 'mapl11@hotmail.com',
};

export const celularFormatado = () => {
  const n = CONTATO.celular;
  return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
};

/** Só os dígitos, com DDI 55 (aceita "(81) 98888-7777", "+55 81 9…", "81988887777"). '' se inválido. */
export function numeroWhatsapp(tel: string | undefined | null) {
  let d = (tel ?? '').replace(/\D/g, '');
  if (d.startsWith('0')) d = d.replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d.length >= 12 && d.length <= 13 ? d : '';
}

/** Link wa.me com mensagem pronta. '' se o número não for válido. */
export function linkWhatsapp(tel: string | undefined | null, mensagem = '') {
  const n = numeroWhatsapp(tel);
  if (!n) return '';
  return `https://wa.me/${n}${mensagem ? `?text=${encodeURIComponent(mensagem)}` : ''}`;
}

export const LINKS = {
  instagram: `https://instagram.com/${CONTATO.instagram}`,
  whatsapp: `https://wa.me/55${CONTATO.celular}`,
  telefone: `tel:+55${CONTATO.celular}`,
  email: `mailto:${CONTATO.email}`,
};
