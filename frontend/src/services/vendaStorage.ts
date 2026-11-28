/** Registro das vendas feitas (PDV e demais documentos) em `localStorage`, lido pela Listagem de vendas. */
import { listarOrcamentos, totalOrcamento } from './orcamentoStorage';

const STORAGE_KEY = 'erp-vendas-registros';

export const TIPOS_VENDA = ['Pedido', 'NFC-e', 'Orçamento', 'NF-e'] as const;
export type TipoVenda = (typeof TIPOS_VENDA)[number];

export interface RegistroVenda {
  id: string;
  numero: number;
  tipo: TipoVenda;
  /** Data e hora em ISO. */
  data: string;
  cliente: string;
  operador: string;
  itens: number;
  total: number;
  pagamentos: string[];
  /** Valor líquido (sem troco) por forma. Ausente nas vendas gravadas antes da Conferência de caixa. */
  valoresPagamento?: { forma: string; valor: number }[];
  observacoes: string;
}

const valido = (v: unknown): v is RegistroVenda => {
  const r = v as RegistroVenda;
  return !!r && typeof r.id === 'string' && typeof r.numero === 'number' && TIPOS_VENDA.includes(r.tipo)
    && typeof r.data === 'string' && typeof r.total === 'number';
};

const ler = (): RegistroVenda[] => {
  try {
    const dados: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(dados) ? dados.filter(valido) : [];
  } catch {
    return [];
  }
};

/** Orçamentos vêm do módulo de orçamentos e aparecem na listagem como vendas do tipo Orçamento. */
const orcamentosComoVendas = (): RegistroVenda[] =>
  listarOrcamentos().map((o) => ({
    id: o.id, numero: o.numero, tipo: "Orçamento", data: o.data, cliente: o.cliente, operador: o.operador,
    itens: o.itens.length, total: totalOrcamento(o), pagamentos: [], observacoes: o.observacoes,
  }));

/** Da mais recente para a mais antiga. */
export const listarVendas = (): RegistroVenda[] => [...ler(), ...orcamentosComoVendas()].sort((a, b) => b.data.localeCompare(a.data));

export const registrarVenda = (dados: Omit<RegistroVenda, 'id' | 'numero'>): { success: boolean; error?: string } => {
  try {
    const registros = ler();
    const numero = registros.reduce((m, r) => Math.max(m, r.numero), 0) + 1;
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...registros, { ...dados, id: `${Date.now()}-${numero}`, numero }]));
    return { success: true };
  } catch {
    return { success: false, error: 'Não foi possível gravar a venda neste navegador.' };
  }
};
