/**
 * Registro de movimentações de estoque (kardex) em `localStorage`.
 * Só grava e lê: quem altera o saldo do produto é `movimentarEstoque` em produtoStorage.
 */

export type TipoMovimento = 'ENTRADA' | 'SAIDA' | 'AJUSTE';

export interface MovimentoEstoque {
  id: number;
  data: string; // ISO
  tipo: TipoMovimento;
  produtoId: number;
  /** Variação do saldo: positiva aumenta, negativa diminui. */
  quantidade: number;
  saldoAnterior: number;
  saldoNovo: number;
  custoUnitario: number;
  documento: string;
  motivo: string;
  usuario: string;
}

export const TIPOS_MOVIMENTO: Record<TipoMovimento, string> = {
  ENTRADA: 'Entrada',
  SAIDA: 'Saída',
  AJUSTE: 'Ajuste',
};

const STORAGE_KEY = 'erp-estoque-movimentos';

const ehMovimento = (v: unknown): v is MovimentoEstoque => {
  const m = v as MovimentoEstoque;
  return (
    typeof m === 'object' && m !== null &&
    typeof m.id === 'number' && typeof m.produtoId === 'number' &&
    typeof m.quantidade === 'number' && typeof m.saldoAnterior === 'number' &&
    typeof m.saldoNovo === 'number' && typeof m.data === 'string' &&
    (m.tipo === 'ENTRADA' || m.tipo === 'SAIDA' || m.tipo === 'AJUSTE')
  );
};

/** null = conteúdo ilegível (não deve ser sobrescrito). */
const ler = (): MovimentoEstoque[] | null => {
  try {
    const bruto = localStorage.getItem(STORAGE_KEY);
    if (!bruto) return [];
    const dados: unknown = JSON.parse(bruto);
    if (!Array.isArray(dados) || !dados.every(ehMovimento)) return null;
    return dados;
  } catch {
    return null;
  }
};

/** Movimentos do mais recente para o mais antigo. */
export const listarMovimentos = (): MovimentoEstoque[] =>
  [...(ler() ?? [])].sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id);

export const movimentosLegiveis = (): boolean => ler() !== null;

export const registrarMovimento = (
  movimento: Omit<MovimentoEstoque, 'id'>
): { success: boolean; error?: string } => {
  const atuais = ler();
  if (atuais === null) {
    return { success: false, error: 'O registro de movimentações está corrompido. Nada foi gravado.' };
  }
  const id = atuais.reduce((max, m) => Math.max(max, m.id), 0) + 1;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...atuais, { ...movimento, id }]));
    return { success: true };
  } catch {
    return { success: false, error: 'Não foi possível gravar a movimentação no armazenamento local.' };
  }
};
