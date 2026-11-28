/** Orçamentos em `localStorage`. A Listagem de vendas lê daqui os registros do tipo Orçamento. */
const STORAGE_KEY = 'erp-orcamentos-registros';

export const SITUACOES_ORCAMENTO = ['Aberto', 'Aprovado', 'Recusado'] as const;
export type SituacaoOrcamento = (typeof SITUACOES_ORCAMENTO)[number];

export interface ItemOrcamento {
  produtoId: number;
  codigo: string;
  descricao: string;
  unidade: string;
  quantidade: number;
  preco: number;
  /** Desconto do item em R$. */
  desconto: number;
}

export interface Orcamento {
  id: string;
  numero: number;
  /** Data de criação, ISO. */
  data: string;
  /** Validade, yyyy-mm-dd. */
  validade: string;
  clienteId: number | null;
  cliente: string;
  operador: string;
  itens: ItemOrcamento[];
  observacoes: string;
  situacao: SituacaoOrcamento;
}

const arredondar = (v: number) => Math.round(v * 100) / 100;
export const totalItemOrcamento = (i: ItemOrcamento) => arredondar(i.quantidade * i.preco - i.desconto);
export const totalOrcamento = (o: Pick<Orcamento, 'itens'>) => arredondar(o.itens.reduce((s, i) => s + totalItemOrcamento(i), 0));

/** Data de hoje (local) em yyyy-mm-dd, o formato do campo de validade. */
export const hojeISO = () => new Date().toLocaleDateString('sv-SE');

/** Aberto com validade vencida é exibido como "Vencido". */
export const orcamentoVencido = (o: Orcamento) => o.situacao === 'Aberto' && o.validade < hojeISO();

const valido = (v: unknown): v is Orcamento => {
  const o = v as Orcamento;
  return !!o && typeof o.id === 'string' && typeof o.numero === 'number' && typeof o.data === 'string'
    && typeof o.validade === 'string' && Array.isArray(o.itens) && SITUACOES_ORCAMENTO.includes(o.situacao);
};

const ler = (): Orcamento[] => {
  try {
    const dados: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(dados) ? dados.filter(valido) : [];
  } catch {
    return [];
  }
};

const gravar = (lista: Orcamento[]): { success: boolean; error?: string } => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lista));
    return { success: true };
  } catch {
    return { success: false, error: 'Não foi possível gravar o orçamento neste navegador.' };
  }
};

/** Do mais recente para o mais antigo. */
export const listarOrcamentos = (): Orcamento[] => ler().sort((a, b) => b.data.localeCompare(a.data));

export const obterOrcamento = (id: string): Orcamento | undefined => ler().find((o) => o.id === id);

/** Sem `id`, cria um novo (com o próximo número); com `id`, substitui o existente. */
export const salvarOrcamento = (dados: Omit<Orcamento, 'id' | 'numero' | 'data'> & { id?: string }) => {
  const lista = ler();
  const atual = dados.id ? lista.find((o) => o.id === dados.id) : undefined;
  if (dados.id && !atual) return { success: false, error: 'Orçamento não encontrado.' };
  if (atual) return gravar(lista.map((o) => (o.id === atual.id ? { ...atual, ...dados, id: atual.id } : o)));
  const numero = lista.reduce((m, o) => Math.max(m, o.numero), 0) + 1;
  return gravar([...lista, { ...dados, id: `${Date.now()}-${numero}`, numero, data: new Date().toISOString() }]);
};

export const excluirOrcamento = (id: string) => gravar(ler().filter((o) => o.id !== id));
