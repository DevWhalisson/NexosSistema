/** Contas a receber em `localStorage`. A Conferência de caixa lê daqui os recebimentos do dia. */
const STORAGE_KEY = 'erp-contas-receber-registros';

/** Mesmas formas do PDV, para os dois módulos somarem na mesma linha da conferência. */
export const FORMAS_PAGAMENTO = ['Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'PIX', 'Outros'] as const;

export interface Recebimento {
  /** yyyy-mm-dd */
  data: string;
  valor: number;
  forma: string;
}

export interface ContaReceber {
  id: string;
  numero: number;
  descricao: string;
  clienteId: number | null;
  cliente: string;
  /** yyyy-mm-dd */
  emissao: string;
  /** yyyy-mm-dd */
  vencimento: string;
  valor: number;
  /** "2/5" quando faz parte de um parcelamento; vazio caso contrário. */
  parcela: string;
  recebimentos: Recebimento[];
  cancelada: boolean;
  observacoes: string;
}

export type SituacaoConta = 'Aberta' | 'Parcial' | 'Vencida' | 'Recebida' | 'Cancelada';

const arredondar = (v: number) => Math.round(v * 100) / 100;

/** Data de hoje (local) em yyyy-mm-dd. */
export const hojeISO = () => new Date().toLocaleDateString('sv-SE');

export const valorRecebido = (c: Pick<ContaReceber, 'recebimentos'>) => arredondar(c.recebimentos.reduce((s, r) => s + r.valor, 0));
export const saldoConta = (c: ContaReceber) => arredondar(c.valor - valorRecebido(c));

export const situacaoConta = (c: ContaReceber): SituacaoConta => {
  if (c.cancelada) return 'Cancelada';
  if (saldoConta(c) <= 0) return 'Recebida';
  if (c.vencimento < hojeISO()) return 'Vencida';
  return valorRecebido(c) > 0 ? 'Parcial' : 'Aberta';
};

/** Soma meses mantendo o dia (31/01 + 1 mês = 28/02). */
export const somarMeses = (iso: string, n: number): string => {
  const [a, m, d] = iso.split('-').map(Number);
  const base = new Date(a, m - 1 + n, 1);
  base.setDate(Math.min(d, new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate()));
  return base.toLocaleDateString('sv-SE');
};

const valido = (v: unknown): v is ContaReceber => {
  const c = v as ContaReceber;
  return !!c && typeof c.id === 'string' && typeof c.numero === 'number' && typeof c.vencimento === 'string'
    && typeof c.valor === 'number' && Array.isArray(c.recebimentos);
};

const ler = (): ContaReceber[] => {
  try {
    const dados: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(dados) ? dados.filter(valido) : [];
  } catch {
    return [];
  }
};

const gravar = (lista: ContaReceber[]): { success: boolean; error?: string } => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lista));
    return { success: true };
  } catch {
    return { success: false, error: 'Não foi possível gravar a conta neste navegador.' };
  }
};

/** Por vencimento (as mais antigas primeiro), como nos ERPs de cobrança. */
export const listarContas = (): ContaReceber[] => ler().sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.numero - b.numero);

/** Recebimentos lançados no dia (contas canceladas ficam de fora), para a Conferência de caixa. */
export const baixasDoDia = (data: string): Recebimento[] =>
  ler().filter((c) => !c.cancelada).flatMap((c) => c.recebimentos).filter((r) => r.data === data);

export const obterConta =(id: string): ContaReceber | undefined => ler().find((c) => c.id === id);

export type DadosConta = Pick<ContaReceber, 'descricao' | 'clienteId' | 'cliente' | 'emissao' | 'vencimento' | 'valor' | 'observacoes'>;

/** Cria `parcelas` títulos mensais; o centavo que sobra da divisão vai na última parcela. */
export const criarContas = (dados: DadosConta, parcelas: number) => {
  const lista = ler();
  let numero = lista.reduce((m, c) => Math.max(m, c.numero), 0);
  const base = Math.floor((dados.valor / parcelas) * 100) / 100;
  const novas: ContaReceber[] = Array.from({ length: parcelas }, (_, i) => {
    numero += 1;
    return {
      ...dados, id: `${Date.now()}-${numero}`, numero,
      vencimento: somarMeses(dados.vencimento, i),
      valor: i === parcelas - 1 ? arredondar(dados.valor - base * (parcelas - 1)) : base,
      parcela: parcelas > 1 ? `${i + 1}/${parcelas}` : '', recebimentos: [], cancelada: false,
    };
  });
  return gravar([...lista, ...novas]);
};

const alterar = (id: string, fn: (c: ContaReceber) => ContaReceber | string) => {
  const lista = ler();
  const atual = lista.find((c) => c.id === id);
  if (!atual) return { success: false, error: 'Conta não encontrada.' };
  const novo = fn(atual);
  if (typeof novo === 'string') return { success: false, error: novo };
  return gravar(lista.map((c) => (c.id === id ? novo : c)));
};

export const salvarConta = (id: string, dados: DadosConta) =>
  alterar(id, (c) => {
    if (c.cancelada) return 'Conta cancelada não pode ser alterada.';
    if (dados.valor < valorRecebido(c)) return 'O valor não pode ser menor que o já recebido.';
    return { ...c, ...dados };
  });

export const baixarConta = (id: string, r: Recebimento) =>
  alterar(id, (c) => {
    if (c.cancelada) return 'Conta cancelada não pode receber baixa.';
    if (!(r.valor > 0)) return 'Informe um valor maior que zero.';
    if (r.valor > saldoConta(c) + 0.004) return 'O valor passa do saldo da conta.';
    if (!r.data) return 'Informe a data do recebimento.';
    return { ...c, recebimentos: [...c.recebimentos, { ...r, valor: arredondar(r.valor) }] };
  });

export const estornarRecebimento = (id: string, indice: number) =>
  alterar(id, (c) => ({ ...c, recebimentos: c.recebimentos.filter((_, i) => i !== indice) }));

/** Só cancela conta sem recebimentos; com recebimento, estorne antes. */
export const cancelarConta = (id: string) =>
  alterar(id, (c) => (c.recebimentos.length ? 'Estorne os recebimentos antes de cancelar a conta.' : { ...c, cancelada: true }));
