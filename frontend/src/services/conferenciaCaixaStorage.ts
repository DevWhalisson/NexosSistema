/** Conferências (fechamentos) de caixa em `localStorage`, e o cálculo do que o sistema espera receber no dia. */
import { baixasDoDia, FORMAS_PAGAMENTO } from './contaReceberStorage';
import { listarVendas } from './vendaStorage';

const STORAGE_KEY = 'erp-conferencias-caixa';

export interface LinhaConferencia {
  forma: string;
  vendas: number;
  recebimentos: number;
  /** Já inclui fundo de troco e sangrias na linha Dinheiro. */
  esperado: number;
  contado: number;
}

export interface ConferenciaCaixa {
  id: string;
  numero: number;
  /** Dia conferido, yyyy-mm-dd. */
  data: string;
  /** Vazio = todos os operadores. */
  operador: string;
  conferidoPor: string;
  criadoEm: string;
  fundoTroco: number;
  sangrias: number;
  linhas: LinhaConferencia[];
  observacoes: string;
}

const arredondar = (v: number) => Math.round(v * 100) / 100;
export const totalEsperado = (c: Pick<ConferenciaCaixa, 'linhas'>) => arredondar(c.linhas.reduce((s, l) => s + l.esperado, 0));
export const totalContado = (c: Pick<ConferenciaCaixa, 'linhas'>) => arredondar(c.linhas.reduce((s, l) => s + l.contado, 0));
/** Positiva = sobra; negativa = falta. */
export const diferenca = (esperado: number, contado: number) => arredondar(contado - esperado);

/** Vendas de caixa (PDV) e baixas de contas a receber do dia, por forma de pagamento. */
export const apurarDia = (data: string, operador: string) => {
  const vendas = new Map<string, number>();
  const soma = (m: Map<string, number>, forma: string, valor: number) => m.set(forma, (m.get(forma) ?? 0) + valor);

  listarVendas()
    .filter((v) => (v.tipo === 'Pedido' || v.tipo === 'NFC-e') && new Date(v.data).toLocaleDateString('sv-SE') === data && (!operador || v.operador === operador))
    // shortcut: venda antiga sem valor por forma vai inteira na sua única forma (ou em Outros se houver várias); só afeta vendas anteriores a esta versão.
    .forEach((v) => (v.valoresPagamento ?? [{ forma: v.pagamentos.length === 1 ? v.pagamentos[0] : 'Outros', valor: v.total }])
      .forEach((p) => soma(vendas, p.forma, p.valor)));

  const recebimentos = new Map<string, number>();
  baixasDoDia(data).forEach((r) => soma(recebimentos, r.forma, r.valor));

  const operadores = [...new Set(listarVendas().filter((v) => new Date(v.data).toLocaleDateString('sv-SE') === data).map((v) => v.operador))];
  return { vendas, recebimentos, operadores };
};

/** Formas padrão do PDV mais qualquer outra que tenha aparecido nas vendas ou baixas. */
export const formasApuradas = (...mapas: Map<string, number>[]) =>
  [...new Set<string>([...FORMAS_PAGAMENTO, ...mapas.flatMap((m) => [...m.keys()])])];

const valido = (v: unknown): v is ConferenciaCaixa => {
  const c = v as ConferenciaCaixa;
  return !!c && typeof c.id === 'string' && typeof c.numero === 'number' && typeof c.data === 'string' && Array.isArray(c.linhas);
};

const ler = (): ConferenciaCaixa[] => {
  try {
    const dados: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(dados) ? dados.filter(valido) : [];
  } catch {
    return [];
  }
};

/** Da mais recente para a mais antiga. */
export const listarConferencias = (): ConferenciaCaixa[] => ler().sort((a, b) => b.data.localeCompare(a.data) || b.numero - a.numero);

export const salvarConferencia = (dados: Omit<ConferenciaCaixa, 'id' | 'numero' | 'criadoEm'>) => {
  const lista = ler();
  if (lista.some((c) => c.data === dados.data && c.operador === dados.operador)) {
    return { success: false, error: 'Já existe uma conferência para este dia e operador.' };
  }
  const numero = lista.reduce((m, c) => Math.max(m, c.numero), 0) + 1;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...lista, { ...dados, id: `${Date.now()}-${numero}`, numero, criadoEm: new Date().toISOString() }]));
    return { success: true };
  } catch {
    return { success: false, error: 'Não foi possível gravar a conferência neste navegador.' };
  }
};
