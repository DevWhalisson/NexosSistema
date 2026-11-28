import { obterUsuarioAtual, temPermissaoEstoque } from '../utils/produtoPermissoes';

/**
 * Manifesto do Destinatário (MD-e): notas recebidas e manifestações, em `localStorage`.
 * As notas entram por importação de XML. A consulta automática à SEFAZ (NFeDistribuicaoDFe)
 * e o envio do evento exigem certificado digital e servidor: ainda não existem. Toda
 * manifestação fica gravada aqui como pendente de envio.
 */

export type Manifestacao = 'SEM_MANIFESTACAO' | 'CIENCIA' | 'CONFIRMADA' | 'DESCONHECIDA' | 'NAO_REALIZADA';

export const MANIFESTACOES: Record<Manifestacao, { rotulo: string; evento: string }> = {
  SEM_MANIFESTACAO: { rotulo: 'Sem manifestação', evento: '' },
  CIENCIA: { rotulo: 'Ciência da operação', evento: '210210' },
  CONFIRMADA: { rotulo: 'Operação confirmada', evento: '210200' },
  DESCONHECIDA: { rotulo: 'Operação desconhecida', evento: '210220' },
  NAO_REALIZADA: { rotulo: 'Operação não realizada', evento: '210240' },
};

export interface NotaRecebida {
  chave: string;
  numero: string;
  serie: string;
  emitenteNome: string;
  emitenteDoc: string;
  emissao: string; // ISO
  valor: number;
  protocolada: boolean;
  importadaEm: string;
  manifestacao: Manifestacao;
  justificativa: string;
  manifestadaEm: string;
  manifestadaPor: string;
}

export interface ResultadoManifesto {
  success: boolean;
  error?: string;
}

export const JUSTIFICATIVA_MIN = 15;
const STORAGE_KEY = 'erp-mde-notas';
const TAMANHO_MAX_XML = 2 * 1024 * 1024;

const ehNota = (v: unknown): v is NotaRecebida => {
  const n = v as NotaRecebida;
  return (
    typeof n === 'object' && n !== null &&
    typeof n.chave === 'string' && typeof n.valor === 'number' &&
    typeof n.emitenteNome === 'string' && typeof n.manifestacao === 'string' &&
    n.manifestacao in MANIFESTACOES
  );
};

/** null = conteúdo ilegível (não deve ser sobrescrito). */
const ler = (): NotaRecebida[] | null => {
  try {
    const bruto = localStorage.getItem(STORAGE_KEY);
    if (!bruto) return [];
    const dados: unknown = JSON.parse(bruto);
    return Array.isArray(dados) && dados.every(ehNota) ? dados : null;
  } catch {
    return null;
  }
};

const gravar = (notas: NotaRecebida[]): ResultadoManifesto => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notas));
    return { success: true };
  } catch {
    return { success: false, error: 'Não foi possível gravar no armazenamento local.' };
  }
};

const ERRO_CORROMPIDO = 'Os dados do manifesto estão corrompidos. Nada foi gravado.';

export const listarNotasRecebidas = (): NotaRecebida[] =>
  [...(ler() ?? [])].sort((a, b) => b.emissao.localeCompare(a.emissao));

export const manifestoLegivel = (): boolean => ler() !== null;

const texto = (pai: Element | Document, tag: string): string =>
  pai.getElementsByTagName(tag)[0]?.textContent?.trim() ?? '';

/** Lê um XML de NF-e (nfeProc ou NFe) e devolve a nota, ou o motivo da rejeição. */
const lerXmlNfe = (xml: string): NotaRecebida | string => {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) return 'XML inválido.';
  const inf = doc.getElementsByTagName('infNFe')[0];
  if (!inf) return 'Não é um XML de NF-e (elemento infNFe não encontrado).';
  if (texto(inf, 'mod') && texto(inf, 'mod') !== '55') return 'Só NF-e (modelo 55) é aceita.';

  const chave = (inf.getAttribute('Id') ?? '').replace(/^NFe/, '');
  if (!/^\d{44}$/.test(chave)) return 'Chave de acesso inválida (esperados 44 dígitos).';

  const ide = inf.getElementsByTagName('ide')[0];
  const emit = inf.getElementsByTagName('emit')[0];
  const total = inf.getElementsByTagName('ICMSTot')[0];
  const valor = Number(texto(total ?? inf, 'vNF'));
  if (!ide || !emit || Number.isNaN(valor) || !texto(total ?? inf, 'vNF')) {
    return 'XML incompleto (emitente, identificação ou total ausentes).';
  }
  const emissao = texto(ide, 'dhEmi') || texto(ide, 'dEmi');
  if (Number.isNaN(new Date(emissao).getTime())) return 'Data de emissão inválida.';

  return {
    chave,
    numero: texto(ide, 'nNF'),
    serie: texto(ide, 'serie'),
    emitenteNome: texto(emit, 'xNome'),
    emitenteDoc: texto(emit, 'CNPJ') || texto(emit, 'CPF'),
    emissao: new Date(emissao).toISOString(),
    valor,
    protocolada: texto(doc, 'cStat') === '100',
    importadaEm: new Date().toISOString(),
    manifestacao: 'SEM_MANIFESTACAO',
    justificativa: '',
    manifestadaEm: '',
    manifestadaPor: '',
  };
};

export interface ResumoImportacao {
  importadas: number;
  duplicadas: number;
  erros: string[];
}

export const importarXmls = async (arquivos: File[]): Promise<ResumoImportacao & { error?: string }> => {
  const resumo: ResumoImportacao = { importadas: 0, duplicadas: 0, erros: [] };
  const atuais = ler();
  if (atuais === null) return { ...resumo, error: ERRO_CORROMPIDO };

  const novas: NotaRecebida[] = [];
  for (const arquivo of arquivos) {
    if (arquivo.size > TAMANHO_MAX_XML) {
      resumo.erros.push(`${arquivo.name}: arquivo maior que 2 MB.`);
      continue;
    }
    const nota = lerXmlNfe(await arquivo.text());
    if (typeof nota === 'string') {
      resumo.erros.push(`${arquivo.name}: ${nota}`);
    } else if ([...atuais, ...novas].some((n) => n.chave === nota.chave)) {
      resumo.duplicadas += 1;
    } else {
      novas.push(nota);
    }
  }
  if (novas.length > 0) {
    const r = gravar([...atuais, ...novas]);
    if (!r.success) return { ...resumo, error: r.error };
    resumo.importadas = novas.length;
  }
  return resumo;
};

/**
 * Consulta a SEFAZ (NFeDistribuicaoDFe) pelo backend. O certificado A1/A3 e o CNPJ da empresa
 * ficam só no servidor (a SEFAZ exige TLS mútuo e assinatura, impossíveis no navegador).
 * Contrato esperado: POST /api/manifesto/consultar -> { notas: NotaRecebida[] }.
 */
export const consultarSefaz = async (): Promise<ResumoImportacao & { error?: string }> => {
  const resumo: ResumoImportacao = { importadas: 0, duplicadas: 0, erros: [] };
  const atuais = ler();
  if (atuais === null) return { ...resumo, error: ERRO_CORROMPIDO };
  if (!temPermissaoEstoque('manifesto', 'incluir')) return { ...resumo, error: 'Sem permissão para consultar a SEFAZ.' };

  let recebidas: unknown;
  try {
    const resp = await fetch('/api/manifesto/consultar', { method: 'POST' });
    if (!resp.ok) throw new Error(String(resp.status));
    recebidas = ((await resp.json()) as { notas?: unknown }).notas;
  } catch {
    return { ...resumo, error: 'Servidor de consulta indisponível. A integração com a SEFAZ exige o backend com o certificado digital da empresa, ainda não implementado.' };
  }
  if (!Array.isArray(recebidas) || !recebidas.every(ehNota)) return { ...resumo, error: 'Resposta inválida do servidor.' };

  const chaves = new Set(atuais.map((n) => n.chave));
  const novas = recebidas.filter((n) => !chaves.has(n.chave) && chaves.add(n.chave));
  resumo.duplicadas = recebidas.length - novas.length;
  if (novas.length > 0) {
    const r = gravar([...atuais, ...novas]);
    if (!r.success) return { ...resumo, error: r.error };
    resumo.importadas = novas.length;
  }
  return resumo;
};

/**
 * Registra a manifestação. Ciência só vale para nota sem manifestação; as demais são
 * conclusivas e só podem ser feitas uma vez (regra do evento na SEFAZ).
 */
export const manifestarNota = (
  chave: string,
  tipo: Exclude<Manifestacao, 'SEM_MANIFESTACAO'>,
  justificativa = ''
): ResultadoManifesto => {
  if (!temPermissaoEstoque('manifesto', 'incluir')) {
    return { success: false, error: 'Sem permissão para manifestar notas.' };
  }
  const notas = ler();
  if (notas === null) return { success: false, error: ERRO_CORROMPIDO };
  const nota = notas.find((n) => n.chave === chave);
  if (!nota) return { success: false, error: 'Nota não encontrada.' };

  const permitido =
    tipo === 'CIENCIA' ? nota.manifestacao === 'SEM_MANIFESTACAO'
    : nota.manifestacao === 'SEM_MANIFESTACAO' || nota.manifestacao === 'CIENCIA';
  if (!permitido) {
    return { success: false, error: 'Esta nota já tem uma manifestação conclusiva e não pode ser alterada.' };
  }
  const just = justificativa.trim();
  if (tipo === 'NAO_REALIZADA' && just.length < JUSTIFICATIVA_MIN) {
    return { success: false, error: `Informe a justificativa (mínimo ${JUSTIFICATIVA_MIN} caracteres).` };
  }

  return gravar(
    notas.map((n) =>
      n.chave === chave
        ? {
            ...n,
            manifestacao: tipo,
            justificativa: tipo === 'NAO_REALIZADA' ? just : '',
            manifestadaEm: new Date().toISOString(),
            manifestadaPor: obterUsuarioAtual()?.nome ?? 'Sistema',
          }
        : n
    )
  );
};
