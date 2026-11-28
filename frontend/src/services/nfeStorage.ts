/** NF-e em `localStorage`. Só guarda o cadastro/rascunho: a transmissão à SEFAZ ainda não existe. */
const STORAGE_KEY = 'erp-nfe-registros';

export const SITUACOES_NFE = ['Em digitação', 'Finalizada', 'Cancelada'] as const;
export type SituacaoNfe = (typeof SITUACOES_NFE)[number];

export const TIPOS_OPERACAO_NFE = ['Saída', 'Entrada'] as const;
export type TipoOperacaoNfe = (typeof TIPOS_OPERACAO_NFE)[number];
export const DESTINOS_NFE = ['Operação interna', 'Operação interestadual', 'Exterior'] as const;
export const TIPOS_DOC_REFERENCIADO = ['NF-e', 'NFC-e', 'CT-e'] as const;

/** Natureza da operação por tipo. `cfop` são os 3 últimos dígitos; o primeiro vem do tipo e do destino (ver `cfopNfe`). */
export const NATUREZAS_NFE = [
  { tipo: 'Saída', natureza: 'Venda de mercadoria', cfop: '102' },
  { tipo: 'Saída', natureza: 'Venda de produção do estabelecimento', cfop: '101' },
  { tipo: 'Saída', natureza: 'Devolução de compra', cfop: '202' },
  { tipo: 'Saída', natureza: 'Remessa para conserto', cfop: '915' },
  { tipo: 'Saída', natureza: 'Remessa em bonificação', cfop: '910' },
  { tipo: 'Entrada', natureza: 'Compra para comercialização', cfop: '102' },
  { tipo: 'Entrada', natureza: 'Devolução de venda', cfop: '202' },
  { tipo: 'Entrada', natureza: 'Retorno de conserto', cfop: '916' },
] as const;

/** CFOP = dígito do tipo/destino (5/6/7 saída, 1/2/3 entrada) + sufixo da natureza. '' se a natureza não existe. */
export const cfopNfe = (tipo: string, destino: string, natureza: string) => {
  const sufixo = NATUREZAS_NFE.find((n) => n.tipo === tipo && n.natureza === natureza)?.cfop;
  const i = DESTINOS_NFE.findIndex((d) => d === destino);
  return sufixo ? `${(tipo === 'Entrada' ? '123' : '567')[Math.max(i, 0)]}${sufixo}` : '';
};

export const FINALIDADES_NFE = ['Normal', 'Complementar', 'Ajuste', 'Devolução'] as const;
export const PRESENCAS_NFE = ['Operação presencial', 'Operação não presencial, internet', 'Operação não presencial, teleatendimento', 'Entrega em domicílio', 'Outros'] as const;
export const FRETES_POR_CONTA = [
  { codigo: '0', descricao: '0 - Contratação por conta do remetente (CIF)' },
  { codigo: '1', descricao: '1 - Contratação por conta do destinatário (FOB)' },
  { codigo: '2', descricao: '2 - Contratação por conta de terceiros' },
  { codigo: '3', descricao: '3 - Transporte próprio por conta do remetente' },
  { codigo: '4', descricao: '4 - Transporte próprio por conta do destinatário' },
  { codigo: '9', descricao: '9 - Sem ocorrência de transporte' },
] as const;

export interface ItemNfe {
  produtoId: number;
  codigo: string;
  descricao: string;
  unidade: string;
  quantidade: number;
  preco: number;
  /** Desconto do item em R$. */
  desconto: number;
}

/** Vazio = "sem faturamento". */
export interface PagamentoNfe { forma: string; valor: number }

export interface TransporteNfe {
  nome: string;
  cpfCnpj: string;
  freteConta: string;
  volumes: string;
  especie: string;
  marca: string;
  numeracao: string;
  pesoBruto: string;
  pesoLiquido: string;
}

export interface Nfe {
  id: string;
  numero: number;
  serie: number;
  /** Data de criação do registro, ISO. */
  data: string;
  tipoOperacao: TipoOperacaoNfe;
  naturezaOperacao: string;
  cfop: string;
  finalidade: string;
  destino: string;
  consumidorFinal: boolean;
  vendedor: string;
  /** yyyy-mm-dd */
  dataEmissao: string;
  dataSaida: string;
  /** hh:mm */
  horaSaida: string;
  clienteId: number | null;
  destinatario: string;
  itens: ItemNfe[];
  frete: number;
  seguro: number;
  despesas: number;
  /** Desconto geral em R$, além dos descontos por item. */
  descontoGeral: number;
  transporte: TransporteNfe;
  pagamentos: PagamentoNfe[];
  /** Notas referenciadas, pela chave de acesso (44 dígitos). */
  documentosVinculados: { tipo: string; chave: string }[];
  /** Tipo de atendimento (indicador de presença). */
  indicadorPresenca: string;
  /** Informações complementares da nota. */
  observacoes: string;
  /** Informações adicionais de interesse do Fisco. */
  infoFisco: string;
  operador: string;
  situacao: SituacaoNfe;
}

export const TRANSPORTE_VAZIO: TransporteNfe = {
  nome: '', cpfCnpj: '', freteConta: '9', volumes: '', especie: '', marca: '', numeracao: '', pesoBruto: '', pesoLiquido: '',
};

const arredondar = (v: number) => Math.round(v * 100) / 100;
export const totalItemNfe = (i: ItemNfe) => arredondar(i.quantidade * i.preco - i.desconto);
export const totalProdutosNfe = (n: Pick<Nfe, 'itens'>) => arredondar(n.itens.reduce((s, i) => s + totalItemNfe(i), 0));
export const totalNfe = (n: Pick<Nfe, 'itens' | 'frete' | 'seguro' | 'despesas' | 'descontoGeral'>) =>
  arredondar(totalProdutosNfe(n) + n.frete + n.seguro + n.despesas - n.descontoGeral);

export const hojeISO = () => new Date().toLocaleDateString('sv-SE');
export const agoraHora = () => new Date().toTimeString().slice(0, 5);

const valido = (v: unknown): v is Nfe => {
  const n = v as Nfe;
  return !!n && typeof n.id === 'string' && typeof n.numero === 'number' && typeof n.data === 'string'
    && Array.isArray(n.itens) && SITUACOES_NFE.includes(n.situacao);
};

/** Completa campos que registros gravados por versões anteriores não têm. */
const normalizar = (n: Nfe): Nfe => ({
  ...n,
  serie: n.serie ?? 1,
  tipoOperacao: n.tipoOperacao ?? 'Saída',
  finalidade: n.finalidade ?? 'Normal',
  destino: n.destino ?? DESTINOS_NFE[0],
  consumidorFinal: n.consumidorFinal ?? true,
  vendedor: n.vendedor ?? '',
  infoFisco: n.infoFisco ?? '',
  dataEmissao: n.dataEmissao ?? n.data.slice(0, 10),
  dataSaida: n.dataSaida ?? n.data.slice(0, 10),
  horaSaida: n.horaSaida ?? '',
  frete: n.frete ?? 0,
  seguro: n.seguro ?? 0,
  despesas: n.despesas ?? 0,
  descontoGeral: n.descontoGeral ?? 0,
  transporte: { ...TRANSPORTE_VAZIO, ...n.transporte },
  pagamentos: Array.isArray(n.pagamentos) ? n.pagamentos : [],
  // registros antigos guardavam só a chave (texto)
  documentosVinculados: (n.documentosVinculados ?? []).map((d) => (typeof d === 'string' ? { tipo: 'NF-e', chave: d } : d)),
  indicadorPresenca: n.indicadorPresenca ?? PRESENCAS_NFE[0],
  operador: n.operador ?? 'Sistema',
});

const ler = (): Nfe[] => {
  try {
    const dados: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(dados) ? dados.filter(valido).map(normalizar) : [];
  } catch {
    return [];
  }
};

const gravar = (lista: Nfe[]): { success: boolean; error?: string } => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lista));
    return { success: true };
  } catch {
    return { success: false, error: 'Não foi possível gravar a NF-e neste navegador.' };
  }
};

/** Da mais recente para a mais antiga. */
export const listarNfes = (): Nfe[] => ler().sort((a, b) => b.data.localeCompare(a.data));

export const obterNfe = (id: string): Nfe | undefined => ler().find((n) => n.id === id);

/** Próximo número a ser usado, para exibir antes de salvar. */
export const proximoNumeroNfe = () => ler().reduce((m, n) => Math.max(m, n.numero), 0) + 1;

/** Sem `id`, cria uma nova (com o próximo número); com `id`, substitui a existente. Devolve a NF-e gravada. */
export const salvarNfe = (dados: Omit<Nfe, 'id' | 'numero' | 'data'> & { id?: string }): { success: boolean; error?: string; nfe?: Nfe } => {
  const lista = ler();
  const atual = dados.id ? lista.find((n) => n.id === dados.id) : undefined;
  if (dados.id && !atual) return { success: false, error: 'NF-e não encontrada.' };
  const numero = atual?.numero ?? proximoNumeroNfe();
  const nfe: Nfe = atual
    ? { ...atual, ...dados, id: atual.id }
    : { ...dados, id: `${Date.now()}-${numero}`, numero, data: new Date().toISOString() };
  const r = gravar(atual ? lista.map((n) => (n.id === atual.id ? nfe : n)) : [...lista, nfe]);
  return r.success ? { ...r, nfe } : r;
};

export const excluirNfe = (id: string) => gravar(ler().filter((n) => n.id !== id));
